# Decisions

Append-only, newest last. Date entries when the decision is made.

## 2026-12-09 — Popup menus and cross-instance dialogs are pad zones

**Decided:** `checkIfADLUp()` returns true when a visible ADL popup menu (`.adl-menu`, via new exported `getOpenPopupMenu()`) or a visible `.adl-overlay-host` exists, not only when the held ADL instance reports `isDialogOpen()`. `getADLPadZone()` prefers a visible `.adl-dialog` zone over menus. `getGamepadSelectableElements()` prunes elements under an `inert` ancestor. B in `adlMenuPadDown` dismisses the dialog when open/host visible and always closes popup menus. Public `register({ adl })` wiring in hosts is unchanged.

**Why:** `popupMenu` never sets `currentADLDialog`, so pad input fell through to the host game and menus were dead. Separately, bundles can contain two ADL module instances (host copy plus a nested copy via an engine dependency); the instance handed to GamepadHelper may not be the one that opened the dialog, making JS state stale while the DOM overlay is ground truth. Zone preference + inert pruning stop selection leaking into the inert background behind a modal. Verified headlessly (fabricated pad through the real polling path): in-game popup navigated Save and Quit → Inventory and activated on A; Strength dialog DOWN selected Dismiss inside the dialog and A closed it, with no panel leak.
