<template>
	<NcContent app-name="scores" :class="{'public-share-view': isPublicShare}">
		<NcAppNavigation v-if="!isPublicShare">
			<!-- Search box in header with counter -->
			<template #search>
				<div class="search-box-wrapper">
					<NcTextField
						v-model="searchQuery"
						:label="t('scores', 'Search scores')"
						:placeholder="t('scores', 'Search scores...')"
						trailing-button-icon="close"
						:show-trailing-button="searchQuery !== ''"
						@trailing-button-click="searchQuery = ''"
						class="app-navigation-search">
						<Magnify :size="20" />
					</NcTextField>
					<NcCounterBubble v-if="totalScoresCount > 0" :count="totalScoresCount" class="search-counter-overlay" />
					<NcButton type="tertiary"
						:aria-label="favoritesOnly ? t('scores', 'Show all scores') : t('scores', 'Show only favorites')"
						:title="favoritesOnly ? t('scores', 'Show all scores') : t('scores', 'Show only favorites')"
						:class="['favorites-filter-btn', { 'is-active': favoritesOnly }]"
						@click="toggleFavoritesFilter">
						<template #icon>
							<Star v-if="favoritesOnly" :size="20" />
							<StarOutline v-else :size="20" />
						</template>
					</NcButton>
				</div>
			</template>

			<!-- Folder/File list -->
			<template #list>
				<!-- Skeleton screen during initial loading -->
				<template v-if="loading && folderStructure.folders.length === 0 && folderStructure.files.length === 0">
					<ul class="app-navigation-list">
						<li v-for="i in 8" :key="'skeleton-' + i" class="skeleton-item">
							<div class="skeleton-icon"></div>
							<div class="skeleton-text"></div>
						</li>
					</ul>
				</template>

				<ul v-else class="app-navigation-list">
						<li v-if="filteredFolders.length === 0 && filteredFiles.length === 0" class="empty-list">
							<span class="icon-music"></span>
							<p v-if="folderStructure.folders.length === 0 && folderStructure.files.length === 0">No music files found</p>
							<p v-else>No matches found</p>
						</li>

						<!-- Folders (visualizzazione flat - solo primo livello) -->
						<NcAppNavigationItem
							v-for="folder in filteredFolders"
							:key="'folder-' + folder.id"
							:name="folder.name"
							:open="expandedFolders.has(folder.id)"
							class="folder-item"
							@update:open="toggleFolder(folder.id)"
							@click="toggleFolder(folder.id)">
							<template #icon>
								<FolderIcon :size="20" />
							</template>

							<!-- Files in folder (inclusi quelli nelle sottocartelle) -->
							<!-- Files will be shown as children -->
								<NcAppNavigationItem
									v-if="expandedFolders.has(folder.id)" v-for="file in folder.files"
									:key="'file-' + file.id"
									:name="fileLabel(file, folder.files)"
									:active="currentFile && currentFile.id === file.id"
									class="file-in-folder"
									:title="file.name"
									@click.stop="loadFile(file.id)">
									<template #icon>
										<MusicNote :size="20" :class="{ 'musescore-icon': isMuseScoreFile(file.name), 'is-favorite': isFavorite(file.id) }" />
									</template>
									<template #actions>
										<NcActionButton :aria-label="isFavorite(file.id) ? t('scores', 'Remove from favorites') : t('scores', 'Add to favorites')"
											@click="toggleFavorite(file.id)">
											<template #icon>
												<Star v-if="isFavorite(file.id)" :size="20" />
												<StarOutline v-else :size="20" />
											</template>
											{{ isFavorite(file.id) ? t('scores', 'Remove from favorites') : t('scores', 'Add to favorites') }}
										</NcActionButton>
									</template>
								</NcAppNavigationItem>
							
						</NcAppNavigationItem>

						<!-- Files at root level (if any) -->
						<NcAppNavigationItem
							v-for="file in filteredFiles"
							:key="'rootfile-' + file.id"
							:name="fileLabel(file, filteredFiles)"
							:title="file.name"
							:active="currentFile && currentFile.id === file.id"
							class="file-item"
							@click="loadFile(file.id)">
							<template #icon>
								<MusicNote :size="20" :class="{ 'musescore-icon': isMuseScoreFile(file.name), 'is-favorite': isFavorite(file.id) }" />
							</template>
							<template #actions>
								<NcActionButton :aria-label="isFavorite(file.id) ? t('scores', 'Remove from favorites') : t('scores', 'Add to favorites')"
									@click="toggleFavorite(file.id)">
									<template #icon>
										<Star v-if="isFavorite(file.id)" :size="20" />
										<StarOutline v-else :size="20" />
									</template>
									{{ isFavorite(file.id) ? t('scores', 'Remove from favorites') : t('scores', 'Add to favorites') }}
								</NcActionButton>
							</template>
						</NcAppNavigationItem>
					</ul>
				</template>

				<!-- Footer: help for everyone, scores folders for administrators -->
				<template #footer>
					<NcAppNavigationItem
						:name="t('scores', 'Help')"
						@click="(event) => { event?.preventDefault?.(); openReadmeModal() }">
						<template #icon>
							<InformationOutline :size="20" />
						</template>
					</NcAppNavigationItem>
					<NcAppNavigationItem
						v-if="isAdmin"
						class="footer-folders"
						:name="t('scores', 'Scores Folders')"
						@click="(event) => { event?.preventDefault?.(); openSettingsModal() }">
						<template #icon>
							<Cog :size="20" />
						</template>
					</NcAppNavigationItem>
				</template>
			</NcAppNavigation>

			<!-- Main content -->
			<NcAppContent class="app-content-vue">
				<!-- Empty state when no file selected -->
				<NcEmptyContent v-if="!currentFile && !loading"
					:description="t('scores', 'Select a music score from the sidebar to begin')">
					<template #name>
						<div class="welcome-title-with-icon">
							<span>Scores</span>
							<NcButton variant="tertiary"
								:aria-label="t('scores', 'Help')"
								@click="openReadmeModal">
								<template #icon>
									<InformationOutline :size="20" />
								</template>
							</NcButton>
						</div>
					</template>
					<template #action>
						<div class="welcome-info-container">
							<NcButton v-if="!navOpen" class="open-library" variant="primary" @click="openLibrary">
								<template #icon>
									<FolderIcon :size="20" />
								</template>
								{{ t('scores', 'Open the library') }}
							</NcButton>
							<div class="quick-tips">
								<h4>{{ t('scores', 'Quick Tips') }}</h4>
								<ul>
									<li><span class="tip-key"><kbd>Space</kbd></span><span class="tip-desc">{{ t('scores', 'Play / Pause playback') }}</span></li>
									<li><span class="tip-key"><kbd>F</kbd></span><span class="tip-desc">{{ t('scores', 'Return to start') }}</span></li>
									<li><span class="tip-key"><kbd>←</kbd> <kbd>→</kbd></span><span class="tip-desc">{{ t('scores', 'Navigate between measures') }}</span></li>
									<li><span class="tip-key"><kbd>↑</kbd> <kbd>↓</kbd></span><span class="tip-desc">{{ t('scores', 'Zoom in / out') }}</span></li>
									<li><span class="tip-key"><kbd>L</kbd></span><span class="tip-desc">{{ t('scores', 'Loop playback') }}</span></li>
									<li><span class="tip-key"><kbd>M</kbd></span><span class="tip-desc">{{ t('scores', 'Show / hide the mixer') }}</span></li>
								</ul>
							</div>
						</div>
					</template>
				</NcEmptyContent>

				<!-- Settings Modal -->
				<NcModal v-if="showSettingsModal"
					:name="t('scores', 'Scores Folders')"
					@close="closeSettingsModal">
					<div class="settings-modal-content">
						<div class="settings-section">
							<div class="settings-header">
								<label>{{ t('scores', 'Scores Folders') }}</label>
								<NcButton variant="tertiary"
									:aria-label="t('scores', 'Help')"
									@click="openReadmeModal">
									<template #icon>
										<InformationOutline :size="20" />
									</template>
								</NcButton>
							</div>

							<!-- Lista percorsi esistenti -->
							<div class="folder-paths-list">
								<div v-if="scoresFolderPaths.length === 0" class="empty-paths-hint">
									{{ t('scores', 'No paths configured. All user files will be scanned.') }}
								</div>
								<div
									v-for="(path, index) in scoresFolderPaths"
									:key="index"
									class="folder-path-item">
									<FolderIcon :size="16" />
									<span class="folder-path-text">{{ path || '/' }}</span>
									<NcButton
										variant="error"
										@click="removeFolderPath(index)">
										<template #icon>
											<span class="icon-delete"></span>
										</template>
									</NcButton>
								</div>
							</div>

							<!-- Browse button to add new folders -->
							<div class="folder-input-group">
								<NcButton
									@click="showFolderBrowser"
									variant="primary">
									<template #icon>
										<FolderIcon :size="20" />
									</template>
									{{ t('scores', 'Browse and Add Folder') }}
								</NcButton>
							</div>

							<p class="settings-hint">
								{{ t('scores', 'Specify the folder paths where music scores are stored (relative to each user\'s home). You can add multiple folders. If you don\'t add any path, all user files will be scanned.') }}
							</p>
							<p class="settings-hint">
								<strong>{{ t('scores', 'Display note:') }}</strong> {{ t('scores', 'The sidebar will list folders containing more than one viewable file (counting recursively including files in subfolders). If a folder contains only one score, the file will be listed directly instead of the folder.') }}
							</p>
							<div v-if="settingsSaved" class="success-message">
								<span class="icon-checkmark"></span>
								{{ t('scores', 'Settings saved successfully!') }}
							</div>
							<div v-if="settingsError" class="error-message">
								<span class="icon-error"></span>
								{{ settingsError }}
							</div>
						</div>

						<div class="modal-footer">
							<NcButton variant="secondary" @click="closeSettingsModal">
								{{ t('scores', 'Cancel') }}
							</NcButton>
							<NcButton
								variant="primary"
								:disabled="savingSettings || !hasPathsChanged"
								@click="saveScoresFolder">
								<template #icon>
									<NcLoadingIcon v-if="savingSettings" />
									<span v-else class="icon-checkmark"></span>
								</template>
								{{ t('scores', 'Save') }}
							</NcButton>
						</div>
					</div>
				</NcModal>

				<!-- Folder Browser Modal -->
				<NcModal v-if="showBrowserModal"
					:name="t('scores', 'Select Scores Folder')"
					@close="closeFolderBrowser">
					<div class="folder-browser-content">
						<!-- Breadcrumb navigation -->
						<div class="breadcrumb">
							<span class="breadcrumb-item" @click="navigateToFolder('')">
								<span class="icon-home"></span>
								{{ t('scores', 'Home') }}
							</span>
							<template v-for="(part, index) in breadcrumbParts" :key="index">
								<span class="breadcrumb-separator">/</span>
								<span class="breadcrumb-item" @click="navigateToFolder(getBreadcrumbPath(index))">
									{{ part }}
								</span>
							</template>
						</div>

						<!-- Folder list -->
						<div class="folder-list-browser">
							<div v-if="loadingFolders" class="loading-folders">
								<NcLoadingIcon :size="20" />
								{{ t('scores', 'Loading folders...') }}
							</div>
							<div v-else-if="browserFolders.length === 0" class="empty-folders">
								<FolderIcon :size="48" />
								<p>{{ t('scores', 'No folders found') }}</p>
							</div>
							<div
								v-else
								v-for="folder in browserFolders"
								:key="folder.id"
								class="browser-folder-item"
								@dblclick="navigateToFolder(folder.path)">
								<FolderIcon :size="20" />
								<span class="folder-name-browser">{{ folder.name }}</span>
								<NcButton variant="tertiary" @click="selectFolder(folder.path)">
									{{ t('scores', 'Select') }}
								</NcButton>
							</div>
						</div>

						<div class="modal-footer">
							<div class="current-selection">
								<strong>{{ t('scores', 'Selected:') }}</strong>
								<span>{{ currentBrowserPath || t('scores', '(root)') }}</span>
							</div>
							<div class="modal-actions">
								<NcButton variant="secondary" @click="closeFolderBrowser">
									{{ t('scores', 'Cancel') }}
								</NcButton>
								<NcButton variant="primary" @click="confirmFolderSelection">
									<template #icon>
										<span class="icon-checkmark"></span>
									</template>
									{{ t('scores', 'Confirm') }}
								</NcButton>
							</div>
						</div>
					</div>
				</NcModal>

				<!-- README/Help Modal -->
				<NcModal v-if="showReadmeModal"
					:name="t('scores', 'Help')"
					size="large"
					@close="closeReadmeModal">
					<div class="readme-modal-content">
						<div class="readme-section">
							<h3>{{ t('scores', 'Welcome to Scores') }}</h3>
							<p>{{ t('scores', 'Display, play, and manage MusicXML and MuseScore files directly in Nextcloud using OpenSheetMusicDisplay.') }}</p>
						</div>

						<div class="readme-section">
							<h3>{{ t('scores', 'How to Use Scores') }}</h3>
							<p>{{ t('scores', 'Scores provides a complete music notation viewer and player integrated directly into your Nextcloud environment. Here\'s everything you need to know to get started and make the most of the app.') }}</p>

							<h4>{{ t('scores', 'Getting Started') }}</h4>
							<p>{{ t('scores', 'When you open Scores, you\'ll see your music library in the left sidebar. All your music files are automatically organized by folders. Click on any score to open it and view the sheet music. The app will display the notation with professional quality rendering, just like you would see in printed sheet music.') }}</p>

							<h4>{{ t('scores', 'Playing Your Scores') }}</h4>
							<p>{{ t('scores', 'Once a score is open, use the playback bar above it. Press Play or the Space bar to start: the cursor follows the music in the score. Press Space again to pause, or F to return to the beginning. Click anywhere on the progress bar to jump to that point.') }}</p>

							<h4>{{ t('scores', 'Adjusting Playback') }}</h4>
							<p>{{ t('scores', 'Playback starts at the tempo written in the score and follows its tempo changes, repeats and dynamics. Change the BPM (20 to 300) to practise at your own pace, also while playing, and set the overall loudness in the Volume field. Open the mixer to hear only some parts (Solo) or to silence a part and play it yourself (Mute).') }}</p>
							<p>{{ t('scores', 'Use the eye button after Mute to hide a part from the page or to show it again: the score is laid out again at once, also while playing. Solo and Mute change only what you hear. If every part is hidden, the whole score is shown.') }}</p>
							<p>{{ t('scores', 'When two or more voices share a staff (for example two players written on one staff), the mixer shows a row for each voice under its part, with its own Solo, Mute and eye buttons: you can hear or read just one voice.') }}</p>

							<p>{{ t('scores', 'Click a measure in the score to start playing from there. To practise one passage, press the Section button, then click its first and last measure: the passage is highlighted and repeated until you stop. Press Escape or the button again to clear it.') }}</p>
							<p>{{ t('scores', 'The metronome button next to the BPM field turns on the metronome clicks, a measure of clicks before the music starts, and a speed trainer: with Loop or a section, each repeat is 5% faster until the written tempo.') }}</p>
							<p>{{ t('scores', 'In the mixer, the note button plays the next note of a part, to find your starting note, also when the part is muted. The person button puts a part in front (the others softer) and the slider sets each part\'s volume.') }}</p>

							<h4>{{ t('scores', 'Navigation and Viewing') }}</h4>
							<p>{{ t('scores', 'Use the arrow keys to move through your score: left and right jump between measures, up and down zoom in and out. The zoom and full screen buttons are on the right of the playback bar.') }}</p>
							<p>{{ t('scores', 'While the music plays the screen stays on. On a phone or tablet, zoom the score with two fingers.') }}</p>

							<p>{{ t('scores', 'Mark a score as a favorite with the star button next to its name. The star beside the search box then shows only your favorites; press it again to show everything.') }}</p>

							<p>{{ t('scores', 'With a dark Nextcloud theme the score is drawn in light colours on a dark background. The eye button on the right of the playback bar opens the view options: the whole score on a single line that scrolls sideways, line breaks where the file has them, lyrics and chord symbols on or off, and transposition of the notation by semitones (what you hear does not change, useful to read a concert-pitch score on a B♭ or E♭ instrument).') }}</p>
							<p>{{ t('scores', 'In the view options, turn on Transpose the sound too to hear the transposed notes as well.') }}</p>

							<h4>{{ t('scores', 'Organizing Your Music') }}</h4>
							<p>{{ t('scores', 'The sidebar search box lets you quickly find any score by name. Just start typing and the list will filter in real-time. To add new scores to your library, use the Nextcloud Files app to upload MusicXML, MuseScore or Guitar Pro files. The app automatically detects and adds them to your library. You can organize your scores into folders and they will appear in the sidebar organized by those folders.') }}</p>

							<h4>{{ t('scores', 'File Format Notes') }}</h4>
							<p>{{ t('scores', 'MuseScore files (.mscz and .mscx) are converted to MusicXML in your browser when you open them, and play back like MusicXML files. The first MuseScore file you open takes a few seconds longer while the converter loads.') }}</p>
							<p>{{ t('scores', 'Files saved with MuseScore 4 are converted on the server instead: this needs MuseScore installed there by your administrator. Without it, export the score from MuseScore as MusicXML.') }}</p>
							<p>{{ t('scores', 'Guitar Pro files (.gp, .gp3, .gp4, .gp5, .gtp) and Power Tab files (.ptb) are converted in the browser in the same way. After the first opening the converted score is kept on the server, so it opens at once the next time.') }}</p>
						</div>

						<div class="readme-section">
							<h3>{{ t('scores', 'Supported Formats') }}</h3>
							<ul>
								<li><strong>MusicXML</strong> (.xml, .musicxml, .mxml) - {{ t('scores', 'Full playback support') }}</li>
								<li><strong>MusicXML Compressed</strong> (.mxl) - {{ t('scores', 'Full playback support') }}</li>
								<li><strong>MuseScore</strong> (.mscz, .mscx) - {{ t('scores', 'Automatic conversion, full playback') }}</li>
								<li><strong>Guitar Pro</strong> (.gp, .gp3, .gp4, .gp5, .gtp), <strong>Power Tab</strong> (.ptb) - {{ t('scores', 'Automatic conversion, full playback') }}</li>
							</ul>
						</div>

						<div class="readme-section readme-rate">
							<h3>{{ t('scores', 'Do you like Scores?') }}</h3>
							<p>{{ t('scores', 'If Scores is useful to you or your ensemble, please rate it on the Nextcloud App Store: a few stars and a comment help other musicians find it.') }}</p>
							<p>
								<a href="https://apps.nextcloud.com/apps/scores" target="_blank" rel="noopener noreferrer">★ {{ t('scores', 'Rate Scores on the App Store') }}</a>
							</p>
						</div>

						<div class="readme-section">
							<h3>{{ t('scores', 'Credits & License') }}</h3>
							<p class="license-credits">
								Scores is licensed under <a href="https://www.gnu.org/licenses/agpl-3.0.html" target="_blank" rel="noopener noreferrer">AGPL-3.0-or-later</a>.<br>
								Scores uses <a href="https://github.com/opensheetmusicdisplay/opensheetmusicdisplay" target="_blank" rel="noopener noreferrer">OpenSheetMusicDisplay (OSMD)</a>, Copyright © 2019 PhonicScore, BSD-3-Clause License; <a href="https://github.com/musescore/webmscore" target="_blank" rel="noopener noreferrer">webmscore</a> for MuseScore file conversion, Copyright © MuseScore, GPL-3.0 License; and the <a href="https://github.com/gleitz/midi-js-soundfonts" target="_blank" rel="noopener noreferrer">MusyngKite soundfont</a> for the instrument sounds.
							</p>
						</div>
					</div>
				</NcModal>

				<!-- Skeleton screen while loading -->
				<div v-if="loading" class="skeleton-screen">
					<div class="skeleton-header">
						<div class="skeleton-title"></div>
						<div class="skeleton-controls"></div>
					</div>
					<div class="skeleton-content">
						<div class="skeleton-sheet">
							<div class="skeleton-staff"></div>
							<div class="skeleton-staff"></div>
							<div class="skeleton-staff"></div>
						</div>
						<div class="skeleton-playback">
							<div class="skeleton-button"></div>
							<div class="skeleton-slider"></div>
							<div class="skeleton-time"></div>
						</div>
					</div>
				</div>

				<MusicViewer
					v-else-if="currentFile && currentFile.content"
					:file-content="currentFile.content"
					:file-name="currentFile.name"
					:file-id="currentFile.id"
					:force-show-welcome="showWelcomeScreen"
					@playback-state-changed="handlePlaybackStateChange"
					@welcome-closed="showWelcomeScreen = false" />
			</NcAppContent>
	</NcContent>
</template>

<script>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'
import { showError } from '@nextcloud/dialogs/toast'
import { emit as emitEvent, subscribe, unsubscribe } from '@nextcloud/event-bus'
import { loadState } from '@nextcloud/initial-state'
import { translate as t } from '@nextcloud/l10n'

import NcContent from '@nextcloud/vue/components/NcContent'
import NcAppNavigation from '@nextcloud/vue/components/NcAppNavigation'
import NcAppNavigationItem from '@nextcloud/vue/components/NcAppNavigationItem'
import NcAppContent from '@nextcloud/vue/components/NcAppContent'
import NcCounterBubble from '@nextcloud/vue/components/NcCounterBubble'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcModal from '@nextcloud/vue/components/NcModal'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'

import Magnify from 'vue-material-design-icons/Magnify.vue'
import Star from 'vue-material-design-icons/Star.vue'
import StarOutline from 'vue-material-design-icons/StarOutline.vue'
import Cog from 'vue-material-design-icons/Cog.vue'
import FolderIcon from 'vue-material-design-icons/Folder.vue'
import MusicNote from 'vue-material-design-icons/MusicNote.vue'
import InformationOutline from 'vue-material-design-icons/InformationOutline.vue'

import MusicViewer from './MusicViewer.vue'

export default {
	name: 'App',
	components: {
		MusicViewer,
		NcContent,
		NcAppNavigation,
		NcAppNavigationItem,
		NcAppContent,
		NcCounterBubble,
		NcEmptyContent,
		NcModal,
		NcLoadingIcon,
		NcButton,
		NcTextField,
		NcActionButton,
		Magnify,
		Star,
		StarOutline,
		Cog,
		FolderIcon,
		MusicNote,
		InformationOutline,
	},
	setup() {
		const folderStructure = ref({ folders: [], files: [] })
		const filteredFolders = ref([])
		const filteredFiles = ref([])
		const expandedFolders = ref(new Set())
		const currentFile = ref(null)
		const loading = ref(false)
		const searchQuery = ref('')
		const favorites = ref(new Set())
		const favoritesOnly = ref(false)
		const isPlaying = ref(false)
		const isPublicShare = ref(false)
		const showWelcomeScreen = ref(false)
		const isAdmin = ref(false)
		const scoresFolderPaths = ref([]) // Array of folder paths
		const originalScoresFolderPaths = ref([]) // Track original state for detecting changes
		const newFolderPath = ref('') // Temporary path for adding new folders
		const savingSettings = ref(false)
		const settingsSaved = ref(false)
		const settingsError = ref('')
		const showSettingsModal = ref(false)
		const showBrowserModal = ref(false)
		const showReadmeModal = ref(false)
		const browserFolders = ref([])
		const currentBrowserPath = ref('')
		const loadingFolders = ref(false)

		// Check if this is a public share using Nextcloud InitialState API
		try {
			const publicShareData = loadState('scores', 'publicShare')
			console.log('✓ Public share detected via InitialState!')
			isPublicShare.value = true

			// Load file data from InitialState
			currentFile.value = {
				id: null,
				name: publicShareData.fileName,
				content: publicShareData.fileContent,
				mimeType: 'application/vnd.recordare.musicxml+xml',
				size: 0
			}
			console.log('✓ Public share file loaded:', currentFile.value.name)
		} catch (e) {
			// Not a public share - load user's file list
			console.log('ℹ️ Not a public share - normal app mode')
		}


		const loadFiles = async () => {
			// Skip loading file list in public share view
			if (isPublicShare.value) {
				return
			}

			try {
				loading.value = true
				const response = await axios.get(generateUrl('/apps/scores/api/files'))
				folderStructure.value = response.data
				filterFiles()
			} catch (error) {
				showError(t('scores', 'Failed to load music files'))
				console.error(error)
			} finally {
				loading.value = false
			}
		}

		const isFavorite = (fileId) => favorites.value.has(Number(fileId))

		const persistFavorites = async () => {
			try {
				await axios.post(generateUrl('/apps/scores/api/favorites'), {
					favorites: Array.from(favorites.value),
				})
			} catch (error) {
				console.error('Failed to save favorites', error)
			}
		}

		const toggleFavorite = (fileId) => {
			const id = Number(fileId)
			const next = new Set(favorites.value)
			if (next.has(id)) {
				next.delete(id)
			} else {
				next.add(id)
			}
			favorites.value = next
			persistFavorites()
			filterFiles()
		}

		const toggleFavoritesFilter = () => {
			favoritesOnly.value = !favoritesOnly.value
			filterFiles()
		}

		const loadFavorites = async () => {
			try {
				const response = await axios.get(generateUrl('/apps/scores/api/favorites'))
				const ids = (response.data && response.data.favorites) || []
				favorites.value = new Set(ids.map(Number))
			} catch (error) {
				console.error('Failed to load favorites', error)
			}
		}

		const filterFiles = () => {
			const query = searchQuery.value.toLowerCase().trim()
			const favOk = (file) => !favoritesOnly.value || favorites.value.has(Number(file.id))
			filteredFolders.value = filterFoldersRecursive(folderStructure.value.folders, query, favOk)
			filteredFiles.value = folderStructure.value.files.filter(file =>
				(!query || file.name.toLowerCase().includes(query)) && favOk(file)
			)
		}

		const filterFoldersRecursive = (folders, query, favOk = () => true) => {
			return folders.map(folder => {
				const filteredSubfolders = filterFoldersRecursive(folder.folders || [], query, favOk)
				const filteredFiles = folder.files.filter(file =>
					(!query || file.name.toLowerCase().includes(query)) && favOk(file)
				)

				// Include folder if it has matching files or subfolders
				if (filteredFiles.length > 0 || filteredSubfolders.length > 0) {
					return {
						...folder,
						folders: filteredSubfolders,
						files: filteredFiles
					}
				}
				return null
			}).filter(folder => folder !== null)
		}

		const toggleFolder = (folderId) => {
			if (expandedFolders.value.has(folderId)) {
				expandedFolders.value.delete(folderId)
			} else {
				expandedFolders.value.add(folderId)
			}
			// Trigger reactivity
			expandedFolders.value = new Set(expandedFolders.value)
		}

		const getFolderFileCount = (folder) => {
			let count = folder.files.length
			folder.folders.forEach(subfolder => {
				count += getFolderFileCount(subfolder)
			})
			return count
		}

		const getTotalFileCount = () => {
			let count = filteredFiles.value.length
			filteredFolders.value.forEach(folder => {
				count += getFolderFileCount(folder)
			})
			return count
		}

		// Computed property for total scores count
		const totalScoresCount = computed(() => getTotalFileCount())

		const getFileNameWithoutExtension = (filename) => {
			// Remove common music file extensions
			// IMPORTANTE: mxml è l'estensione principale per MusicXML non compresso
			if (!filename) return ''
			return filename.toString().replace(/\.(mxml|xml|musicxml|mxl|mei|gp|gpx|gp3|gp4|gp5|gtp|ptb|mscz|mscx)$/i, '')
		}

		// Check if file is a MuseScore file
		const isMuseScoreFile = (filename) => {
			if (!filename) return false
			return /\.(mscz|mscx|gp|gp3|gp4|gp5|gtp|ptb)$/i.test(filename)
		}

		// Format filename for display in sidebar
		// For files in folders: truncate from the left manually to show the right part
		const formatFileNameForDisplay = (filename, isInFolder = false) => {
			const nameWithoutExt = getFileNameWithoutExtension(filename)

			if (isInFolder) {
				// For files in folders, manually truncate from left if too long
				// 30 chars + "..." = 33 total characters for full visibility on the right
				const maxLength = 30
				if (nameWithoutExt.length > maxLength) {
					// Show the last maxLength characters (right part) with ellipsis at the start
					return '...' + nameWithoutExt.slice(-maxLength)
				}
			}

			return nameWithoutExt
		}

		/**
		 * Sidebar label: name without extension; the format is added when two scores share the
		 * same name; long names keep their beginning and their end ("Addio Lugano… 2V_Sib_Mib")
		 */
		const fileLabel = (file, siblings = []) => {
			const base = getFileNameWithoutExtension(file.name)
			const twins = siblings.filter(f => getFileNameWithoutExtension(f.name) === base).length > 1
			const format = twins ? ' · ' + (file.name.split('.').pop() || '').toLowerCase() : ''
			const max = 34
			const text = base.length > max ? base.slice(0, 14) + '…' + base.slice(-(max - 15)) : base
			return text + format
		}

		// The open score is part of the address (#/file/<id>): reload, back button and links work
		const baseTitle = document.title
		const fileIdFromHash = () => {
			const match = window.location.hash.match(/^#\/file\/(\d+)$/)
			return match ? Number(match[1]) : null
		}
		const handlePopState = () => {
			// a click on a navigation entry (href="#") is not a history step: ignore it
			if (window.location.href.endsWith('#')) return
			const id = fileIdFromHash()
			if (id && currentFile.value?.id !== id) loadFile(id, { fromHistory: true })
			else if (!id && currentFile.value) showWelcomeInfo({ fromHistory: true })
		}

		/** Open Nextcloud's navigation, where the library is (its own toggle is hidden) */
		const navOpen = ref(window.innerWidth >= 1024)
		const onNavigationToggled = ({ open }) => { navOpen.value = open }
		subscribe('navigation-toggled', onNavigationToggled)
		const openLibrary = () => emitEvent('toggle-navigation', { open: true })

		const loadFile = async (fileId, { fromHistory = false } = {}) => {
			try {
				loading.value = true
				const response = await axios.get(generateUrl('/apps/scores/api/file/{fileId}', { fileId }))
				currentFile.value = {
					id: fileId,
					name: response.data.name,
					content: response.data.content,
					mimeType: response.data.mimeType,
					size: response.data.size
				}
				document.title = `${getFileNameWithoutExtension(response.data.name)} - ${baseTitle}`
				if (!isPublicShare.value && !fromHistory && fileIdFromHash() !== fileId) {
					window.history.pushState(null, '', `#/file/${fileId}`)
				}

				// The score gets the whole width: the library closes once a score is chosen and
				// reopens from the button left of Play
				emitEvent('toggle-navigation', { open: false })
			} catch (error) {
				showError(t('scores', 'Failed to load file'))
				console.error(error)
			} finally {
				loading.value = false
			}
		}

		const handlePlaybackStateChange = (playing) => {
			isPlaying.value = playing
		}

		const showWelcomeInfo = ({ fromHistory = false } = {}) => {
			// back to the welcome screen (no score open)
			currentFile.value = null
			loading.value = false
			showWelcomeScreen.value = true
			document.title = baseTitle
			if (!fromHistory && fileIdFromHash()) window.history.pushState(null, '', window.location.pathname + window.location.search)
		}

		// Admin settings functions
		const checkIsAdmin = async () => {
			try {
				const response = await axios.get(generateUrl('/apps/scores/api/settings/isAdmin'))
				isAdmin.value = response.data.isAdmin
			} catch (error) {
				console.error('Failed to check admin status:', error)
			}
		}

		const loadScoresFolder = async () => {
			if (!isAdmin.value) return

			try {
				const response = await axios.get(generateUrl('/apps/scores/api/settings/folder'))
				// Support both old single path and new multiple paths
				const data = response.data
				if (Array.isArray(data.folderPaths)) {
					scoresFolderPaths.value = data.folderPaths
					originalScoresFolderPaths.value = [...data.folderPaths] // Deep copy for comparison
				} else if (data.folderPath) {
					// Backward compatibility: convert single path to array
					scoresFolderPaths.value = data.folderPath ? [data.folderPath] : []
					originalScoresFolderPaths.value = data.folderPath ? [data.folderPath] : []
				} else {
					scoresFolderPaths.value = []
					originalScoresFolderPaths.value = []
				}
			} catch (error) {
				console.error('Failed to load scores folder setting:', error)
			}
		}

		const openSettingsModal = () => {
			showSettingsModal.value = true
			settingsSaved.value = false
			settingsError.value = ''
			newFolderPath.value = ''
		}

		const closeSettingsModal = () => {
			showSettingsModal.value = false
			settingsSaved.value = false
			settingsError.value = ''
			newFolderPath.value = ''
		}

		const canAddNewPath = computed(() => {
			// Allow adding if newFolderPath is not already in the list
			return newFolderPath.value !== null &&
				   !scoresFolderPaths.value.includes(newFolderPath.value)
		})

		const hasPathsChanged = computed(() => {
			// Check if the current paths differ from the original ones
			if (scoresFolderPaths.value.length !== originalScoresFolderPaths.value.length) {
				return true
			}
			// Check if all paths are the same (order-independent comparison)
			const currentSorted = [...scoresFolderPaths.value].sort()
			const originalSorted = [...originalScoresFolderPaths.value].sort()
			return !currentSorted.every((path, index) => path === originalSorted[index])
		})

		const addFolderPath = () => {
			if (canAddNewPath.value) {
				scoresFolderPaths.value.push(newFolderPath.value)
				newFolderPath.value = ''
			}
		}

		const removeFolderPath = (index) => {
			scoresFolderPaths.value.splice(index, 1)
		}

		const saveScoresFolder = async () => {
			savingSettings.value = true
			settingsSaved.value = false
			settingsError.value = ''

			try {
				await axios.post(generateUrl('/apps/scores/api/settings/folder'), {
					folderPaths: scoresFolderPaths.value
				})
				settingsSaved.value = true
				// Update original paths to reflect saved state
				originalScoresFolderPaths.value = [...scoresFolderPaths.value]
				// Reload files with new folder paths to trigger full rescan
				await loadFiles()
				// Hide success message and close modal after 2 seconds
				setTimeout(() => {
					settingsSaved.value = false
					closeSettingsModal()
				}, 2000)
			} catch (error) {
				settingsError.value = error.response?.data?.error || t('scores', 'Failed to save settings')
				setTimeout(() => {
					settingsError.value = ''
				}, 5000)
			} finally {
				savingSettings.value = false
			}
		}

		// Folder browser functions
		const breadcrumbParts = computed(() => {
			if (!currentBrowserPath.value) return []
			return currentBrowserPath.value.split('/')
		})

		const getBreadcrumbPath = (index) => {
			return breadcrumbParts.value.slice(0, index + 1).join('/')
		}

		const showFolderBrowser = async () => {
			showBrowserModal.value = true
			currentBrowserPath.value = newFolderPath.value || ''
			await loadBrowserFolders(currentBrowserPath.value)
		}

		const closeFolderBrowser = () => {
			showBrowserModal.value = false
			browserFolders.value = []
			currentBrowserPath.value = ''
		}

		const loadBrowserFolders = async (path) => {
			loadingFolders.value = true
			try {
				const response = await axios.get(generateUrl('/apps/scores/api/settings/browse'), {
					params: { path }
				})
				browserFolders.value = response.data.folders
				currentBrowserPath.value = response.data.currentPath
			} catch (error) {
				showError(t('scores', 'Failed to load folders'))
				console.error(error)
			} finally {
				loadingFolders.value = false
			}
		}

		const navigateToFolder = async (path) => {
			await loadBrowserFolders(path)
		}

		const selectFolder = (path) => {
			currentBrowserPath.value = path
		}

		const confirmFolderSelection = () => {
			const selectedPath = currentBrowserPath.value
			// Add directly to the list if not already present
			if (selectedPath !== null && !scoresFolderPaths.value.includes(selectedPath)) {
				scoresFolderPaths.value.push(selectedPath)
			}
			newFolderPath.value = '' // Clear the temporary field
			closeFolderBrowser()
		}

		const openReadmeModal = () => {
			showReadmeModal.value = true
		}

		const closeReadmeModal = () => {
			showReadmeModal.value = false
		}

		// Watch searchQuery to trigger filterFiles automatically
		watch(searchQuery, () => {
			filterFiles()
		})


		onMounted(async () => {
			// Skip admin checks and file loading in public share view
			if (!isPublicShare.value) {
				await checkIsAdmin()
				if (isAdmin.value) {
					await loadScoresFolder()
				}
				await loadFavorites()
				await loadFiles()
				const id = fileIdFromHash()
				if (id) await loadFile(id, { fromHistory: true })
				window.addEventListener('popstate', handlePopState)
			}
		})

		onBeforeUnmount(() => {
			window.removeEventListener('popstate', handlePopState)
			unsubscribe('navigation-toggled', onNavigationToggled)
		})

		return {
			folderStructure,
			filteredFolders,
			filteredFiles,
			expandedFolders,
			currentFile,
			loading,
			searchQuery,
			favoritesOnly,
			isFavorite,
			toggleFavorite,
			toggleFavoritesFilter,
			isPlaying,
			isPublicShare,
			showWelcomeScreen,
			isAdmin,
			scoresFolderPaths,
			newFolderPath,
			canAddNewPath,
			hasPathsChanged,
			savingSettings,
			settingsSaved,
			settingsError,
			showSettingsModal,
			showBrowserModal,
			showReadmeModal,
			browserFolders,
			currentBrowserPath,
			loadingFolders,
			breadcrumbParts,
			totalScoresCount,
			loadFiles,
			loadFile,
			filterFiles,
			toggleFolder,
			showWelcomeInfo,
			openSettingsModal,
			closeSettingsModal,
			addFolderPath,
			removeFolderPath,
			saveScoresFolder,
			showFolderBrowser,
			closeFolderBrowser,
			navigateToFolder,
			selectFolder,
			confirmFolderSelection,
			openReadmeModal,
			closeReadmeModal,
			getBreadcrumbPath,
			getFileNameWithoutExtension,
			isMuseScoreFile,
			formatFileNameForDisplay,
			fileLabel,
			openLibrary,
			navOpen,
			getFolderFileCount,
			getTotalFileCount,
			handlePlaybackStateChange,
			t,  // Add translation function
		}
	},
}
</script>

<style scoped>
/* Public share view - full width without navigation */
.public-share-view {
	width: 100%;
}

/* Ensure proper layout - content should not overlap with navigation */
:deep(.app-content-wrapper) {
	position: relative;
	z-index: 1;
	padding-top: 0 !important;
	padding-bottom: 0 !important;
}

/* Search box wrapper - with right padding to leave space for counter */
.search-box-wrapper {
	position: relative;
	display: flex;
	align-items: center;
	gap: 2px;
	width: 100%;
	padding: 0 8px;
}

.search-box-wrapper .app-navigation-search {
	flex: 1 1 auto;
	min-width: 0;
}

.favorites-filter-btn {
	flex: 0 0 auto;
}

/* Counter overlay - centered in the space between search box and hamburger menu */
.search-counter-overlay {
	position: absolute;
	/* inside the end of the search field, before the favorites star (34 px + 2 px gap) */
	right: 58px;
	top: 50%;
	transform: translateY(-50%);
	pointer-events: none;
	z-index: 1;
}

/* Folder icons - keep transparent (default Nextcloud style) */
.folder-item .icon-folder {
	/* No filter - use default icon appearance */
}

/* App navigation list */
.app-navigation-list {
	padding: 0;
	margin: 0;
	list-style: none;
}

/* Skeleton screen animation */
@keyframes skeleton-pulse {
	0%, 100% {
		opacity: 1;
	}
	50% {
		opacity: 0.4;
	}
}

.skeleton-item {
	display: flex;
	align-items: center;
	padding: 8px 16px;
	gap: 12px;
}

.skeleton-icon {
	width: 32px;
	height: 32px;
	border-radius: 4px;
	background-color: var(--color-background-dark);
	animation: skeleton-pulse 1.5s ease-in-out infinite;
}

.skeleton-text {
	flex: 1;
	height: 16px;
	border-radius: 4px;
	background-color: var(--color-background-dark);
	animation: skeleton-pulse 1.5s ease-in-out infinite;
	animation-delay: 0.15s;
}

/* Truncate long names with ellipsis */
/* Default: ellipsis at end (for folders and root-level files) */
:deep(.app-navigation-entry__name) {
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	direction: ltr;
	text-align: left;
}

/* Show file type icons - MuseScore files get FileMusic icon, others get MusicNote icon */
:deep(.file-in-folder .app-navigation-entry-icon),
:deep(.file-in-folder .app-navigation-entry__icon),
:deep(.file-in-folder div.app-navigation-entry-icon),
:deep(.file-in-folder div.app-navigation-entry__icon) {
	/* Icons are now visible to differentiate MuseScore files from MusicXML files */
	display: flex !important;
	align-items: center;
	justify-content: center;
}

/* For files in folders: make span take full width, no CSS ellipsis (handled by JS) */
:deep(.file-in-folder .app-navigation-entry__name),
:deep(.file-in-folder .app-navigation-entry-link__name),
:deep(.file-in-folder .app-navigation-entry__title),
:deep(.app-navigation-entry__children .app-navigation-entry .app-navigation-entry__name),
:deep(.app-navigation-entry__children .app-navigation-entry .app-navigation-entry__title),
:deep(.app-navigation-entry__children .app-navigation-entry-link__name) {
	flex: 1 1 auto !important;
	width: 100% !important;
	max-width: none !important;
	min-width: 0 !important;
	white-space: nowrap !important;
	overflow: visible !important;
	text-overflow: clip !important;
	direction: ltr !important;
	text-align: left !important;
}

.empty-list {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	padding: 32px 16px;
	text-align: center;
	color: var(--color-text-maxcontrast);
}

.empty-list .icon-music {
	font-size: 48px;
	opacity: 0.3;
	margin-bottom: 16px;
}

/* Main content */
.empty-content,
.loading-content {
	/* the whole width of the app content, so that the welcome is centred in it */
	flex: 1 1 auto;
	box-sizing: border-box;
	width: 100%;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	height: 100%;
	padding: 3rem;
	text-align: center;
}

.empty-icon {
	width: 80px;
	height: 80px;
	border-radius: 50%;
	background-color: var(--color-background-hover);
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 1.5rem;
}

.empty-icon .icon-music {
	font-size: 40px;
	opacity: 0.5;
}

.empty-content h2 {
	margin-bottom: 0.5rem;
	font-size: 24px;
	color: var(--color-main-text);
}

.empty-content p {
	color: var(--color-text-maxcontrast);
	margin-bottom: 0;
}

.quick-tips {
	background-color: var(--color-background-hover);
	padding: 24px;
	border-radius: 8px;
	width: 100%;
	max-width: 400px;
	text-align: left;
	box-sizing: border-box;
}

.quick-tips h4 {
	margin: 0 0 12px 0;
	font-size: 16px;
}

.quick-tips ul {
	list-style: none;
	padding: 0;
	margin: 0;
}

.quick-tips li {
	padding: 0;
	line-height: 1.6;
	color: var(--color-text-maxcontrast);
	display: flex;
}

.quick-tips .tip-key {
	display: inline-block;
	min-width: 70px;
	flex-shrink: 0;
}

.quick-tips .tip-desc {
	flex: 1;
}


.quick-tips kbd {
	background-color: var(--color-main-background);
	border: 1px solid var(--color-border);
	border-radius: 3px;
	padding: 1px 3px;
	font-family: 'SF Mono', 'Monaco', monospace;
	font-size: 12px;
	font-weight: 600;
	color: var(--color-primary-element);
}

/* Welcome title with icon */
/* Title centered, help button right next to it: a grid keeps them apart at any width */
.welcome-title-with-icon {
	display: grid;
	grid-template-columns: 1fr auto 1fr;
	align-items: center;
	column-gap: 8px;
	width: 100%;
	max-width: 800px;
	margin: 0 auto;
}

.welcome-title-with-icon span {
	grid-column: 2;
	text-align: center;
	font-size: 1.5em;
	font-weight: 600;
}

.welcome-title-with-icon button {
	grid-column: 3;
	justify-self: start;
}

/* The scores folders setting stands out from the list of scores */
.footer-folders :deep(.app-navigation-entry) {
	background-color: var(--color-primary-element-light);
	font-weight: bold;
}

.footer-folders :deep(.app-navigation-entry:hover) {
	background-color: var(--color-primary-element-light-hover);
}

/* Keyboard tips are useless on touch screens */
@media (max-width: 768px), (pointer: coarse) {
	.welcome-info-container .quick-tips {
		display: none;
	}
}

/* Welcome info container */
.welcome-info-container {
	display: flex;
	flex-direction: column;
	gap: 24px;
	align-items: center;
	max-height: none !important;
	overflow-y: auto;
	padding-bottom: 40px;
	width: 100%;
	box-sizing: border-box;
}

/* License info - matches other sections style */
.license-info {
	background-color: var(--color-background-hover);
	border-radius: 8px;
	padding: 24px;
	width: 100%;
	max-width: 400px;
	text-align: left;
	box-sizing: border-box;
}

.license-info h4 {
	margin: 0 0 12px 0;
	font-size: 15px;
	font-weight: 600;
	color: var(--color-main-text);
}

.license-credits {
	margin: 0 0 12px 0;
	font-size: 14px;
	line-height: 1.7;
	color: var(--color-text-maxcontrast);
}

.license-credits:last-child {
	margin-bottom: 0;
}

.license-credits small {
	font-size: 12px;
	color: var(--color-text-maxcontrast);
	opacity: 0.8;
	display: block;
	margin-top: 4px;
}

.license-details {
	margin-top: 0;
}

.license-details summary {
	cursor: pointer;
	font-size: 13px;
	font-weight: 500;
	color: var(--color-primary-element);
	padding: 8px 0;
	user-select: none;
}

.license-details summary:hover {
	text-decoration: underline;
}

.license-text {
	margin-top: 12px;
	padding: 12px;
	background-color: var(--color-background-dark);
	border-radius: 4px;
	font-size: 12px;
	line-height: 1.5;
	color: var(--color-text-maxcontrast);
}

.license-text p {
	margin: 0 0 8px 0;
}

.license-text ol {
	margin: 8px 0;
	padding-left: 20px;
}

.license-text li {
	margin: 6px 0;
}

.license-disclaimer {
	margin-top: 12px;
	padding-top: 12px;
	border-top: 1px solid var(--color-border);
	font-style: italic;
}

/* Admin Settings Button */
.admin-settings-button {
	margin: 24px 0;
}

.configure-button {
	padding: 14px 28px;
	border: none;
	border-radius: var(--border-radius-large);
	font-weight: 600;
	font-size: 15px;
	cursor: pointer;
	transition: all 0.2s ease;
	display: inline-flex;
	align-items: center;
	gap: 10px;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.configure-button.primary {
	background-color: var(--color-primary-element);
	color: var(--color-primary-text);
}

.configure-button.primary:hover {
	background-color: var(--color-primary-element-hover);
	transform: translateY(-2px);
	box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.configure-button.secondary {
	background-color: var(--color-background-dark);
	color: var(--color-main-text);
	border: 2px solid var(--color-border-dark);
}

.configure-button.secondary:hover {
	background-color: var(--color-background-hover);
	border-color: var(--color-primary-element);
	transform: translateY(-2px);
	box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

/* Settings Modal */
.settings-modal {
	background-color: var(--color-main-background);
	border-radius: var(--border-radius-large);
	box-shadow: 0 16px 48px rgba(0, 0, 0, 0.3);
	width: 90%;
	max-width: 600px;
	max-height: 85vh;
	display: flex;
	flex-direction: column;
	animation: slideUp 0.3s ease-out;
}

.settings-modal .modal-header h3 {
	margin: 0;
	font-size: 20px;
	display: flex;
	align-items: center;
	gap: 10px;
	color: var(--color-primary-element);
}

.settings-section {
	margin-bottom: 16px;
}

.settings-section label {
	display: block;
	margin-bottom: 8px;
	font-weight: 500;
	color: var(--color-main-text);
}

.folder-input-group {
	display: flex;
	gap: 8px;
	margin-bottom: 8px;
}

.folder-input {
	flex: 1;
	padding: 10px 12px;
	border: 1px solid var(--color-border);
	border-radius: 6px;
	font-size: 14px;
	background-color: var(--color-main-background);
	color: var(--color-main-text);
}

.folder-input:focus {
	outline: none;
	border-color: var(--color-primary-element);
}

.save-button {
	padding: 10px 20px;
	background-color: var(--color-primary-element);
	color: var(--color-primary-text);
	border: none;
	border-radius: 6px;
	font-weight: 600;
	cursor: pointer;
	transition: all 0.2s;
	display: flex;
	align-items: center;
	gap: 8px;
}

.save-button:hover:not(:disabled) {
	background-color: var(--color-primary-element-hover);
	transform: translateY(-1px);
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.save-button:disabled {
	opacity: 0.6;
	cursor: not-allowed;
}

.browse-button {
	padding: 10px 16px;
	background-color: var(--color-background-dark);
	color: var(--color-main-text);
	border: 1px solid var(--color-border);
	border-radius: 6px;
	font-weight: 600;
	cursor: pointer;
	transition: all 0.2s;
	display: flex;
	align-items: center;
	gap: 6px;
}

.browse-button:hover {
	background-color: var(--color-background-hover);
	transform: translateY(-1px);
}

.settings-hint {
	font-size: 13px;
	color: var(--color-text-maxcontrast);
	margin: 4px 0;
}

.success-message {
	padding: 12px;
	background-color: var(--color-success);
	color: white;
	border-radius: 6px;
	display: flex;
	align-items: center;
	gap: 8px;
	margin-top: 12px;
	animation: slideIn 0.3s ease-out;
}

.error-message {
	padding: 12px;
	background-color: var(--color-error);
	color: white;
	border-radius: 6px;
	display: flex;
	align-items: center;
	gap: 8px;
	margin-top: 12px;
	animation: slideIn 0.3s ease-out;
}

@keyframes slideIn {
	from {
		opacity: 0;
		transform: translateY(-10px);
	}
	to {
		opacity: 1;
		transform: translateY(0);
	}
}

/* Modal Backdrop & Animations */
.modal-backdrop {
	position: fixed;
	top: 0;
	left: 0;
	right: 0;
	bottom: 0;
	background-color: rgba(0, 0, 0, 0.6);
	backdrop-filter: blur(2px);
	display: flex;
	align-items: center;
	justify-content: center;
	z-index: 10000;
	animation: fadeIn 0.25s ease-out;
	padding: 20px;
}

@keyframes fadeIn {
	from {
		opacity: 0;
		backdrop-filter: blur(0);
	}
	to {
		opacity: 1;
		backdrop-filter: blur(2px);
	}
}

@keyframes slideUp {
	from {
		opacity: 0;
		transform: translateY(30px) scale(0.95);
	}
	to {
		opacity: 1;
		transform: translateY(0) scale(1);
	}
}

/* Folder Browser Modal */
.folder-browser-modal {
	background-color: var(--color-main-background);
	border-radius: var(--border-radius-large);
	box-shadow: 0 16px 48px rgba(0, 0, 0, 0.3);
	width: 90%;
	max-width: 750px;
	max-height: 85vh;
	display: flex;
	flex-direction: column;
	animation: slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}

/* Modal Header */
.modal-header {
	padding: 24px;
	border-bottom: 2px solid var(--color-border);
	display: flex;
	align-items: center;
	justify-content: space-between;
	background: linear-gradient(135deg, var(--color-primary-element-light) 0%, transparent 100%);
}

.modal-header h3 {
	margin: 0;
	font-size: 22px;
	font-weight: 700;
	display: flex;
	align-items: center;
	gap: 12px;
	color: var(--color-primary-element);
}

.close-button {
	background: var(--color-background-hover);
	border: none;
	cursor: pointer;
	padding: 10px;
	border-radius: var(--border-radius);
	transition: all 0.2s ease;
	color: var(--color-main-text);
	width: 40px;
	height: 40px;
	display: flex;
	align-items: center;
	justify-content: center;
}

.close-button:hover {
	background-color: var(--color-error);
	color: white;
	transform: rotate(90deg);
}

.close-button .icon-close {
	font-size: 18px;
}

.modal-body {
	flex: 1;
	overflow-y: auto;
	padding: 28px;
	background-color: var(--color-main-background);
}

.breadcrumb {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 6px;
	padding: 14px 16px;
	background: linear-gradient(to right, var(--color-background-hover) 0%, var(--color-main-background) 100%);
	border: 2px solid var(--color-border);
	border-radius: var(--border-radius);
	margin-bottom: 20px;
	font-size: 14px;
	box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.05);
}

.breadcrumb-item {
	cursor: pointer;
	padding: 6px 12px;
	border-radius: var(--border-radius);
	transition: all 0.2s ease;
	display: flex;
	align-items: center;
	gap: 6px;
	color: var(--color-primary-element);
	font-weight: 500;
}

.breadcrumb-item:hover {
	background-color: var(--color-primary-element-light);
	transform: scale(1.05);
}

.breadcrumb-item:active {
	transform: scale(0.98);
}

.breadcrumb-item .icon-home {
	font-size: 16px;
}

.breadcrumb-separator {
	color: var(--color-text-maxcontrast);
	user-select: none;
	font-weight: 300;
}

.folder-list-browser {
	min-height: 320px;
	max-height: 420px;
	overflow-y: auto;
	border: 2px solid var(--color-border);
	border-radius: var(--border-radius);
	padding: 12px;
	background-color: var(--color-background-hover);
}

.folder-list-browser::-webkit-scrollbar {
	width: 12px;
}

.folder-list-browser::-webkit-scrollbar-track {
	background: var(--color-main-background);
	border-radius: var(--border-radius);
}

.folder-list-browser::-webkit-scrollbar-thumb {
	background: var(--color-primary-element);
	border-radius: var(--border-radius);
}

.folder-list-browser::-webkit-scrollbar-thumb:hover {
	background: var(--color-primary-element-hover);
}

.loading-folders,
.empty-folders {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	padding: 60px 20px;
	color: var(--color-text-maxcontrast);
	gap: 16px;
}

.loading-folders .icon-loading {
	font-size: 40px;
	color: var(--color-primary-element);
}

.empty-folders .icon-folder {
	font-size: 56px;
	opacity: 0.25;
}

.browser-folder-item {
	display: flex;
	align-items: center;
	gap: 14px;
	padding: 14px 16px;
	border-radius: var(--border-radius);
	cursor: pointer;
	transition: all 0.2s ease;
	margin-bottom: 6px;
	background-color: var(--color-main-background);
	border: 2px solid transparent;
}

.browser-folder-item:hover {
	background-color: var(--color-background-hover);
	border-color: var(--color-primary-element-light);
	transform: translateX(4px);
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.browser-folder-item .icon-folder {
	font-size: 28px;
	color: var(--color-primary-element);
	opacity: 0.9;
	flex-shrink: 0;
}

.folder-name-browser {
	flex: 1;
	font-weight: 500;
	font-size: 15px;
	color: var(--color-main-text);
}

.select-folder-button {
	padding: 8px 18px;
	background-color: var(--color-primary-element-light);
	color: var(--color-primary-element);
	border: 2px solid var(--color-primary-element);
	border-radius: var(--border-radius);
	cursor: pointer;
	font-weight: 600;
	font-size: 13px;
	transition: all 0.25s ease;
	opacity: 0;
	transform: scale(0.9);
}

.browser-folder-item:hover .select-folder-button {
	opacity: 1;
	transform: scale(1);
}

.select-folder-button:hover {
	background-color: var(--color-primary-element);
	color: white;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
	transform: scale(1.05);
}

.select-folder-button:active {
	transform: scale(0.95);
}

.modal-footer {
	padding: 20px 24px;
	border-top: 2px solid var(--color-border);
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 20px;
	background: linear-gradient(to top, var(--color-background-hover) 0%, transparent 100%);
}

.current-selection {
	flex: 1;
	font-size: 14px;
	color: var(--color-text-maxcontrast);
	padding: 10px 14px;
	background-color: var(--color-background-dark);
	border-radius: var(--border-radius);
}

.current-selection strong {
	color: var(--color-main-text);
	margin-right: 8px;
	font-weight: 600;
}

.current-selection span {
	color: var(--color-primary-element);
	font-weight: 500;
}

.modal-actions {
	display: flex;
	gap: 10px;
}

.secondary-button,
.primary-button {
	padding: 12px 24px;
	border: none;
	border-radius: var(--border-radius);
	font-weight: 600;
	font-size: 14px;
	cursor: pointer;
	transition: all 0.2s ease;
	display: flex;
	align-items: center;
	gap: 8px;
	box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
}

.secondary-button {
	background-color: var(--color-background-dark);
	color: var(--color-main-text);
	border: 2px solid var(--color-border);
}

.secondary-button:hover {
	background-color: var(--color-background-hover);
	border-color: var(--color-border-dark);
	transform: translateY(-2px);
	box-shadow: 0 4px 10px rgba(0, 0, 0, 0.12);
}

.primary-button {
	background-color: var(--color-primary-element);
	color: var(--color-primary-text);
}

.primary-button:hover:not(:disabled) {
	background-color: var(--color-primary-element-hover);
	transform: translateY(-2px);
	box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.primary-button:disabled {
	opacity: 0.6;
	cursor: not-allowed;
	transform: none;
}

.primary-button:active:not(:disabled),
.secondary-button:active {
	transform: translateY(0);
	box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.loading-spinner {
	width: 60px;
	height: 60px;
	display: flex;
	align-items: center;
	justify-content: center;
}

.loading-spinner .icon-loading {
	font-size: 40px;
}

.loading-content p {
	margin-top: 1rem;
	color: var(--color-text-maxcontrast);
}

/* Skeleton Screen Styles */
.skeleton-screen {
	width: 100%;
	height: 100%;
	padding: 2rem;
	animation: pulse 2s infinite;
}

@keyframes pulse {
	0%, 100% {
		opacity: 1;
	}
	50% {
		opacity: 0.85;
	}
}

.skeleton-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	margin-bottom: 2rem;
	padding: 1rem;
	background: var(--color-background-dark);
	border-radius: var(--border-radius);
}

.skeleton-title {
	width: 200px;
	height: 32px;
	background: linear-gradient(90deg, 
		var(--color-background-hover) 0%, 
		var(--color-background-dark) 50%, 
		var(--color-background-hover) 100%);
	background-size: 200% 100%;
	animation: shimmer 1.5s infinite;
	border-radius: var(--border-radius);
}

.skeleton-controls {
	display: flex;
	gap: 1rem;
}

.skeleton-controls::before,
.skeleton-controls::after {
	content: '';
	width: 100px;
	height: 32px;
	background: linear-gradient(90deg, 
		var(--color-background-hover) 0%, 
		var(--color-background-dark) 50%, 
		var(--color-background-hover) 100%);
	background-size: 200% 100%;
	animation: shimmer 1.5s infinite;
	border-radius: var(--border-radius);
}

.skeleton-content {
	display: flex;
	flex-direction: column;
	gap: 2rem;
}

.skeleton-sheet {
	width: 100%;
	max-width: 900px;
	margin: 0 auto;
	padding: 2rem;
	background: var(--color-main-background);
	border: 1px solid var(--color-border);
	border-radius: var(--border-radius-large);
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
}

.skeleton-staff {
	width: 100%;
	height: 80px;
	margin-bottom: 1.5rem;
	background: repeating-linear-gradient(
		180deg,
		transparent,
		transparent 14px,
		var(--color-border) 14px,
		var(--color-border) 16px
	);
	position: relative;
}

.skeleton-staff::before {
	content: '';
	position: absolute;
	top: 20%;
	left: 5%;
	width: 90%;
	height: 60%;
	background: linear-gradient(90deg, 
		transparent 0%, 
		var(--color-background-hover) 20%, 
		var(--color-background-hover) 40%, 
		transparent 60%);
	background-size: 200% 100%;
	animation: shimmer 2s infinite;
}

.skeleton-playback {
	display: flex;
	align-items: center;
	gap: 2rem;
	padding: 1.5rem;
	background: var(--color-background-hover);
	border-radius: var(--border-radius-large);
	max-width: 900px;
	margin: 0 auto;
}

.skeleton-button {
	width: 44px;
	height: 44px;
	background: linear-gradient(90deg, 
		var(--color-background-dark) 0%, 
		var(--color-border) 50%, 
		var(--color-background-dark) 100%);
	background-size: 200% 100%;
	animation: shimmer 1.5s infinite;
	border-radius: 50%;
}

.skeleton-slider {
	flex: 1;
	height: 32px;
	background: linear-gradient(90deg, 
		var(--color-background-dark) 0%, 
		var(--color-border) 50%, 
		var(--color-background-dark) 100%);
	background-size: 200% 100%;
	animation: shimmer 1.5s infinite;
	border-radius: var(--border-radius);
}

.skeleton-time {
	width: 80px;
	height: 24px;
	background: linear-gradient(90deg, 
		var(--color-background-dark) 0%, 
		var(--color-border) 50%, 
		var(--color-background-dark) 100%);
	background-size: 200% 100%;
	animation: shimmer 1.5s infinite;
	border-radius: var(--border-radius);
}

@keyframes shimmer {
	0% {
		background-position: -200% 0;
	}
	100% {
		background-position: 200% 0;
	}
}

/* Ensure app-content-vue compliance */
.app-content-vue {
	position: relative;
	min-height: 100%;
	display: flex;
	flex-direction: column;
}

/* Settings Modal Content Styles */
.settings-modal-content,
.folder-browser-content {
	padding: 20px;
	min-height: 400px;
}

.settings-section {
	margin-bottom: 20px;
}

.settings-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-bottom: 12px;
}

.settings-section label {
	display: block;
	margin-bottom: 0;
	font-weight: 600;
	color: var(--color-main-text);
}

.folder-input-group {
	display: flex;
	gap: 10px;
	margin-bottom: 12px;
}

.folder-input {
	flex: 1;
	padding: 8px 12px;
	border: 2px solid var(--color-border);
	border-radius: var(--border-radius);
	background: var(--color-main-background);
	color: var(--color-main-text);
	font-size: 14px;
	cursor: pointer;
}

.folder-paths-list {
	margin-bottom: 16px;
	padding: 12px;
	background: var(--color-background-hover);
	border-radius: var(--border-radius);
	min-height: 60px;
	max-height: 200px;
	overflow-y: auto;
}

.empty-paths-hint {
	color: var(--color-text-maxcontrast);
	font-size: 14px;
	font-style: italic;
	text-align: center;
	padding: 20px 10px;
}

.folder-path-item {
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 8px 12px;
	margin-bottom: 8px;
	background: var(--color-main-background);
	border: 1px solid var(--color-border);
	border-radius: var(--border-radius);
}

.folder-path-item:last-child {
	margin-bottom: 0;
}

.folder-path-item .icon-folder {
	flex-shrink: 0;
	color: var(--color-text-maxcontrast);
}

.folder-path-text {
	flex: 1;
	font-size: 14px;
	color: var(--color-main-text);
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.folder-input:hover {
	border-color: var(--color-primary-element);
}

.settings-hint {
	font-size: 13px;
	color: var(--color-text-maxcontrast);
	line-height: 1.5;
	margin: 8px 0;
}

.success-message,
.error-message {
	padding: 12px;
	border-radius: var(--border-radius);
	margin: 16px 0;
	display: flex;
	align-items: center;
	gap: 8px;
}

.success-message {
	background: var(--color-success-hover);
	color: var(--color-success-text);
	border: 1px solid var(--color-success);
}

.error-message {
	background: var(--color-error-hover);
	color: var(--color-error-text);
	border: 1px solid var(--color-error);
}

/* Folder Browser Styles */
.breadcrumb {
	padding: 12px;
	background: var(--color-background-hover);
	border-radius: var(--border-radius);
	margin-bottom: 16px;
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 4px;
}

.breadcrumb-item {
	padding: 4px 8px;
	border-radius: var(--border-radius);
	cursor: pointer;
	display: inline-flex;
	align-items: center;
	gap: 4px;
	transition: background 0.2s;
}

.breadcrumb-item:hover {
	background: var(--color-background-dark);
}

.breadcrumb-separator {
	color: var(--color-text-maxcontrast);
	margin: 0 4px;
}

.folder-list-browser {
	min-height: 300px;
	max-height: 400px;
	overflow-y: auto;
	border: 1px solid var(--color-border);
	border-radius: var(--border-radius);
	padding: 8px;
}

.browser-folder-item {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 8px;
	border-radius: var(--border-radius);
	cursor: pointer;
	transition: background 0.2s;
}

.browser-folder-item:hover {
	background: var(--color-background-hover);
}

.folder-name-browser {
	flex: 1;
}

.loading-folders,
.empty-folders {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	padding: 40px;
	color: var(--color-text-maxcontrast);
}

.current-selection {
	font-size: 13px;
	color: var(--color-text-maxcontrast);
}

.modal-actions {
	display: flex;
	gap: 8px;
}

/* README/Help Modal Styles */
.readme-modal-content {
	padding: 20px;
	max-height: 70vh;
	overflow-y: auto;
}

.readme-section {
	margin-bottom: 24px;
}

.readme-section:last-child {
	margin-bottom: 0;
}

.readme-section h3 {
	margin: 0 0 12px 0;
	font-size: 18px;
	font-weight: 600;
	color: var(--color-main-text);
}

.readme-section h4 {
	margin: 0 0 12px 0;
	font-size: 16px;
	font-weight: 600;
	color: var(--color-main-text);
}

.readme-section p {
	margin: 0 0 12px 0;
	line-height: 1.6;
	color: var(--color-text-maxcontrast);
}

.readme-section ul {
	list-style: disc;
	padding-left: 20px;
	margin: 0;
}

.readme-section li {
	line-height: 1.6;
	color: var(--color-text-maxcontrast);
}

.readme-section kbd {
	background-color: var(--color-background-hover);
	border: 1px solid var(--color-border);
	border-radius: 3px;
	padding: 1px 3px;
	font-family: 'SF Mono', 'Monaco', monospace;
	font-size: 12px;
	font-weight: 600;
	color: var(--color-primary-element);
}

</style>

<style>
/* The library opens from the button in Scores' playback bar (or "Open the library" on the
   start screen): Nextcloud's floating toggle would cover the bar's first controls */
#content.app-scores .app-navigation-toggle-wrapper {
	display: none !important;
}
</style>

<style>
/* Global styles (not scoped) for app icon - always white */
/* Apply filter to make the black icon white in all themes */
.app-menu-icon img[src*="scores/img/app.svg"] {
	filter: brightness(0) invert(1);
}

/* Remove custom toggle positioning - use Nextcloud default */

/* Force desktop layout behavior - sidebar should push content, not overlay */
/* Mobile responsiveness for welcome screen */
@media (max-width: 768px) {
	/* Align Welcome screen to top on mobile instead of center */
	.app-content-vue {
		display: flex !important;
		align-items: flex-start !important;
		justify-content: flex-start !important;
		padding-top: 0 !important;
	}

	/* Allow NcEmptyContent to scroll on mobile */
	.app-content-vue :deep(.empty-content) {
		max-height: none !important;
		height: auto !important;
		overflow-y: visible !important;
		padding: 0 !important;
		margin: 0 !important;
		position: static !important;
		transform: none !important;
	}

	/* Hide icon on mobile for cleaner look */
	.app-content-vue :deep(.empty-content__icon) {
		display: none !important;
	}

	.app-content-vue :deep(.empty-content__name) {
		margin-top: 0 !important;
		padding-top: 0 !important;
	}

	.app-content-vue :deep(.empty-content__message) {
		margin-top: 8px !important;
	}

	.app-content-vue :deep(.empty-content__action) {
		max-height: calc(100vh - 300px) !important;
		overflow-y: auto !important;
		padding-bottom: 20px;
		padding-top: 8px;
	}

	.welcome-info-container {
		padding: 0 16px 40px 16px;
		width: 100%;
		box-sizing: border-box;
		max-height: none !important;
	}

	.quick-tips,
	.license-info {
		max-width: 100%;
		width: 100%;
	}

	.license-info {
		font-size: 13px;
	}

	.license-text {
		font-size: 11px;
	}

	.license-details summary {
		font-size: 12px;
	}
}

@media (min-width: 1024px) {
	/* When navigation is open, ensure content has proper margin */
	#content-vue:not(.app-navigation-hidden) #app-content-vue {
		margin-left: 300px;
		transition: margin-left 0.3s ease;
	}

	/* When navigation is hidden, content should be full width */
	#content-vue.app-navigation-hidden #app-content-vue {
		margin-left: 0;
		transition: margin-left 0.3s ease;
	}
}

/* Playback controls are now elastic (width: 100%) and will automatically adapt to container width */

</style>

<style>
/* Global styles - not scoped - to override Nextcloud defaults */

/* Prevent double scrollbar - only MusicViewer should scroll */
#app-content-vue {
	overflow: hidden !important;
	/* the height under Nextcloud's header (100vh reached below the bottom of the window) */
	height: 100%;
}

.app-content-vue {
	overflow: hidden !important;
	height: 100%;
	padding-bottom: 0 !important;
}

.app-content-vue :deep(.app-content) {
	padding-bottom: 0 !important;
}

/* Override the CSS variable that controls child item indentation for folder contents */
/* Using multiple selectors and high specificity to override Nextcloud's default */
li.app-navigation-entry.folder-item .app-navigation-entry__children,
.app-navigation-list li.folder-item .app-navigation-entry__children,
ul li.folder-item .app-navigation-entry__children {
	--app-navigation-item-child-offset: 0px !important;
	padding-inline-start: 0 !important;
	padding-inline-end: 0 !important;
	padding-left: 0 !important;
	padding-right: 0 !important;
}

/* SHOW FILE TYPE ICONS FOR ALL FILE ITEMS (both in folders and root) */
/* MuseScore files (.mscz, .mscx) show FileMusic icon, others show MusicNote icon */
li.file-in-folder .app-navigation-entry-icon,
li.file-in-folder div.app-navigation-entry-icon,
li.file-in-folder .app-navigation-entry__icon,
li.file-in-folder div.app-navigation-entry__icon,
li.file-item .app-navigation-entry-icon,
li.file-item div.app-navigation-entry-icon,
li.file-item .app-navigation-entry__icon,
li.file-item div.app-navigation-entry__icon {
	display: flex !important;
	align-items: center;
	justify-content: center;
	visibility: visible !important;
}

/* Add minimal left padding to root level files */
li.file-item,
li.file-item > a,
li.file-item .app-navigation-entry-link {
	padding-left: 0px !important;
}

/* Files in folders now show icons, so use default Nextcloud spacing */
li.file-in-folder,
li.file-in-folder > a,
li.file-in-folder .app-navigation-entry-link {
	/* Nextcloud will automatically handle icon spacing */
	padding-right: 0 !important;
	padding-inline-end: 0 !important;
	margin-right: 0 !important;
	margin-inline-end: 0 !important;
}

/* Remove padding from nested elements to avoid double padding */
li.file-in-folder *,
li.file-in-folder > *,
li.file-in-folder > a *,
li.file-in-folder .app-navigation-entry__name,
li.file-in-folder .app-navigation-entry-link__name,
li.file-in-folder a,
li.file-in-folder span,
li.file-in-folder div,
li[class*="file-in-folder"] *,
li[class*="file-in-folder"] span {
	padding-right: 0 !important;
	padding-inline-end: 0 !important;
	padding-inline-start: 0 !important;
	margin-right: 0 !important;
	margin-inline-end: 0 !important;
}

/* ULTRA SPECIFIC override for the link inside file items in folders - use default icon spacing */
.app-navigation ul.app-navigation-list li.file-in-folder.app-navigation-entry:not(.app-navigation-entry--editing) > a.app-navigation-entry-link,
.app-navigation .app-navigation-list li.file-in-folder.app-navigation-entry > a.app-navigation-entry-link,
ul.app-navigation-list > li.file-in-folder.app-navigation-entry:not(.app-navigation-entry--editing) .app-navigation-entry-link {
	padding-inline-end: 0 !important;
	padding-right: 0 !important;
	/* Removed custom left padding - Nextcloud handles icon spacing automatically */
}

/* Extra specific targeting for Nextcloud's component structure */
li.file-in-folder .app-navigation-entry-wrapper,
li.file-in-folder .app-navigation-entry,
li.file-in-folder .app-navigation-entry__children,
li.file-in-folder [class*="app-navigation"],
li.file-in-folder [class*="entry"] {
	padding-right: 0 !important;
	padding-inline-end: 0 !important;
	padding-inline-start: 0 !important;
	margin-right: 0 !important;
	margin-inline-end: 0 !important;
}

/* REMOVED - was contradicting scoped RTL rules for truncation */
/* Let the scoped :deep() rules handle text direction for truncation */

/* License Modal Styles */
.license-modal-content {
	padding: 20px;
	max-width: 600px;
	margin: 0 auto;
}

.license-modal-header {
	text-align: center;
	margin-bottom: 24px;
	padding-bottom: 16px;
	border-bottom: 2px solid var(--color-border);
}

.license-modal-header h3 {
	margin: 0 0 8px 0;
	font-size: 20px;
	font-weight: 600;
	color: var(--color-main-text);
}

.license-version {
	margin: 0;
	font-size: 14px;
	color: var(--color-text-maxcontrast);
	font-weight: 500;
}

.license-modal-body {
	margin-bottom: 24px;
}

.license-section {
	margin-bottom: 16px;
	padding: 16px;
	background-color: var(--color-background-hover);
	border-radius: 8px;
}

.license-section p {
	margin: 0;
	font-size: 14px;
	line-height: 1.6;
	color: var(--color-main-text);
}

.license-section strong {
	font-weight: 600;
	color: var(--color-primary-element);
}

.license-link-section {
	text-align: center;
	margin-top: 24px;
	padding-top: 16px;
	border-top: 1px solid var(--color-border);
}

.license-external-link {
	display: inline-block;
	padding: 10px 20px;
	background-color: var(--color-primary-element);
	color: var(--color-primary-element-text) !important;
	text-decoration: none;
	border-radius: 6px;
	font-weight: 500;
	font-size: 14px;
	transition: background-color 0.2s ease, transform 0.1s ease;
}

.license-external-link:hover {
	background-color: var(--color-primary-element-hover);
	transform: translateY(-1px);
	text-decoration: none;
}

.license-modal-footer {
	display: flex;
	justify-content: center;
	padding-top: 16px;
	border-top: 1px solid var(--color-border);
}

.license-link {
	display: inline;
	padding: 0 4px;
	background: none;
	border: none;
	color: var(--color-primary-element);
	font-weight: 600;
	font-size: inherit;
	text-decoration: none;
	cursor: pointer;
	transition: color 0.2s ease;
}

.license-link:hover {
	color: var(--color-primary-element-hover);
	background: none;
	text-decoration: underline;
}

/* OSMD link style */
.osmd-link {
	color: var(--color-primary-element);
	font-weight: 600;
	text-decoration: none;
	transition: color 0.2s ease;
}

.osmd-link:hover {
	color: var(--color-primary-element-hover);
	text-decoration: underline;
}

/* MuseScore file icon color */
.musescore-icon {
	color: var(--color-primary-element) !important;
}

.favorites-filter-btn.is-active :deep(.material-design-icon) {
	color: var(--color-warning, #e9a845);
}

.material-design-icon.is-favorite,
:deep(.material-design-icon.is-favorite) {
	color: var(--color-warning, #e9a845);
}

</style>
