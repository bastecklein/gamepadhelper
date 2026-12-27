# gamepadhelper

Simple JavaScript library for handling gamepad input in web-based games, including standard controllers, WebXR VR controllers, canvas-based virtual touch pads, and Android TV remotes.

## Install

Install directly from GitHub:

```bash
npm install https://github.com/bastecklein/gamepadhelper.git
```

Its dependencies (`common-helpers` and `input-helper`) are also installed directly from GitHub.

## Usage

```javascript
import GPH from "gamepadhelper";

GPH.register({
    down(pad, button) {
        const name = GPH.standardButtonConversion(button);
        console.log(`Pad ${pad} pressed ${name}`);
    },
    up(pad, button) {
        const name = GPH.standardButtonConversion(button);
        console.log(`Pad ${pad} released ${name}`);
    },
    velocity(pad, axis, value) {
        console.log(`Pad ${pad} axis ${axis}: ${value}`);
    },
    onConnect(info) {
        console.log("Connected:", info.idx, info.id);
    },
    onDisconnect(info) {
        console.log("Disconnected:", info.idx);
    }
});
```

When a standard gamepad disconnects, held buttons and axis directions emit `up` events and active axes emit `velocity` resets to `0` before `onDisconnect` is called.

## Main API

All functions are exported individually and on the default export (`GPH`).

- `register(options)` — Registers listeners and settings:
  - `down(pad, button)` — Button or axis-direction press callback
  - `up(pad, button)` — Button or axis-direction release callback
  - `velocity(pad, axis, value)` — Axis movement callback (`axis` is mapped via `TRADITIONAL_AXES_NAMES`, e.g. `leftX`, `leftY`, `rightX`, `rightY`)
  - `onConnect({ idx, id, buttons, axes })` — Gamepad connected callback
  - `onDisconnect({ idx })` — Gamepad disconnected callback
  - `singleOnly` — Track only the first active gamepad (default `false`)
  - `remotes` — Handle Android TV remote key events (default `false`)
  - `ignoreKeyboard` — Ignore keyboard events for remotes when not on Android TV (default `false`)
  - `forceAndroidTV` — Force Android TV mode
  - `vrSession` — WebXR session for VR controller polling
  - `adl` — Optional ADL instance for menu/dialog navigation
- `unregister()` — Clears listeners and resets `remotes`, `adl`, and `singleOnly`.
- `standardButtonConversion(button)` / `vrPadButtonConversion(button, pad)` — Maps button/axis IDs to readable names (`STANDARD_BUTTONS` and VR equivalents).
- `vibrate(idx, duration)` — Triggers gamepad vibration when supported.
- `setManualPolling(setting)` / `forcePoll()` — Switch between automatic `requestAnimationFrame` polling and manual polling.
- `setVRSession(session)` — Updates the active WebXR session.
- `createVirtualPad(options)` — Creates an on-screen canvas touch pad (`canvas`, `holder`, `leftStick`, `rightStick`, `buttons`, `touchstickRadius`, `stickColor`, `downFunc`, `moveFunc`, `upFunc`).
- UI / ADL helpers: `setADLInstance`, `checkIfADLUp`, `getOpenPopupMenu`, `getADLPadZone`, `adlMenuPadDown`, `handleUIGamepadSelection`, `setGamepadTitleItem`, `clearGamepadTitleItem`, `highlightSelectedTitleElement`, `setScrollBehavior`.

## Development

```bash
node --test test/disconnect.js   # Run tests (requires Node.js with module registerHooks, e.g. Node 22.15+ / 24+)
npx eslint .                     # Lint (4-space indentation)
```

## Contributing

Bug reports and pull requests are welcome. Please keep changes focused and follow the existing code style (4-space indentation, ESLint rules in `eslint.config.mjs`).

## License

Apache-2.0 — see [LICENSE](LICENSE).

**Live on:** none known
**Ape Market ID:** none

## Related

`AGENTS.md` · `TODO.md` · `documentation/decisions.md`

Team playbooks, if the parent folder is present: `../_utility/playbooks/` — `release.md`, `migrate-legacy-app.md`.

