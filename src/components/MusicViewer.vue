<template>
	<div class="music-viewer">
		<!-- Compact playback controls bar -->
		<div class="playback-controls">
			<div class="control-group">
				<!-- Play button -->
				<NcButton
					v-if="!isPlaying"
					type="primary"
					:disabled="!isLoaded || isInitializing"
					@click="play"
					:aria-label="'Play'"
					:title="'Play (Space)'">
					<template #icon>
						<Play :size="20" />
					</template>
				</NcButton>

				<!-- Pause button -->
				<NcButton
					v-if="isPlaying"
					:disabled="!isLoaded || isInitializing"
					@click="pause"
					:aria-label="'Pause'"
					:title="'Pause (Space)'">
					<template #icon>
						<Pause :size="20" />
					</template>
				</NcButton>

				<!-- Stop button -->
				<NcButton
					:disabled="!isLoaded || isInitializing || (!isPlaying && currentTime === 0)"
					@click="stop"
					:aria-label="'Stop'"
					:title="'Stop'">
					<template #icon>
						<Stop :size="20" />
					</template>
				</NcButton>

				<!-- Loop button -->
				<NcButton
					:disabled="!isLoaded || isInitializing"
					@click="toggleLoop"
					:class="{ 'loop-active': loopEnabled }"
					:aria-label="loopEnabled ? 'Loop enabled' : 'Loop disabled'"
					:title="(loopEnabled ? 'Loop enabled (L)' : 'Loop disabled (L)')">
					<template #icon>
						<Repeat :size="20" />
					</template>
				</NcButton>

				<!-- Mixer toggle button -->
				<NcButton
					:disabled="!isLoaded || isInitializing || mixerChannels.length === 0"
					@click="toggleMixer"
					:class="{ 'mixer-active': showMixer }"
					:aria-label="showMixer ? 'Hide mixer' : 'Show mixer'"
					:title="(showMixer ? 'Hide mixer (M)' : 'Show mixer (M)')">
					<template #icon>
						<Tune :size="20" />
					</template>
				</NcButton>
			</div>

		<!-- Progress bar -->
		<div class="progress-section">
			<div class="progress-bar">
				<div class="progress-fill" :style="{ width: progressPercent + '%' }"></div>
			</div>
			<div class="time-display">
				<span>{{ formatTime(currentTime) }}</span>
				<span class="separator">/</span>
				<span>{{ formatTime(totalDuration) }}</span>
				<span class="measure-separator">•</span>
				<span class="measure-display">{{ currentMeasure + 1 }}/{{ totalMeasures }}</span>
			</div>
		</div>

		<!-- Tempo and Volume controls grouped -->
		<div class="tempo-volume-group">
			<!-- Tempo control -->
			<div class="tempo-control">
				<span class="unit-label">BPM</span>
				<input
					id="tempo-input"
					v-model.number="tempo"
					type="number"
					:min="TEMPO_MIN"
					:max="TEMPO_MAX"
					step="1"
					class="tempo-input"
					:disabled="!isLoaded || isInitializing"
					@change="updateTempo"
					@keyup.enter="updateTempo">
				<input
					id="tempo-slider"
					v-model.number="tempo"
					type="range"
					:min="TEMPO_MIN"
					:max="TEMPO_MAX"
					step="1"
					class="tempo-slider"
					:disabled="!isLoaded || isInitializing"
					@input="updateTempo">
			</div>

			<!-- Volume control -->
			<div class="volume-control">
				<span class="unit-label">VOL</span>
				<input
					id="volume-input"
					v-model.number="volume"
					type="number"
					min="0"
					max="100"
					step="1"
					class="volume-input"
					:disabled="!isLoaded || isInitializing"
					@change="updateVolume"
					@keyup.enter="updateVolume">
				<input
					id="volume-slider"
					v-model.number="volume"
					type="range"
					min="0"
					max="100"
					step="1"
					class="volume-slider"
					:disabled="!isLoaded || isInitializing"
					@input="updateVolume">
			</div>
		</div>

		<!-- Zoom controls -->
		<div class="zoom-controls">
			<NcButton
				:disabled="!isLoaded"
				@click="zoomIn"
				:aria-label="'Zoom in'"
				:title="'Zoom in (↑)'">
				<template #icon>
					<MagnifyPlusOutline :size="20" />
				</template>
			</NcButton>

			<span class="zoom-level">{{ Math.round(zoomLevel * 100) }}%</span>

			<NcButton
				:disabled="!isLoaded"
				@click="zoomOut"
				:aria-label="'Zoom out'"
				:title="'Zoom out (↓)'">
				<template #icon>
					<MagnifyMinusOutline :size="20" />
				</template>
			</NcButton>

			<NcButton
				:disabled="!isLoaded"
				@click="toggleFullscreen"
				:aria-label="isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'"
				:title="isFullscreen ? 'Exit fullscreen (Esc)' : 'Enter fullscreen'">
				<template #icon>
					<Fullscreen v-if="!isFullscreen" :size="20" />
					<FullscreenExit v-else :size="20" />
				</template>
			</NcButton>
		</div>

		<!-- Mixer channels -->
		<div v-if="showMixer && mixerChannels.length > 0" class="mixer-channels">
			<button
				v-for="(channel, idx) in [...mixerChannels].reverse()"
				:key="idx"
				:class="['channel-button', getChannelClass(channel.state)]"
				:disabled="!isLoaded || isInitializing"
				:title="`${channel.name || 'Unknown'} - ${channel.state.toUpperCase()}`"
				@click="toggleChannel(mixerChannels.length - 1 - idx)">
				{{ getChannelLabel(channel.state) }}
			</button>
		</div>
	</div>

		<!-- Sheet viewer -->
		<div class="sheet-viewer">
			<!-- Debug info panel for mobile (iOS audio troubleshooting) - temporarily hidden -->
			<!-- <div v-if="debugInfo.length > 0" class="debug-panel">
				<div class="debug-header">Audio Debug Info:</div>
				<div v-for="(msg, idx) in debugInfo" :key="idx" class="debug-line">{{ msg }}</div>
			</div> -->

			<div v-if="loading" class="loading-spinner">
				<NcLoadingIcon :size="64" />
				<p>Loading score...</p>
			</div>
			<div
				v-if="!loading"
				ref="osmdContainer"
				class="osmd-container" />
		</div>

		<!-- Welcome Screen with Quick Tips - shown AFTER loading -->
		<div v-if="showWelcome && !loading && isLoaded" class="welcome-screen">
			<div class="welcome-content">
				<h2>{{ welcomeTitle }}</h2>
				
				<div class="quick-tips">
					<h3>{{ quickTipsTitle }}</h3>
					
					<div class="tip-item">
						<span class="tip-icon">⌨️</span>
						<div class="tip-text">
							<strong>{{ keyboardShortcutsTitle }}</strong>
							<ul>
								<li><kbd>Space</kbd> - {{ playPauseText }}</li>
								<li><kbd>←</kbd> <kbd>→</kbd> - {{ navigateMeasuresText }}</li>
								<li><kbd>↑</kbd> <kbd>↓</kbd> - {{ zoomText }}</li>
						<li><kbd>F</kbd> - {{ fullscreenText }}</li>
							</ul>
						</div>
					</div>
					
					<div class="tip-item">
						<span class="tip-icon">🎵</span>
						<div class="tip-text">
							<strong>{{ playbackControlsTitle }}</strong>
							<p>{{ playbackControlsDesc }}</p>
						</div>
					</div>
					
					<div class="tip-item">
						<span class="tip-icon">🔍</span>
						<div class="tip-text">
							<strong>{{ zoomTitle }}</strong>
							<p>{{ zoomDesc }}</p>
						</div>
					</div>
					
					<div class="tip-item">
						<span class="tip-icon">🔄</span>
						<div class="tip-text">
							<strong>{{ loopModeTitle }}</strong>
							<p>{{ loopModeDesc }}</p>
						</div>
					</div>
				</div>
				
				<NcButton
					type="primary"
					@click="closeWelcome">
					{{ gotItText }}
				</NcButton>
			</div>
		</div>
	</div>
</template>

<script>
/**
 * SPDX-FileCopyrightText: 2025 Michele <michele@ottoniascoppio.org>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { ref, onMounted, onBeforeUnmount, markRaw, watch, nextTick } from 'vue'
import { showError } from '@nextcloud/dialogs/toast'
import { translate as t } from '@nextcloud/l10n'

import NcButton from '@nextcloud/vue/components/NcButton'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'

import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay'
import { buildTimeline } from '../playback/Timeline.js'
import { ScorePlayer } from '../playback/ScorePlayer.js'
import { isMuseScoreFile, convertToMusicXML } from '../utils/MuseScoreConverter'

import Play from 'vue-material-design-icons/Play.vue'
import Pause from 'vue-material-design-icons/Pause.vue'
import Stop from 'vue-material-design-icons/Stop.vue'
import Repeat from 'vue-material-design-icons/Repeat.vue'
import MagnifyPlusOutline from 'vue-material-design-icons/MagnifyPlusOutline.vue'
import MagnifyMinusOutline from 'vue-material-design-icons/MagnifyMinusOutline.vue'
import Tune from 'vue-material-design-icons/Tune.vue'
import Fullscreen from 'vue-material-design-icons/Fullscreen.vue'
import FullscreenExit from 'vue-material-design-icons/FullscreenExit.vue'

/** Mixer channel states, cycled Play -> Solo -> Mute -> Play */
const InstrumentState = { PLAY: 'play', SOLO: 'solo', MUTE: 'mute' }

const TEMPO_MIN = 20
const TEMPO_MAX = 300

/**
 * Decode the base64 file content: MXL (zip) stays a binary string for OSMD, MusicXML text is
 * decoded as UTF-8 (atob() alone turns accented letters in titles and lyrics into mojibake).
 *
 * @param {string} base64
 * @return {string}
 */
function decodeScoreContent(base64) {
	const binary = atob(base64)
	if (binary.startsWith('PK')) return binary
	const bytes = Uint8Array.from(binary, c => c.charCodeAt(0))
	return new TextDecoder('utf-8').decode(bytes)
}

export default {
	name: 'MusicViewer',
	components: {
		NcButton,
		NcLoadingIcon,
		Play,
		Pause,
		Stop,
		Repeat,
		MagnifyPlusOutline,
		MagnifyMinusOutline,
		Tune,
		Fullscreen,
		FullscreenExit,
	},
	props: {
		fileContent: {
			type: String,
			required: true,
		},
		fileName: {
			type: String,
			required: true,
		},
		fileId: {
			type: Number,
			required: false,
			default: null,
		},
		forceShowWelcome: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['playback-state-changed', 'welcome-closed'],
	setup(props, { emit }) {
		const osmdContainer = ref(null)
		const osmd = ref(null)
		const audioContext = ref(null)
		const mixerChannels = ref([])
		const showMixer = ref(false)
		const loading = ref(true)
		const isLoaded = ref(false)
		const isPlaying = ref(false)
		const isInitializing = ref(false)
		const isCleaningUp = ref(false)
		const tempo = ref(120)
		const scoreTempo = ref(120) // the score's own initial tempo (quarter notes per minute)
		const volume = ref(80)
		const isMobile = window.innerWidth <= 768
		const zoomLevel = ref(isMobile ? 0.7 : 1.0)
		const isFullscreen = ref(false)
		const currentTime = ref(0)
		const totalDuration = ref(0)
		const progressPercent = ref(0)
		const loopEnabled = ref(false)
		const showWelcome = ref(false)
		const currentMeasure = ref(0)
		const totalMeasures = ref(0)
		const debugInfo = ref([])

		// Not reactive: large objects that Vue must not proxy
		let player = null
		let timeline = null
		let progressTimer = null
		let preparePromise = null

		// Translations for the welcome screen
		const welcomeTitle = ref(t('scores', 'Welcome to Scores'))
		const quickTipsTitle = ref(t('scores', 'Quick Tips'))
		const keyboardShortcutsTitle = ref(t('scores', 'Keyboard Shortcuts'))
		const playPauseText = ref(t('scores', 'Play/Pause'))
		const navigateMeasuresText = ref(t('scores', 'Navigate between measures'))
		const zoomText = ref(t('scores', 'Zoom in / out'))
		const fullscreenText = ref(t('scores', 'Return to start'))
		const playbackControlsTitle = ref(t('scores', 'Playback Controls'))
		const playbackControlsDesc = ref(t('scores', 'Use the control bar to play, pause, stop, and loop your music. Adjust tempo and volume as needed.'))
		const zoomTitle = ref(t('scores', 'Zoom'))
		const zoomDesc = ref(t('scores', 'Use arrow up/down buttons or keyboard shortcuts to zoom in and out of the score.'))
		const loopModeTitle = ref(t('scores', 'Loop Mode'))
		const loopModeDesc = ref(t('scores', 'Click the repeat button to enable continuous playback. The music will restart automatically when finished.'))
		const gotItText = ref(t('scores', 'Got it!'))

		const addDebugInfo = (message) => {
			debugInfo.value.push(`[${new Date().toLocaleTimeString()}] ${message}`)
			if (debugInfo.value.length > 10) debugInfo.value.shift()
		}

		const formatTime = (seconds) => {
			if (!seconds || isNaN(seconds)) return '0:00'
			const mins = Math.floor(seconds / 60)
			const secs = Math.floor(seconds % 60)
			return `${mins}:${secs.toString().padStart(2, '0')}`
		}

		const tempoFactor = () => (scoreTempo.value > 0 ? tempo.value / scoreTempo.value : 1)

		watch(isPlaying, (value) => emit('playback-state-changed', value))
		watch(() => props.forceShowWelcome, (value) => {
			if (value) showWelcome.value = true
		})

		/* ------------------------------------------------------------------ score -------- */

		const loadScore = async () => {
			try {
				loading.value = true
				isCleaningUp.value = false
				await nextTick()
				loading.value = false
				await nextTick()
				await new Promise(resolve => setTimeout(resolve, 50))

				if (!osmdContainer.value) return
				if (osmdContainer.value.clientWidth === 0) {
					showError(t('scores', 'Unable to display score: viewer container has no width'))
					return
				}

				const instance = new OpenSheetMusicDisplay(osmdContainer.value, {
					autoResize: true,
					backend: 'svg',
					drawTitle: true,
					drawComposer: true,
					drawLyricist: true,
					drawCredits: true,
					drawPartNames: true,
					drawPartAbbreviations: false,
					drawFingerings: true,
					drawMeasureNumbers: true,
					measureNumberInterval: 5,
					useXMLMeasureNumbers: true,
					drawingParameters: 'compacttight',
					// OSMD's followCursor scrolls every ancestor (also Nextcloud's page): see followCursor()
					followCursor: false,
				})
				osmd.value = markRaw(instance)

				let xmlContent
				if (isMuseScoreFile(props.fileName)) {
					const binary = atob(props.fileContent)
					const bytes = Uint8Array.from(binary, c => c.charCodeAt(0))
					xmlContent = await convertToMusicXML(bytes, props.fileName)
				} else {
					xmlContent = decodeScoreContent(props.fileContent)
				}

				await osmd.value.load(xmlContent)
				osmd.value.zoom = zoomLevel.value
				osmd.value.render()
				osmd.value.cursor?.show()

				totalMeasures.value = osmd.value.Sheet?.SourceMeasures?.length ?? 0
				if (localStorage.getItem('musicxmlviewer_welcome_shown') === 'true') {
					showWelcome.value = false
				}
				isLoaded.value = true

				// Timeline and samples are prepared right away, so that Play starts at once
				preparePromise = initializePlayback()
			} catch (error) {
				console.error('[Scores] Error loading score:', error)
				showError(t('scores', 'Failed to load the music score'))
				loading.value = false
			}
		}

		/* --------------------------------------------------------------- playback -------- */

		/**
		 * iOS/Safari: by default Web Audio is "ambient" sound, which Silent mode mutes. Declare the
		 * page a media player (like a music app), so the score is heard also in Silent mode.
		 * Audio Session API, Safari/iOS 16.4+; elsewhere it doesn't exist and nothing changes.
		 */
		const usePlaybackAudioSession = () => {
			try {
				if (navigator.audioSession && navigator.audioSession.type !== 'playback') {
					navigator.audioSession.type = 'playback'
				}
			} catch (error) {
				// not supported: nothing to do
			}
		}

		const initializePlayback = async () => {
			if (!osmd.value || player || isCleaningUp.value) return
			isInitializing.value = true
			try {
				usePlaybackAudioSession()
				if (!audioContext.value) {
					const AudioContextClass = window.AudioContext || window.webkitAudioContext
					audioContext.value = markRaw(new AudioContextClass({ latencyHint: 'playback' }))
				}
				const cursor = osmd.value.cursor
				cursor.reset()
				// the timeline walks a copy of the cursor's own iterator: same steps as the cursor
				timeline = buildTimeline(osmd.value.Sheet, cursor.Iterator.clone())
				cursor.reset()
				cursor.show()

				scoreTempo.value = timeline.initialQpm
				tempo.value = Math.round(timeline.initialQpm)
				totalDuration.value = timeline.duration

				player = new ScorePlayer(audioContext.value, timeline, {
					onStep: handleStep,
					onEnd: handleEnd,
				})
				player.setVolume(volume.value / 100)

				mixerChannels.value = timeline.parts
					.filter(part => part.notes.size > 0)
					.map(part => ({ index: part.index, name: part.name, state: InstrumentState.PLAY }))

				await player.prepare((done, total) => {
					if (total) addDebugInfo(`Samples ${done}/${total}`)
				})
				if (isCleaningUp.value) return
			} catch (error) {
				console.error('[Scores] Error initializing playback:', error)
				showError(t('scores', 'Failed to initialize audio playback'))
				player = null
			} finally {
				isInitializing.value = false
			}
		}

		/** Move the visual cursor to the timeline position (whole notes, repeats unrolled) */
		const moveCursorTo = (enrolled) => {
			const cursor = osmd.value?.cursor
			const iterator = cursor?.Iterator
			if (!iterator) return
			if (iterator.CurrentEnrolledTimestamp.RealValue > enrolled + 1e-9) {
				cursor.reset()
			}
			const it = cursor.Iterator
			let guard = 0
			while (!it.EndReached && it.CurrentEnrolledTimestamp.RealValue < enrolled - 1e-9 && guard++ < 100000) {
				it.moveToNext()
			}
			cursor.update()
			cursor.show()
		}

		/** Keep the cursor visible by scrolling only the score area, smoothly, one system ahead */
		const followCursor = () => {
			const element = osmd.value?.cursor?.cursorElement
			const viewer = osmdContainer.value?.closest('.sheet-viewer')
			if (!element || !viewer) return
			const box = element.getBoundingClientRect()
			const view = viewer.getBoundingClientRect()
			if (box.height === 0) return
			const margin = Math.min(120, view.height / 4)
			if (box.top < view.top + 8 || box.bottom > view.bottom - margin) {
				viewer.scrollTo({ top: viewer.scrollTop + (box.top - view.top) - margin / 2, behavior: 'smooth' })
			}
		}

		const handleStep = (stepIndex) => {
			const step = timeline?.steps[stepIndex]
			if (!step) return
			moveCursorTo(step.enrolled)
			currentMeasure.value = step.measureIndex
			followCursor()
		}

		const resetPosition = () => {
			currentTime.value = 0
			progressPercent.value = 0
			currentMeasure.value = 0
			osmd.value?.cursor?.reset()
			osmd.value?.cursor?.show()
		}

		const handleEnd = () => {
			isPlaying.value = false
			stopProgressTracking()
			resetPosition()
			if (loopEnabled.value) play()
		}

		const updateProgress = () => {
			if (!player || !timeline) return
			const scoreTime = player.currentScoreTime
			currentTime.value = scoreTime / tempoFactor()
			progressPercent.value = timeline.duration > 0 ? Math.min(100, (scoreTime / timeline.duration) * 100) : 0
		}

		const startProgressTracking = () => {
			stopProgressTracking()
			progressTimer = setInterval(updateProgress, 100)
		}

		const stopProgressTracking = () => {
			if (progressTimer) clearInterval(progressTimer)
			progressTimer = null
		}

		/** iOS Safari: audio must be unlocked by a sound started from the user's gesture */
		const unlockAudio = async () => {
			const context = audioContext.value
			if (!context || context.state === 'running') return
			try {
				const buffer = context.createBuffer(1, 1, 22050)
				const source = context.createBufferSource()
				source.buffer = buffer
				source.connect(context.destination)
				source.start(0)
			} catch (error) {
				// not fatal
			}
			await context.resume()
		}

		const play = async () => {
			if (!osmd.value || isPlaying.value) return
			usePlaybackAudioSession()
			// resume the audio context inside the user's gesture, before anything is awaited
			const unlocking = audioContext.value ? unlockAudio() : null
			if (!player) {
				await (preparePromise ?? initializePlayback())
				if (!player) await initializePlayback()
			} else if (isInitializing.value && preparePromise) {
				await preparePromise
			}
			if (!player) {
				showError(t('scores', 'Playback not available'))
				return
			}
			try {
				await (unlocking ?? unlockAudio())
				await player.play()
				isPlaying.value = true
				startProgressTracking()
			} catch (error) {
				console.error('[Scores] Error starting playback:', error)
				showError(t('scores', 'Failed to start playback'))
			}
		}

		const pause = () => {
			if (!player) return
			player.pause()
			isPlaying.value = false
			stopProgressTracking()
			updateProgress()
		}

		const togglePlayback = async () => {
			if (isPlaying.value) pause()
			else await play()
		}

		const stop = () => {
			if (!player) return
			player.stop()
			isPlaying.value = false
			stopProgressTracking()
			resetPosition()
		}

		const toggleLoop = () => {
			loopEnabled.value = !loopEnabled.value
		}

		const toggleMixer = () => {
			showMixer.value = !showMixer.value
		}

		const applyMixer = () => {
			if (!player) return
			const soloActive = mixerChannels.value.some(c => c.state === InstrumentState.SOLO)
			for (const channel of mixerChannels.value) {
				const audible = soloActive ? channel.state === InstrumentState.SOLO : channel.state !== InstrumentState.MUTE
				player.setPartGain(channel.index, audible ? 1 : 0)
			}
		}

		const toggleChannel = (arrayIndex) => {
			const channel = mixerChannels.value[arrayIndex]
			if (!channel) return
			const next = { play: InstrumentState.SOLO, solo: InstrumentState.MUTE, mute: InstrumentState.PLAY }[channel.state] ?? InstrumentState.PLAY
			mixerChannels.value = mixerChannels.value.map((c, i) => {
				if (i === arrayIndex) return { ...c, state: next }
				// only one soloist at a time
				if (next === InstrumentState.SOLO && c.state === InstrumentState.SOLO) return { ...c, state: InstrumentState.PLAY }
				return c
			})
			applyMixer()
		}

		const getChannelClass = (state) => ({
			play: 'channel-play',
			solo: 'channel-solo',
			mute: 'channel-mute',
		}[state] ?? 'channel-play')

		const getChannelLabel = (state) => ({ play: 'P', solo: 'S', mute: 'M' }[state] ?? 'P')

		const closeWelcome = () => {
			showWelcome.value = false
			localStorage.setItem('musicxmlviewer_welcome_shown', 'true')
			emit('welcome-closed')
		}

		/** First timeline step of a measure, preferring the pass at or after the current position */
		const stepOfMeasure = (measureIndex) => {
			if (!timeline) return 0
			const steps = timeline.steps
			const from = player?.stepIndex ?? 0
			for (let i = from; i < steps.length; i++) {
				if (steps[i].measureIndex === measureIndex && (i === 0 || steps[i - 1].measureIndex !== measureIndex)) return i
			}
			const first = steps.findIndex(s => s.measureIndex === measureIndex)
			return first >= 0 ? first : 0
		}

		const navigateToMeasure = async (measureIndex) => {
			if (!osmd.value) return
			if (!player) await (preparePromise ?? initializePlayback())
			if (!player || !timeline) return
			const target = Math.max(0, Math.min(measureIndex, totalMeasures.value - 1))
			const step = stepOfMeasure(target)
			await player.seek(step)
			handleStep(step)
			updateProgress()
		}

		const nextMeasure = () => navigateToMeasure(currentMeasure.value + 1)
		const prevMeasure = () => navigateToMeasure(currentMeasure.value - 1)

		const updateTempo = () => {
			const value = Math.round(Number(tempo.value))
			if (!Number.isFinite(value)) return
			tempo.value = Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, value))
			player?.setTempoFactor(tempoFactor())
			if (timeline) totalDuration.value = timeline.duration / tempoFactor()
			updateProgress()
		}

		const updateVolume = () => {
			player?.setVolume(Math.max(0, Math.min(100, volume.value)) / 100)
		}

		const applyZoom = (value) => {
			if (!osmd.value) return
			zoomLevel.value = Math.round(Math.max(0.5, Math.min(3, value)) * 10) / 10
			osmd.value.zoom = zoomLevel.value
			// a render blocks the page: not while playing, the next render applies the zoom
			if (!isPlaying.value) {
				osmd.value.render()
				osmd.value.cursor?.show()
			}
		}

		const zoomIn = () => applyZoom(zoomLevel.value + 0.1)
		const zoomOut = () => applyZoom(zoomLevel.value - 0.1)

		const toggleFullscreen = async () => {
			try {
				const element = document.querySelector('.music-viewer')
				if (!element) return
				if (!isFullscreen.value) {
					await (element.requestFullscreen?.() ?? element.webkitRequestFullscreen?.())
					isFullscreen.value = true
				} else {
					await (document.exitFullscreen?.() ?? document.webkitExitFullscreen?.())
					isFullscreen.value = false
				}
			} catch (error) {
				console.error('[Scores] Error toggling fullscreen:', error)
			}
		}

		const handleKeyboard = (e) => {
			if (e.target?.matches?.('input, textarea, select, [contenteditable="true"]')) return
			if (e.code === 'Space') {
				e.preventDefault()
				togglePlayback()
			} else if (e.key === 'ArrowUp') {
				e.preventDefault()
				zoomIn()
			} else if (e.key === 'ArrowDown') {
				e.preventDefault()
				zoomOut()
			} else if (e.key === 'ArrowLeft') {
				e.preventDefault()
				prevMeasure()
			} else if (e.key === 'ArrowRight') {
				e.preventDefault()
				nextMeasure()
			} else if (e.key === 'l' || e.key === 'L') {
				toggleLoop()
			} else if (e.key === 'm' || e.key === 'M') {
				toggleMixer()
			} else if (e.key === 'f' || e.key === 'F') {
				// return to start (keeps playing if playing)
				if (player) {
					player.seek(0)
					handleStep(0)
					updateProgress()
				}
			}
		}

		const handleFullscreenChange = () => {
			isFullscreen.value = !!(document.fullscreenElement || document.webkitFullscreenElement)
		}

		const handleVisibilityChange = () => {
			// iOS suspends the audio context in the background
			if (document.visibilityState === 'visible' && audioContext.value?.state === 'suspended' && isPlaying.value) {
				audioContext.value.resume().catch(() => {})
			}
		}

		const cleanup = () => {
			isCleaningUp.value = true
			stopProgressTracking()
			player?.dispose()
			player = null
			timeline = null
			const context = audioContext.value
			audioContext.value = null
			if (context && context.state !== 'closed') context.close().catch(() => {})
			try {
				osmd.value?.dispose?.()
			} catch (error) {
				// already disposed
			}
		}

		onMounted(async () => {
			await loadScore()
			window.addEventListener('keydown', handleKeyboard)
			document.addEventListener('fullscreenchange', handleFullscreenChange)
			document.addEventListener('webkitfullscreenchange', handleFullscreenChange)
			document.addEventListener('visibilitychange', handleVisibilityChange)
		})

		onBeforeUnmount(() => {
			cleanup()
			window.removeEventListener('keydown', handleKeyboard)
			document.removeEventListener('fullscreenchange', handleFullscreenChange)
			document.removeEventListener('webkitfullscreenchange', handleFullscreenChange)
			document.removeEventListener('visibilitychange', handleVisibilityChange)
		})

		return {
			osmdContainer,
			loading,
			isLoaded,
			isPlaying,
			isInitializing,
			tempo,
			volume,
			zoomLevel,
			isFullscreen,
			currentTime,
			totalDuration,
			progressPercent,
			loopEnabled,
			showWelcome,
			currentMeasure,
			totalMeasures,
			mixerChannels,
			showMixer,
			debugInfo,
			TEMPO_MIN,
			TEMPO_MAX,
			welcomeTitle,
			quickTipsTitle,
			keyboardShortcutsTitle,
			playPauseText,
			navigateMeasuresText,
			zoomText,
			fullscreenText,
			playbackControlsTitle,
			playbackControlsDesc,
			zoomTitle,
			zoomDesc,
			loopModeTitle,
			loopModeDesc,
			gotItText,
			play,
			pause,
			togglePlayback,
			stop,
			toggleLoop,
			toggleMixer,
			toggleChannel,
			getChannelClass,
			getChannelLabel,
			closeWelcome,
			nextMeasure,
			prevMeasure,
			updateTempo,
			updateVolume,
			zoomIn,
			zoomOut,
			toggleFullscreen,
			formatTime,
			isMuseScoreFile,
		}
	},
}
</script>

<style scoped>
.music-viewer {
	display: flex;
	flex-direction: column;
	height: 100vh;
	min-height: 100vh;
	background-color: var(--color-main-background);
	overflow: hidden;
	margin: 0 !important;
	padding: 0 !important;
}

/* Compact playback controls */
.playback-controls {
	position: sticky;
	top: 0;
	width: 100%;
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: 4px;
	padding: 0 12px 3px 12px;
	background-color: rgba(var(--color-main-background-rgb), 0.98);
	backdrop-filter: blur(10px);
	-webkit-backdrop-filter: blur(10px);
	border-bottom: 1px solid var(--color-border);
	flex-wrap: wrap;
	z-index: 100;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
	min-height: 48px;
	height: auto;
	max-height: 144px;
	box-sizing: border-box;
}



.control-group {
	display: flex;
	gap: 8px;
	flex: 0 0 auto;
}

.loop-active {
	background-color: var(--color-primary-element) !important;
	color: var(--color-primary-element-text) !important;
}

.loop-active:hover {
	background-color: var(--color-primary-element-hover) !important;
}

/* Progress section */
.progress-section {
	width: auto;
	min-width: 200px;
	max-width: 200px;
	display: flex;
	flex-direction: column;
	gap: 2px;
	margin-right: 16px;
	justify-content: center;
	align-items: stretch;
	height: 44px;
}

.progress-bar {
	height: 6px;
	background-color: var(--color-background-dark);
	border-radius: 3px;
	overflow: hidden;
	cursor: pointer;
}

.progress-fill {
	height: 100%;
	background: var(--color-primary-element);
	transition: width 0.1s ease;
	border-radius: 3px;
}

.time-display {
	display: flex;
	gap: 3px;
	font-size: 11px;
	color: var(--color-text-maxcontrast);
	justify-content: center;
	line-height: 1;
}

.separator {
	opacity: 0.5;
}

.measure-separator {
	opacity: 0.5;
	margin: 0 4px;
}

.measure-display {
	font-weight: 500;
	color: var(--color-primary-element);
}

/* Tempo and Volume Group */
.tempo-volume-group {
	display: flex;
	align-items: center;
	gap: 2px;
	margin-right: 16px;
}

/* Tempo control */
.tempo-control {
	display: flex;
	align-items: center;
	gap: 0;
	padding: 0;
	margin: 0;
}


.tempo-input,
.volume-input {
	width: 50px;
	padding: 4px 6px;
	border: 1px solid var(--color-border);
	border-radius: 3px;
	background-color: var(--color-main-background);
	color: var(--color-main-text);
	font-size: 12px;
	text-align: center;
	height: 28px;
	box-sizing: border-box;
}

.tempo-input:focus,
.volume-input:focus {
	outline: none;
	border-color: var(--color-primary-element);
}

.unit-label {
	font-size: 11px;
	color: var(--color-text-maxcontrast);
	font-weight: 500;
	line-height: 1;
}

.tempo-slider {
	display: none !important;
}

/* Volume control */
.volume-control {
	display: flex;
	align-items: center;
	gap: 0;
	padding: 0;
	margin: 0;
}


.volume-slider {
	display: none !important;
}

/* Mixer toggle button */
.mixer-toggle {
	display: flex;
	align-items: center;
	margin-left: 8px;
}

.mixer-active {
	background-color: var(--color-primary-element) !important;
	color: white !important;
}

/* Mixer channels */
.mixer-channels {
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: 8px;
	padding: 0;
	overflow-x: auto;
	flex-basis: 100%;
	width: 100%;
	order: 10;
}

.channel-button {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 34px;
	height: 34px;
	min-width: 34px;
	min-height: 34px;
	padding: 0;
	border: 2px solid var(--color-border);
	border-radius: var(--border-radius-large);
	background-color: var(--color-main-background);
	color: var(--color-main-text);
	cursor: pointer;
	transition: all 0.2s;
	font-size: 14px;
	font-weight: 700;
}

.channel-button:hover:not(:disabled) {
	border-color: var(--color-primary-element);
	box-shadow: 0 0 0 2px var(--color-primary-element-light);
}

.channel-button:disabled {
	opacity: 0.5;
	cursor: not-allowed;
}

/* Channel state colors */
.channel-play {
	background-color: var(--color-success);
	color: white;
	border-color: var(--color-success);
}

.channel-play:hover:not(:disabled) {
	background-color: var(--color-success-hover, #46ba61);
	box-shadow: 0 0 0 2px rgba(70, 186, 97, 0.3);
}

.channel-play:focus,
.channel-play:focus-visible {
	background-color: var(--color-success);
	color: white;
	border-color: var(--color-success);
	outline: 2px solid var(--color-success);
	outline-offset: 2px;
}

.channel-solo {
	background-color: var(--color-warning);
	color: white;
	border-color: var(--color-warning);
}

.channel-solo:hover:not(:disabled) {
	background-color: var(--color-warning-hover, #f5a623);
	box-shadow: 0 0 0 2px rgba(245, 166, 35, 0.3);
}

.channel-solo:focus,
.channel-solo:focus-visible {
	background-color: var(--color-warning);
	color: white;
	border-color: var(--color-warning);
	outline: 2px solid var(--color-warning);
	outline-offset: 2px;
}

.channel-mute {
	background-color: var(--color-error);
	color: white;
	border-color: var(--color-error);
}

.channel-mute:hover:not(:disabled) {
	background-color: var(--color-error-hover, #e9322d);
	box-shadow: 0 0 0 2px rgba(233, 50, 45, 0.3);
}

.channel-mute:focus,
.channel-mute:focus-visible {
	background-color: var(--color-error);
	color: white;
	border-color: var(--color-error);
	outline: 2px solid var(--color-error);
	outline-offset: 2px;
}

/* Zoom controls */
.zoom-controls {
	display: flex;
	align-items: center;
	gap: 4px;
	flex: 0 0 auto;
}

.zoom-level {
	font-size: 12px;
	font-weight: 500;
	color: var(--color-main-text);
	min-width: 42px;
	text-align: center;
	line-height: 1;
}

/* Remove padding from NcButton components and set consistent size */
.playback-controls :deep(.button-vue) {
	padding: 0 !important;
	min-height: 34px !important;
	height: 34px !important;
	width: 34px !important;
	min-width: 34px !important;
}

/* Slider styles */
input[type="range"] {
	-webkit-appearance: none;
	appearance: none;
	height: 6px;
	background: var(--color-background-dark);
	border-radius: 3px;
	outline: none;
	transition: background 0.2s;
}

input[type="range"]:hover {
	background: var(--color-background-hover);
}

input[type="range"]::-webkit-slider-thumb {
	-webkit-appearance: none;
	appearance: none;
	width: 16px;
	height: 16px;
	background: var(--color-primary-element);
	border-radius: 50%;
	cursor: pointer;
	transition: transform 0.2s;
}

input[type="range"]::-webkit-slider-thumb:hover {
	transform: scale(1.2);
}

input[type="range"]::-moz-range-thumb {
	width: 16px;
	height: 16px;
	background: var(--color-primary-element);
	border: none;
	border-radius: 50%;
	cursor: pointer;
	transition: transform 0.2s;
}

input[type="range"]::-moz-range-thumb:hover {
	transform: scale(1.2);
}

input[type="range"]:disabled {
	opacity: 0.5;
	cursor: not-allowed;
}

/* Welcome Screen */
.welcome-screen {
	position: fixed;
	top: 0;
	left: 0;
	right: 0;
	bottom: 0;
	background-color: rgba(0, 0, 0, 0.8);
	display: flex;
	align-items: center;
	justify-content: center;
	z-index: 10000;
	padding: 20px;
}

.welcome-content {
	background-color: var(--color-main-background);
	border-radius: 8px;
	padding: 32px;
	max-width: 600px;
	max-height: 90vh;
	overflow-y: auto;
	box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
}

.welcome-content h2 {
	margin-top: 0;
	margin-bottom: 24px;
	color: var(--color-main-text);
	font-size: 24px;
	font-weight: 600;
}

.welcome-content h3 {
	margin-top: 0;
	margin-bottom: 16px;
	color: var(--color-main-text);
	font-size: 18px;
	font-weight: 500;
}

.quick-tips {
	margin-bottom: 24px;
}

.tip-item {
	display: flex;
	gap: 16px;
	margin-bottom: 20px;
	align-items: flex-start;
}

.tip-icon {
	font-size: 24px;
	flex-shrink: 0;
}

.tip-text {
	flex: 1;
}

.tip-text strong {
	display: block;
	margin-bottom: 8px;
	color: var(--color-main-text);
}

.tip-text p {
	margin: 0;
	color: var(--color-text-maxcontrast);
	line-height: 1.5;
}

.tip-text ul {
	margin: 8px 0 0 0;
	padding-left: 0;
	list-style: none;
}

.tip-text li {
	color: var(--color-text-maxcontrast);
	line-height: 1.8;
	display: flex;
	align-items: center;
	gap: 8px;
}

.tip-text kbd {
	display: inline-block;
	padding: 2px 8px;
	background-color: var(--color-background-dark);
	border: 1px solid var(--color-border);
	border-radius: 3px;
	font-family: monospace;
	font-size: 12px;
	color: var(--color-main-text);
	box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
}

/* Debug panel for iOS audio troubleshooting */
.debug-panel {
	position: fixed;
	bottom: 20px;
	right: 20px;
	background-color: rgba(0, 0, 0, 0.9);
	color: #00ff00;
	padding: 12px;
	border-radius: 8px;
	font-family: monospace;
	font-size: 11px;
	max-width: 90vw;
	max-height: 200px;
	overflow-y: auto;
	z-index: 10000;
	box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
}

.debug-header {
	color: #ffff00;
	font-weight: bold;
	margin-bottom: 8px;
	border-bottom: 1px solid #444;
	padding-bottom: 4px;
}

.debug-line {
	margin: 2px 0;
	line-height: 1.4;
	word-wrap: break-word;
}

/* Sheet viewer */
.sheet-viewer {
	flex: 1;
	overflow-y: auto;
	overflow-x: hidden;
	padding: 20px;
	padding-top: 0;
	background-color: #f5f5f5;
	min-height: 0;
}

.osmd-container {
	width: 100%;
	min-height: 800px;
	background-color: #ffffff;
	border-radius: 3px;
	padding: 0;
}

/* White background for the actual score SVG with subtle border */
.osmd-container svg {
	background-color: #ffffff !important;
	border-radius: 6px;
	padding: 0;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
	border: 1px solid rgba(0, 0, 0, 0.1);
	cursor: pointer;
	transition: box-shadow 0.2s ease;
}

.osmd-container svg:hover {
	box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.loading-spinner {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	height: 400px;
	gap: 16px;
}

.loading-spinner p {
	color: var(--color-text-maxcontrast);
	font-size: 14px;
}

/* Responsive design */
@media (max-width: 1024px) {
	.playback-controls {
		gap: 12px;
		padding: 10px 16px;
	}

	.tempo-slider,
	.volume-slider {
		width: 80px;
	}
}

@media (max-width: 768px) {
	.playback-controls {
		flex-direction: row;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 8px;
		padding: 8px;
		max-height: none;
	}

	/* Control buttons - fit to content */
	.control-group {
		order: 1;
		flex: 0 0 auto;
		justify-content: flex-end;
		margin: 0;
		gap: 6px;
		max-width: fit-content;
	}

	/* Ensure buttons are tappable on mobile (min 44x44px) */
	.control-group :deep(.button-vue),
	.zoom-controls :deep(.button-vue) {
		min-width: 44px;
		min-height: 44px;
	}

	/* Progress section - fit to content */
	.progress-section {
		order: 2;
		flex: 0 0 auto;
		max-width: 162px;
		min-width: 162px;
		margin: 0;
		margin-right: 0 !important;
	}

	/* Tempo/Volume controls - fit to content */
	.tempo-volume-group {
		order: 3;
		flex: 0 0 auto;
		justify-content: flex-end;
		margin: 0;
		margin-right: 0 !important;
		gap: 4px;
		padding-right: 0 !important;
		max-width: 154px;
		min-width: 154px;
		width: 154px;
	}

	.tempo-control,
	.volume-control {
		flex: 0 0 auto;
		justify-content: center;
		gap: 4px;
	}

	/* Zoom controls - fit to content */
	.zoom-controls {
		order: 4;
		flex: 0 0 auto;
		justify-content: center;
		gap: 6px;
	}

	/* Row 3: Mixer channels (full width) */
	.mixer-channels {
		order: 5;
		flex-basis: 100%;
		width: 100%;
		justify-content: flex-start;
		overflow-x: auto;
		padding: 4px 0;
		display: flex !important;
	}

	/* Hide sliders on mobile - keep only number inputs for better usability */
	.tempo-slider,
	.volume-slider {
		display: none !important;
	}

	/* Make input fields more compact on mobile */
	.tempo-input,
	.volume-input {
		width: 50px !important;
		font-size: 13px !important;
		padding: 2px 4px !important;
	}

	/* Reduce tempo/volume group spacing */
	.tempo-volume-group {
		gap: 4px !important;
	}

	.tempo-control,
	.volume-control {
		gap: 4px !important;
	}

	/* Remove padding from sheet viewer on mobile */
	.sheet-viewer {
		padding: 8px !important;
	}
}

/* Disabled controls for MuseScore files */
.disabled-controls {
	opacity: 0.5;
	pointer-events: none;
	cursor: not-allowed;
}


/* Nextcloud's navigation toggle (@nextcloud/vue 9.15+) sits over the top-left corner of the
   app content: keep the playback buttons clear of it, at every width */
.music-viewer .playback-controls {
	padding-inline-start: calc(var(--default-clickable-area, 34px) + 16px);
}
</style>

