/**
 * SPDX-FileCopyrightText: 2026 Michele <michele@ottoniascoppio.org>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Timeline: turns an OSMD MusicSheet into an exact, sample-accurate list of note events.
 *
 * The score is walked with OSMD's MusicPartManagerIterator, the same iterator that drives the
 * visual cursor, so step N of the timeline is the cursor position after N moves. The iterator
 * unrolls repeats, voltas, D.C./D.S. and codas (CurrentEnrolledTimestamp grows monotonically).
 *
 * Musical time is kept in whole notes (exact Fraction values from OSMD), real time in seconds at
 * the score's own tempo (tempo factor 1). The engine divides by the user's tempo factor.
 *
 * Handled: written -> sounding pitch (<transpose>), tempo map (metronome marks, <sound tempo>,
 * rit./accel. as ramps), fermatas, dynamics (instantaneous, forzando, fp, hairpins), articulations
 * (staccato, staccatissimo, spiccato, tenuto, accents, marcato, portato, breath marks), ties of
 * any length, slurs (legato), grace notes, arpeggios, single-note tremolos (incl. drum rolls),
 * unpitched percussion (<midi-unpitched>), part volume and pan (<midi-instrument>), cue notes and
 * TAB staves (not played twice).
 */

import { PERCUSSION_PROGRAM } from './generalMidi.js'

/** Seconds per whole note at a tempo in quarter notes per minute */
const wholeSeconds = (qpm) => 240 / qpm

export const DEFAULT_QPM = 120
export const DEFAULT_VELOCITY = 80 // mf, when the score has no dynamics

/** OSMD DynamicEnum pppppp(0) .. ffffff(13) -> MIDI velocity */
const DYNAMIC_VELOCITY = [6, 10, 16, 24, 36, 50, 64, 80, 96, 108, 118, 123, 126, 127]
const DYN = {
	sf: 14, sff: 15, sfp: 16, sfpp: 17, fp: 18, rf: 19, rfz: 20, sfz: 21, sffz: 22, fz: 23, other: 24, pf: 25, sfzp: 26, n: 27,
}

/** OSMD ArticulationEnum */
const ART = {
	accent: 0,
	strongaccent: 1,
	softaccent: 2,
	marcatoup: 3,
	marcatodown: 4,
	invertedstrongaccent: 5,
	staccato: 6,
	staccatissimo: 7,
	spiccato: 8,
	tenuto: 9,
	fermata: 10,
	invertedfermata: 11,
	breathmark: 12,
	caesura: 13,
	stress: 23,
	unstress: 24,
	detachedlegato: 25,
}

/** OSMD ContinuousTempoType values that slow down (the others speed up) */
const SLOWING_TEMPO_TYPES = new Set([5, 6, 7, 8, 9, 10, 11, 12]) // allargando .. ritenuto
const TEMPO_RAMP_SLOW = 0.8
const TEMPO_RAMP_FAST = 1.2
const FERMATA_STRETCH = 1.0 // a fermata holds its note for twice its value
const NORMAL_LENGTH = 0.92 // ordinary (non-legato) articulation of wind/string players
const LEGATO_OVERLAP = 0.015 // seconds of overlap between slurred notes
const ARPEGGIO_SPREAD = 0.03 // seconds between the notes of a rolled chord
const MIN_NOTE_SECONDS = 0.03

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const real = (fraction) => (fraction ? fraction.RealValue : 0)

/**
 * @typedef {object} TimelinePart
 * @property {number} index
 * @property {string} name
 * @property {number} program 0-based General MIDI program, PERCUSSION_PROGRAM for drums
 * @property {boolean} isPercussion
 * @property {number} volume 0..1 (MIDI channel volume of the part)
 * @property {number} pan -1..1
 * @property {Set<number>} notes MIDI notes used (to preload only the samples needed)
 */

/**
 * @typedef {object} TimelineEvent
 * @property {number} time seconds from the start (tempo factor 1)
 * @property {number} duration sounding seconds (tempo factor 1)
 * @property {number} part part index
 * @property {number} midi MIDI note (GM drum key for percussion)
 * @property {number} velocity 1..127
 */

/**
 * @typedef {object} TimelineStep
 * @property {number} time seconds from the start (tempo factor 1)
 * @property {number} enrolled position in whole notes, repeats unrolled
 * @property {number} measureIndex 0-based index of the source measure
 * @property {number} qpm tempo at this step
 */

/**
 * Build the playback timeline.
 *
 * @param {object} sheet OSMD MusicSheet (osmd.Sheet)
 * @param {object} iterator a fresh MusicPartManagerIterator at the start of the score,
 *                          e.g. osmd.cursor.Iterator.clone() right after osmd.cursor.reset()
 * @return {{steps: TimelineStep[], events: TimelineEvent[], parts: TimelinePart[], initialQpm: number, duration: number}}
 */
export function buildTimeline(sheet, iterator) {
	const parts = sheet.Instruments.map((instrument, index) => describePart(instrument, index))
	normalizeMix(parts)
	const partIndex = new Map(sheet.Instruments.map((instrument, index) => [instrument, index]))
	// MusicXML without any tempo plays at 120 quarter notes per minute (OSMD would use 100)
	const scoreHasTempo = !!sheet.HasBPMInfo || sheet.SourceMeasures.some(m => (m.TempoExpressions ?? []).some(t => t.InstantaneousTempo))
	const openTies = new Map() // Tie -> pending note, extended by each continuation note heard
	const dynamicsByMeasure = collectDynamics(sheet)
	const staffState = new Map() // staff index -> { level, wedge, once }

	const steps = []
	const pending = [] // notes waiting for the end of the walk to know their end time

	let time = 0
	let prev = null // previous step
	let rampTempo = null // active rit./accel.
	let visitMeasure = -1
	let visitId = 0
	let rampVisit = -1
	let visitPointers = null // per staff: index of the next dynamic event in the measure
	const visits = [] // every pass through a measure, in playing order: for the metronome's beats
	const it = iterator

	let guard = 0
	while (!it.EndReached && guard++ < 1e6) {
		const enrolled = real(it.CurrentEnrolledTimestamp)
		const measureIndex = it.CurrentMeasureIndex
		const measure = it.CurrentMeasure
		const relative = real(it.CurrentRelativeInMeasureTimestamp)
		const jumped = !!it.JumpOccurred
		if (measureIndex !== visitMeasure || jumped) {
			// a new pass through a measure (repeats play the same measure more than once)
			visitMeasure = measureIndex
			visitId++
			visitPointers = new Map()
			visits.push({ startWhole: enrolled - relative, measure })
		}

		// ---- tempo -------------------------------------------------------------------------
		let baseQpm = DEFAULT_QPM
		if (scoreHasTempo) {
			baseQpm = it.CurrentBpm > 0 ? it.CurrentBpm : (measure?.TempoInBPM > 0 ? measure.TempoInBPM : (prev?.baseQpm ?? DEFAULT_QPM))
		}
		if (jumped || (rampTempo && baseQpm !== rampTempo.baseQpm) || (rampTempo && enrolled >= rampTempo.end)) {
			rampTempo = null
		}
		// a rit./accel. starts where it is written: OSMD keeps reporting it as active after a repeat
		const tempoExpression = it.ActiveTempoExpression
		const continuous = tempoExpression?.ContinuousTempo
		const writtenHere = tempoExpression?.SourceMeasureParent === measure && real(tempoExpression?.Timestamp) <= relative + 1e-9
		if (continuous && writtenHere && !rampTempo && rampVisit !== visitId) {
			rampVisit = visitId
			const measureLength = real(measure?.Duration) || 1
			const nextMeasure = sheet.SourceMeasures[measureIndex + 1]
			const span = Math.max(1e-6, (measureLength - relative) + (real(nextMeasure?.Duration) || measureLength))
			const factor = SLOWING_TEMPO_TYPES.has(continuous.TempoType) ? TEMPO_RAMP_SLOW : TEMPO_RAMP_FAST
			rampTempo = { start: enrolled, end: enrolled + span, from: baseQpm, to: baseQpm * factor, baseQpm }
		}
		let qpm = baseQpm
		if (rampTempo) {
			const progress = clamp((enrolled - rampTempo.start) / (rampTempo.end - rampTempo.start), 0, 1)
			qpm = rampTempo.from + (rampTempo.to - rampTempo.from) * progress
		}

		// ---- real time of this step ------------------------------------------------------------
		if (prev) {
			const interval = Math.max(0, enrolled - prev.enrolled) * wholeSeconds(prev.qpm)
			time += interval * (prev.fermata ? 1 + FERMATA_STRETCH : 1)
		}

		// ---- dynamics: apply the markings of this measure up to this position ------------------
		const measureDynamics = dynamicsByMeasure[measureIndex]
		if (measureDynamics) {
			for (const [staff, list] of measureDynamics) {
				let pointer = visitPointers.get(staff) ?? 0
				while (pointer < list.length && list[pointer].relative <= relative + 1e-9) {
					applyDynamic(stateOf(staffState, staff), list[pointer], enrolled + (list[pointer].relative - relative))
					pointer++
				}
				visitPointers.set(staff, pointer)
			}
		}

		const step = { time, enrolled, measureIndex, qpm, baseQpm, fermata: false }
		steps.push(step)

		// ---- notes -----------------------------------------------------------------------------
		const entries = it.CurrentVoiceEntries ?? []
		const graceByVoice = new Map()
		for (const entry of entries) {
			const voice = entry.ParentVoice
			const instrument = voice?.Parent
			if (!instrument || !partIndex.has(instrument)) continue
			if (instrument.Audible === false || voice.Audible === false) continue
			const staff = entry.ParentSourceStaffEntry?.ParentStaff
			if (staff?.isTab || staff?.audible === false) continue // a TAB staff repeats the notes of its standard staff

			const articulations = new Set((entry.Articulations ?? []).map(a => a.articulationEnum))
			if (articulations.has(ART.fermata) || articulations.has(ART.invertedfermata)) step.fermata = true

			if (entry.IsGrace) {
				const key = voice
				if (!graceByVoice.has(key)) graceByVoice.set(key, [])
				graceByVoice.get(key).push(entry)
				continue
			}

			const part = parts[partIndex.get(instrument)]
			const voiceIndex = voiceIndexOf(instrument, voice)
			const staffIndex = staff?.idInMusicSheet ?? 0
			const state = stateOf(staffState, staffIndex)
			const arpeggio = !!entry.Arpeggio
			const playable = []
			for (const n of entry.Notes) {
				if (n.isRest() || n.IsCueNote) continue
				const tie = n.NoteTie
				if (tie && tie.StartNote !== n) {
					// continuation of a tie: extend the held note, in played (unrolled) time, so a tie
					// through repeated measures holds for every pass
					const held = openTies.get(tie)
					if (held && Math.abs(held.startWhole + held.lengthWhole - enrolled) < 1e-6) {
						held.lengthWhole = enrolled + real(n.Length) - held.startWhole
						continue
					}
					// no held note to continue (e.g. a tie into a second ending): play it
				}
				playable.push(n)
			}
			if (arpeggio) playable.sort((a, b) => a.halfTone - b.halfTone)

			playable.forEach((note, chordIndex) => {
				const midi = noteToMidi(note, instrument, part)
				if (midi === null) return
				const tie = note.NoteTie
				const lengthWhole = real(note.Length)
				if (!(lengthWhole > 0)) return

				let velocity = velocityAt(state, enrolled)
				velocity = applyAccents(velocity, articulations)
				if (state.once && Math.abs(state.once.at - enrolled) < 1e-9) velocity = state.once.velocity

				const lengthFactor = tie ? 1 : articulationLength(articulations, isSlurredToNext(note))
				const tremolo = note.TremoloInfo
				const hits = tremoloHits(tremolo, lengthWhole)

				for (let h = 0; h < hits.count; h++) {
					const entryNote = {
						startWhole: enrolled + h * hits.spacing,
						lengthWhole: hits.count > 1 ? hits.spacing : lengthWhole,
						lengthFactor: hits.count > 1 ? 1 : lengthFactor,
						legato: !tie && lengthFactor >= 1 && isSlurredToNext(note),
						delay: arpeggio ? chordIndex * ARPEGGIO_SPREAD : 0,
						part: part.index,
						voice: voiceIndex,
						midi,
						velocity: clamp(Math.round(h > 0 ? velocity * 0.85 : velocity), 1, 127),
					}
					pending.push(entryNote)
					if (tie && hits.count === 1) openTies.set(tie, entryNote)
				}
				part.notes.add(midi)
				part.voicesUsed.add(voiceIndex)
			})
		}

		// grace notes: short notes just before the beat of their main note (acciaccatura)
		for (const graces of graceByVoice.values()) {
			graces.forEach((entry, i) => {
				const instrument = entry.ParentVoice.Parent
				const part = parts[partIndex.get(instrument)]
				const state = stateOf(staffState, entry.ParentSourceStaffEntry?.ParentStaff?.idInMusicSheet ?? 0)
				for (const note of entry.Notes) {
					if (note.isRest()) continue
					const midi = noteToMidi(note, instrument, part)
					if (midi === null) continue
					part.notes.add(midi)
					const voiceIndex = voiceIndexOf(instrument, entry.ParentVoice)
					part.voicesUsed.add(voiceIndex)
					pending.push({
						grace: true,
						graceIndex: graces.length - i,
						startWhole: enrolled,
						part: part.index,
						voice: voiceIndex,
						midi,
						velocity: clamp(Math.round(velocityAt(state, enrolled) * 0.9), 1, 127),
					})
				}
			})
		}

		prev = step
		it.moveToNext()
	}

	// ---- convert note positions to seconds -----------------------------------------------------
	const lastStep = steps[steps.length - 1]
	const secondsAt = (whole) => {
		// binary search the last step at or before `whole`
		let lo = 0
		let hi = steps.length - 1
		while (lo < hi) {
			const mid = (lo + hi + 1) >> 1
			if (steps[mid].enrolled <= whole + 1e-12) lo = mid
			else hi = mid - 1
		}
		const s = steps[lo]
		const next = steps[lo + 1]
		const stretch = s.fermata ? 1 + FERMATA_STRETCH : 1
		if (next && whole > next.enrolled) {
			// beyond the next step: continue from there (only happens with rounding)
			return next.time + (whole - next.enrolled) * wholeSeconds(next.qpm)
		}
		return s.time + (whole - s.enrolled) * wholeSeconds(s.qpm) * stretch
	}

	const beats = collectBeats(visits, secondsAt)

	const events = []
	for (const n of pending) {
		const start = secondsAt(n.startWhole)
		if (n.grace) {
			const beat = wholeSeconds(stepAt(steps, n.startWhole).qpm) / 4
			const graceLength = Math.min(0.07, beat / 4)
			events.push({ time: Math.max(0, start - n.graceIndex * graceLength), duration: graceLength, part: n.part, voice: n.voice, midi: n.midi, velocity: n.velocity })
			continue
		}
		const end = secondsAt(n.startWhole + n.lengthWhole)
		let duration = (end - start) * n.lengthFactor
		if (n.legato) duration += LEGATO_OVERLAP
		events.push({
			time: start + n.delay,
			duration: Math.max(MIN_NOTE_SECONDS, duration - n.delay),
			part: n.part,
			voice: n.voice,
			midi: n.midi,
			velocity: n.velocity,
		})
	}
	events.sort((a, b) => a.time - b.time || a.part - b.part || a.midi - b.midi)

	const lastEnd = events.reduce((max, e) => Math.max(max, e.time + e.duration), 0)
	const duration = Math.max(lastEnd, lastStep ? lastStep.time : 0)
	const initialQpm = steps[0]?.qpm ?? DEFAULT_QPM

	// voices of each part that have notes, in the order of the instrument's voices
	for (const part of parts) {
		part.voices = [...part.voicesUsed].sort((a, b) => a - b).map(index => ({ index }))
		delete part.voicesUsed
	}

	// drop helper fields not needed at playback
	const cleanSteps = steps.map(s => ({ time: s.time, enrolled: s.enrolled, measureIndex: s.measureIndex, qpm: s.qpm }))

	return { steps: cleanSteps, events, parts, initialQpm, duration, beats }
}

/* ------------------------------------------------------------------------------------------ */

/**
 * Metronome beats in playing order: { time (score seconds), accent (first beat of the measure),
 * count (beats in the measure) }. Compound meters (6/8, 9/8, 12/8) beat dotted quarters; a
 * shorter first measure is a pickup, whose beats are counted from the end of the measure.
 */
function collectBeats(visits, secondsAt) {
	const beats = []
	visits.forEach((visit, i) => {
		const signature = visit.measure?.ActiveTimeSignature
		const numerator = signature?.Numerator > 0 ? signature.Numerator : 4
		const denominator = signature?.Denominator > 0 ? signature.Denominator : 4
		const compound = denominator >= 8 && numerator > 3 && numerator % 3 === 0
		const beat = compound ? 3 / denominator : 1 / denominator
		const count = compound ? numerator / 3 : numerator
		const nominal = beat * count
		const next = visits[i + 1]
		const written = real(visit.measure?.Duration) || nominal
		const length = next ? Math.min(next.startWhole - visit.startWhole, written) : written
		if (!(length > 1e-9)) return
		// a short first measure (pickup): its beats are the last ones of a full measure
		const offset = i === 0 && length < nominal - 1e-9 ? nominal - length : 0
		for (let k = 0; k < count; k++) {
			const at = k * beat - offset
			if (at < -1e-9 || at >= length - 1e-9) continue
			beats.push({ time: secondsAt(visit.startWhole + at), accent: k === 0, count })
		}
	})
	return beats
}

function stepAt(steps, whole) {
	let found = steps[0]
	for (const s of steps) {
		if (s.enrolled > whole + 1e-12) break
		found = s
	}
	return found
}

function describePart(instrument, index) {
	const sub = instrument.SubInstruments?.[0]
	const name = (instrument.Name || instrument.NameLabel?.text || `Part ${index + 1}`).replace(/\s+/g, ' ').trim()
	let program = instrument.MidiInstrumentId ?? sub?.midiInstrumentID ?? 0
	const isPercussion = program === PERCUSSION_PROGRAM || program > 127
		|| ((instrument.SubInstruments ?? []).length > 1 && instrument.SubInstruments.some(s => s.fixedKey > 0))
	if (!isPercussion) {
		// many exporters write <midi-program>1</midi-program> (piano) for every part, or a program of
		// another instrument family: a part name that names the instrument unambiguously wins
		const byName = programFromName(name)
		if (byName && (program === 0 || (byName.strict && Math.floor(byName.program / 8) !== Math.floor(program / 8)))) {
			program = byName.program
		}
	}
	// OSMD divides MusicXML <volume> (a percentage, 0..100) by 127
	const rawVolume = Number.isFinite(instrument.Volume) ? instrument.Volume * 127 / 100 : 1
	// OSMD keeps MusicXML <pan> (-90..90 degrees) divided by 64
	const rawPan = Number.isFinite(sub?.pan) ? sub.pan * 64 / 90 : 0
	return {
		index,
		name,
		program: isPercussion ? PERCUSSION_PROGRAM : clamp(program, 0, 127),
		isPercussion,
		volume: clamp(rawVolume, 0, 1),
		pan: clamp(rawPan, -1, 1),
		notes: new Set(),
		voicesUsed: new Set(), // indexes in instrument.Voices of the voices that have notes
	}
}

/** Position of a voice in its instrument's voice list (0 when unknown) */
function voiceIndexOf(instrument, voice) {
	const index = instrument?.Voices?.indexOf(voice) ?? -1
	return index >= 0 ? index : 0
}

/**
 * Keep the balance written in the score, but make the loudest part full scale, so that scores
 * exported with low <volume> values are not quieter than others. A pan that is the same for every
 * part (an exporter default) is not a stereo placement: center it.
 */
function normalizeMix(parts) {
	const loudest = Math.max(0, ...parts.map(p => p.volume))
	if (loudest > 0) for (const p of parts) p.volume = p.volume / loudest
	if (parts.length > 1 && parts.every(p => p.pan === parts[0].pan)) for (const p of parts) p.pan = 0
}

/**
 * General MIDI program from a part name (Italian, English, German, French, Spanish).
 * `strict` names identify one instrument; the others ("bassi", "voce", ...) are only a fallback.
 */
const NAME_PROGRAMS = [
	[/piano|pianoforte|klavier/i, 0, false],
	[/ottavino|piccolo|picc\./i, 72, true],
	[/fl(a|ö)?ut|flauto|flûte|flute/i, 73, true],
	[/oboe|hautbois/i, 68, true],
	[/corno inglese|english horn|cor anglais|englischhorn/i, 69, true],
	[/fagott|bassoon|basson|fagot/i, 70, true],
	[/clarinett|clarinet|clarinette|klarinette|clarinete|\bcl\.?\b/i, 71, true],
	[/(sax|saxophon|sassofono|saxofón).*(sopran)|sopran.*sax/i, 64, true],
	[/(sax|saxophon|sassofono|saxofón).*(alt|contralt)|(alt|contralt).*sax/i, 65, true],
	[/(sax|saxophon|sassofono|saxofón).*(teno)|teno.*sax/i, 66, true],
	[/(sax|saxophon|sassofono|saxofón).*(bari)|bari.*sax/i, 67, true],
	[/sax/i, 65, false],
	[/flicorno|flugel|flügel|bugle/i, 56, true],
	[/cornet|cornetta|tromba|trumpet|trompet/i, 56, true],
	[/euphonium|eufonio|bombardino|tenor ?horn/i, 58, true],
	[/baritono|baritone/i, 58, false],
	[/corno|horn|cor\b|trompa/i, 60, true],
	[/trombon|posaune|trombone/i, 57, true],
	[/tuba|sousaphon|helicon|bombardone/i, 58, true],
	[/bassi|basso tuba/i, 58, false],
	[/ottoni|brass|blech/i, 61, false],
	[/timpan|pauken|timbal/i, 47, true],
	[/glockenspiel|campanelli/i, 9, true],
	[/xilofono|xylophon/i, 13, true],
	[/marimba/i, 12, true],
	[/vibrafono|vibraphon/i, 11, true],
	[/fisarmonica|accordion|akkordeon|accordéon|acordeón/i, 21, true],
	[/armonica|harmonica|mundharmonika/i, 22, true],
	[/violoncell|cello/i, 42, true],
	[/contrabbasso|double bass|kontrabass|contrebasse|contrabajo/i, 43, true],
	[/viola|bratsche/i, 41, false],
	[/violin|violino|geige|violon/i, 40, true],
	[/chitarra|guitar|gitarre|guitare|guitarra/i, 24, false],
	[/basso elettrico|electric bass|e-bass|bass guitar/i, 33, true],
	[/voce|voice|soprano|alto|tenore|tenor|basso|bass|stimme|chœur|coro|choir/i, 52, false],
]

function programFromName(name) {
	for (const [pattern, program, strict] of NAME_PROGRAMS) {
		if (pattern.test(name)) return { program, strict }
	}
	return null
}

/**
 * Sounding MIDI pitch of a note.
 * OSMD's halfTone is the written pitch with middle C (C4) = 48; PlaybackTranspose holds the
 * chromatic <transpose> of the part (e.g. -2 for a B-flat trumpet, -9 for an E-flat alto sax).
 * Unpitched percussion uses the GM key of the note's <instrument> (<midi-unpitched> is 1-based).
 */
function noteToMidi(note, instrument, part) {
	if (part.isPercussion) {
		const subs = instrument.SubInstruments ?? []
		const sub = subs.find(s => s.idString === note.PlaybackInstrumentId) ?? (subs.length === 1 ? subs[0] : undefined)
		if (sub && sub.fixedKey > 0) return clamp(sub.fixedKey - 1, 27, 87)
		return drumKeyFromStaffPosition(note.halfTone)
	}
	if (!Number.isFinite(note.halfTone)) return null
	const transpose = Number.isFinite(instrument.PlaybackTranspose) ? instrument.PlaybackTranspose : 0
	return clamp(note.halfTone + 12 + transpose, 0, 127)
}

/** Fallback for percussion without <midi-unpitched>: the common 5-line drum staff layout */
function drumKeyFromStaffPosition(halfTone) {
	const midi = halfTone + 12
	if (midi <= 53) return 35 // F4 and below: bass drum
	if (midi <= 57) return 41 // A4: floor tom
	if (midi <= 60) return 38 // C5: snare
	if (midi <= 64) return 45 // E5: tom
	if (midi <= 67) return 42 // G5: hi-hat
	return 49 // A5 and above: crash cymbal
}

function isSlurredToNext(note) {
	return (note.NoteSlurs ?? []).some(slur => slur.EndNote !== note)
}

function articulationLength(articulations, slurred) {
	if (articulations.has(ART.staccatissimo)) return 0.3
	if (articulations.has(ART.spiccato)) return 0.4
	if (articulations.has(ART.staccato)) return 0.5
	if (articulations.has(ART.marcatoup) || articulations.has(ART.marcatodown) || articulations.has(ART.strongaccent) || articulations.has(ART.invertedstrongaccent)) return 0.75
	if (articulations.has(ART.detachedlegato)) return 0.8
	if (articulations.has(ART.breathmark) || articulations.has(ART.caesura)) return 0.8
	if (articulations.has(ART.tenuto) || slurred) return 1
	return NORMAL_LENGTH
}

function applyAccents(velocity, articulations) {
	let v = velocity
	if (articulations.has(ART.strongaccent) || articulations.has(ART.invertedstrongaccent) || articulations.has(ART.marcatoup) || articulations.has(ART.marcatodown)) v += 30
	else if (articulations.has(ART.accent)) v += 20
	else if (articulations.has(ART.stress)) v += 12
	else if (articulations.has(ART.softaccent)) v += 8
	if (articulations.has(ART.unstress)) v -= 12
	return clamp(v, 1, 127)
}

/** Single-note tremolo: repeated strokes (1 = eighths, 2 = sixteenths, 3+ or unmeasured = roll) */
function tremoloHits(tremolo, lengthWhole) {
	if (!tremolo || tremolo.tremoloBetweenNotes || !(tremolo.tremoloStrokes > 0 || tremolo.tremoloUnmeasured)) {
		return { count: 1, spacing: lengthWhole }
	}
	const strokes = tremolo.tremoloUnmeasured ? 4 : tremolo.tremoloStrokes
	const spacing = 1 / (4 * 2 ** strokes) // 1 stroke: 1/8, 2: 1/16, 3: 1/32, 4: 1/64
	const count = Math.max(1, Math.min(256, Math.round(lengthWhole / spacing)))
	return { count, spacing: lengthWhole / count }
}

/* ---------------------------------------- dynamics ---------------------------------------- */

function stateOf(map, staff) {
	if (!map.has(staff)) map.set(staff, { level: DEFAULT_VELOCITY, wedge: null, once: null })
	return map.get(staff)
}

function dynamicVelocity(dynamic) {
	const e = dynamic.DynEnum
	if (e >= 0 && e < DYNAMIC_VELOCITY.length) return DYNAMIC_VELOCITY[e]
	if (dynamic.SoundDynamic > 0) return clamp(Math.round(dynamic.SoundDynamic * 0.9), 1, 127) // percent of forte (90)
	return null
}

/**
 * Read the dynamics of every measure once: measureIndex -> Map(staffIndex -> sorted events)
 */
function collectDynamics(sheet) {
	const byMeasure = []
	sheet.SourceMeasures.forEach((measure, measureIndex) => {
		const perStaff = new Map()
		;(measure.StaffLinkedExpressions ?? []).forEach((expressions, staffIndex) => {
			for (const multi of expressions ?? []) {
				const relative = real(multi.Timestamp)
				const dynamic = multi.InstantaneousDynamic
				if (dynamic) {
					const list = perStaff.get(staffIndex) ?? []
					list.push({ relative, kind: 'instant', dynEnum: dynamic.DynEnum, velocity: dynamicVelocity(dynamic) })
					perStaff.set(staffIndex, list)
				}
				const wedge = multi.StartingContinuousDynamic
				if (wedge) {
					const startAbs = real(multi.AbsoluteTimestamp)
					const endAbs = real(wedge.EndMultiExpression?.AbsoluteTimestamp)
					const list = perStaff.get(staffIndex) ?? []
					list.push({
						relative,
						kind: wedge.DynamicType === 0 ? 'crescendo' : 'diminuendo',
						length: endAbs > startAbs ? endAbs - startAbs : real(measure.Duration) || 1,
						target: findNextDynamic(sheet, staffIndex, endAbs > startAbs ? endAbs : startAbs),
					})
					perStaff.set(staffIndex, list)
				}
			}
		})
		for (const list of perStaff.values()) list.sort((a, b) => a.relative - b.relative)
		if (perStaff.size) byMeasure[measureIndex] = perStaff
	})
	return byMeasure
}

/** Velocity of the first dynamic marking at or after an absolute (source) position, within two measures */
function findNextDynamic(sheet, staffIndex, absolute) {
	for (const measure of sheet.SourceMeasures) {
		const measureStart = real(measure.AbsoluteTimestamp)
		if (measureStart + real(measure.Duration) < absolute - 1e-9) continue
		if (measureStart > absolute + 2 * (real(measure.Duration) || 1)) break
		for (const multi of measure.StaffLinkedExpressions?.[staffIndex] ?? []) {
			if (multi.InstantaneousDynamic && real(multi.AbsoluteTimestamp) >= absolute - 1e-9) {
				const v = dynamicVelocity(multi.InstantaneousDynamic)
				if (v) return v
			}
		}
	}
	return null
}

function applyDynamic(state, event, at) {
	if (event.kind === 'instant') {
		const e = event.dynEnum
		if (e === DYN.sf || e === DYN.sfz || e === DYN.sffz || e === DYN.fz || e === DYN.rf || e === DYN.rfz || e === DYN.sff) {
			state.once = { at, velocity: clamp(Math.max(state.level + 28, 108), 1, 127) } // forzando: this note only
			return
		}
		if (e === DYN.fp || e === DYN.sfp || e === DYN.sfpp || e === DYN.sfzp) {
			state.once = { at, velocity: e === DYN.fp ? 100 : 112 }
			state.level = e === DYN.sfpp ? DYNAMIC_VELOCITY[4] : DYNAMIC_VELOCITY[5]
			state.wedge = null
			return
		}
		if (e === DYN.pf) { state.level = 90; state.wedge = null; return }
		if (e === DYN.n) { state.level = 4; state.wedge = null; return }
		if (event.velocity) { state.level = event.velocity; state.wedge = null }
		return
	}
	const from = currentLevel(state, at)
	const fallback = event.kind === 'crescendo' ? from + 20 : from - 20
	let to = event.target ?? fallback
	if (event.kind === 'crescendo' && to <= from) to = fallback
	if (event.kind === 'diminuendo' && to >= from) to = fallback
	state.level = from
	state.wedge = { start: at, end: at + event.length, from, to: clamp(to, 4, 127) }
}

function currentLevel(state, at) {
	const w = state.wedge
	if (!w) return state.level
	if (at >= w.end) {
		state.level = w.to
		state.wedge = null
		return state.level
	}
	const progress = clamp((at - w.start) / (w.end - w.start), 0, 1)
	return w.from + (w.to - w.from) * progress
}

function velocityAt(state, at) {
	return clamp(Math.round(currentLevel(state, at)), 1, 127)
}
