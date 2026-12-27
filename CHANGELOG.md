# gamepadhelper changelog

## Unreleased

### Fixed

- Release held buttons and axis directions and reset active axis velocities to `0` before firing `onDisconnect` when a gamepad disconnects (PR #1)

### Added

- Node disconnect regression test in `test/disconnect.js`

## 1.2.0 - 2025-05-17

### Fixed

- Using wrong inputHelper methods

## 1.1.0 - 2025-03-25

### Changed

- Minor refactoring
- Removed ADL dependency
- UI navigation now checks based on center of element instead of top-left
- Improved check for hidden elements

## 1.0.0 - 2025-01-21

### Changed

- First release, converted from Managed Script to it's own repo