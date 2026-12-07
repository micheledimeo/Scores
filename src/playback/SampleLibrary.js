/**
 * SPDX-FileCopyrightText: 2026 Michele <michele@ottoniascoppio.org>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * SampleLibrary: MusyngKite soundfont samples (midi-js-soundfonts by Benjamin Gleitzman),
 * one recorded sample per semitone.
 *
 * Only the notes a score actually uses are decoded. Each decoded sample gets a sustain loop
 * between two upward zero crossings of its steady part, so notes longer than the recording
 * (about 3 s) keep sounding instead of fading out early. If the samples can't be loaded
 * (offline, blocked), a simple synthesized tone keeps the playback audible.
 */

import { gmProgramName, midiToNoteName, SAMPLE_MIDI_MIN, SAMPLE_MIDI_MAX } from './generalMidi.js'

export const SOUNDFONT_BASE_URL = 'https://gleitz.github.io/midi-js-soundfonts/MusyngKite/'

const LOOP_START = 1.0 // seconds into the sample where the steady sustain has settled
const LOOP_END_MARGIN = 0.45 // seconds before the end of the sample (its recorded release)

export class SampleLibrary {
	/**
	 * @param {BaseAudioContext} context
	 * @param {string} [baseUrl]
	 */
	constructor(context, baseUrl = SOUNDFONT_BASE_URL) {
		this.context = context
		this.baseUrl = baseUrl
		this.fonts = new Map() // program -> Promise<object|null> (note name -> data URL)
		this.buffers = new Map() // `${program}:${midi}` -> Promise<SampleBuffer|null>
	}

	/**
	 * Load the soundfont file of a program (all its notes as base64 data, not decoded).
	 *
	 * @param {number} program 0-based GM program
	 * @return {Promise<object|null>}
	 */
	loadFont(program) {
		if (!this.fonts.has(program)) {
			const url = `${this.baseUrl}${gmProgramName(program)}-mp3.js`
			const promise = fetch(url, { credentials: 'omit' })
				.then(response => {
					if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
					return response.text()
				})
				.then(text => parseMidiJsSoundfont(text))
				.catch(error => {
					console.warn('[Scores] Soundfont not available, using a synthesized tone:', error.message)
					return null
				})
			this.fonts.set(program, promise)
		}
		return this.fonts.get(program)
	}

	/**
	 * Decoded sample for a note, with its sustain loop points.
	 *
	 * @param {number} program
	 * @param {number} midi
	 * @return {Promise<{buffer: AudioBuffer, rate: number, loopStart: number, loopEnd: number}|null>}
	 */
	getSample(program, midi) {
		const sampleMidi = Math.min(SAMPLE_MIDI_MAX, Math.max(SAMPLE_MIDI_MIN, midi))
		const key = `${program}:${sampleMidi}`
		if (!this.buffers.has(key)) {
			const promise = this.loadFont(program).then(async font => {
				const dataUrl = font?.[midiToNoteName(sampleMidi)]
				if (!dataUrl) return null
				const buffer = await this.context.decodeAudioData(dataUrlToArrayBuffer(dataUrl))
				return { buffer, ...findLoopPoints(buffer) }
			}).catch(error => {
				console.warn(`[Scores] Could not decode sample ${key}:`, error)
				return null
			})
			this.buffers.set(key, promise)
		}
		return this.buffers.get(key).then(sample => sample && {
			...sample,
			// notes outside A0..C8 are played from the nearest sample, resampled
			rate: 2 ** ((midi - sampleMidi) / 12),
		})
	}

	/**
	 * Decode all samples a set of notes needs, a few at a time.
	 *
	 * @param {Array<{program: number, notes: Iterable<number>}>} requests
	 * @param {function(number, number): void} [onProgress] (done, total)
	 */
	async preload(requests, onProgress) {
		const jobs = []
		for (const { program, notes } of requests) {
			for (const midi of notes) jobs.push([program, midi])
		}
		let done = 0
		const total = jobs.length
		onProgress?.(0, total)
		const worker = async () => {
			while (jobs.length) {
				const [program, midi] = jobs.shift()
				await this.getSample(program, midi)
				onProgress?.(++done, total)
			}
		}
		await Promise.all(Array.from({ length: 6 }, worker))
	}
}

/**
 * Parse a midi-js soundfont file: `MIDI.Soundfont.name = { "A0": "data:audio/mp3;base64,...", ... }`
 *
 * @param {string} text
 * @return {object}
 */
export function parseMidiJsSoundfont(text) {
	const marker = text.indexOf('MIDI.Soundfont.')
	const start = text.indexOf('{', marker)
	const end = text.lastIndexOf('}')
	if (marker < 0 || start < 0 || end < start) throw new Error('Unexpected soundfont format')
	const body = text.slice(start, end + 1).replace(/,\s*}$/, '}')
	return JSON.parse(body)
}

function dataUrlToArrayBuffer(dataUrl) {
	const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
	const binary = atob(base64)
	const bytes = new Uint8Array(binary.length)
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
	return bytes.buffer
}

/**
 * Loop points on upward zero crossings inside the steady part of the sample, so the loop
 * joins without a click.
 *
 * @param {AudioBuffer} buffer
 * @return {{loopStart: number, loopEnd: number}}
 */
export function findLoopPoints(buffer) {
	const data = buffer.getChannelData(0)
	const rate = buffer.sampleRate
	const duration = buffer.duration
	const startTarget = Math.min(LOOP_START, duration * 0.35)
	const endTarget = Math.max(startTarget + 0.2, duration - LOOP_END_MARGIN)
	const crossingNear = (seconds) => {
		const center = Math.floor(seconds * rate)
		const window = Math.floor(0.02 * rate)
		for (let d = 0; d < window; d++) {
			for (const i of [center + d, center - d]) {
				if (i > 0 && i < data.length && data[i - 1] < 0 && data[i] >= 0) return i / rate
			}
		}
		return seconds
	}
	const loopStart = crossingNear(startTarget)
	const loopEnd = crossingNear(endTarget)
	return loopEnd - loopStart > 0.1 ? { loopStart, loopEnd } : { loopStart: 0, loopEnd: duration }
}
