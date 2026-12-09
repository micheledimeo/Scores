<template>
	<div class="music-viewer" :class="{ 'music-viewer--window-fullscreen': windowFullscreen }">
		<!-- Playback bar: transport · position · tempo/volume · view; the mixer opens below it -->
		<div class="playback-controls">
			<!-- The library (Nextcloud's navigation) opens and closes from here -->
			<NcButton
				class="library-toggle"
				:variant="navOpen ? 'secondary' : 'tertiary'"
				:aria-label="t('scores', 'Library')"
				:aria-pressed="navOpen ? 'true' : 'false'"
				aria-controls="app-navigation-vue"
				:title="t('scores', 'Library')"
				@click="toggleLibrary">
				<template #icon>
					<!-- one icon: the state is the highlight (on = open, off = closed) -->
					<MenuOpen :size="20" />
				</template>
			</NcButton>
			<div class="transport" role="group" :aria-label="t('scores', 'Playback')">
				<NcButton
					v-if="!isPlaying"
					variant="primary"
					:disabled="!isLoaded || isInitializing"
					:aria-label="t('scores', 'Play')"
					:title="t('scores', 'Play') + ' (Space)'"
					@click="startPlayback">
					<template #icon>
						<NcLoadingIcon v-if="isInitializing" :size="20" />
						<Play v-else :size="20" />
					</template>
				</NcButton>
				<NcButton
					v-else
					variant="primary"
					:aria-label="t('scores', 'Pause')"
					:title="t('scores', 'Pause') + ' (Space)'"
					@click="pause">
					<template #icon>
						<Pause :size="20" />
					</template>
				</NcButton>
				<NcButton
					variant="tertiary"
					:disabled="!isLoaded || isInitializing || (!isPlaying && currentTime === 0)"
					:aria-label="t('scores', 'Stop')"
					:title="t('scores', 'Stop')"
					@click="stop">
					<template #icon>
						<Stop :size="20" />
					</template>
				</NcButton>
				<NcButton
					:variant="loopEnabled ? 'secondary' : 'tertiary'"
					:class="{ 'is-on': loopEnabled }"
					:disabled="!isLoaded || isInitializing"
					:aria-label="t('scores', 'Loop')"
					:aria-pressed="loopEnabled ? 'true' : 'false'"
					:title="t('scores', 'Loop') + ' (L)'"
					@click="toggleLoop">
					<template #icon>
						<Repeat :size="20" />
					</template>
				</NcButton>
				<NcButton
					:variant="selectingSection || hasSection ? 'secondary' : 'tertiary'"
					:class="{ 'is-on': selectingSection || hasSection }"
					:disabled="!isLoaded || isInitializing"
					:aria-label="t('scores', 'Section')"
					:aria-pressed="selectingSection || hasSection ? 'true' : 'false'"
					:title="selectingSection || hasSection ? t('scores', 'Clear the section') : t('scores', 'Repeat a section')"
					@click="toggleSection">
					<template #icon>
						<Selection :size="20" />
					</template>
				</NcButton>
				<NcButton
					:variant="showMixer ? 'secondary' : 'tertiary'"
					:class="{ 'is-on': showMixer }"
					:disabled="!isLoaded || isInitializing || mixerChannels.length === 0"
					:aria-label="t('scores', 'Mixer')"
					:aria-pressed="showMixer ? 'true' : 'false'"
					aria-controls="scores-mixer"
					:title="t('scores', 'Mixer') + ' (M)'"
					@click="toggleMixer">
					<template #icon>
						<Tune :size="20" />
					</template>
				</NcButton>
			</div>

			<div class="position">
				<div class="position__title" :title="fileName">
					<span class="position__name">{{ scoreName }}</span>
					<span class="position__format">{{ formatLabel }}</span>
				</div>
				<div
					class="position__bar"
					role="slider"
					tabindex="0"
					:aria-label="t('scores', 'Playback position')"
					aria-valuemin="0"
					:aria-valuemax="Math.round(totalDuration)"
					:aria-valuenow="Math.round(currentTime)"
					:aria-valuetext="`${formatTime(currentTime)} / ${formatTime(totalDuration)}`"
					@click="seekFromPointer">
					<div class="position__fill" :style="{ width: progressPercent + '%' }" />
				</div>
				<div class="position__time">
					<span>{{ formatTime(currentTime) }} / {{ formatTime(totalDuration) }}</span>
					<span class="position__measure">
						<span class="position__measure-label">{{ t('scores', 'Measure') }}</span>
						{{ currentMeasure + 1 }}/{{ totalMeasures }}
					</span>
					<span v-if="sectionHint" class="position__section" aria-live="polite">{{ sectionHint }}</span>
				</div>
			</div>

			<div class="fields">
				<label class="field" for="scores-tempo">
					<span class="field__label">BPM</span>
					<input
						id="scores-tempo"
						v-model.number="tempo"
						type="number"
						inputmode="numeric"
						:min="TEMPO_MIN"
						:max="TEMPO_MAX"
						step="1"
						class="field__input"
						:title="t('scores', 'Tempo in beats per minute')"
						:disabled="!isLoaded || isInitializing"
						@input="updateTempoLive"
						@change="updateTempo"
						@keyup.enter="updateTempo">
				</label>
				<NcActions
					variant="tertiary"
					:class="{ 'is-on': metronomeOn || countInOn || speedTrainerOn }"
					:aria-label="t('scores', 'Metronome and practice')"
					:title="t('scores', 'Metronome and practice')">
					<template #icon>
						<Metronome :size="20" />
					</template>
					<NcActionCheckbox :model-value="metronomeOn" @update:model-value="setMetronome">
						{{ t('scores', 'Metronome') }}
					</NcActionCheckbox>
					<NcActionCheckbox :model-value="countInOn" @update:model-value="setCountIn">
						{{ t('scores', 'Count-in before playing') }}
					</NcActionCheckbox>
					<NcActionCheckbox :model-value="speedTrainerOn" @update:model-value="setSpeedTrainer">
						{{ t('scores', 'Faster at each repeat') }}
					</NcActionCheckbox>
					<NcActionCaption :name="t('scores', 'With Loop or a section: +5% at each repeat, up to the written tempo')" />
				</NcActions>
				<label class="field" for="scores-volume">
					<span class="field__label field__label--text">{{ t('scores', 'Volume') }}</span>
					<VolumeHigh class="field__label field__label--icon" :size="20" aria-hidden="true" />
					<input
						id="scores-volume"
						v-model.number="volume"
						type="number"
						inputmode="numeric"
						min="0"
						max="100"
						step="1"
						class="field__input"
						:disabled="!isLoaded || isInitializing"
						@input="updateVolume"
						@change="updateVolume"
						@keyup.enter="updateVolume">
				</label>
			</div>

			<div class="view" role="group" :aria-label="t('scores', 'View')">
				<NcActions
					v-if="isLoaded"
					variant="tertiary"
					:aria-label="t('scores', 'View options')"
					:title="t('scores', 'View options')">
					<template #icon>
						<EyeSettingsOutline :size="20" />
					</template>
					<NcActionCheckbox :model-value="singleLine" @update:model-value="setSingleLine">
						{{ t('scores', 'Single line') }}
					</NcActionCheckbox>
					<NcActionCheckbox :model-value="breaksFromFile" @update:model-value="setBreaksFromFile">
						{{ t('scores', 'Line breaks from the file') }}
					</NcActionCheckbox>
					<template v-if="hasLyrics || hasChords">
						<NcActionSeparator />
						<NcActionCheckbox v-if="hasLyrics" :model-value="showLyrics" @update:model-value="setShowLyrics">
							{{ t('scores', 'Lyrics') }}
						</NcActionCheckbox>
						<NcActionCheckbox v-if="hasChords" :model-value="showChords" @update:model-value="setShowChords">
							{{ t('scores', 'Chord symbols') }}
						</NcActionCheckbox>
					</template>
					<NcActionSeparator />
					<NcActionCaption :name="transposeLabel" />
					<NcActionButton :disabled="transpose >= 12" @click="setTranspose(transpose + 1)">
						<template #icon>
							<ChevronUp :size="20" />
						</template>
						{{ t('scores', 'Up a semitone') }}
					</NcActionButton>
					<NcActionButton :disabled="transpose <= -12" @click="setTranspose(transpose - 1)">
						<template #icon>
							<ChevronDown :size="20" />
						</template>
						{{ t('scores', 'Down a semitone') }}
					</NcActionButton>
					<NcActionCheckbox :model-value="transposeSound" @update:model-value="setTransposeSound">
						{{ t('scores', 'Transpose the sound too') }}
					</NcActionCheckbox>
					<NcActionButton v-if="transpose !== 0" @click="setTranspose(0)">
						<template #icon>
							<Restore :size="20" />
						</template>
						{{ t('scores', 'Original key') }}
					</NcActionButton>
				</NcActions>
				<NcButton
					class="view__zoom-button"
					variant="tertiary"
					:disabled="!isLoaded"
					:aria-label="t('scores', 'Zoom out')"
					:title="t('scores', 'Zoom out') + ' (↓)'"
					@click="zoomOut">
					<template #icon>
						<MagnifyMinusOutline :size="20" />
					</template>
				</NcButton>
				<span class="view__zoom" aria-live="polite">{{ Math.round(zoomLevel * 100) }}%</span>
				<NcButton
					class="view__zoom-button"
					variant="tertiary"
					:disabled="!isLoaded"
					:aria-label="t('scores', 'Zoom in')"
					:title="t('scores', 'Zoom in') + ' (↑)'"
					@click="zoomIn">
					<template #icon>
						<MagnifyPlusOutline :size="20" />
					</template>
				</NcButton>
				<NcButton
					variant="tertiary"
					:disabled="!isLoaded"
					:aria-label="isFullscreen ? t('scores', 'Exit full screen') : t('scores', 'Full screen')"
					:title="isFullscreen ? t('scores', 'Exit full screen') : t('scores', 'Full screen')"
					@click="toggleFullscreen">
					<template #icon>
						<Fullscreen v-if="!isFullscreen" :size="20" />
						<FullscreenExit v-else :size="20" />
					</template>
				</NcButton>
			</div>

			<!-- Mixer: one row per part, in score order -->
			<div
				v-if="showMixer && mixerChannels.length > 0"
				id="scores-mixer"
				class="mixer"
				role="group"
				:aria-label="t('scores', 'Mixer')">
				<template v-for="(channel, idx) in mixerChannels" :key="channel.index">
				<div
					class="mixer__part"
					:class="{ 'is-silent': !isAudible(channel), 'is-hidden': !channel.visible }">
					<span class="mixer__name" :title="channel.name">{{ channel.name || t('scores', 'Part {number}', { number: idx + 1 }) }}</span>
					<NcButton
						:variant="channel.state === 'solo' ? 'primary' : 'tertiary'"
						:disabled="!isLoaded || isInitializing"
						:aria-label="t('scores', 'Solo: {part}', { part: channel.name || idx + 1 })"
						:aria-pressed="channel.state === 'solo' ? 'true' : 'false'"
						:title="t('scores', 'Play only this part')"
						@click="toggleSolo(idx)">
						<template #icon>
							<Headphones :size="18" />
						</template>
					</NcButton>
					<NcButton
						:variant="channel.state === 'mute' ? 'error' : 'tertiary'"
						:disabled="!isLoaded || isInitializing"
						:aria-label="t('scores', 'Mute: {part}', { part: channel.name || idx + 1 })"
						:aria-pressed="channel.state === 'mute' ? 'true' : 'false'"
						:title="t('scores', 'Silence this part')"
						@click="toggleMute(idx)">
						<template #icon>
							<VolumeOff :size="18" />
						</template>
					</NcButton>
					<NcButton
						:variant="channel.visible ? 'tertiary' : 'secondary'"
						:disabled="!isLoaded || isInitializing"
						:aria-label="t('scores', 'Show in the score: {part}', { part: channel.name || idx + 1 })"
						:aria-pressed="channel.visible ? 'true' : 'false'"
						:title="channel.visible ? t('scores', 'Hide this part from the score') : t('scores', 'Show this part in the score')"
						@click="toggleVisible(idx)">
						<template #icon>
							<Eye v-if="channel.visible" :size="18" />
							<EyeOff v-else :size="18" />
						</template>
					</NcButton>
					<NcButton
						variant="tertiary"
						:disabled="!isLoaded || isInitializing"
						:aria-label="t('scores', 'Starting note: {part}', { part: channel.name || idx + 1 })"
						:title="t('scores', 'Play the next note of this part')"
						@click="playStartingNote(idx)">
						<template #icon>
							<MusicNoteOutline :size="18" />
						</template>
					</NcButton>
					<NcButton
						:variant="channel.focus ? 'primary' : 'tertiary'"
						:disabled="!isLoaded || isInitializing"
						:aria-label="t('scores', 'My part: {part}', { part: channel.name || idx + 1 })"
						:aria-pressed="channel.focus ? 'true' : 'false'"
						:title="channel.focus ? t('scores', 'All parts at the same volume') : t('scores', 'My part: this part in front, the others softer')"
						@click="toggleFocus(idx)">
						<template #icon>
							<AccountMusic :size="18" />
						</template>
					</NcButton>
					<input
						class="mixer__volume"
						type="range"
						min="0"
						max="100"
						step="5"
						:value="channel.volume"
						:disabled="!isLoaded || isInitializing"
						:aria-label="t('scores', 'Volume: {part}', { part: channel.name || idx + 1 })"
						:title="t('scores', 'Volume of this part: {value}%', { value: channel.volume })"
						@input="setPartVolume(idx, $event.target.value)">
				</div>
					<div
						v-for="(v, vIdx) in channel.voices"
						:key="channel.index + '-' + v.index"
						class="mixer__part mixer__part--voice"
						:class="{ 'is-silent': !isVoiceAudible(channel, v), 'is-hidden': !v.visible }">
						<span class="mixer__name" :title="(channel.name || idx + 1) + ' – ' + t('scores', 'Voice {number}', { number: vIdx + 1 })">{{ t('scores', 'Voice {number}', { number: vIdx + 1 }) }}</span>
						<NcButton
							:variant="v.state === 'solo' ? 'primary' : 'tertiary'"
							:disabled="!isLoaded || isInitializing"
							:aria-label="t('scores', 'Solo: {part}', { part: (channel.name || idx + 1) + ' – ' + t('scores', 'Voice {number}', { number: vIdx + 1 }) })"
							:aria-pressed="v.state === 'solo' ? 'true' : 'false'"
							:title="t('scores', 'Play only this voice of the part')"
							@click="toggleVoiceSolo(idx, vIdx)">
							<template #icon>
								<Headphones :size="18" />
							</template>
						</NcButton>
						<NcButton
							:variant="v.state === 'mute' ? 'error' : 'tertiary'"
							:disabled="!isLoaded || isInitializing"
							:aria-label="t('scores', 'Mute: {part}', { part: (channel.name || idx + 1) + ' – ' + t('scores', 'Voice {number}', { number: vIdx + 1 }) })"
							:aria-pressed="v.state === 'mute' ? 'true' : 'false'"
							:title="t('scores', 'Silence this voice')"
							@click="toggleVoiceMute(idx, vIdx)">
							<template #icon>
								<VolumeOff :size="18" />
							</template>
						</NcButton>
						<NcButton
							:variant="v.visible ? 'tertiary' : 'secondary'"
							:disabled="!isLoaded || isInitializing"
							:aria-label="t('scores', 'Show in the score: {part}', { part: (channel.name || idx + 1) + ' – ' + t('scores', 'Voice {number}', { number: vIdx + 1 }) })"
							:aria-pressed="v.visible ? 'true' : 'false'"
							:title="v.visible ? t('scores', 'Hide this voice from the score') : t('scores', 'Show this voice in the score')"
							@click="toggleVoiceVisible(idx, vIdx)">
							<template #icon>
								<Eye v-if="v.visible" :size="18" />
								<EyeOff v-else :size="18" />
							</template>
						</NcButton>
						<span class="mixer__spacer" aria-hidden="true" />
						<span class="mixer__spacer" aria-hidden="true" />
						<span class="mixer__spacer" aria-hidden="true" />
					</div>
				</template>
			</div>
		</div>

		<!-- Sheet viewer -->
		<div
			class="sheet-viewer"
			@touchstart="onPinchStart"
			@touchmove="onPinchMove"
			@touchend="onPinchEnd"
			@touchcancel="onPinchEnd">
			<div v-if="loading" class="loading-spinner">
				<NcLoadingIcon :size="64" />
				<p>{{ t('scores', 'Loading score…') }}</p>
			</div>
			<div
				v-if="!loading"
				ref="osmdContainer"
				class="osmd-container"
				:class="{ 'osmd-container--dark': darkScore, 'osmd-container--single-line': singleLine }"
				@click="onScoreClick" />
		</div>

		<!-- Welcome Screen with Quick Tips - shown AFTER loading -->
		<div v-if="showWelcome && !loading && isLoaded" class="welcome-screen">
			<div class="welcome-content">
				<h2>{{ welcomeTitle }}</h2>
				
				<div class="quick-tips">
					<h3>{{ quickTipsTitle }}</h3>
					
					<div class="tip-item">
						<span class="tip-icon" aria-hidden="true"><Keyboard :size="24" /></span>
						<div class="tip-text">
							<strong>{{ keyboardShortcutsTitle }}</strong>
							<ul>
								<li><kbd>Space</kbd> - {{ playPauseText }}</li>
								<li><kbd>←</kbd> <kbd>→</kbd> - {{ navigateMeasuresText }}</li>
								<li><kbd>↑</kbd> <kbd>↓</kbd> - {{ zoomText }}</li>
								<li><kbd>F</kbd> - {{ fullscreenText }}</li>
								<li><kbd>L</kbd> - {{ t('scores', 'Loop playback') }}</li>
								<li><kbd>M</kbd> - {{ t('scores', 'Show / hide the mixer') }}</li>
							</ul>
						</div>
					</div>
					
					<div class="tip-item">
						<span class="tip-icon" aria-hidden="true"><PlayCircleOutline :size="24" /></span>
						<div class="tip-text">
							<strong>{{ playbackControlsTitle }}</strong>
							<p>{{ playbackControlsDesc }}</p>
						</div>
					</div>
					
					<div class="tip-item">
						<span class="tip-icon" aria-hidden="true"><MagnifyPlusOutline :size="24" /></span>
						<div class="tip-text">
							<strong>{{ zoomTitle }}</strong>
							<p>{{ zoomDesc }}</p>
						</div>
					</div>
					
					<div class="tip-item">
						<span class="tip-icon" aria-hidden="true"><Repeat :size="24" /></span>
						<div class="tip-text">
							<strong>{{ loopModeTitle }}</strong>
							<p>{{ loopModeDesc }}</p>
						</div>
					</div>
				</div>
				
				<NcButton
					variant="primary"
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
import { ref, computed, onMounted, onBeforeUnmount, markRaw, watch, nextTick } from 'vue'
import { showError } from '@nextcloud/dialogs/toast'
import { translate as t, translatePlural as n } from '@nextcloud/l10n'

import NcButton from '@nextcloud/vue/components/NcButton'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcActions from '@nextcloud/vue/components/NcActions'
import NcActionCheckbox from '@nextcloud/vue/components/NcActionCheckbox'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActionCaption from '@nextcloud/vue/components/NcActionCaption'
import NcActionSeparator from '@nextcloud/vue/components/NcActionSeparator'

import { OpenSheetMusicDisplay, TransposeCalculator } from 'opensheetmusicdisplay'
import { buildTimeline } from '../playback/Timeline.js'
import { ScorePlayer } from '../playback/ScorePlayer.js'
import { isMuseScoreFile, isGuitarProFile, needsConversion, formatName, convertToMusicXML, convertOnServer, getMuseScoreMajorVersion, ConverterUnavailableError, getCachedConversion, putCachedConversion } from '../utils/MuseScoreConverter'
import { valveTextsToFingerings } from '../utils/ScoreFixes.js'

import Play from 'vue-material-design-icons/Play.vue'
import Pause from 'vue-material-design-icons/Pause.vue'
import Stop from 'vue-material-design-icons/Stop.vue'
import Repeat from 'vue-material-design-icons/Repeat.vue'
import MagnifyPlusOutline from 'vue-material-design-icons/MagnifyPlusOutline.vue'
import MagnifyMinusOutline from 'vue-material-design-icons/MagnifyMinusOutline.vue'
import Tune from 'vue-material-design-icons/Tune.vue'
import Fullscreen from 'vue-material-design-icons/Fullscreen.vue'
import FullscreenExit from 'vue-material-design-icons/FullscreenExit.vue'
import Headphones from 'vue-material-design-icons/Headphones.vue'
import MenuOpen from 'vue-material-design-icons/MenuOpen.vue'
import { emit as emitEvent, subscribe, unsubscribe } from '@nextcloud/event-bus'
import VolumeOff from 'vue-material-design-icons/VolumeOff.vue'
import Eye from 'vue-material-design-icons/Eye.vue'
import EyeOff from 'vue-material-design-icons/EyeOff.vue'
import VolumeHigh from 'vue-material-design-icons/VolumeHigh.vue'
import Keyboard from 'vue-material-design-icons/Keyboard.vue'
import PlayCircleOutline from 'vue-material-design-icons/PlayCircleOutline.vue'
import Selection from 'vue-material-design-icons/Selection.vue'
import EyeSettingsOutline from 'vue-material-design-icons/EyeSettingsOutline.vue'
import ChevronUp from 'vue-material-design-icons/ChevronUp.vue'
import ChevronDown from 'vue-material-design-icons/ChevronDown.vue'
import Restore from 'vue-material-design-icons/Restore.vue'
import Metronome from 'vue-material-design-icons/Metronome.vue'
import MusicNoteOutline from 'vue-material-design-icons/MusicNoteOutline.vue'
import AccountMusic from 'vue-material-design-icons/AccountMusic.vue'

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

/** The theme's primary colour (Nextcloud CSS variable), for the score cursor */
/** [r, g, b] of a CSS colour written as #rgb, #rrggbb or rgb()/rgba(), or null */
function parseColor(value) {
	const v = (value || '').trim()
	let m = v.match(/^#([0-9a-f]{3})$/i)
	if (m) return m[1].split('').map(c => parseInt(c + c, 16))
	m = v.match(/^#([0-9a-f]{6})/i)
	if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16))
	m = v.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i)
	if (m) return [+m[1], +m[2], +m[3]]
	return null
}

/** Nextcloud is using a dark theme (its own setting, or the system's when the theme follows it) */
function isDarkTheme() {
	const rgb = parseColor(getComputedStyle(document.body).getPropertyValue('--color-main-background'))
	if (!rgb) return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
	const [r, g, b] = rgb
	return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.5
}

function themeTextColor() {
	return getComputedStyle(document.body).getPropertyValue('--color-main-text').trim() || '#ebebeb'
}

function themePrimaryColor() {
	const value = getComputedStyle(document.body).getPropertyValue('--color-primary-element').trim()
	return value || '#00679e'
}

export default {
	name: 'MusicViewer',
	components: {
		NcButton,
		NcLoadingIcon,
		NcActions,
		NcActionCheckbox,
		NcActionButton,
		NcActionCaption,
		NcActionSeparator,
		EyeSettingsOutline,
		ChevronUp,
		ChevronDown,
		Restore,
		Metronome,
		MusicNoteOutline,
		AccountMusic,
		Play,
		Pause,
		Stop,
		Repeat,
		MagnifyPlusOutline,
		MagnifyMinusOutline,
		Tune,
		Fullscreen,
		FullscreenExit,
		Headphones,
		MenuOpen,
		VolumeOff,
		Eye,
		EyeOff,
		VolumeHigh,
		Keyboard,
		PlayCircleOutline,
		Selection,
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
		// Library = Nextcloud's navigation: same state as NcAppNavigation (open on wide screens)
		const navOpen = ref(window.innerWidth >= 1024)
		const onNavigationToggled = ({ open }) => { navOpen.value = open }
		const toggleLibrary = () => emitEvent('toggle-navigation', { open: !navOpen.value })
		subscribe('navigation-toggled', onNavigationToggled)
		onBeforeUnmount(() => unsubscribe('navigation-toggled', onNavigationToggled))

		// iPhone Safari cannot show an element in full screen: no button there
		const fullscreenSupported = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled)
		// without the Fullscreen API (Safari on iPhone): the viewer fills the browser window instead
		const windowFullscreen = ref(false)
		const isMobile = window.innerWidth <= 768
		const zoomLevel = ref(isMobile ? 0.7 : 1.0)
		// the score follows Nextcloud's theme: light notes on the dark background in a dark theme
		const darkScore = ref(isDarkTheme())
		// lyrics and chord symbols: shown unless the user turned them off (remembered in this browser)
		const hasLyrics = ref(false)
		const hasChords = ref(false)
		const showLyrics = ref(localStorage.getItem('scores_show_lyrics') !== '0')
		const showChords = ref(localStorage.getItem('scores_show_chords') !== '0')
		// layout: the whole score on one line that scrolls sideways, and line breaks where the file has them
		const singleLine = ref(localStorage.getItem('scores_single_line') === '1')
		const breaksFromFile = ref(localStorage.getItem('scores_xml_breaks') === '1')
		// transposition of the notation in semitones (playback keeps the file's pitches)
		const transpose = ref(0)
		// practice: metronome, count-in, speed trainer and transposed sound (remembered in this browser)
		const stored = (key) => { try { return localStorage.getItem(key) === '1' } catch (e) { return false } }
		const metronomeOn = ref(stored('scores_metronome'))
		const countInOn = ref(stored('scores_count_in'))
		const speedTrainerOn = ref(stored('scores_speed_trainer'))
		const transposeSound = ref(stored('scores_transpose_sound'))
		const isFullscreen = ref(false)
		const currentTime = ref(0)
		const totalDuration = ref(0)
		const progressPercent = ref(0)
		const loopEnabled = ref(false)
		// a section of the score to repeat (measure indexes, inclusive); `sectionPending` is the first measure while choosing
		const sectionStart = ref(null)
		const sectionEnd = ref(null)
		const selectingSection = ref(false)
		const sectionPending = ref(null)
		const hasSection = computed(() => sectionStart.value !== null)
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
		const zoomDesc = ref(t('scores', 'Use the zoom buttons or the ↑ and ↓ keys to zoom in and out of the score.'))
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

		/**
		 * MuseScore → MusicXML. Files from MuseScore 1–3 are converted in the browser (webmscore);
		 * files from MuseScore 4, which webmscore cannot read, are converted on the server. If the
		 * browser conversion fails anyway, the server is tried too.
		 */
		/** Browser conversion, kept on the server so that the next opening skips the converter */
		const convertInBrowser = async (bytes) => {
			const xml = await convertToMusicXML(bytes, props.fileName)
			putCachedConversion(props.fileId, xml)
			return xml
		}

		const loadMuseScore = async (bytes) => {
			if (isGuitarProFile(props.fileName)) {
				return (await getCachedConversion(props.fileId)) ?? await convertInBrowser(bytes)
			}
			const major = await getMuseScoreMajorVersion(bytes, props.fileName)
			if (major >= 4) {
				try {
					return await convertOnServer(props.fileId)
				} catch (error) {
					// no MuseScore on the server: webmscore can still read some MuseScore 4 files
					if (!(error instanceof ConverterUnavailableError)) throw error
					try {
						return await convertToMusicXML(bytes, props.fileName)
					} catch (browserError) {
						throw error
					}
				}
			}
			const cached = await getCachedConversion(props.fileId)
			if (cached) return cached
			try {
				return await convertInBrowser(bytes)
			} catch (error) {
				console.warn('[Scores] Browser conversion failed, trying the server', error)
				return convertOnServer(props.fileId)
			}
		}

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
					// short part names on the systems after the first one
					drawPartAbbreviations: true,
					drawLyrics: showLyrics.value,
					renderSingleHorizontalStaffline: singleLine.value,
					newSystemFromXML: breaksFromFile.value,
					drawFingerings: true,
					drawMeasureNumbers: true,
					measureNumberInterval: 5,
					useXMLMeasureNumbers: true,
					drawingParameters: 'compacttight',
					// OSMD's followCursor scrolls every ancestor (also Nextcloud's page): see followCursor()
					followCursor: false,
					// the cursor in the theme's primary colour
					cursorsOptions: [{ type: 0, color: themePrimaryColor(), alpha: 0.35, follow: false }],
				})
				// fingerings in one small row above the staff (brass valve numbers, see ScoreFixes.js)
				instance.EngravingRules.FingeringPosition = 0 // PlacementEnum.Above
				instance.EngravingRules.FingeringPositionFromXML = false
				instance.EngravingRules.FingeringTextSize = 1.2
				instance.EngravingRules.RenderChordSymbols = showChords.value
				instance.TransposeCalculator = new TransposeCalculator()
				applyScoreColors(instance)
				// narrow screens: OSMD centres the title without regard to the composer on the right
				if (osmdContainer.value.clientWidth / zoomLevel.value < 1000) {
					instance.EngravingRules.SheetTitleHeight = 2.6
					instance.EngravingRules.SheetComposerHeight = 1.6
				}
				// phones: part names on the later systems would take a third of the width
				if (osmdContainer.value.clientWidth / zoomLevel.value < 600) {
					instance.EngravingRules.RenderPartAbbreviations = false
				}
				osmd.value = markRaw(instance)
				// for the tests (Playwright reads the layout from here)
				osmdContainer.value.__osmd = instance

				let xmlContent
				if (needsConversion(props.fileName)) {
					const binary = atob(props.fileContent)
					const bytes = Uint8Array.from(binary, c => c.charCodeAt(0))
					xmlContent = await loadMuseScore(bytes)
				} else {
					xmlContent = decodeScoreContent(props.fileContent)
				}

				// compressed MusicXML (.mxl) is still a zip here: OSMD unpacks it itself
				if (typeof xmlContent === 'string' && !xmlContent.startsWith('PK')) {
					xmlContent = valveTextsToFingerings(xmlContent)
				}
				await osmd.value.load(xmlContent)
				osmd.value.zoom = zoomLevel.value
				osmd.value.render()
				osmd.value.cursor?.show()
				watchScoreDrawing()

				totalMeasures.value = osmd.value.Sheet?.SourceMeasures?.length ?? 0
				detectTextLayers()
				if (localStorage.getItem('musicxmlviewer_welcome_shown') === 'true') {
					showWelcome.value = false
				}
				isLoaded.value = true

				// Timeline and samples are prepared right away, so that Play starts at once
				preparePromise = initializePlayback()
			} catch (error) {
				console.error('[Scores] Error loading score:', error)
				if (error instanceof ConverterUnavailableError) {
					showError(t('scores', 'This file was saved with MuseScore 4. Ask your administrator to install MuseScore on the server, or export the score as MusicXML.'), { timeout: -1 })
				} else {
					showError(t('scores', 'Failed to load the music score'))
				}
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
				// for the tests (Playwright reads the player's state from here)
				if (osmdContainer.value) osmdContainer.value.__player = player
				player.setVolume(volume.value / 100)
				player.setMetronome(metronomeOn.value)
				player.setSpeedTrainer(speedTrainerOn.value)
				// the speed trainer made a repeat faster: show the tempo heard
				player.onTempoFactor = (factor) => { tempo.value = Math.round(scoreTempo.value * factor) }
				applySection()

				mixerChannels.value = timeline.parts
					.filter(part => part.notes.size > 0)
					.map(part => ({
						index: part.index,
						name: part.name,
						state: InstrumentState.PLAY,
						visible: true,
						volume: 100,
						focus: false,
						// a staff with two or more voices (e.g. two players on one staff): one mixer row each
						voices: (part.voices ?? []).length > 1
							? part.voices.map(v => ({ index: v.index, state: InstrumentState.PLAY, visible: true }))
							: [],
					}))

				await player.prepare((done, total) => {
					if (total) addDebugInfo(`Samples ${done}/${total}`)
				})
				if (transposeSound.value && transpose.value) await player.setPitchShift(transpose.value)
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

		/**
		 * Follow the music: when the cursor moves to another system (the group of staves played
		 * together), that system's first staff goes to the top of the score area. Only the score
		 * area scrolls, never Nextcloud's page.
		 */
		let lastSystemTop = null
		let lastLineLeft = null
		const followCursor = () => {
			const element = osmd.value?.cursor?.cursorElement
			const viewer = osmdContainer.value?.closest('.sheet-viewer')
			if (!element || !viewer) return
			const box = element.getBoundingClientRect()
			if (box.height === 0) return
			if (singleLine.value) {
				// one line: when the cursor passes three quarters of the view, it goes back to a quarter
				const left = box.left - viewer.getBoundingClientRect().left + viewer.scrollLeft
				if (lastLineLeft !== null && Math.abs(left - lastLineLeft) < 1) return
				lastLineLeft = left
				const visible = left - viewer.scrollLeft
				if (visible < 0 || visible > viewer.clientWidth * 0.75) {
					viewer.scrollTo({ left: Math.max(0, left - viewer.clientWidth * 0.25), behavior: 'smooth' })
				}
				return
			}
			// position of the system in the scrolled content (independent of a scroll in progress)
			const systemTop = box.top - viewer.getBoundingClientRect().top + viewer.scrollTop
			if (lastSystemTop !== null && Math.abs(systemTop - lastSystemTop) < 2) return
			lastSystemTop = systemTop
			// room above the first staff for notes on two ledger lines: 2.5 staff spaces
			// (one OSMD unit = one staff space = 10 px at zoom 1) plus a small margin
			const headroom = Math.round(25 * (osmd.value.zoom || 1)) + 8
			const target = Math.max(0, systemTop - headroom)
			if (Math.abs(viewer.scrollTop - target) > 2) viewer.scrollTo({ top: target, behavior: 'smooth' })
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
			// back at the beginning: show the top of the score again (title included)
			lastSystemTop = null
			lastLineLeft = null
			osmdContainer.value?.closest('.sheet-viewer')?.scrollTo({ top: 0, left: 0, behavior: 'smooth' })
		}

		const handleEnd = () => {
			isPlaying.value = false
			stopProgressTracking()
			resetPosition()
			if (loopEnabled.value) {
				// the whole piece again: the speed trainer makes it a little faster, up to the written tempo
				const factor = tempoFactor()
				if (speedTrainerOn.value && factor < 1 - 1e-9) {
					tempo.value = Math.round(scoreTempo.value * Math.min(1, factor + 0.05))
					updateTempo()
				}
				play()
			} else {
				releaseWakeLock()
			}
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

		/** Keep the screen on while the music plays (a phone or tablet on the music stand) */
		let wakeLock = null
		const acquireWakeLock = async () => {
			try {
				if (!navigator.wakeLock || wakeLock || document.visibilityState !== 'visible') return
				wakeLock = await navigator.wakeLock.request('screen')
				wakeLock.addEventListener?.('release', () => { wakeLock = null })
			} catch (error) {
				wakeLock = null // refused (battery saver, not allowed): not a problem
			}
		}
		const releaseWakeLock = () => {
			const lock = wakeLock
			wakeLock = null
			lock?.release?.().catch(() => {})
		}

		/** The Play button and the Space bar: with the count-in, if it is on */
		const startPlayback = () => play({ countIn: countInOn.value })

		const play = async ({ countIn = false } = {}) => {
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
				const range = loopEnabled.value ? sectionRange() : null
				if (range && (player.position < range.startIndex || player.position >= range.endIndex)) {
					player.position = range.startIndex
					handleStep(range.startIndex)
				}
				await player.play(undefined, { countIn })
				isPlaying.value = true
				startProgressTracking()
				acquireWakeLock()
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
			releaseWakeLock()
		}

		const togglePlayback = async () => {
			if (isPlaying.value) pause()
			else await startPlayback()
		}

		const stop = () => {
			if (!player) return
			player.stop()
			isPlaying.value = false
			stopProgressTracking()
			resetPosition()
			releaseWakeLock()
		}

		const toggleLoop = () => {
			loopEnabled.value = !loopEnabled.value
			applySection()
		}

		const toggleMixer = () => {
			showMixer.value = !showMixer.value
		}

		const applyMixer = () => {
			if (!player) return
			const soloActive = mixerChannels.value.some(c => c.state === InstrumentState.SOLO)
			for (const channel of mixerChannels.value) {
				const audible = soloActive ? channel.state === InstrumentState.SOLO : channel.state !== InstrumentState.MUTE
				player.setPartGain(channel.index, audible ? (channel.volume ?? 100) / 100 : 0)
				// voices: a soloed voice silences the other voices of its part
				const voiceSolo = channel.voices.some(v => v.state === InstrumentState.SOLO)
				for (const v of channel.voices) {
					const voiceAudible = voiceSolo ? v.state === InstrumentState.SOLO : v.state !== InstrumentState.MUTE
					player.setVoiceGain(channel.index, v.index, voiceAudible ? 1 : 0)
				}
			}
		}

		const remember01 = (key, value) => {
			try { localStorage.setItem(key, value ? '1' : '0') } catch (e) {}
		}
		const setMetronome = (value) => {
			metronomeOn.value = value
			remember01('scores_metronome', value)
			player?.setMetronome(value)
		}
		const setCountIn = (value) => {
			countInOn.value = value
			remember01('scores_count_in', value)
		}
		const setSpeedTrainer = (value) => {
			speedTrainerOn.value = value
			remember01('scores_speed_trainer', value)
			player?.setSpeedTrainer(value)
		}

		/** Volume of a part (0..100), on top of Solo/Mute */
		const setPartVolume = (arrayIndex, value) => {
			const level = Math.max(0, Math.min(100, Number(value) || 0))
			mixerChannels.value = mixerChannels.value.map((c, i) => i !== arrayIndex ? c : { ...c, volume: level })
			applyMixer()
		}

		/** My part: this part at full volume, the others softer; again: all parts the same */
		const MY_PART_OTHERS = 35
		const toggleFocus = (arrayIndex) => {
			const on = !mixerChannels.value[arrayIndex]?.focus
			mixerChannels.value = mixerChannels.value.map((c, i) => ({
				...c,
				focus: on && i === arrayIndex,
				volume: !on || i === arrayIndex ? 100 : MY_PART_OTHERS,
			}))
			applyMixer()
		}

		/** The next note of a part from the current position, alone (also when the part is muted) */
		const playStartingNote = async (arrayIndex) => {
			const channel = mixerChannels.value[arrayIndex]
			if (!channel) return
			const unlocking = audioContext.value ? unlockAudio() : null
			if (!player) await (preparePromise ?? initializePlayback())
			if (!player) return
			await (unlocking ?? unlockAudio())
			await player.playStartingNote(channel.index, player.currentScoreTime)
		}

		const setTransposeSound = async (value) => {
			transposeSound.value = value
			remember01('scores_transpose_sound', value)
			await player?.setPitchShift(value ? transpose.value : 0)
		}

		/** Solo, Mute or eye of one voice of a part */
		const updateVoice = (arrayIndex, voiceArrayIndex, change) => {
			mixerChannels.value = mixerChannels.value.map((c, i) => i !== arrayIndex ? c : {
				...c,
				voices: c.voices.map((v, j) => j !== voiceArrayIndex ? v : { ...v, ...change(v) }),
			})
		}
		const toggleVoiceSolo = (arrayIndex, voiceArrayIndex) => {
			updateVoice(arrayIndex, voiceArrayIndex, v => ({ state: v.state === InstrumentState.SOLO ? InstrumentState.PLAY : InstrumentState.SOLO }))
			applyMixer()
		}
		const toggleVoiceMute = (arrayIndex, voiceArrayIndex) => {
			updateVoice(arrayIndex, voiceArrayIndex, v => ({ state: v.state === InstrumentState.MUTE ? InstrumentState.PLAY : InstrumentState.MUTE }))
			applyMixer()
		}
		const toggleVoiceVisible = (arrayIndex, voiceArrayIndex) => {
			updateVoice(arrayIndex, voiceArrayIndex, v => ({ visible: !v.visible }))
			scheduleVisibleParts()
		}
		const isVoiceAudible = (channel, v) => {
			if (!isAudible(channel)) return false
			const voiceSolo = channel.voices.some(x => x.state === InstrumentState.SOLO)
			return voiceSolo ? v.state === InstrumentState.SOLO : v.state !== InstrumentState.MUTE
		}

		/** Solo: only the soloed parts sound (several parts can be soloed together) */
		const toggleSolo = (arrayIndex) => {
			mixerChannels.value = mixerChannels.value.map((c, i) => i !== arrayIndex ? c : {
				...c,
				state: c.state === InstrumentState.SOLO ? InstrumentState.PLAY : InstrumentState.SOLO,
			})
			applyMixer()
		}

		/** Mute: silence a part, e.g. to play it yourself over the others */
		const toggleMute = (arrayIndex) => {
			mixerChannels.value = mixerChannels.value.map((c, i) => i !== arrayIndex ? c : {
				...c,
				state: c.state === InstrumentState.MUTE ? InstrumentState.PLAY : InstrumentState.MUTE,
			})
			applyMixer()
		}

		const isAudible = (channel) => {
			const soloActive = mixerChannels.value.some(c => c.state === InstrumentState.SOLO)
			return soloActive ? channel.state === InstrumentState.SOLO : channel.state !== InstrumentState.MUTE
		}

		/** Eye button: show or hide a part on the page (independent of what you hear) */
		const toggleVisible = (arrayIndex) => {
			mixerChannels.value = mixerChannels.value.map((c, i) => i !== arrayIndex ? c : { ...c, visible: !c.visible })
			scheduleVisibleParts()
		}

		/**
		 * The page shows the parts whose eye is on; the others are hidden and the page is laid out
		 * again. If every part is hidden, the whole score is shown. Instruments are matched by
		 * index (timeline parts = Sheet.Instruments). Returns true when the visibility changed and a render is needed.
		 */
		const applyVisibleParts = () => {
			const instruments = osmd.value?.Sheet?.Instruments
			if (!instruments) return false
			const shown = new Set(mixerChannels.value.filter(c => c.visible).map(c => c.index))
			// nothing hidden, or nothing left to show: the whole score, as written
			const showAll = shown.size === 0 || shown.size === mixerChannels.value.length
			let changed = false
			instruments.forEach((instrument, index) => {
				// while parts are hidden, empty staves (parts with no notes, not in the mixer) go too
				const visible = showAll || shown.has(index)
				if (instrument.Visible !== visible) {
					instrument.Visible = visible
					changed = true
				}
			})
			// voices of a part: those whose eye is off are hidden (all of them off: the whole part)
			for (const channel of mixerChannels.value) {
				const anyShown = channel.voices.some(v => v.visible)
				for (const v of channel.voices) {
					const voice = instruments[channel.index]?.Voices?.[v.index]
					const visible = v.visible || !anyShown
					if (voice && voice.Visible !== visible) {
						voice.Visible = visible
						changed = true
					}
				}
			}
			return changed
		}

		// several Solo/Mute clicks in a row: one render
		let visibleTimer = null
		const scheduleVisibleParts = () => {
			clearTimeout(visibleTimer)
			visibleTimer = setTimeout(() => {
				if (applyVisibleParts()) rerender()
			}, 300)
		}

		/** Name and format of the open score, for the playback bar */
		const scoreName = computed(() => (props.fileName || '').replace(/\.(mxml|xml|musicxml|mxl|mscz|mscx)$/i, ''))
		const formatLabel = computed(() => {
			const name = (props.fileName || '').toLowerCase()
			const converted = formatName(name)
			if (converted) return converted
			if (name.endsWith('.mxl')) return t('scores', 'MusicXML, compressed')
			return 'MusicXML'
		})

		/** Click on the progress bar: jump to that point of the score (start of the nearest step) */
		const seekFromPointer = async (event) => {
			if (!osmd.value) return
			if (!player) await (preparePromise ?? initializePlayback())
			if (!player || !timeline?.steps.length) return
			const rect = event.currentTarget.getBoundingClientRect()
			const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
			const target = fraction * timeline.duration
			const steps = timeline.steps
			let step = 0
			while (step + 1 < steps.length && steps[step + 1].time <= target) step++
			await player.seek(step)
			handleStep(step)
			updateProgress()
		}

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

		/* ------------------------------------------------ click on a measure · section ------ */

		/**
		 * Box of every measure on the page, in the score SVG's own units (its viewBox: one staff space = 10,
		 * the zoom only scales the whole SVG): all visible staves of the system
		 */
		const measureBoxes = () => {
			const list = osmd.value?.GraphicSheet?.MeasureList
			if (!list) return []
			const unit = 10
			return list.map(staves => {
				let x0 = Infinity
				let x1 = -Infinity
				let y0 = Infinity
				let y1 = -Infinity
				for (const gm of staves) {
					if (!gm || gm.ParentStaff?.ParentInstrument?.Visible === false) continue
					const box = gm.PositionAndShape
					if (!box) continue
					x0 = Math.min(x0, box.AbsolutePosition.x * unit)
					x1 = Math.max(x1, (box.AbsolutePosition.x + box.Size.width) * unit)
					// vertically the staff lines, not the measure's extent (a high or low note would stretch it)
					const line = gm.ParentStaffLine?.PositionAndShape ?? box
					y0 = Math.min(y0, line.AbsolutePosition.y * unit)
					y1 = Math.max(y1, (line.AbsolutePosition.y + (gm.ParentStaffLine ? 4 : line.Size.height)) * unit)
				}
				return x0 < x1 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null
			})
		}

		/** The measure under a click (index in the score), or -1 */
		const measureAtPoint = (clientX, clientY) => {
			const svg = osmdContainer.value?.querySelector('svg')
			if (!svg) return -1
			const rect = svg.getBoundingClientRect()
			// screen pixels -> SVG units
			const scale = svg.viewBox?.baseVal?.width ? svg.viewBox.baseVal.width / rect.width : 1
			const x = (clientX - rect.left) * scale
			const y = (clientY - rect.top) * scale
			const boxes = measureBoxes()
			// a little vertical margin: the gap between two staves of a system counts too
			const margin = 6
			return boxes.findIndex(b => b && x >= b.x && x <= b.x + b.width && y >= b.y - margin && y <= b.y + b.height + margin)
		}

		/** Steps of the section in timeline order (first pass): { startIndex, endIndex (exclusive), start, end (score seconds) } */
		const sectionRange = () => {
			if (!timeline || sectionStart.value === null || sectionPending.value !== null) return null
			const first = Math.min(sectionStart.value, sectionEnd.value)
			const last = Math.max(sectionStart.value, sectionEnd.value)
			const steps = timeline.steps
			const inside = (i) => steps[i].measureIndex >= first && steps[i].measureIndex <= last
			const startIndex = steps.findIndex((s, i) => inside(i))
			if (startIndex < 0) return null
			let j = startIndex
			while (j + 1 < steps.length && inside(j + 1) && steps[j + 1].measureIndex >= steps[j].measureIndex) j++
			const endIndex = j + 1
			return {
				startIndex,
				endIndex,
				start: steps[startIndex].time,
				end: steps[endIndex]?.time ?? timeline.duration,
			}
		}

		/** The player repeats the section while Loop is on */
		const applySection = () => {
			if (!player) return
			const range = loopEnabled.value ? sectionRange() : null
			player.setLoop(range)
		}

		/** Highlight of the section on the page: rectangles in the score's SVG, under the notes */
		const drawSection = () => {
			const svg = osmdContainer.value?.querySelector('svg')
			if (!svg) return
			svg.querySelector('g.scores-section')?.remove()
			if (sectionStart.value === null || !osmd.value) return
			const boxes = measureBoxes()
			const first = Math.min(sectionStart.value, sectionEnd.value)
			const last = Math.max(sectionStart.value, sectionEnd.value)
			const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g')
			layer.setAttribute('class', 'scores-section')
			layer.setAttribute('pointer-events', 'none')
			for (let i = first; i <= last; i++) {
				const b = boxes[i]
				if (!b) continue
				const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
				const pad = 4
				rect.setAttribute('x', String(b.x))
				rect.setAttribute('y', String(b.y - pad))
				rect.setAttribute('width', String(b.width))
				rect.setAttribute('height', String(b.height + 2 * pad))
				rect.setAttribute('fill', themePrimaryColor())
				rect.setAttribute('fill-opacity', sectionPending.value !== null ? '0.28' : '0.16')
				layer.appendChild(rect)
			}
			svg.insertBefore(layer, svg.firstChild)
		}

		let sectionObserver = null
		let sectionDrawTimer = null
		const watchScoreDrawing = () => {
			// the page is drawn again (zoom, window size, parts shown): the highlight goes with it
			if (sectionObserver || !osmdContainer.value) return
			sectionObserver = new MutationObserver(() => {
				clearTimeout(sectionDrawTimer)
				sectionDrawTimer = setTimeout(drawSection, 50)
			})
			sectionObserver.observe(osmdContainer.value, { childList: true })
		}

		const clearSection = () => {
			sectionStart.value = null
			sectionEnd.value = null
			sectionPending.value = null
			selectingSection.value = false
			applySection()
			drawSection()
		}

		const setSection = async (a, b) => {
			sectionStart.value = Math.min(a, b)
			sectionEnd.value = Math.max(a, b)
			sectionPending.value = null
			selectingSection.value = false
			// choosing a section means repeating it
			loopEnabled.value = true
			applySection()
			drawSection()
			const range = sectionRange()
			if (range && player) {
				await player.seek(range.startIndex)
				handleStep(range.startIndex)
				updateProgress()
			}
		}

		const toggleSection = () => {
			if (selectingSection.value || hasSection.value) clearSection()
			else selectingSection.value = true
		}

		const sectionHint = computed(() => {
			if (selectingSection.value) {
				return sectionPending.value === null
					? t('scores', 'Click the first measure of the section')
					: t('scores', 'Click the last measure of the section')
			}
			if (sectionStart.value === null) return ''
			return sectionStart.value === sectionEnd.value
				? t('scores', 'Section: measure {number}', { number: sectionStart.value + 1 })
				: t('scores', 'Section: measures {first}–{last}', { first: sectionStart.value + 1, last: sectionEnd.value + 1 })
		})

		let lastClickedMeasure = null
		/** Click on the score: start from that measure; Shift+click or the Section button choose a section to repeat */
		const onScoreClick = async (event) => {
			if (!isLoaded.value || !osmd.value || event.button > 0) return
			// a click that ended a text selection or a drag is not a choice
			if (String(window.getSelection?.() ?? '').length > 0) return
			const measure = measureAtPoint(event.clientX, event.clientY)
			if (measure < 0) return
			if (selectingSection.value) {
				if (sectionPending.value === null) {
					sectionPending.value = measure
					sectionStart.value = measure
					sectionEnd.value = measure
					drawSection()
				} else {
					await setSection(sectionPending.value, measure)
				}
				return
			}
			if (event.shiftKey && lastClickedMeasure !== null) {
				await setSection(lastClickedMeasure, measure)
				return
			}
			lastClickedMeasure = measure
			if (hasSection.value && (measure < Math.min(sectionStart.value, sectionEnd.value) || measure > Math.max(sectionStart.value, sectionEnd.value))) {
				// outside the section: back to the whole score
				clearSection()
			}
			await navigateToMeasure(measure)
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

		/** While typing: apply the tempo as soon as it is a valid value (no need for Enter) */
		let tempoTimer = null
		const updateTempoLive = () => {
			clearTimeout(tempoTimer)
			tempoTimer = setTimeout(() => {
				const value = Number(tempo.value)
				if (Number.isFinite(value) && value >= TEMPO_MIN && value <= TEMPO_MAX) updateTempo()
			}, 350)
		}

		const updateVolume = () => {
			player?.setVolume(Math.max(0, Math.min(100, volume.value)) / 100)
		}

		let zoomTimer = null
		const applyZoom = (value) => {
			if (!osmd.value) return
			zoomLevel.value = Math.round(Math.max(0.5, Math.min(3, value)) * 10) / 10
			osmd.value.zoom = zoomLevel.value
			// several clicks in a row: one render
			clearTimeout(zoomTimer)
			zoomTimer = setTimeout(rerender, isPlaying.value ? 250 : 0)
		}

		/**
		 * Pinch with two fingers: the score is scaled on screen while the fingers move, and laid out
		 * again at the new zoom when they leave (the browser's own page zoom is kept out of the score).
		 */
		let pinch = null
		const fingerDistance = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY)
		const onPinchStart = (event) => {
			if (event.touches.length !== 2 || !osmd.value || !osmdContainer.value) return
			const box = osmdContainer.value.getBoundingClientRect()
			const midX = (event.touches[0].clientX + event.touches[1].clientX) / 2 - box.left
			const midY = (event.touches[0].clientY + event.touches[1].clientY) / 2 - box.top
			pinch = { distance: fingerDistance(event.touches), zoom: zoomLevel.value, scale: 1 }
			osmdContainer.value.style.transformOrigin = `${midX}px ${midY}px`
		}
		const onPinchMove = (event) => {
			if (!pinch || event.touches.length !== 2) return
			event.preventDefault()
			const ratio = fingerDistance(event.touches) / pinch.distance
			const target = Math.max(0.5, Math.min(3, pinch.zoom * ratio))
			pinch.scale = target / pinch.zoom
			osmdContainer.value.style.transform = `scale(${pinch.scale})`
		}
		const onPinchEnd = (event) => {
			if (!pinch || event.touches.length >= 2) return
			const { zoom, scale } = pinch
			pinch = null
			osmdContainer.value.style.transform = ''
			osmdContainer.value.style.transformOrigin = ''
			if (Math.abs(scale - 1) > 0.04) applyZoom(zoom * scale)
		}

		/** Notes, labels and lines in the theme's text colour on a dark theme; the page stays transparent (the cursor is drawn behind it) */
		const applyScoreColors = (instance) => {
			darkScore.value = isDarkTheme()
			instance.EngravingRules.applyDefaultColorMusic(darkScore.value ? themeTextColor() : '#000000')
			instance.EngravingRules.PageBackgroundColor = undefined
		}

		/** Whether the score has lyrics and chord symbols: the View menu offers only what is there */
		const detectTextLayers = () => {
			let lyrics = false
			let chords = false
			for (const measure of osmd.value?.Sheet?.SourceMeasures ?? []) {
				for (const container of measure.VerticalSourceStaffEntryContainers ?? []) {
					for (const entry of container.StaffEntries ?? []) {
						if (!entry) continue
						if (entry.ChordContainers?.length) chords = true
						for (const voiceEntry of entry.VoiceEntries ?? []) {
							const le = voiceEntry.LyricsEntries
							const count = typeof le?.size === 'function' ? le.size() : (le?.size ?? le?.length ?? 0)
							if (count > 0) lyrics = true
						}
					}
				}
				if (lyrics && chords) break
			}
			hasLyrics.value = lyrics
			hasChords.value = chords
		}

		const setShowLyrics = async (value) => {
			showLyrics.value = value
			try { localStorage.setItem('scores_show_lyrics', value ? '1' : '0') } catch (e) {}
			if (!osmd.value) return
			osmd.value.EngravingRules.RenderLyrics = value
			// lyrics and chord symbols are laid out when the drawing is built, not at each render
			osmd.value.updateGraphic()
			await rerender()
		}

		const setShowChords = async (value) => {
			showChords.value = value
			try { localStorage.setItem('scores_show_chords', value ? '1' : '0') } catch (e) {}
			if (!osmd.value) return
			osmd.value.EngravingRules.RenderChordSymbols = value
			// lyrics and chord symbols are laid out when the drawing is built, not at each render
			osmd.value.updateGraphic()
			await rerender()
		}

		const remember = (key, value) => {
			try { localStorage.setItem(key, value ? '1' : '0') } catch (e) {}
		}

		/** Back to the top left of the score after a change of layout */
		const scrollToStart = () => {
			lastSystemTop = null
			lastLineLeft = null
			osmdContainer.value?.closest('.sheet-viewer')?.scrollTo({ top: 0, left: 0 })
		}

		const setSingleLine = async (value) => {
			singleLine.value = value
			remember('scores_single_line', value)
			if (!osmd.value) return
			osmd.value.EngravingRules.RenderSingleHorizontalStaffline = value
			osmd.value.updateGraphic()
			scrollToStart()
			await nextTick()
			await rerender()
		}

		const setBreaksFromFile = async (value) => {
			breaksFromFile.value = value
			remember('scores_xml_breaks', value)
			if (!osmd.value) return
			osmd.value.EngravingRules.NewSystemAtXMLNewSystemAttribute = value
			osmd.value.updateGraphic()
			await rerender()
		}

		/** Notation only: what is heard stays at the file's pitch */
		const setTranspose = async (semitones) => {
			const value = Math.max(-12, Math.min(12, semitones))
			if (value === transpose.value || !osmd.value?.Sheet) return
			transpose.value = value
			osmd.value.Sheet.Transpose = value
			osmd.value.updateGraphic()
			if (transposeSound.value) player?.setPitchShift(value)
			await rerender()
		}
		const transposeLabel = computed(() => transpose.value === 0
			? t('scores', 'Transposition: none')
			: n('scores', 'Transposition: {value} semitone', 'Transposition: {value} semitones', Math.abs(transpose.value),
				{ value: (transpose.value > 0 ? '+' : '−') + Math.abs(transpose.value) }))

		// the system's colour scheme changed (Nextcloud's default theme follows it)
		const colorScheme = window.matchMedia?.('(prefers-color-scheme: dark)')
		const onColorSchemeChange = () => {
			// Nextcloud updates its CSS variables first
			setTimeout(async () => {
				if (!osmd.value || isDarkTheme() === darkScore.value) return
				applyScoreColors(osmd.value)
				await rerender()
			}, 100)
		}

		/** Lay the score out again (zoom, parts shown) and put the cursor back on the same note */
		const rerender = async () => {
			if (!osmd.value) return
			// a render blocks the page for a moment: pause the audio around it and go on from the
			// same point, instead of a gap or a burst of late notes
			const wasPlaying = isPlaying.value
			if (wasPlaying) pause()
			osmd.value.render()
			osmd.value.cursor?.show()
			lastSystemTop = null
			if (player && timeline) handleStep(player.position ?? 0)
			if (wasPlaying) await play()
		}

		const zoomIn = () => applyZoom(zoomLevel.value + 0.1)
		const zoomOut = () => applyZoom(zoomLevel.value - 0.1)

		/** Fill the browser window (Nextcloud's header and the library hidden): the fallback for full screen */
		const toggleWindowFullscreen = async (on) => {
			const before = osmdContainer.value?.clientWidth
			windowFullscreen.value = on
			isFullscreen.value = on
			// Nextcloud's content area blurs and clips what it holds: lifted meanwhile (src/css/main.scss)
			document.body.classList.toggle('scores-window-fullscreen', on)
			await nextTick()
			// a wider score area (the library was open): lay the score out again
			if (osmdContainer.value && osmdContainer.value.clientWidth !== before) await rerender()
		}

		const toggleFullscreen = async () => {
			if (windowFullscreen.value || !fullscreenSupported) {
				await toggleWindowFullscreen(!windowFullscreen.value)
				return
			}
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
				// refused by the browser: fill the window instead
				console.error('[Scores] Error toggling fullscreen:', error)
				if (!isFullscreen.value) await toggleWindowFullscreen(true)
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
			} else if (e.key === 'Escape' && (selectingSection.value || hasSection.value)) {
				clearSection()
			} else if (e.key === 'Escape' && windowFullscreen.value) {
				toggleWindowFullscreen(false)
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
			// the browser drops the wake lock when the page is hidden
			if (document.visibilityState === 'visible' && isPlaying.value) acquireWakeLock()
		}

		const cleanup = () => {
			isCleaningUp.value = true
			releaseWakeLock()
			clearTimeout(visibleTimer)
			clearTimeout(zoomTimer)
			clearTimeout(sectionDrawTimer)
			sectionObserver?.disconnect()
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
			colorScheme?.addEventListener?.('change', onColorSchemeChange)
		})

		onBeforeUnmount(() => {
			cleanup()
			document.body.classList.remove('scores-window-fullscreen')
			window.removeEventListener('keydown', handleKeyboard)
			document.removeEventListener('fullscreenchange', handleFullscreenChange)
			document.removeEventListener('webkitfullscreenchange', handleFullscreenChange)
			document.removeEventListener('visibilitychange', handleVisibilityChange)
			colorScheme?.removeEventListener?.('change', onColorSchemeChange)
		})

		return {
			osmdContainer,
			darkScore,
			hasLyrics,
			hasChords,
			showLyrics,
			showChords,
			setShowLyrics,
			onPinchStart,
			onPinchMove,
			onPinchEnd,
			metronomeOn,
			countInOn,
			speedTrainerOn,
			transposeSound,
			setMetronome,
			setCountIn,
			setSpeedTrainer,
			setTransposeSound,
			setPartVolume,
			toggleFocus,
			playStartingNote,
			startPlayback,
			toggleVoiceSolo,
			toggleVoiceMute,
			toggleVoiceVisible,
			isVoiceAudible,
			setShowChords,
			singleLine,
			breaksFromFile,
			transpose,
			transposeLabel,
			setSingleLine,
			setBreaksFromFile,
			setTranspose,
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
			hasSection,
			selectingSection,
			sectionHint,
			toggleSection,
			onScoreClick,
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
			toggleSolo,
			toggleMute,
			toggleVisible,
			isAudible,
			scoreName,
			formatLabel,
			seekFromPointer,
			fullscreenSupported,
			windowFullscreen,
			navOpen,
			toggleLibrary,
			t,
			closeWelcome,
			nextMeasure,
			prevMeasure,
			updateTempo,
			updateTempoLive,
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
/* full screen without the Fullscreen API: the viewer covers the whole browser window */
.music-viewer.music-viewer--window-fullscreen {
	position: fixed;
	inset: 0;
	z-index: 10010;
	height: 100vh;
	height: 100dvh;
	padding-top: env(safe-area-inset-top);
	padding-bottom: env(safe-area-inset-bottom);
}

.music-viewer {
	display: flex;
	flex-direction: column;
	/* never wider than the app content: the score is drawn for the width it gets */
	flex: 1 1 auto;
	width: 100%;
	min-width: 0;
	/* the height of the app content (below Nextcloud's header), not of the whole window */
	height: 100%;
	min-height: 0;
	margin: 0;
	padding: 0;
	background-color: var(--color-main-background);
	overflow: hidden;
}

/* ---------------------------------------------------------------- playback bar --- */

.playback-controls {
	position: sticky;
	top: 0;
	z-index: 100;
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px 16px;
	box-sizing: border-box;
	width: 100%;
	min-height: calc(var(--default-clickable-area, 34px) + 16px);
	padding: 8px 12px;
	background-color: var(--color-main-background);
	border-bottom: 1px solid var(--color-border);
}

/* Touch screens: 44 px targets for every control of the bar */
@media (pointer: coarse) {
	.playback-controls {
		--default-clickable-area: 44px;
	}
}

.library-toggle {
	flex: 0 0 auto;
	margin-inline-end: -8px;
}

.transport,
.view {
	display: flex;
	align-items: center;
	gap: 4px;
	flex: 0 0 auto;
}

/* mixer, zoom and full screen at the right end of the bar */
.view {
	margin-inline-start: auto;
}

/* Position: title of the score, progress bar, time and measure */
.position {
	display: flex;
	flex-direction: column;
	gap: 4px;
	flex: 1 1 220px;
	min-width: 0;
	max-width: 480px;
}

.position__title {
	display: flex;
	align-items: baseline;
	gap: 8px;
	min-width: 0;
	line-height: 1.2;
}

.position__name {
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	font-weight: bold;
	color: var(--color-main-text);
}

.position__format {
	flex-shrink: 0;
	font-size: 13px;
	color: var(--color-text-maxcontrast);
}

.position__bar {
	position: relative;
	height: 8px;
	border-radius: 4px;
	background-color: var(--color-background-darker);
	cursor: pointer;
	overflow: hidden;
}

/* a taller invisible hit area than the visible bar */
.position__bar::before {
	content: '';
	position: absolute;
	inset: -8px 0;
}

.position__bar:focus-visible {
	outline: 2px solid var(--color-primary-element);
	outline-offset: 3px;
}

.position__fill {
	height: 100%;
	border-radius: 4px;
	background-color: var(--color-primary-element);
}

.position__time {
	display: flex;
	justify-content: space-between;
	gap: 8px;
	font-size: 13px;
	line-height: 1.2;
	color: var(--color-text-maxcontrast);
	font-variant-numeric: tabular-nums;
}

.position__measure {
	color: var(--color-main-text);
}

.position__section {
	color: var(--color-primary-element);
	font-weight: 600;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

/* Tempo and volume */
.fields {
	display: flex;
	align-items: center;
	gap: 12px;
	flex: 0 0 auto;
}

.field {
	display: flex;
	align-items: center;
	gap: 6px;
}

.field__label {
	font-size: 13px;
	color: var(--color-text-maxcontrast);
}

.field__label--icon {
	display: none;
}

.field__input {
	box-sizing: border-box;
	width: 64px;
	height: var(--default-clickable-area, 34px);
	min-height: 0;
	margin: 0;
	padding: 0 6px;
	border: 2px solid var(--color-border-maxcontrast);
	border-radius: var(--border-radius-element, var(--border-radius-large));
	background-color: var(--color-main-background);
	color: var(--color-main-text);
	font-size: var(--default-font-size, 15px);
	text-align: center;
	font-variant-numeric: tabular-nums;
}

/* no spin buttons: they hide the digits in a narrow field (type, or use ↑/↓ in the field) */
.field__input {
	-moz-appearance: textfield;
	appearance: textfield;
}

.field__input::-webkit-inner-spin-button,
.field__input::-webkit-outer-spin-button {
	margin: 0;
	-webkit-appearance: none;
}

.field__input:hover:not(:disabled) {
	border-color: var(--color-primary-element);
}

.field__input:focus-visible {
	outline: 2px solid var(--color-primary-element);
	outline-offset: 2px;
}

.view__zoom {
	min-width: 44px;
	font-size: 13px;
	text-align: center;
	color: var(--color-text-maxcontrast);
	font-variant-numeric: tabular-nums;
}

/* Mixer: one row per part */
.mixer {
	display: flex;
	flex-wrap: wrap;
	gap: 4px 32px;
	flex-basis: 100%;
	max-height: 40vh;
	overflow-y: auto;
	padding-top: 8px;
	border-top: 1px solid var(--color-border);
}

.mixer__part {
	display: flex;
	align-items: center;
	gap: 0;
	min-width: 0;
}

/* name followed right away by its Solo and Mute icons */
.mixer__name {
	flex: 0 1 auto;
	max-width: 16em;
	min-width: 0;
	margin-inline-end: 4px;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	color: var(--color-main-text);
}

.mixer__volume {
	width: 72px;
	margin-inline-start: 4px;
	accent-color: var(--color-primary-element);
}

.mixer__spacer {
	display: none;
}

.mixer__part--voice .mixer__name {
	padding-inline-start: 12px;
	border-inline-start: 2px solid var(--color-border-dark);
	font-size: 0.92em;
}

.mixer__part.is-hidden .mixer__name {
	font-style: italic;
	opacity: 0.7;
}

.mixer__part.is-silent .mixer__name {
	color: var(--color-text-maxcontrast);
	text-decoration: line-through;
}

/* ---------------------------------------------------------------- score ----------- */

.sheet-viewer {
	/* pinch-zoom is handled by the app (onPinch*): the page itself only scrolls */
	touch-action: pan-x pan-y;
	flex: 1;
	min-width: 0;
	min-height: 0;
	overflow-x: hidden;
	overflow-y: auto;
	padding: 0 20px 20px;
	background-color: var(--color-background-dark);
}

/* the score is printed music: a white sheet in every theme. The sheet is the container, not
   the SVG: OSMD draws the cursor behind the SVG (negative z-index), inside this stacking
   context, so the SVG must stay transparent */
.osmd-container {
	position: relative;
	z-index: 0;
	isolation: isolate;
	box-sizing: border-box;
	width: 100%;
	min-height: 800px;
	padding: 0;
	background-color: #fff;
	border: 1px solid var(--color-border);
	border-radius: var(--border-radius-large);
}

/* one line: the score is wider than the view and scrolls sideways */
.sheet-viewer:has(.osmd-container--single-line) {
	overflow-x: auto;
}

.osmd-container--single-line {
	width: max-content;
	min-width: 100%;
}

/* dark theme: the score is drawn in the theme's text colour on its background */
.osmd-container--dark {
	background-color: var(--color-main-background);
}

.loading-spinner {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 16px;
	height: 400px;
}

.loading-spinner p {
	color: var(--color-text-maxcontrast);
}

/* ---------------------------------------------------------------- first visit ----- */

.welcome-screen {
	position: fixed;
	inset: 0;
	z-index: 10000;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 20px;
	background-color: rgba(0, 0, 0, 0.6);
}

.welcome-content {
	max-width: 600px;
	max-height: 90vh;
	overflow-y: auto;
	padding: 32px;
	border-radius: var(--border-radius-container, var(--border-radius-large));
	background-color: var(--color-main-background);
	box-shadow: 0 4px 24px rgba(0, 0, 0, 0.25);
}

.welcome-content h2 {
	margin: 0 0 24px;
	font-size: 24px;
	font-weight: bold;
	color: var(--color-main-text);
}

.welcome-content h3 {
	margin: 0 0 16px;
	font-size: 18px;
	color: var(--color-main-text);
}

.quick-tips {
	margin-bottom: 24px;
}

.tip-item {
	display: flex;
	align-items: flex-start;
	gap: 16px;
	margin-bottom: 20px;
}

.tip-icon {
	flex-shrink: 0;
	color: var(--color-primary-element);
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
	line-height: 1.5;
	color: var(--color-text-maxcontrast);
}

.tip-text ul {
	margin: 8px 0 0;
	padding: 0;
	list-style: none;
}

.tip-text li {
	display: flex;
	align-items: center;
	gap: 8px;
	line-height: 1.8;
	color: var(--color-text-maxcontrast);
}

.tip-text kbd {
	display: inline-block;
	min-width: 1.6em;
	padding: 2px 8px;
	border: 1px solid var(--color-border-maxcontrast);
	border-radius: 4px;
	background-color: var(--color-background-dark);
	color: var(--color-main-text);
	font-family: var(--font-face-monospace, monospace);
	font-size: 13px;
	text-align: center;
}

/* ---------------------------------------------------------------- small screens --- */

@media (max-width: 768px) {
	/* row 1: menu toggle, transport, position · row 2 (full width): tempo/volume, view · mixer */
	.playback-controls {
		display: grid;
		grid-template-columns: auto auto minmax(0, 1fr);
		grid-template-areas:
			'library transport position'
			'fields fields view'
			'mixer mixer mixer';
		gap: 8px;
		padding: 8px;
	}

	.library-toggle {
		grid-area: library;
		margin-inline-end: 0;
	}

	.transport {
		grid-area: transport;
	}

	.position {
		grid-area: position;
		max-width: none;
	}

	/* row 2 shares the middle column: fields on the left, view on the right */
	.fields {
		grid-row: 2;
		grid-column: 1 / 3;
	}

	.view {
		grid-row: 2;
		grid-column: 2 / 4;
		justify-self: end;
		gap: 0;
	}

	.mixer {
		grid-area: mixer;
	}

	.position__measure-label {
		display: none;
	}

	/* phones: the transport fills row 1, so title, progress and time get a row of their own */
	@media (max-width: 480px) {
		.playback-controls {
			grid-template-columns: auto minmax(0, 1fr) auto;
			grid-template-areas:
				'library transport transport'
				'position position position'
				'fields fields view'
				'mixer mixer mixer';
		}

		.fields {
			grid-row: 3;
			grid-column: 1 / 3;
		}

		.view {
			grid-row: 3;
			grid-column: 2 / 4;
		}

		/* two fingers zoom the score on a phone: the zoom buttons make room for the metronome */
		.view__zoom-button,
		.view__zoom {
			display: none;
		}
	}

	.fields {
		flex: 1 1 auto;
		gap: 8px;
	}

	.field {
		gap: 4px;
	}

	/* the Volume field keeps its name for screen readers (aria-label of the input) */
	.field__label--text {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}

	.field__label--icon {
		display: inline-flex;
	}

	/* 16 px: iOS does not zoom the page when the field is focused */
	.field__input {
		width: 52px;
		font-size: 16px;
	}

	.view__zoom {
		display: none;
	}

	/* phones: one part per row, icons aligned in a column after the longest name */
	.mixer {
		display: grid;
		grid-template-columns: minmax(0, 1fr) repeat(5, auto) 56px;
		justify-content: start;
		align-items: center;
		gap: 0;
	}

	.mixer__part {
		display: contents;
	}

	.mixer__spacer {
		display: block;
	}

	.mixer__volume {
		width: 100%;
		min-width: 0;
	}

	.sheet-viewer {
		padding: 0 8px 8px;
	}
}
</style>

