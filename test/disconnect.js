import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

test("disconnect releases held inputs before notifying the listener", async () => {
    const pad = { index: 0, connected: true, buttons: [{ pressed: true }], axes: [-0.75] };
    globalThis.window = new EventTarget();
    globalThis.requestAnimationFrame = () => {};
    navigator.getGamepads = () => [pad.connected ? pad : null];

    // Traditional pads don't use the virtual pad helpers.
    const hooks = registerHooks({
        resolve(name, context, next) {
            if(name == "common-helpers") {
                return { shortCircuit: true, url: "data:text/javascript,export const guid=null,distBetweenPoints=null,hexToRGB=null" };
            }
            if(name == "input-helper") {
                return { shortCircuit: true, url: "data:text/javascript,export default null" };
            }
            return next(name, context);
        }
    });
    const { default: GPH } = await import("../gamepadhelper.js");
    hooks.deregister();

    const events = [];
    GPH.setManualPolling(true);
    GPH.register({
        down: (idx, button) => events.push(["down", idx, button]),
        up: (idx, button) => events.push(["up", idx, button]),
        velocity: (idx, axis, value) => events.push(["velocity", idx, axis, value]),
        onDisconnect: info => events.push(["disconnect", info])
    });
    GPH.forcePoll();

    pad.connected = false;
    window.dispatchEvent(Object.assign(new Event("gamepaddisconnected"), { gamepad: pad }));
    GPH.forcePoll();

    assert.deepEqual(events, [
        ["down", 0, 0],
        ["down", 0, "a0neg"],
        ["velocity", 0, "leftX", -0.75],
        ["up", 0, 0],
        ["up", 0, "a0neg"],
        ["velocity", 0, "leftX", 0],
        ["disconnect", { idx: 0 }]
    ]);
});
