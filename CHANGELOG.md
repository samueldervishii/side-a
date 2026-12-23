# Changelog

What changed in each version, newest first. The format is [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [semantic versioning](https://semver.org).

## [Unreleased]

## [1.3.3] - 2026-12-23

### Added
- One command to install or update the Ubuntu app. It is in the README

### Fixed
- One win or picture that cannot sync no longer stops all the others. It is skipped and tried again, and the Sync button says how many are left
- A picture that cannot be saved or sent is no longer tried every 2 minutes. It waits 5 minutes, then 30, then until the app is next started. **Sync now** tries it straight away
- Changing the sync key no longer forgets pictures that are still to come

## [1.3.2] - 2026-12-22

The first public version.

### Added
- On phones, **Cancel** puts the keyboard away while writing, and so does a tap on an empty part of the page. What was typed stays

### Fixed
- On iPhone, the page no longer scrolls past the dark bar at the bottom

### Security
- The file with the sync key is private from the moment it is created
- Releases are built in a job that cannot publish, and packages may not run scripts while installing

## 1.3.1 - 2026-12-22

### Fixed
- On iPhone, a border showed around the first link or button when a panel opened
- On phones, a button stayed lit after it was tapped
- The page behind an open panel could scroll

## 1.3.0 - 2026-12-22

### Added
- About, with the version, links, and where your wins are kept
- **Check for updates**, which asks GitHub only when you press it

### Changed
- The Alt+Shift+W switch moved into About, which leaves more room for your months

### Security
- Other programs can no longer run their own code through Side A's copy of Electron
- The app refuses the camera, microphone, location and notifications, and opens only its own links

## 1.2.0 - 2026-12-22

### Added
- **Sync now** and **Change key**

### Changed
- The Sync button shows whether sync is on and when it last ran, instead of asking for the key again

### Fixed
- Mistyping a new key no longer breaks a working connection

## 1.1.0 - 2026-12-22

### Added
- Sync between the computer and the phone, through your own site
- The phone app: opens from the home screen and works offline

### Fixed
- A note could be lost when switching wins right after typing it

## 1.0.0 - 2026-12-22

### Added
- The Ubuntu app: one record a month, wins with text, a picture or a song, kept as plain files in `Documents/Side A`

[Unreleased]: https://github.com/samueldervishii/side-a/compare/v1.3.3...HEAD
[1.3.3]: https://github.com/samueldervishii/side-a/releases/tag/v1.3.3
[1.3.2]: https://github.com/samueldervishii/side-a/releases/tag/v1.3.2
