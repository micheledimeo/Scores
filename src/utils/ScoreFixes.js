/**
 * SPDX-FileCopyrightText: 2026 Michele <michele@ottoniascoppio.org>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Fixes applied to MusicXML text before OpenSheetMusicDisplay reads it.
 */

// Valve combinations of brass instruments (0 = open, 1, 2, 3, 12, 13, 23, 123)
const VALVES = /^(0|1|2|3|12|13|23|123)$/
// a part with fewer such texts probably uses them for something else (e.g. a "2" as a cue)
const MIN_VALVE_TEXTS = 8

/**
 * Brass parts often carry the valve fingering as staff text ("12", "0", "1"…), sometimes
 * written two or three times per note. OSMD stacks staff texts above each other, which turns
 * them into towers of numbers over the music. Turn them into real fingerings of the note they
 * precede (once per note), which OSMD draws in one small row above the staff.
 *
 * @param {string} xml MusicXML (partwise)
 * @return {string}
 */
export function valveTextsToFingerings(xml) {
	return xml.replace(/<part\b[^>]*>[\s\S]*?<\/part>/g, part => {
		const directionPattern = /<direction\b[^>]*>\s*<direction-type>\s*<words\b[^>]*>\s*([0-9]{1,3})\s*<\/words>\s*<\/direction-type>[\s\S]*?<\/direction>\s*/g
		const valveTexts = [...part.matchAll(directionPattern)].filter(match => VALVES.test(match[1]))
		if (valveTexts.length < MIN_VALVE_TEXTS) return part

		return part.replace(/<measure\b[^>]*>[\s\S]*?<\/measure>/g, measure => {
			let pending = []
			return measure.replace(/<direction\b[\s\S]*?<\/direction>\s*|<note\b[\s\S]*?<\/note>/g, element => {
				if (element.startsWith('<direction')) {
					const match = element.match(/^<direction\b[^>]*>\s*<direction-type>\s*<words\b[^>]*>\s*([0-9]{1,3})\s*<\/words>\s*<\/direction-type>/)
					// only a direction that is nothing but a valve number
					if (match && VALVES.test(match[1]) && (element.match(/<direction-type>/g) || []).length === 1) {
						if (!pending.includes(match[1])) pending.push(match[1])
						return ''
					}
					return element
				}
				// a note: the first sounding note after the texts gets them
				if (!pending.length || /<rest\b/.test(element) || /<chord\s*\/>/.test(element) || /<grace\b/.test(element)) return element
				const fingering = pending.map(value => `<fingering>${value}</fingering>`).join('')
				pending = []
				if (/<technical>/.test(element)) return element.replace('<technical>', `<technical>${fingering}`)
				if (/<notations>/.test(element)) return element.replace('<notations>', `<notations><technical>${fingering}</technical>`)
				return element.replace(/<\/note>$/, `<notations><technical>${fingering}</technical></notations></note>`)
			})
		})
	})
}
