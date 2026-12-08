# Scores for Nextcloud

![App Name](https://img.shields.io/badge/App%20Name-Scores-blue?style=for-the-badge)
![App ID](https://img.shields.io/badge/App%20ID-scores-lightgrey?style=flat-square)
![Version](https://img.shields.io/badge/version-0.9.15-green?style=flat-square)
![License](https://img.shields.io/badge/license-AGPL--3.0-orange?style=flat-square)

Display, play, and manage MusicXML and MuseScore files directly in Nextcloud using OpenSheetMusicDisplay.

## Features

- 🎼 **Sheet Music Display**: Render MusicXML, MusicXML compressed (.mxl), MuseScore (.mscz, .mscx), and other music notation formats
- 🎹 **MuseScore Integration**: Native support for MuseScore files with automatic client-side conversion to MusicXML and full playback
- 🎨 **File Type Icons**: Visual differentiation between MuseScore files (FileMusic icon) and MusicXML files (MusicNote icon)
- ▶️ **Advanced Playback Controls**: Play, pause, stop, and loop with real-time cursor tracking
- 🎚️ **Instrument Mixer**: Individual volume control for each instrument/channel with solo/mute capabilities
- 🎵 **Tempo & Volume Control**: Precise BPM adjustment (40-240) and master volume with numeric inputs
- 📊 **Progress Tracking**: Visual progress bar with current time and measure indicators
- ⌨️ **Keyboard Shortcuts**: Space (play/pause), F (return to start), arrows (navigate/zoom)
- 🔍 **Smart Search**: Real-time search with match counter across all scores and folders
- 📁 **Folder Navigation**: Organized folder tree with expandable/collapsible folders and file counts
- 📝 **Smart File Display**: Automatic left truncation for files in folders to show instrument names
- 🌍 **Internationalization**: Full i18n support with translation system for settings and UI
- 📱 **Responsive Design**: Adaptive layout with collapsible sidebar and optimized spacing
- 🔄 **Files App Integration**: Upload and share scores using Nextcloud Files app
- 🎯 **Admin Settings**: Configure multiple scores folder paths for all users with folder browser

## Supported Formats

- **MuseScore** (.mscz, .mscx) - Automatic conversion, full playback

### MuseScore 4 files

The browser converter (webmscore) is based on MuseScore 3 and cannot read files saved with MuseScore 4.
Those files are converted on the server when MuseScore is installed there. Set the path of its command
line program (it must accept `-o out.musicxml in.mscz`):

```
occ config:app:set scores musescore_path --value=/usr/local/bin/mscore
```

On a server without a display, wrap MuseScore 4 with `xvfb-run` in a small script and set that script's path.
Converted files are cached in the app data folder. Without a configured MuseScore, users are asked to export
the score as MusicXML.
- **MusicXML** (.xml, .musicxml, .mxml) - Full playback support
- **MusicXML Compressed** (.mxl) - Full playback support

## Compatibility

- **Nextcloud**: 30.x - 35.x (tested on 34.0.6 and 35.0.3)
- **PHP**: 8.1 - 8.5 (tested on 8.3)
- **Node.js**: 20.x or later
- **npm**: 10.x or later
- **Browsers**: Chrome, Firefox, Safari (including iOS/iPadOS 17.0+)

## Installation

### Prerequisites

- Nextcloud 30.x - 35.x
- PHP 8.1 or later (8.2+ recommended)
- Node.js 20 or later
- npm 10 or later

## Usage

### Basic Usage

1. Navigate to the **Scores** app in Nextcloud
2. Use the search box to find specific scores, or browse the folder tree
3. Click on a score file to open it
4. The sheet music will be displayed with playback controls

### Playback Controls

- **Play/Pause/Stop**: Control playback with buttons or press `Space`
- **Loop**: Enable loop mode to repeat playback continuously
- **Tempo (BPM)**: Adjust playback speed from 40 to 240 BPM using numeric input
- **Volume (VOL)**: Control master volume from 0 to 100 using numeric input
- **Mixer**: Toggle instrument mixer to solo/mute individual channels (when available)
- **Progress Bar**: Visual timeline showing current playback position with time and measure count

### Navigation

- **Keyboard Shortcuts**:
  - `Space`: Play / Pause
  - `←` `→`: Navigate between measures
  - `+` `-`: Zoom in / out
- **Responsive Layout**: Toggle sidebar visibility to maximize sheet music viewing area

### File Management

- **Upload**: Use the Nextcloud **Files** app to upload new MusicXML files
- **Sharing**: Use the Nextcloud **Files** app to share scores with other users
- **Search**: Real-time search filters both folder names and file names with match counter
- **Folder Organization**: Files are organized in expandable folders with file counts
- **Smart Display**: Files in folders show truncated names from left to display instrument information

### Admin Configuration

Administrators can configure the default scores folder paths:
1. Click on **Scores Settings** in the sidebar footer
2. Add one or more folder paths using the folder browser
3. Browse and select folders containing music scores
4. Remove unwanted paths using the delete button
5. Paths are relative to each user's home directory
6. Leave empty to scan all user files
7. Settings are stored in Nextcloud app config and applied to all users

## Project Structure

```
scores/
├── appinfo/
│   ├── info.xml          # App metadata
│   └── routes.php        # App routes
├── lib/
│   └── Controller/       # PHP controllers
│       ├── PageController.php
│       ├── ApiController.php
│       └── SettingsController.php
├── src/
│   ├── main.js           # Vue app entry point
│   ├── init-app.js       # App initialization
│   ├── components/       # Vue components
│   │   ├── App.vue       # Main app with navigation
│   │   └── MusicViewer.vue  # Score viewer with playback
│   ├── utils/            # Utility classes
│   │   ├── MixerInstrumentPlayer.js  # Mixer implementation
│   │   └── MuseScoreConverter.js     # MuseScore to MusicXML converter
│   └── css/
│       └── main.scss     # Global styles
├── templates/
│   ├── main.php          # Main template
│   └── public.php        # Public share template
├── js/                   # Build output
│   ├── mxml-scores-main.js
│   └── init-app.js
├── css/                  # Build output
│   └── main.css
├── package.json          # Node dependencies
├── vite.config.js        # Vite configuration
├── project-files/        # Development & distribution files (gitignored except docs)
│   ├── scripts/          # Build, deploy, packaging scripts
│   │   ├── package-app.sh
│   │   ├── deploy-production.sh
│   │   ├── sign-app.sh
│   │   ├── backup.sh
│   │   └── README.md     # Scripts documentation
│   ├── docs/             # Development documentation
│   │   ├── INSTALL.md
│   │   ├── WORKFLOW.md
│   │   └── NEXTCLOUD_APPSTORE_SUBMISSION.md
│   ├── screenshots/      # App screenshots for documentation
│   ├── dist/             # Built packages (gitignored)
│   ├── backups/          # Local backups (gitignored)
│   └── testsprite/       # Test configuration (gitignored)
├── .github/
│   ├── workflows/        # GitHub Actions CI/CD
│   │   ├── build.yml     # Build and test workflow
│   │   ├── release.yml   # Automated release creation
│   │   └── lint.yml      # Code linting
│   ├── CONTRIBUTING.md   # Contribution guidelines
│   └── dependabot.yml    # Dependency updates
└── README.md             # This file
```

## Technologies Used

- **OpenSheetMusicDisplay**: Music notation rendering
- **webmscore**: MuseScore to MusicXML conversion (WASM)
- **Vue 3**: Frontend framework
- **Vite**: Build tool
- **Nextcloud Vue Components**: UI components
- **PHP 8.1+**: Backend API

## Version History

### v0.9.15 (2024-12-08)

- **MuseScore View-Only Mode**: MuseScore files (.mscz, .mscx) are now displayed with playback controls disabled
  - Visible but inactive controls provide clear visual feedback
  - Tooltips explain that playback is not available for MuseScore format
  - Full rendering and display functionality maintained
  - Quick Tips section updated to inform users about view-only limitation
- **Internationalization (i18n)**: Complete translation support for multiple languages
  - 🇮🇹 **Italian** (Italiano) - Full UI translation
  - 🇪🇸 **Spanish** (Español) - Full UI translation
  - 🇫🇷 **French** (Français) - Full UI translation
  - 🇩🇪 **German** (Deutsch) - Full UI translation
  - 🇳🇱 **Dutch** (Nederlands) - Full UI translation
  - Automatic language detection based on Nextcloud user preferences
  - Translation files for all UI elements including settings, tooltips, and messages
- **Mobile Layout Enhancements**: Improved responsive design for mobile devices
  - Fixed width controls: progress bar (162px), tempo/volume group (154px)
  - Optimized control group layout with better spacing
  - Reduced sheet viewer padding on mobile (8px) for maximum viewing area
  - Mixer button integrated into control group
- **User Experience Improvements**:
  - Enhanced Quick Tips with MuseScore file information
  - Better visual hierarchy in welcome screen
  - Improved disabled state styling for inactive controls
  - Consistent behavior across different file formats

### v0.9.13 (2024-12-04)

- **MuseScore Integration**: Full support for MuseScore files (.mscz, .mscx) with client-side conversion
  - Automatic detection and conversion using webmscore library
  - Lazy-loading of WASM module (~8-10 MB) only when needed
  - WASM support with proper Content Security Policy configuration
- **Visual Differentiation**: File type icons (FileMusic for MuseScore, MusicNote for MusicXML)
- **Playback Improvements**: Fixed cursor scrolling speed for MuseScore files
  - Implemented cursor throttling mechanism (100ms minimum interval)
  - Prevents double-advancing on files with high iteration frequency
- **Technical Enhancements**:
  - Created MuseScoreConverter utility module with proper error handling
  - Enhanced MusicViewer to handle both standard MusicXML and MuseScore files
  - Updated Content Security Policy for Web Workers and jsdelivr CDN
  - Backend now recognizes .mscz and .mscx extensions
  - Vite configuration updated for proper WASM handling

### v0.9.8 (2025-11-15)
- **Mobile Optimization**: Complete mobile UX overhaul
  - Welcome screen aligns to top on mobile with proper flexbox layout
  - Removed transform hacks in favor of align-items: flex-start
  - Significantly reduced top spacing for better space utilization
- **Touch-Friendly Playback Controls**: Accessibility improvements
  - All playback buttons meet minimum 44x44px touch target size
  - Compact mobile layout: controls and progress on first row
  - Tempo/volume controls on second row with 60px number inputs
  - Hidden tempo/volume sliders on mobile for cleaner interface
- **Improved Navigation**: Streamlined mobile sidebar
  - Removed folder score counters for cleaner look
  - Progress bar stays on first row with proper flex layout
  - Reversed mixer channel button order for better organization
- **Enhanced Quick Tips**: Better keyboard shortcuts documentation
  - Added F key (return to start) to Quick Tips
  - Added arrow keys for zoom (removed redundant +/- keys)
  - Moved "Use Files app" message into Quick Tips section
  - Removed separate "Upload & Share" section
- **Technical Improvements**: Better code quality
  - AudioContext cleanup improved to reduce console warnings
  - Flexbox-based responsive layout on mobile
  - Enhanced mobile media queries for better behavior

### v0.9.7 (2025-11-12)
- **Nextcloud App Store Submission**: Certificate signing infrastructure
  - Generated CSR and submitted to nextcloud/app-certificate-requests
  - App signing scripts with OpenSSL integration
  - Complete submission documentation in docs/APPSTORE_SUBMISSION.md
- **Comprehensive Test Suite**: 23 Playwright end-to-end tests
  - 100% test coverage of core features
  - Application loading, file browser, playback controls
  - Tempo/volume controls, zoom, keyboard shortcuts
  - Responsive design testing (mobile/tablet)
- **Code Quality**: Complete codebase analysis
  - Feature documentation with 20 identified features
  - Tech stack analysis and documentation
  - Code summary for automated testing
- **Repository Cleanup**: Improved project organization
  - App renamed from "mxmlscores" to "scores"
  - Dependabot disabled to reduce branch clutter
  - Line ending consistency fixes
- **Production Infrastructure**: Enhanced deployment pipeline
  - GitHub Actions workflows for CI/CD
  - Automated build and release creation
  - Production deployment scripts

### v0.9.6 (2025-11-11)
- **Score Folders Configuration Fix**: Critical bug fix for folder scanning
  - Fixed ApiController to read from correct configuration key ('scores_folders')
  - Files in newly added folders (e.g., MieScores) now appear correctly
  - Added backward compatibility for old CSV-based configuration
- **Improved Score Folders UI**: Streamlined folder management workflow
  - Browse → Confirm now directly adds folders (removed redundant Add button)
  - Save button intelligently disabled when no changes detected
  - Automatic file list refresh after saving new folder paths
- **Enhanced Configuration**: Multiple Score Folders with JSON storage
  - Support for multiple folder paths as JSON array
  - Interactive folder browser for easy path selection
  - Change detection for preventing unnecessary saves
- **Distribution**: Complete packaging and backup scripts in project-files/

### v0.9.5 (2025-11-10)
- **iOS/iPadOS Audio Support**: Fixed audio playback on iOS Safari 17.0+
  - Implemented correct iOS audio unlock pattern (silent sound before AudioContext resume)
  - Added iOS app lifecycle management for background/foreground transitions
  - Exposed AudioContext to window for debugging
  - Added comprehensive logging for audio state diagnostics
- **Testing Infrastructure**: Created TestSprite-based iOS audio diagnostic test suite
  - 6 specialized tests for iOS audio verification
  - iPhone 15 Pro Max WebKit simulation in Playwright
  - Automated AudioContext state monitoring
  - Soundfont loading verification
- **Search Counter Alignment**: Fixed visual alignment of search result counter with folder counters

### v0.9.4 (2025-11-09)
- **Smart File Display**: Left truncation for files in folders to show instrument names
- **File Counter Badges**: Folders show total number of music files (including subfolders)
- **Material Design Icons**: Folder icons with proper spacing
- **Welcome Screen**: Quick Tips for keyboard shortcuts
- **CSS Improvements**: Fixed folder expansion and counter positioning

### v0.9.3 (2025-11-09)
- **Internationalization**: Full i18n support for Score Folders settings
- **Folder Browser**: Navigate and select folders interactively
- **Security**: Path traversal prevention in folder validation

### v0.9.2 (2025-11-09)
- Added support for Nextcloud 32.0.1
- Updated PHP minimum requirement to 8.1
- Extended compatibility to Nextcloud 33.x
- Database schema updates

### v0.9.1 (2025-11-09)
- Added support for Nextcloud 31.0.10
- Extended compatibility to Nextcloud 32.x
- Updated PHP support to 8.4

### v0.9.0 (2025-11-08)
- Initial public release
- Full MusicXML playback support
- Admin settings panel
- Multi-folder support
- Smart search and navigation

## License

AGPL-3.0-or-later

## Credits

This app uses:

- **OpenSheetMusicDisplay (OSMD)** for music notation rendering
  Copyright © 2019 PhonicScore - [BSD-3-Clause License](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/blob/develop/LICENSE)

- **webmscore** for MuseScore file conversion to MusicXML
  Copyright © Musescore - [GPL-3.0 License](https://github.com/musescore/webmscore/blob/master/LICENSE)

## Support

For issues and feature requests, please use the issue tracker on the repository.
