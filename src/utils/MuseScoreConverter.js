/**
 * MuseScore to MusicXML converter using webmscore (WebAssembly)
 * Converts .mscz and .mscx files to MusicXML for OSMD playback
 *
 * License: GPL (webmscore) - Compatible with AGPL-3.0
 */

import JSZip from 'jszip'
import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'

let WebMscore = null
let isLoading = false
let loadPromise = null

/**
 * Lazy-load webmscore module (only when needed)
 * The module is ~8-10 MB, so we defer loading until a MuseScore file is encountered
 *
 * @returns {Promise<Object>} The loaded webmscore module
 */
async function loadWebMscore() {
	if (WebMscore) {
		return WebMscore
	}

	if (isLoading) {
		return loadPromise
	}

	isLoading = true
	console.log('[MuseScoreConverter] Loading webmscore module (this may take a few seconds)...')

	loadPromise = (async () => {
		try {
			const module = await import('webmscore')
			WebMscore = module.default
			await WebMscore.ready
			console.log('[MuseScoreConverter] webmscore loaded successfully')
			return WebMscore
		} catch (error) {
			console.error('[MuseScoreConverter] Failed to load webmscore:', error)
			isLoading = false
			loadPromise = null
			throw error
		}
	})()

	return loadPromise
}

/**
 * Check if filename is a MuseScore file
 *
 * @param {string} filename - The filename to check
 * @returns {boolean} True if the file is a MuseScore file (.mscz or .mscx)
 */
export function isMuseScoreFile(filename) {
	if (!filename) return false
	return /\.(mscz|mscx)$/i.test(filename)
}

/** Guitar Pro (.gp, .gp3, .gp4, .gp5, .gtp) and Power Tab (.ptb): webmscore reads them too (.gpx is left out: usually a GPS track) */
export function isGuitarProFile(filename) {
	return /\.(gp|gp3|gp4|gp5|gtp|ptb)$/i.test(filename || '')
}

/** Files converted to MusicXML before display */
export function needsConversion(filename) {
	return isMuseScoreFile(filename) || isGuitarProFile(filename)
}

/** Name of the file format, for the playback bar */
export function formatName(filename) {
	const name = (filename || '').toLowerCase()
	if (/\.msc[zx]$/.test(name)) return 'MuseScore'
	if (/\.ptb$/.test(name)) return 'Power Tab'
	if (isGuitarProFile(name)) return 'Guitar Pro'
	return null
}

/**
 * Convert MuseScore file to MusicXML string
 *
 * @param {ArrayBuffer|Uint8Array} fileData - Raw file bytes
 * @param {string} filename - Original filename (to detect format)
 * @returns {Promise<string>} MusicXML content as string
 * @throws {Error} If conversion fails
 */
export async function convertToMusicXML(fileData, filename) {
	console.log(`[MuseScoreConverter] Starting conversion of ${filename}`)

	// Load webmscore module (lazy loading)
	const mscore = await loadWebMscore()

	// Determine format from extension (webmscore's input format names are the extensions)
	const extension = (filename.toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1]
	const format = isGuitarProFile(filename) ? extension : (extension === 'mscz' ? 'mscz' : 'mscx')
	console.log(`[MuseScoreConverter] Detected format: ${format}`)

	// Ensure we have Uint8Array
	const data = fileData instanceof Uint8Array
		? fileData
		: new Uint8Array(fileData)

	console.log(`[MuseScoreConverter] File size: ${data.length} bytes`)

	try {
		// Load score
		console.log('[MuseScoreConverter] Loading score into webmscore...')
		const score = await mscore.load(format, data)

		// Get metadata for logging
		const metadata = await score.metadata()
		console.log('[MuseScoreConverter] Score metadata:', metadata)

		// Export to uncompressed MusicXML
		console.log('[MuseScoreConverter] Exporting to MusicXML...')
		const musicxml = await score.saveXml()

		// Clean up WASM memory
		score.destroy()

		console.log(`[MuseScoreConverter] Conversion complete: ${musicxml.length} bytes of MusicXML`)

		return stripMuseScoreTextMarkup(musicxml)

	} catch (error) {
		console.error('[MuseScoreConverter] Conversion failed:', error)
		throw new Error(`Failed to convert MuseScore file: ${error.message}`)
	}
}

/**
 * MuseScore keeps its own rich-text formatting in texts such as volta labels, and the export
 * leaves it in the MusicXML as escaped (sometimes doubly escaped) tags, e.g. `&lt;font size="11"/&gt;1.`: remove those tags
 * so that only the text is drawn.
 *
 * @param {string} xml exported MusicXML
 * @return {string}
 */
export function stripMuseScoreTextMarkup(xml) {
	return xml
		// <sym>accidentalFlat</sym> (as in "Trumpet in B<sym>accidentalFlat</sym>") -> the character itself
		// (old MuseScore 1 files keep a space before the symbol: "Voce Si ♭" becomes "Voce Si♭")
		.replace(/ ?&(?:amp;)?lt;sym(?:\s[^&]*?)?&(?:amp;)?gt;(\w+)&(?:amp;)?lt;\/sym&(?:amp;)?gt;/g, (match, name) => {
			const symbol = MUSESCORE_SYMBOLS[name]
			if (symbol === undefined) return match.startsWith(' ') ? ' ' : ''
			return /^accidental|^(flat|sharp|natural)$/.test(name) ? symbol : (match.startsWith(' ') ? ' ' : '') + symbol
		})
		.replace(/&(?:amp;)?lt;\/?(font|b|i|u|s|sub|sup|sym)(\s(?:[^&]|&(?:amp;)?(?:quot|apos|amp);)*?)?\/?&(?:amp;)?gt;/g, '')
		// the export may also write the symbol's name as plain text ("Voce Si accidentalFlat"):
		// in text content only, never in attributes such as smufl="accidentalFlat"
		.replace(/>([^<]*accidental(?:Flat|Sharp|Natural|DoubleFlat|DoubleSharp)[^<]*)</g, (match, text) =>
			'>' + text.replace(/ ?(accidental(?:DoubleFlat|DoubleSharp|Flat|Sharp|Natural))\b/g, (m, name) => MUSESCORE_SYMBOLS[name]) + '<')
}

/** SMuFL symbol names MuseScore writes in text, as Unicode characters (others are dropped) */
const MUSESCORE_SYMBOLS = {
	accidentalFlat: '♭',
	accidentalSharp: '♯',
	accidentalNatural: '♮',
	accidentalDoubleFlat: '𝄫',
	accidentalDoubleSharp: '𝄪',
	flat: '♭',
	sharp: '♯',
	natural: '♮',
}

/**
 * Get MuseScore file information without full conversion
 * Useful for displaying file metadata before playback
 *
 * @param {ArrayBuffer|Uint8Array} fileData - Raw file bytes
 * @param {string} filename - Original filename
 * @returns {Promise<Object>} Metadata object
 */
export async function getMuseScoreMetadata(fileData, filename) {
	console.log(`[MuseScoreConverter] Getting metadata for ${filename}`)

	const mscore = await loadWebMscore()
	const format = filename.toLowerCase().endsWith('.mscz') ? 'mscz' : 'mscx'
	const data = fileData instanceof Uint8Array ? fileData : new Uint8Array(fileData)

	try {
		const score = await mscore.load(format, data)
		const metadata = await score.metadata()
		score.destroy()

		return metadata
	} catch (error) {
		console.error('[MuseScoreConverter] Failed to get metadata:', error)
		throw new Error(`Failed to read MuseScore metadata: ${error.message}`)
	}
}

/**
 * Major MuseScore version that saved the file (from <museScore version="4.20">), or 0 if unknown.
 * The browser converter (webmscore) is based on MuseScore 3: files from MuseScore 4 need the server.
 *
 * @param {Uint8Array} data raw file bytes
 * @param {string} filename to tell .mscz (zip) from .mscx (text)
 * @returns {Promise<number>}
 */
export async function getMuseScoreMajorVersion(data, filename) {
	try {
		let head
		if (filename.toLowerCase().endsWith('.mscz')) {
			const zip = await JSZip.loadAsync(data)
			const entry = Object.values(zip.files).find(f => !f.dir && /\.mscx$/i.test(f.name) && !f.name.includes('/'))
				?? Object.values(zip.files).find(f => !f.dir && /\.mscx$/i.test(f.name))
			if (!entry) return 0
			head = (await entry.async('string')).slice(0, 400)
		} else {
			head = new TextDecoder().decode(data.slice(0, 400))
		}
		const match = head.match(/<museScore\s+version="(\d+)/)
		return match ? parseInt(match[1], 10) : 0
	} catch (error) {
		return 0
	}
}

/** Error raised when the server has no MuseScore to convert a MuseScore 4 file */
export class ConverterUnavailableError extends Error {}

/** Changes when the browser conversion gives a different result: older cached results are not used */
export const CONVERSION_VERSION = 'w121.s1'

/**
 * MusicXML converted earlier in this user's browser and kept on the server, or null.
 *
 * @param {number} fileId Nextcloud file id
 */
export async function getCachedConversion(fileId) {
	try {
		const response = await axios.get(generateUrl('/apps/scores/api/convert/{fileId}/cache', { fileId }), { params: { v: CONVERSION_VERSION } })
		return typeof response.data?.content === 'string' ? response.data.content : null
	} catch (error) {
		return null // not cached (404) or not reachable: convert in the browser
	}
}

/** Keep a browser conversion on the server for the next opening (failures don't matter) */
export function putCachedConversion(fileId, xml) {
	if (!fileId || typeof xml !== 'string') return
	axios.put(generateUrl('/apps/scores/api/convert/{fileId}/cache', { fileId }), { v: CONVERSION_VERSION, content: xml })
		.catch(() => {})
}

/**
 * Convert a MuseScore file on the server (MuseScore 4 files). Needs a MuseScore program configured
 * by the administrator: otherwise throws ConverterUnavailableError.
 *
 * @param {number} fileId Nextcloud file id
 * @returns {Promise<string>} MusicXML
 */
export async function convertOnServer(fileId) {
	try {
		const response = await axios.get(generateUrl('/apps/scores/api/convert/{fileId}', { fileId }))
		return stripMuseScoreTextMarkup(response.data.content)
	} catch (error) {
		if (error?.response?.status === 501) {
			throw new ConverterUnavailableError('converter_unavailable')
		}
		throw new Error(`Server conversion failed: ${error?.response?.data?.error ?? error.message}`)
	}
}
