# Changelog

All notable changes to the Scores app will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## 0.26.1

- Eight new App Store screenshots of the current version: library and favorites, mixer with voices and part volumes, metronome and practice menu, dark theme with view options, single line, transposition, and two on a phone (mixer, full screen).

## 0.26.0

- Guitar Pro (.gp, .gp3, .gp4, .gp5, .gtp) and Power Tab (.ptb) files, converted in the browser like MuseScore files.
- Browser conversions (MuseScore 1–3, Guitar Pro) are kept on the server for each user: the next opening is immediate.
- Metronome clicks while playing and a count-in measure before the start (metronome button next to the BPM).
- Speed trainer: with Loop or a section, each repeat is 5% faster up to the written tempo.
- Mixer: volume slider per part, "My part" (one part in front, the others softer) and starting note (the part's next note, also when muted).
- View options: transpose the sound too.
- Two-finger zoom on phones and tablets (the zoom buttons are hidden on phones); the screen stays on while playing.
- Public shares open MuseScore and Guitar Pro files too.
- Help: new features, Guitar Pro, and an invitation to rate Scores on the App Store.

## 0.25.3

- The full screen button is always there: where the browser has no full screen for a page element (Safari on iPhone), the score and its playback bar fill the whole window instead (the button or Escape go back).

## 0.25.2

- Phones: title, progress bar and time get a row of their own under the playback buttons (the title had no room left).
- Narrow screens: no part names on the systems after the first one, so the music keeps the width.
- New App Store screenshots: favorites, section loop with a voice hidden, dark theme with the view options, phone with the voices in the mixer.

## 0.25.1

- The favorites star is now on the right of the search field.

## 0.25.0

- Voices: when two or more voices share a staff, the mixer shows a row for each voice under its part, with its own Solo, Mute and eye buttons, to hear or read a single voice.

## 0.24.0

- New View options menu (eye button) gathering all display settings.
- Single line: the whole score on one line that scrolls sideways and follows the music while playing.
- Line breaks from the file: systems break where the MusicXML file says so.
- Transposition of the notation by semitones (key signatures and chord symbols follow); playback keeps the file's pitches.

## 0.23.0

- The score follows Nextcloud's theme: in a dark theme it is drawn in light colours on a dark background.
- Short part names (abbreviations) on the systems after the first one.
- New A button in the playback bar to show or hide lyrics and chord symbols, offered only when the score has them; the choice is remembered.

## 0.22.0

- Favorites: mark scores with the star button next to their name, and use the star beside the search box to show only your favorites. Favorites are saved per user.

## 0.21.0

- Click a measure in the score to start playing from that measure.
- New Section button: click the first and last measure of a passage to highlight it and repeat it until you stop (Escape clears it).

## 0.20.10

- While playing, the space above the first staff leaves room for notes on two ledger lines (was three).

## 0.20.9

- Mixer: an eye button after Mute hides or shows each part on the page; Solo and Mute no longer change what is shown. Described in the Help.
- App Store screenshots with new file names on the main branch (the store's image proxy never fetched the commit-pinned addresses).

## 0.20.8

- Files saved with MuseScore 4 (which the browser converter cannot read) are converted on the server with the MuseScore program set in `musescore_path`; results are cached. Without it, a clear message asks to install MuseScore or export MusicXML. Described in the Help.

## 0.20.7

- Parts in Mute (or not in Solo) are hidden from the score, which is laid out again at once, also while playing. Empty staves are hidden too while parts are hidden. Described in the Help.

## 0.20.6

- App Store screenshots point to a fixed commit, so the store shows the current images.

## 0.20.5

- Automatic scrolling leaves room above the current system for notes on three ledger lines.

## 0.20.4

- Automatic scrolling leaves room above the current system for notes on four ledger lines.
- Mixer: Solo and Mute icons placed directly after each part name.

## 0.20.3

- Automatic scrolling leaves room above the current system for notes on four ledger lines.
- Mixer: Solo and Mute shown as icons, right next to each part name.

## 0.20.2

- Mixer button moved into the transport group, right after Loop.
- On phones, the zoom group sits at the right end of the second row.

## [0.20.1] - 2026-12-07

### Changed
- While a score plays, each time the cursor reaches the next system (the group of staves played together) its first staff moves to the top of the score area; at the end or on Stop the score goes back to the top
- Mixer, zoom and full screen are aligned to the right end of the playback bar

## [0.20.0] - 2026-12-07

A new playback screen and a more accurate engine. This version collects the 0.11.x series:

- **Playback bar** redesigned in Nextcloud's style: Play/Pause as the primary button, the score's name and format, a clickable progress bar, measure counter, BPM and volume that apply while you type, zoom also during playback
- **Library** opens from the button left of Play and closes by itself when a score is opened, so the score gets the whole width
- **Mixer** with the name of each part and Solo/Mute toggles; parts start at the same level
- **Phones**: 44 px controls, two-row bar, iPhone audio also in Silent mode
- **Score**: the page follows the cursor through the whole score; the score fits any window width; brass valve fingerings in one row; symbols in part names (B♭)
- Per-score address (#/file/<id>), Help for everyone, translated messages

## [0.11.8] - 2026-12-07

### Changed
- The library button always shows the same icon; its highlight shows whether the library is open

## [0.11.7] - 2026-12-07

### Fixed
- The page now follows the cursor through the whole score: an old global style made the score a second, nested scroll box, so the page stopped following after the first systems (e.g. scores with many parts)
- The viewer had the height of the whole window instead of the space under Nextcloud's header: the last part of the score was below the screen
- Following starts when the cursor reaches the last quarter of what is really visible (also with Safari's bars on iPhone), and brings its line near the top

## [0.11.6] - 2026-12-07

### Changed
- The library opens and closes from a button left of Play, in the playback bar: Nextcloud's floating menu button no longer covers the bar's first controls
- The library closes when a score is opened, so the score gets the whole width (also on desktop); on phones it also closes when you tap the score
- The start screen shows "Open the library" whenever the library is closed

## [0.11.5] - 2026-12-07

### Fixed
- BPM and volume apply while you type, also during playback (no need to press Enter)
- Zoom works during playback: the score is redrawn and playback goes on from the same point
- The welcome screen is centred in the whole app content
- The "Scores Folders" entry stands out in the sidebar

## [0.11.4] - 2026-12-07

### Fixed
- In windows narrower than the score's first drawing, the viewer grew wider than the window and only the left part of the score was visible: the score is now always drawn for the available width
- The BPM field showed "1…" in desktop browsers: no spin buttons in the number fields
- On narrow screens the title no longer overlaps the composer

## [0.11.3] - 2026-12-07

### Fixed
- The playback cursor was hidden behind the white sheet of the score (0.11.2)

## [0.11.2] - 2026-12-07

Redesign of the playback screen, after a design review (Nextcloud look, phones first).

### Changed
- **Playback bar**: Play/Pause as the primary button; the open score's name and format above a larger progress bar; time and measure; labelled BPM and Volume fields; mixer, zoom and full screen grouped on the right
- **Mixer**: one row per part with the instrument's name and explicit **Solo** and **Mute** toggles, in score order (it showed P/S/M letters); several parts can be soloed together
- **Phones**: 44 px controls on touch screens, the bar on two rows that use the full width (the menu button only takes the corner of the first row), 16 px fields so iOS does not zoom the page, no full screen button where the browser cannot do it (iPhone)
- **Fingerings**: valve numbers written as staff text (e.g. trumpet parts), often repeated, were stacked into towers over the music: they become fingerings, drawn in one small row above the notes
- The sidebar shows the format when two scores have the same name, and long names keep their beginning and end
- The open score has its own address (`#/file/<id>`): reload, back button and links reopen it; the browser tab shows its name
- Help: in the sidebar for everyone (the folders setting stays for administrators); texts describe the real controls; credits moved into Help; the start screen offers "Open the library" on small screens
- The score sits on the theme's background as a white sheet; the cursor takes the theme's primary colour; Nextcloud 9 button variants (primary buttons were drawn as secondary)

### Fixed
- Opening Help stopped the player and lost the position and the mixer
- A click on the progress bar now moves to that point
- MuseScore part names such as "BaccidentalFlat Trumpet" are shown as "B♭ Trumpet"
- Error messages are translated; accessible names, pressed states and focus outlines for all controls

## [0.11.1] - 2026-12-07

### Fixed
- **iPhone/iPad: no sound in Silent mode.** Safari treated the score as "ambient" sound, which Silent mode mutes; Scores now declares itself a media player (Audio Session API, iOS 16.4+), like a music app
- **Balanced instruments**: every part starts at the same level. The volumes saved in the file are no longer applied, and the different loudness of the soundfont's instruments (a tuba sample is about 7 times louder than a violin one) is measured and compensated when the score loads; written dynamics still apply
- MuseScore files: symbols in part names were shown as their names ("Voce Si accidentalFlat"), now as characters ("Voce Si♭")
- MEI and Guitar Pro files were listed but could not be opened: they are no longer listed, and the help no longer mentions them

### Changed
- App Store description: supported formats, playback, practice tools, library and a privacy note (also in Italian)

## [0.11.0] - 2026-12-07

New playback engine: the score is played as written.

### Fixed (playback accuracy)
- **Transposing instruments** sounded at written pitch (B♭ trumpets and clarinets a tone too high, E♭ alto saxes a major sixth too high): `<transpose>` is now applied
- **Tempo**: the score's tempo is used (it was always reset to 120 BPM), with all tempo changes; rit./accel. are played as gradual changes; fermatas hold the note
- **Percussion** was played as piano notes (or not at all): unpitched parts play a General MIDI drum kit (bass drum, snare, toms, cymbals, hi-hat, triangle, wood block, …) mapped from `<midi-unpitched>`
- **Ties** of more than two notes, and ties through repeated measures, are held for their whole length; long notes no longer fade out after the 3 s of the sample (sustain loop)
- **Repeats, voltas, D.C./D.S./coda** follow OSMD's playback order; the cursor, the measure counter and the time follow the music exactly (no more skipped or doubled cursor moves)
- **Dynamics** (pp…ff, sfz, fp, crescendo/diminuendo hairpins) and **articulations** (staccato, staccatissimo, tenuto, accents, marcato, portato, slurs, breath marks) change loudness and note length; staccato is no longer louder
- Grace notes, arpeggios, single-note tremolos/rolls, part volume and pan from the score
- Instruments: when an exporter writes the piano for every part, or a program of another family, the part name decides (e.g. "Sousaphone", "Euphonium", "Bass Tuba")
- Time and progress were estimated assuming 4/4: they are now exact, for any meter and tempo
- Titles and lyrics with accented letters in MusicXML files were garbled (UTF-8 decoding)
- MuseScore volta labels showed `<font size="11"/>` markup

### Added
- **MuseScore files (.mscz, .mscx) play back** (they were view-only)
- Mixer: one channel per part (parts with the same instrument were grouped); mute/solo act immediately, also on sounding notes
- Tempo can be changed while playing, without a gap; BPM range 20–300
- Keyboard: F returns to the start, L toggles loop, M toggles the mixer
- Translations of the new texts (DE, ES, FR, IT, NL)

### Changed
- OpenSheetMusicDisplay 1.9 → 3.0 (faster loading, better repeat/tie handling)
- `osmd-audio-player` (unmaintained since 2022) replaced by the app's own engine (`src/playback/`): Web Audio look-ahead scheduling on the audio clock, output-latency compensated cursor, samples decoded only for the notes the score uses
- @nextcloud/vue 9.15, @nextcloud/dialogs 7.6 (Vue 3), Vue 3.5.47; components imported one by one: JavaScript bundle 2.68 → 2.48 MB, CSS 297 → 94 KB
- Layout fixes for @nextcloud/vue 9.15 (navigation toggle no longer covers the Play button; help button beside the title; navigation closes once on mobile)
- The score view follows the cursor by scrolling only the score area

## [0.10.1] - 2026-12-07

### Added
- **Nextcloud 35 support**: compatibility range is now Nextcloud 30 – 35 (tested on Nextcloud Hub 26 Summer, 35.0.3)

## [0.10.0] - 2026-12-07

### Added
- **Nextcloud 34 support**: compatibility range is now Nextcloud 30 – 34 (tested on Nextcloud Hub 26 Spring, 34.0.6)
- **PHP 8.5 support**: PHP range is now 8.1 – 8.5
- **Translations shipped with the app**: the `l10n` folder (DE, ES, FR, IT, NL) is now included in the release package; JS translation files regenerated from the JSON sources, including the new Help screen strings

### Changed
- Welcome screen tips and Help ("How to Use Scores") texts are now fully translatable
- Controllers use PHP attributes (`#[NoAdminRequired]`, `#[NoCSRFRequired]`, `#[PublicPage]`) instead of docblock annotations
- App settings use `IAppConfig` instead of the deprecated `IConfig` app-value methods
- Files are resolved with `Folder::getFirstNodeById()` instead of the deprecated `getById()`
- Logging uses an injected PSR-3 `LoggerInterface` instead of the removed `\OC::$server->getLogger()` private API
- Release is now signed with the official `occ integrity:sign-app` tool

### Fixed
- Public share links were generated with a wrong route name (`mxml-scores.public.showShare`)
- Public share page failed to load because of a wrong `IInitialState` import
- Implicitly nullable parameter in `setScoresFolder()` (deprecated since PHP 8.4)
- Main template no longer emits a nested `<html>` document inside the Nextcloud layout

## [0.9.17] - 2024-12-09

### Changed
- **Welcome Screen**: Updated Quick Tips layout with aligned keyboard shortcut descriptions
- **Terminology**: Changed "tempo" to "BPM" across all UI elements and translations
- **Translations**: Updated all language files (IT, DE, ES, FR, NL) to use "BPM" instead of "tempo"
- **Typography**: Removed bold formatting from MuseScore notice in Quick Tips
- **Spacing**: Improved vertical spacing in Quick Tips section with better separation between command groups
- **Layout**: Optimized tip-key column width to 70px for more compact display
- **Credits**: Consolidated license information with removed line breaks for cleaner presentation

### Technical Improvements
- Enhanced CSS with box-sizing border-box for responsive containers
- Implemented flexbox layout for aligned keyboard shortcut descriptions
- Added targeted margin-bottom for improved visual hierarchy in Quick Tips

## [0.9.14] - 2024-12-04

### Added
- **Clean Deployment Script**: New `deploy-clean.sh` script for production-only deployments
- Documentation for clean deployment workflow in scripts README

### Changed
- **Production Deployments**: Server and GitHub releases now contain ONLY production-ready files
- Removed development files from production: source files (src/), configs, tests, docs, README/CHANGELOG
- GitHub release workflow updated to create cleaner packages
- Deployment now includes only: built JS/CSS, PHP backend, templates, app metadata, and icons

### Technical Improvements
- Created dedicated clean deployment script with detailed documentation
- Updated release workflow to exclude all non-essential files
- Server deployment reduced to 18 essential files only

## [0.9.13] - 2024-12-04

### Added
- **MuseScore Integration**: Full support for MuseScore files (.mscz, .mscx) with client-side conversion to MusicXML
- **Smart File Detection**: Automatic detection and conversion of MuseScore files using webmscore library
- **Icon Differentiation**: Distinct icons for MuseScore files (FileMusic) vs other formats (MusicNote) in sidebar
- Lazy-loading of webmscore module (~8-10 MB) only when MuseScore files are detected
- WASM support for MuseScore conversion with proper Content Security Policy configuration

### Changed
- Updated Content Security Policy to allow Web Workers and jsdelivr CDN for webmscore
- Added webmscore@1.2.1 as dependency for MuseScore file support
- Backend now recognizes .mscz and .mscx extensions in file listing
- Vite configuration updated to exclude webmscore from pre-bundling for proper WASM handling

### Fixed
- Fixed `isMuseScoreFile` function not being exposed to Vue template (caused render errors)
- Resolved CSP violations for Web Workers used by webmscore
- Resolved CSP violations for fetching WASM files from jsdelivr CDN
- Fixed playback controls CSS not being deployed to production
- **Fixed cursor scrolling speed**: MuseScore files now have correct cursor speed during playback (was double speed due to higher iteration event frequency)

### Technical Improvements
- Created MuseScoreConverter utility module with proper error handling
- Enhanced MusicViewer to handle both standard MusicXML and MuseScore files
- Added comprehensive logging for MuseScore conversion process
- Improved build process to handle WASM modules correctly
- Implemented cursor throttling mechanism (100ms minimum interval) to prevent double-advancing on files with high iteration frequency

## [0.9.9] - 2024-12-02

### Changed
- Updated app screenshots to reflect v0.9.8 interface improvements
- Updated repository URLs to match renamed GitHub repository (Scores with capital S)

## [0.9.8] - 2025-11-15

### Added
- Mobile-optimized playback controls layout with touch-friendly buttons
- Reversed mixer channel button order for better visual organization
- Flexbox-based vertical alignment for Welcome screen on mobile

### Changed
- **Mobile UX**: Welcome screen now aligns to top on mobile devices instead of center
- **Mobile UI**: Removed folder score counters from navigation sidebar
- **Mobile Layout**: Playback bar reorganized - controls and progress on first row, tempo/volume/zoom on second row
- **Quick Tips**: Moved "Use Files app" message into Quick Tips section
- **Quick Tips**: Added keyboard shortcuts documentation (F key for return to start, arrow keys for zoom)
- **Quick Tips**: Removed redundant + - keys from zoom instructions (only arrow keys now)
- Simplified Welcome screen by removing "Upload & Share" section
- Reduced top spacing on mobile Welcome screen for better space utilization

### Fixed
- Mobile playback bar no longer shows tempo/volume sliders (compact number inputs only)
- Progress bar stays on first row on mobile with proper flex layout
- Touch targets for all playback buttons meet minimum 44x44px accessibility guidelines
- AudioContext cleanup improved to reduce console warnings during score switching
- Mobile Welcome screen spacing significantly reduced with proper flexbox alignment

### Technical Improvements
- CSS transform removed in favor of proper flexbox alignment (align-items: flex-start)
- Playback controls use flex-shrink for responsive layout on mobile
- Input fields width reduced to 60px on mobile for better space efficiency
- Removed CSS for unused "Upload & Share" section
- Enhanced mobile media queries for better responsive behavior

## [0.9.7] - 2025-11-12

### Added
- Nextcloud App Store submission preparation
- Code signing certificate infrastructure
- Comprehensive test suite with Playwright
- GitHub Actions workflows for CI/CD and releases
- Production deployment automation scripts

### Changed
- App renamed from "mxmlscores" to "scores" for better branding
- Repository structure reorganized with project-files directory
- Improved documentation for deployment and App Store submission

### Fixed
- Dependabot automated updates disabled to reduce repository clutter
- Line ending consistency in backup files (CRLF to LF)
- GitHub repository configuration and remote URLs

### Technical Improvements
- Certificate Signing Request (CSR) generated for App Store
- Pull Request submitted to nextcloud/app-certificate-requests (#856)
- Package signing script with OpenSSL integration
- Enhanced build and deployment pipeline

## [0.9.6] - 2025-11-11

### Added
- Multiple Score Folders configuration support with JSON storage format
- Interactive folder browser in Score Folders settings
- Change detection for Score Folders settings (Save button disabled when no changes)
- Backward compatibility for old CSV-based folder configuration format
- Direct folder addition from Browse dialog (removed redundant Add button)
- Comprehensive backup and packaging scripts in project-files/scripts/

### Fixed
- **Critical**: Score Folders configuration key mismatch - ApiController now correctly reads from 'scores_folders' (JSON) instead of 'scores_folder' (CSV)
- **Critical**: Files in newly added Score Folders (e.g., MieScores) now appear correctly in the scores list
- Score Folders settings now properly trigger recursive folder scan and file list refresh after Save
- Improved state management for Score Folders with original state tracking

### Changed
- Score Folders UI streamlined: Browse → Confirm now directly adds folders to list
- Save button in Score Folders settings only enabled when changes are detected
- Enhanced ApiController.php to support both JSON array and CSV fallback for folder paths
- Updated package-app.sh to include LICENSE and CHANGELOG.md in distribution
- Version bump from 0.9.5 to 0.9.6 in info.xml and package.json

### Technical Improvements
- Added `originalScoresFolderPaths` ref for change tracking in App.vue
- Added `hasPathsChanged` computed property for intelligent Save button state
- Improved `confirmFolderSelection()` to add folders directly to list
- Enhanced `saveScoresFolder()` to update original state after successful save
- Added proper JSON decoding with fallback to CSV in ApiController.php listFiles()

## [0.9.5] - 2025-11-10

### Added
- **iOS/iPadOS Audio Support**: Comprehensive audio playback support for iOS Safari 17.0+
  - Correct iOS audio unlock pattern (silent sound before AudioContext resume)
  - iOS app lifecycle management for background/foreground transitions
  - Exposed AudioContext to window for debugging capabilities
  - Comprehensive logging for audio state diagnostics
- **Testing Infrastructure**: TestSprite-based iOS audio diagnostic test suite
  - 6 specialized tests for iOS audio verification
  - iPhone 15 Pro Max WebKit simulation in Playwright
  - Automated AudioContext state monitoring
  - Soundfont loading verification with network request tracking

### Fixed
- Search counter alignment now matches folder counter position
- iOS Safari audio context state management
- Background/foreground audio state transitions on iOS

### Changed
- Improved Quick Tips display with clear keyboard shortcut formatting
- Updated keyboard shortcuts documentation (↑ ↓ for zoom, F for fullscreen)

## [0.9.4] - 2025-11-09

### Added
- Smart file name truncation from left for files in folders (max 30 chars + "...")
- File counter badges on folders showing total number of music files (including subfolders)
- Material Design folder icons with proper spacing
- Search result counter overlay aligned with folder counters
- Welcome screen with Quick Tips for keyboard shortcuts

### Fixed
- Folder expansion state management with proper Vue 3 Set reactivity
- CSS specificity issues for file name display in folders
- Counter bubble positioning alignment between search and folders
- Icon display and spacing in folder navigation

### Changed
- Optimized file display: files in folders truncate from left to show instrument names
- Root-level files have minimal left padding (5px) for better alignment
- Files in folders align with folder names (36px padding after folder icon)
- Improved CSS with text-overflow: clip for better rendering performance
- Enhanced event handling with @update:open for NcAppNavigationItem components

### Technical Improvements
- Added `formatFileNameForDisplay()` function for intelligent truncation
- Enhanced CSS specificity for Nextcloud component override
- Proper Vue 3 reactivity with expandedFolders Set
- Counter positioning with absolute positioning and transform

## [0.9.3] - 2025-11-09

### Added
- Full internationalization (i18n) support for Score Folders settings
- Translatable strings for all settings UI elements
- Folder browser with navigation and selection capabilities
- Multiple folder paths configuration UI

### Fixed
- Translation keys for Score Folders settings modal
- Folder path validation and security (path traversal prevention)

### Changed
- Score Folders settings now support multiple paths as JSON array
- Improved settings modal layout and user experience
- Enhanced folder browsing with parent navigation

## [0.9.2] - 2025-11-09

### Added
- Support for Nextcloud 32.0.1
- Extended compatibility to Nextcloud 33.x
- Database schema updates for newer Nextcloud versions

### Changed
- Updated PHP minimum requirement to 8.1
- Extended max Nextcloud version to 33

## [0.9.1] - 2025-11-09

### Added
- Support for Nextcloud 31.0.10
- Extended compatibility to Nextcloud 32.x
- PHP 8.4 support

### Changed
- Updated PHP max version to 8.4
- Extended Nextcloud compatibility range

## [0.9.0] - 2025-11-08

### Added
- Initial public release
- Full MusicXML rendering with OpenSheetMusicDisplay
- Advanced playback controls with play, pause, stop, loop
- Instrument mixer with per-channel volume control and solo/mute
- Tempo control (40-240 BPM) with numeric input
- Master volume control (0-100) with numeric input
- Visual progress bar with time and measure indicators
- Real-time cursor tracking during playback
- Keyboard shortcuts: Space (play/pause), arrows (navigate), +/- (zoom)
- Smart search with real-time filtering across folders and files
- Folder navigation with expandable/collapsible folders
- Admin settings panel for configuring scores folder paths
- Multi-folder support for organizing music library
- Support for MusicXML (.xml, .mxml, .musicxml), compressed MusicXML (.mxl)
- Support for MEI and Guitar Pro formats (.gp, .gp3, .gp4, .gp5, .gpx)
- Responsive design with collapsible sidebar
- Material Design icons integration (library_music app icon)
- Files app integration for upload and sharing

### Technical Details
- Vue 3 Composition API frontend
- Vite build system with optimized bundling
- PHP 8.1+ backend with Nextcloud APIs
- OpenSheetMusicDisplay for music rendering
- Nextcloud Vue components for consistent UI
- Custom MixerInstrumentPlayer for advanced audio control

## [Unreleased]

### Planned Features
- Public share functionality for scores
- Playlist creation and management
- Score annotations and bookmarks
- Print-friendly score rendering
- MIDI export capabilities
- Transposition controls
- Metronome integration

---

[0.9.9]: https://github.com/micheledimeo/Scores/releases/tag/v0.9.9
[0.9.8]: https://github.com/micheledimeo/Scores/releases/tag/v0.9.8
[0.9.7]: https://github.com/micheledimeo/scores/releases/tag/v0.9.7
[0.9.6]: https://github.com/micheledimeo/scores/releases/tag/v0.9.6
[0.9.5]: https://github.com/micheledimeo/scores/releases/tag/v0.9.5
[0.9.4]: https://github.com/micheledimeo/scores/releases/tag/v0.9.4
[0.9.3]: https://github.com/micheledimeo/scores/releases/tag/v0.9.3
[0.9.2]: https://github.com/micheledimeo/scores/releases/tag/v0.9.2
[0.9.1]: https://github.com/micheledimeo/scores/releases/tag/v0.9.1
[0.9.0]: https://github.com/micheledimeo/scores/releases/tag/v0.9.0
