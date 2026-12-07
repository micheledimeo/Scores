/**
 * SPDX-FileCopyrightText: 2026 Michele <michele@ottoniascoppio.org>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * DrumKit: General MIDI percussion (channel 10 keys 27..87) synthesized with the Web Audio API.
 *
 * The soundfonts used for pitched instruments have no drum kit, so the drums are modelled:
 * membranes (bass drum, toms) as a sine with a fast exponential pitch drop, the snare as a
 * membrane plus band-passed noise for the snares, cymbals and hi-hats as high-passed noise with
 * metallic partials, wood and metal idiophones (wood block, claves, cowbell, triangle) as short
 * inharmonic partial sets. Needs no network access and no samples.
 */

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

export class DrumKit {
	/**
	 * @param {BaseAudioContext} context
	 */
	constructor(context) {
		this.context = context
		this.noise = this.createNoise(2)
	}

	createNoise(seconds) {
		const length = Math.floor(this.context.sampleRate * seconds)
		const buffer = this.context.createBuffer(1, length, this.context.sampleRate)
		const data = buffer.getChannelData(0)
		let seed = 22222
		for (let i = 0; i < length; i++) {
			// deterministic white noise (xorshift), so every hit sounds the same
			seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5
			data[i] = ((seed >>> 0) / 4294967295) * 2 - 1
		}
		return buffer
	}

	/**
	 * Play a GM drum key.
	 *
	 * @param {number} key GM percussion key (35 = bass drum, 38 = snare, 49 = crash, ...)
	 * @param {number} when AudioContext time
	 * @param {number} velocity 1..127
	 * @param {AudioNode} destination
	 * @param {number} [duration] notated duration in seconds (used by sustained cymbals/triangle)
	 * @return {{stop: function(number): void, end: number}} voice handle
	 */
	play(key, when, velocity, destination, duration = 0.5) {
		const amp = (clamp(velocity, 1, 127) / 127) ** 2
		const out = this.context.createGain()
		out.gain.value = amp
		out.connect(destination)
		const nodes = []
		let end = when + 0.3

		const membrane = (startHz, endHz, decay, level = 1, dropTime = 0.06) => {
			const osc = this.context.createOscillator()
			const g = this.context.createGain()
			osc.type = 'sine'
			osc.frequency.setValueAtTime(startHz, when)
			osc.frequency.exponentialRampToValueAtTime(endHz, when + dropTime)
			g.gain.setValueAtTime(0, when)
			g.gain.linearRampToValueAtTime(level, when + 0.002)
			g.gain.exponentialRampToValueAtTime(0.0001, when + decay)
			osc.connect(g).connect(out)
			osc.start(when)
			osc.stop(when + decay + 0.05)
			nodes.push(osc)
			end = Math.max(end, when + decay + 0.05)
		}
		const noise = (type, freq, q, decay, level = 1, attack = 0.001) => {
			const src = this.context.createBufferSource()
			src.buffer = this.noise
			const filter = this.context.createBiquadFilter()
			filter.type = type
			filter.frequency.value = freq
			filter.Q.value = q
			const g = this.context.createGain()
			g.gain.setValueAtTime(0, when)
			g.gain.linearRampToValueAtTime(level, when + attack)
			g.gain.exponentialRampToValueAtTime(0.0001, when + decay)
			src.connect(filter).connect(g).connect(out)
			src.start(when, Math.random() * 0.5)
			src.stop(when + decay + 0.05)
			nodes.push(src)
			end = Math.max(end, when + decay + 0.05)
		}
		const partials = (freqs, decay, level = 0.3, type = 'square', filterHz = 0) => {
			const g = this.context.createGain()
			g.gain.setValueAtTime(0, when)
			g.gain.linearRampToValueAtTime(level, when + 0.001)
			g.gain.exponentialRampToValueAtTime(0.0001, when + decay)
			let target = g
			if (filterHz) {
				const f = this.context.createBiquadFilter()
				f.type = 'highpass'
				f.frequency.value = filterHz
				g.connect(f)
				f.connect(out)
			} else {
				g.connect(out)
			}
			for (const hz of freqs) {
				const osc = this.context.createOscillator()
				osc.type = type
				osc.frequency.value = hz
				osc.connect(target)
				osc.start(when)
				osc.stop(when + decay + 0.05)
				nodes.push(osc)
			}
			target = null
			end = Math.max(end, when + decay + 0.05)
		}
		const cymbalDecay = (base) => Math.max(base, Math.min(duration * 1.2, base * 2))

		switch (key) {
		case 35: // acoustic bass drum (gran cassa)
		case 36:
			membrane(key === 35 ? 110 : 130, 45, 0.55, 1.1, 0.09)
			noise('lowpass', 1200, 0.7, 0.03, 0.35)
			break
		case 37: // side stick
			partials([1650, 2400], 0.05, 0.25, 'triangle')
			noise('bandpass', 3000, 2, 0.04, 0.4)
			break
		case 38: // acoustic snare (rullante)
		case 40: // electric snare
			membrane(240, 160, 0.12, 0.6, 0.03)
			noise('bandpass', 3500, 0.6, 0.2, 0.9)
			noise('highpass', 6000, 0.5, 0.12, 0.35)
			break
		case 39: // hand clap
			for (let i = 0; i < 3; i++) noise('bandpass', 1200, 1.2, 0.03 + i * 0.012, 0.6)
			noise('bandpass', 1100, 1, 0.2, 0.5)
			break
		case 41: membrane(110, 75, 0.45); break // low floor tom
		case 43: membrane(130, 90, 0.42); break // high floor tom
		case 45: membrane(160, 110, 0.4); break // low tom
		case 47: membrane(190, 130, 0.36); break // low-mid tom
		case 48: membrane(225, 155, 0.33); break // hi-mid tom
		case 50: membrane(265, 185, 0.3); break // high tom
		case 42: // closed hi-hat
		case 44: // pedal hi-hat
			noise('highpass', 7500, 0.7, key === 42 ? 0.06 : 0.08, 0.8)
			partials([3200, 4700, 6300, 8200], key === 42 ? 0.04 : 0.06, 0.04, 'square', 7000)
			break
		case 46: // open hi-hat
			noise('highpass', 7000, 0.7, 0.45, 0.8)
			partials([3200, 4700, 6300, 8200], 0.35, 0.04, 'square', 7000)
			break
		case 49: // crash cymbal 1 (piatti)
		case 57: // crash cymbal 2
		case 52: // china
		case 55: // splash
			noise('highpass', key === 55 ? 6500 : 4500, 0.6, cymbalDecay(key === 55 ? 0.7 : 1.8), 0.9, 0.003)
			noise('bandpass', 9000, 1.2, cymbalDecay(key === 55 ? 0.5 : 1.2), 0.4)
			partials([2950, 4350, 5900, 7400], cymbalDecay(1.0), 0.03, 'square', 4000)
			break
		case 51: // ride cymbal
		case 59:
		case 53: // ride bell
			noise('highpass', 6000, 0.7, 0.9, 0.45)
			partials(key === 53 ? [1450, 2900, 4100] : [3100, 4650, 6150], key === 53 ? 1.1 : 0.7, key === 53 ? 0.12 : 0.05, 'triangle')
			break
		case 54: // tambourine
			noise('bandpass', 8000, 2, 0.22, 0.8)
			partials([5200, 6900, 8800], 0.18, 0.04, 'square', 5000)
			break
		case 56: // cowbell
			partials([562, 845], 0.3, 0.2, 'square')
			break
		case 58: // vibraslap
			noise('bandpass', 2500, 4, 0.8, 0.5)
			break
		case 60: membrane(520, 420, 0.18, 0.8, 0.02); break // hi bongo
		case 61: membrane(380, 300, 0.22, 0.8, 0.02); break // low bongo
		case 62: membrane(330, 290, 0.1, 0.8, 0.01); noise('bandpass', 2000, 1, 0.03, 0.3); break // mute hi conga
		case 63: membrane(330, 280, 0.3, 0.8, 0.02); break // open hi conga
		case 64: membrane(230, 195, 0.35, 0.8, 0.02); break // low conga
		case 65: membrane(380, 260, 0.35, 0.8, 0.03); break // high timbale
		case 66: membrane(280, 200, 0.4, 0.8, 0.03); break // low timbale
		case 67: partials([1040, 1560], 0.25, 0.15, 'triangle'); break // high agogo
		case 68: partials([780, 1170], 0.3, 0.15, 'triangle'); break // low agogo
		case 69: // cabasa
		case 70: // maracas
			noise('highpass', 5500, 0.7, key === 69 ? 0.12 : 0.07, 0.6, 0.01)
			break
		case 71: case 72: // whistles
			partials([key === 71 ? 2600 : 2100], key === 71 ? 0.15 : 0.45, 0.15, 'sine')
			break
		case 73: case 74: // guiro
			for (let i = 0; i < (key === 73 ? 4 : 9); i++) noise('bandpass', 3500, 3, 0.02 + i * 0.025, 0.4)
			break
		case 75: partials([2500, 3600], 0.06, 0.3, 'sine'); break // claves
		case 76: partials([1700, 2650], 0.07, 0.3, 'sine'); break // hi wood block
		case 77: partials([1250, 1950], 0.08, 0.3, 'sine'); break // low wood block
		case 78: case 79: partials([key === 78 ? 900 : 650], 0.2, 0.2, 'sine'); break // cuica
		case 80: // mute triangle
			partials([4500, 6700, 9000], 0.18, 0.08, 'sine')
			break
		case 81: // open triangle
			partials([4500, 6700, 9000], cymbalDecay(1.4), 0.08, 'sine')
			break
		case 82: noise('highpass', 6000, 0.8, 0.1, 0.5, 0.02); break // shaker
		case 83: partials([5300, 7100], 0.4, 0.05, 'square', 4500); break // jingle bell
		case 84: partials([3800, 5600, 7900], 0.9, 0.04, 'sine'); break // bell tree
		case 85: partials([2200, 3300], 0.05, 0.3, 'sine'); break // castanets
		case 86: membrane(140, 90, 0.25, 0.9, 0.02); break // mute surdo
		case 87: membrane(140, 80, 0.7, 0.9, 0.05); break // open surdo
		default: // unknown key: a neutral snare-like hit
			membrane(220, 160, 0.1, 0.5, 0.03)
			noise('bandpass', 3000, 0.7, 0.15, 0.7)
		}

		return {
			end,
			stop: (at) => {
				out.gain.cancelScheduledValues(at)
				out.gain.setTargetAtTime(0, at, 0.015)
				for (const n of nodes) {
					try {
						n.stop(at + 0.1)
					} catch (e) {
						// stop() was already called with an earlier time
					}
				}
			},
		}
	}
}
