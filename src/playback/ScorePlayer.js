/**
 * SPDX-FileCopyrightText: 2026 Michele <michele@ottoniascoppio.org>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * ScorePlayer: plays a Timeline with the Web Audio API.
 *
 * - Look-ahead scheduling on the audio clock: a 25 ms timer schedules every note that starts in
 *   the next 250 ms with its exact AudioContext time, so timing never depends on the main thread.
 * - The playhead for the cursor is the audio clock minus the output latency, read once per
 *   animation frame: the cursor moves when the note is heard, not when it is scheduled.
 * - One mixer channel per part (not per General MIDI program), with the part's own volume and pan;
 *   mute/solo act immediately, also on notes that are already sounding.
 * - The tempo can change while playing: the clock is re-anchored at the current position.
 * - A section can be repeated without a gap (setLoop): when the look-ahead reaches the end of the
 *   section, the clock is re-anchored at its start, so the next notes follow on the audio clock.
 */

import { SampleLibrary } from './SampleLibrary.js'
import { DrumKit } from './DrumKit.js'

const LOOKAHEAD = 0.25 // seconds scheduled ahead of the audio clock
const TIMER_INTERVAL = 25 // ms
const START_DELAY = 0.06 // seconds between play() and the first note
const ATTACK = 0.004 // seconds, avoids clicks at the start of a sample
const RELEASE_TAU = 0.07 // time constant of the release after the note's end
const RELEASE_TAIL = 0.45 // seconds a voice lives after its note end
const STOP_TAU = 0.012 // fast release on pause/stop

const velocityGain = (velocity) => (velocity / 127) ** 2 // MIDI velocity -> amplitude (40 log10 law)

// common level of all instruments (RMS of the sustained part of a sample, about a typical one)
const TARGET_RMS = 0.025
const MIN_BALANCE_GAIN = 0.2
const MAX_BALANCE_GAIN = 4

const rmsCache = new WeakMap()

/** RMS of a sample from just after the attack to 0.6 s: its sustained loudness */
function sampleRms(buffer) {
	if (rmsCache.has(buffer)) return rmsCache.get(buffer)
	const data = buffer.getChannelData(0)
	const start = Math.min(data.length, Math.floor(0.05 * buffer.sampleRate))
	const end = Math.min(data.length, Math.floor(0.6 * buffer.sampleRate))
	let sum = 0
	for (let i = start; i < end; i++) sum += data[i] * data[i]
	const rms = end > start ? Math.sqrt(sum / (end - start)) : 0
	rmsCache.set(buffer, rms)
	return rms
}

function lowerBound(array, time) {
	let lo = 0
	let hi = array.length
	while (lo < hi) {
		const mid = (lo + hi) >> 1
		if (array[mid].time < time) lo = mid + 1
		else hi = mid
	}
	return lo
}

export class ScorePlayer {
	/**
	 * @param {AudioContext} context
	 * @param {object} timeline result of buildTimeline()
	 * @param {object} [callbacks]
	 * @param {function(number): void} [callbacks.onStep] the heard position moved to timeline step N
	 * @param {function(): void} [callbacks.onEnd] the end of the score was reached
	 */
	constructor(context, timeline, { onStep, onEnd } = {}) {
		this.context = context
		this.timeline = timeline
		this.onStep = onStep ?? (() => {})
		this.onEnd = onEnd ?? (() => {})

		this.samples = new SampleLibrary(context)
		this.drums = new DrumKit(context)
		this.resolvedSamples = new Map()

		// master: volume -> gentle limiter -> speakers (many parts together must not clip)
		this.masterGain = context.createGain()
		this.masterGain.gain.value = 0.8
		this.limiter = context.createDynamicsCompressor()
		this.limiter.threshold.value = -10
		this.limiter.knee.value = 8
		this.limiter.ratio.value = 6
		this.limiter.attack.value = 0.003
		this.limiter.release.value = 0.25
		this.masterGain.connect(this.limiter).connect(context.destination)

		this.channels = timeline.parts.map(part => {
			const input = context.createGain() // loudness compensation, set by prepare()
			const mixer = context.createGain() // mixer: solo/mute
			// every part starts at the same level: the volumes saved in the file are not used
			let last = mixer
			if (context.createStereoPanner && part.pan) {
				const panner = context.createStereoPanner()
				panner.pan.value = part.pan
				mixer.connect(panner)
				last = panner
			}
			input.connect(mixer)
			last.connect(this.masterGain)
			return { input, mixer, voices: new Map() }
		})

		this.tempoFactor = 1
		this.loop = null // { start, end } in score seconds, or null
		this.anchors = [] // clock anchors, oldest first: the last one is the current (anchorScore, anchorContext)
		this.position = 0 // timeline step where playback starts or was paused
		this.stepIndex = 0
		this.playing = false
		this.voices = new Set()
		this.timer = null
		this.frame = null
	}

	get duration() {
		return this.timeline.duration
	}

	/** Seconds of output latency: what is scheduled now is heard this much later */
	get latency() {
		const c = this.context
		return Number.isFinite(c.outputLatency) && c.outputLatency > 0 ? c.outputLatency : (c.baseLatency || 0)
	}

	/**
	 * Load and decode the samples of all notes the score uses.
	 *
	 * @param {function(number, number): void} [onProgress]
	 */
	async prepare(onProgress) {
		const requests = this.timeline.parts
			.filter(part => !part.isPercussion && part.notes.size)
			.map(part => ({ program: part.program, notes: part.notes }))
		await this.samples.preload(requests, onProgress)
		for (const { program, notes } of requests) {
			for (const midi of notes) {
				this.resolvedSamples.set(`${program}:${midi}`, await this.samples.getSample(program, midi))
			}
		}
		this.balanceParts()
	}

	/**
	 * Same level for every instrument: the soundfont's recordings differ a lot in loudness
	 * (a tuba sample is about 7 times louder than a violin one), so each part gets the gain that
	 * brings the samples it uses to a common RMS level. Percussion (synthesized) is left as is.
	 */
	balanceParts() {
		this.timeline.parts.forEach((part, index) => {
			if (part.isPercussion || !part.notes.size) return
			const levels = [...part.notes]
				.map(midi => this.resolvedSamples.get(`${part.program}:${midi}`))
				.filter(Boolean)
				.map(sample => sampleRms(sample.buffer))
				.filter(level => level > 0)
				.sort((a, b) => a - b)
			if (!levels.length) return
			const median = levels[Math.floor(levels.length / 2)]
			const gain = Math.min(MAX_BALANCE_GAIN, Math.max(MIN_BALANCE_GAIN, TARGET_RMS / median))
			this.channels[index].input.gain.value = gain
		})
	}

	/** Score time (seconds at tempo factor 1) for an AudioContext time */
	scoreTimeAt(contextTime) {
		const anchor = this.anchorAt(contextTime)
		return anchor.score + (contextTime - anchor.context) * this.tempoFactor
	}

	/** The clock anchor valid at an AudioContext time (a repeated section re-anchors it ahead of time) */
	anchorAt(contextTime) {
		let anchor = this.anchors[0] ?? { score: this.anchorScore, context: this.anchorContext }
		for (const candidate of this.anchors) {
			if (candidate.context <= contextTime) anchor = candidate
		}
		return anchor
	}

	/** Score time being heard now: never before the start of the current stretch (output latency at the start) */
	heardTime() {
		const contextTime = this.context.currentTime - this.latency
		return Math.max(this.anchorAt(contextTime).score, this.scoreTimeAt(contextTime))
	}

	/** Make (score, context) the current anchor of the clock */
	setAnchor(score, context) {
		this.anchorScore = score
		this.anchorContext = context
		const now = this.context.currentTime - 2
		// keep one anchor from before now (the one in force) and everything after
		const keep = this.anchors.findIndex(a => a.context > now)
		this.anchors = (keep > 0 ? this.anchors.slice(keep - 1) : this.anchors).concat([{ score, context }])
	}

	/**
	 * Repeat a section of the score without a gap, or stop repeating.
	 *
	 * @param {{start: number, end: number}|null} range score seconds (tempo factor 1)
	 */
	setLoop(range) {
		this.loop = range && range.end > range.start ? { start: range.start, end: range.end } : null
	}

	contextTimeOf(scoreTime) {
		return this.anchorContext + (scoreTime - this.anchorScore) / this.tempoFactor
	}

	/** Current heard position in score seconds (tempo factor 1) */
	get currentScoreTime() {
		if (!this.playing) return this.timeline.steps[this.position]?.time ?? 0
		return this.heardTime()
	}

	/**
	 * @param {number} [fromStep] timeline step to start from (default: where it was paused)
	 */
	async play(fromStep = this.position) {
		if (this.playing) return
		if (this.context.state !== 'running') await this.context.resume()
		const steps = this.timeline.steps
		if (!steps.length) return
		this.position = Math.min(Math.max(0, fromStep), steps.length - 1)
		this.stepIndex = this.position
		this.anchors = []
		this.setAnchor(steps[this.position].time, this.context.currentTime + START_DELAY)
		this.eventIndex = lowerBound(this.timeline.events, this.anchorScore - 1e-6)
		this.playing = true
		this.schedule()
		this.timer = setInterval(() => this.schedule(), TIMER_INTERVAL)
		this.frame = requestAnimationFrame(() => this.tick())
	}

	pause() {
		if (!this.playing) return
		this.position = this.stepIndex
		this.halt()
	}

	stop() {
		this.halt()
		this.position = 0
		this.stepIndex = 0
	}

	/** Move to a timeline step; keeps playing if it was playing */
	async seek(step) {
		const wasPlaying = this.playing
		this.halt()
		this.position = Math.min(Math.max(0, step), this.timeline.steps.length - 1)
		this.stepIndex = this.position
		if (wasPlaying) await this.play(this.position)
	}

	/**
	 * Playback speed relative to the score's tempi (1 = as written). Changes while playing
	 * continue from the current position without a gap.
	 *
	 * @param {number} factor
	 */
	setTempoFactor(factor) {
		if (!(factor > 0)) return
		if (!this.playing) {
			this.tempoFactor = factor
			return
		}
		const now = this.context.currentTime
		const scoreNow = this.scoreTimeAt(now)
		// notes scheduled but not started yet were timed for the old tempo: reschedule them
		for (const voice of [...this.voices]) {
			if (voice.start > now) {
				voice.stop(now)
				this.voices.delete(voice)
			}
		}
		this.anchors = []
		this.setAnchor(scoreNow, now)
		this.tempoFactor = factor
		this.eventIndex = lowerBound(this.timeline.events, scoreNow + 1e-6)
		this.schedule()
	}

	/** @param {number} volume 0..1 */
	setVolume(volume) {
		const now = this.context.currentTime
		this.masterGain.gain.cancelScheduledValues(now)
		this.masterGain.gain.setTargetAtTime(Math.max(0, volume), now, 0.02)
	}

	/**
	 * Mixer gain of a voice (0 = muted), applied at once, also to sounding notes.
	 *
	 * @param {number} partIndex
	 * @param {number} voiceIndex
	 * @param {number} gain
	 */
	setVoiceGain(partIndex, voiceIndex, gain) {
		const node = this.voiceInput(partIndex, voiceIndex)
		if (!node) return
		const now = this.context.currentTime
		node.gain.cancelScheduledValues(now)
		node.gain.setTargetAtTime(gain, now, 0.015)
	}

	/** Gain of one voice of a part (mixer: voice solo/mute), created on first use */
	voiceInput(partIndex, voiceIndex = 0) {
		const channel = this.channels[partIndex]
		if (!channel) return null
		let node = channel.voices.get(voiceIndex)
		if (!node) {
			node = this.context.createGain()
			node.connect(channel.input)
			channel.voices.set(voiceIndex, node)
		}
		return node
	}

	/**
	 * Mixer gain of a part (0 = muted), applied at once, also to sounding notes.
	 *
	 * @param {number} partIndex
	 * @param {number} gain
	 */
	setPartGain(partIndex, gain) {
		const channel = this.channels[partIndex]
		if (!channel) return
		const now = this.context.currentTime
		channel.mixer.gain.cancelScheduledValues(now)
		channel.mixer.gain.setTargetAtTime(gain, now, 0.015)
	}

	dispose() {
		this.halt()
		try {
			this.masterGain.disconnect()
			this.limiter.disconnect()
		} catch (e) {
			// already disconnected
		}
	}

	/* ------------------------------------------------------------------------------------ */

	halt() {
		this.playing = false
		if (this.timer) clearInterval(this.timer)
		if (this.frame) cancelAnimationFrame(this.frame)
		this.timer = null
		this.frame = null
		const now = this.context.currentTime
		for (const voice of this.voices) voice.stop(now)
		this.voices.clear()
	}

	schedule() {
		if (!this.updatePosition()) return
		const events = this.timeline.events
		const horizon = this.context.currentTime + LOOKAHEAD
		for (;;) {
			const event = events[this.eventIndex]
			if (this.loop && (!event || event.time >= this.loop.end - 1e-6)) {
				// the end of the section: the clock continues from its start at that very moment
				const wrapAt = this.contextTimeOf(this.loop.end)
				if (wrapAt > horizon) break
				this.setAnchor(this.loop.start, wrapAt)
				this.eventIndex = lowerBound(events, this.loop.start - 1e-6)
				continue
			}
			if (!event) break
			const when = this.contextTimeOf(event.time)
			if (when > horizon) break
			this.startVoice(event, Math.max(when, this.context.currentTime))
			this.eventIndex++
		}
	}

	/** Animation-frame loop: smooth cursor movement while the page is visible */
	tick() {
		if (!this.updatePosition()) return
		this.frame = requestAnimationFrame(() => this.tick())
	}

	/**
	 * Follow the heard position: report step changes and the end of the score.
	 * Called on every animation frame and by the scheduler timer, so the position stays right
	 * also in a hidden page, where animation frames don't run.
	 *
	 * @return {boolean} still playing
	 */
	updatePosition() {
		if (!this.playing) return false
		const heard = this.heardTime()
		const steps = this.timeline.steps
		let index = this.stepIndex
		// the section started again: look for the step from the beginning
		if (steps[index] && steps[index].time > heard + 1e-6) index = 0
		while (index + 1 < steps.length && steps[index + 1].time <= heard + 1e-6) index++
		if (index !== this.stepIndex) {
			this.stepIndex = index
			this.onStep(index)
		}
		if (!this.loop && heard >= this.timeline.duration + RELEASE_TAU * 4) {
			this.halt()
			this.position = 0
			this.stepIndex = 0
			this.onEnd()
			return false
		}
		return true
	}

	startVoice(event, when) {
		const part = this.timeline.parts[event.part]
		const destination = this.voiceInput(event.part, event.voice ?? 0)
		const duration = event.duration / this.tempoFactor
		let voice
		if (part.isPercussion) {
			voice = this.drums.play(event.midi, when, event.velocity, destination, duration)
		} else {
			const sample = this.resolvedSamples.get(`${part.program}:${event.midi}`)
			voice = sample
				? this.playSample(sample, when, duration, event.velocity, destination)
				: this.playTone(event.midi, when, duration, event.velocity, destination)
		}
		voice.start = when
		this.voices.add(voice)
		const forget = () => this.voices.delete(voice)
		setTimeout(forget, Math.max(0, (voice.end - this.context.currentTime) * 1000 + 50))
	}

	playSample(sample, when, duration, velocity, destination) {
		const c = this.context
		const source = c.createBufferSource()
		source.buffer = sample.buffer
		source.playbackRate.value = sample.rate
		// longer than the recording: sustain on the loop between zero crossings
		if (duration * sample.rate > sample.loopEnd - 0.05) {
			source.loop = true
			source.loopStart = sample.loopStart
			source.loopEnd = sample.loopEnd
		}
		const gain = c.createGain()
		const amp = velocityGain(velocity)
		gain.gain.setValueAtTime(0, when)
		gain.gain.linearRampToValueAtTime(amp, when + ATTACK)
		gain.gain.setValueAtTime(amp, when + duration)
		gain.gain.setTargetAtTime(0, when + duration, RELEASE_TAU)
		source.connect(gain).connect(destination)
		source.start(when)
		const end = when + duration + RELEASE_TAIL
		source.stop(end)
		return {
			end,
			stop: (at) => {
				gain.gain.cancelScheduledValues(at)
				gain.gain.setTargetAtTime(0, at, STOP_TAU)
				try {
					source.stop(at + 0.08)
				} catch (e) {
					// not started yet or already stopped
				}
			},
		}
	}

	/** Fallback when a sample is missing: a soft triangle tone */
	playTone(midi, when, duration, velocity, destination) {
		const c = this.context
		const osc = c.createOscillator()
		const filter = c.createBiquadFilter()
		const gain = c.createGain()
		osc.type = 'triangle'
		osc.frequency.value = 440 * 2 ** ((midi - 69) / 12)
		filter.type = 'lowpass'
		filter.frequency.value = 2500
		const amp = velocityGain(velocity) * 0.5
		gain.gain.setValueAtTime(0, when)
		gain.gain.linearRampToValueAtTime(amp, when + 0.01)
		gain.gain.setValueAtTime(amp, when + duration)
		gain.gain.setTargetAtTime(0, when + duration, RELEASE_TAU)
		osc.connect(filter).connect(gain).connect(destination)
		osc.start(when)
		const end = when + duration + RELEASE_TAIL
		osc.stop(end)
		return {
			end,
			stop: (at) => {
				gain.gain.cancelScheduledValues(at)
				gain.gain.setTargetAtTime(0, at, STOP_TAU)
				try {
					osc.stop(at + 0.08)
				} catch (e) {
					// already stopped
				}
			},
		}
	}
}
