import { guid, distBetweenPoints, hexToRGB } from "common-helpers";
import IPH from "input-helper";

const userAgent = navigator.userAgent;

let runningOnAndroidTV = false;

if(userAgent) {
    const isAndroid = /Android/i.test(userAgent);
    const isTV = /TV/i.test(userAgent) || /AFT/.test(userAgent);

    if(isAndroid && isTV) {
        runningOnAndroidTV = true;
    } else {
        runningOnAndroidTV = false;
    }
}

const AXES_THRESHOLD = 0.55;
const GP_HILIGHT_PADDING = 12;

const STANDARD_BUTTONS = {
    0: "a",
    1: "b",
    2: "x",
    3: "y",
    4: "lb",
    5: "rb",
    6: "lt",
    7: "rt",
    8: "select",
    9: "start",
    10: "ls",
    11: "rs",
    12: "up",
    13: "down",
    14: "left",
    15: "right",
    16: "center",
    a1neg: "lup",
    a1pos: "ldown",
    a0neg: "lleft",
    a0pos: "lright",
    a3neg: "rup",
    a3pos: "rdown",
    a2neg: "rleft",
    a2pos: "rright"
};

const ANDROID_HOST_BUTTONS = {
    4:   1,         // back button
    19:  12,        // up
    20:  13,        // down
    21:  14,        // left
    22:  15,        // right
    23:  0,         // a
    96:  0,         // a
    97:  1,         // b
    99:  2,         // x
    100: 3,         // y
    102: 4,         // lb
    103: 5,         // rb
    106: 10,        // ls
    107: 11,        // rs
    108: 9,         // start
    109: 8,         // select
    130: 16,        // center
};

const FIRE_REMOTE_BUTTONS = {
    13: 0,          // select > a
    38: 12,         // up
    40: 13,         // down
    37: 14,         // left
    39: 15,         // right
    179: 9,         // play/pause > start
    227: 4,         // rewind > lb
    228: 5,         // fast forward > rb
    4: 1            // back > b
};

const VR_BUTTONS = {
    LEFT: {
        0: "lt",
        1: "lb",
        2: "unknown-left",
        3: "ls",
        4: "x",
        5: "y",
        "vrLeft.a2neg": "lleft",
        "vrLeft.a2pos": "lright",
        "vrLeft.a3neg": "lup",
        "vrLeft.a3pos": "ldown"
    },
    RIGHT: {
        0: "rt",
        1: "rb",
        2: "unknown-right",
        3: "rs",
        4: "a",
        5: "b",
        "vrRight.a2neg": "rleft",
        "vrRight.a2pos": "rright",
        "vrRight.a3neg": "rup",
        "vrRight.a3pos": "rdown"
    }
};

const TRADITIONAL_AXES_NAMES = {
    0: "leftX",
    1: "leftY",
    2: "rightX",
    3: "rightY"
};

const VR_AXES_NAMES = {
    LEFT: {
        2: "leftX",
        3: "leftY"
    },
    RIGHT: {
        2: "rightX",
        3: "rightY"
    }
};

let hostHandlesGamepad = false;
let registered = false;
let vrSerssion = null;
let frameWasForced = false;
let manualPolling = false;
let ignoreKeyboard = false;
let scrollBehavior = "smooth";
let remotes = false;
let singleOnly = false;

let listeners = {
    up: null,
    down: null,
    velocity: null,
    onConnect: null,
    onDisconnect: null
};

let adl = null;
let adlSelectedItem = null;

let gamepadTitleItem = null;

let activeSinglePad = null;
let clearActiveTimeout = null;

let pads = {
    traditional: {},
    traditionalVelocities: {},
    vrLeft: null,
    vrRight: null,
    vrNone: null
};

if(window.Android && window.Android.hostHandlesGamepad) {
    hostHandlesGamepad = window.Android.hostHandlesGamepad();
    window.andPadEvent = onHostPadEvent;
}

requestAnimationFrame(onFrame);

window.addEventListener("gamepadconnected", onGamepadConnected);
window.addEventListener("gamepaddisconnected", onGamepadDisconnected);
window.addEventListener("keydown", onKeyDown);
window.addEventListener("keyup", onKeyUp);

class VirtualPad {
    constructor() {
        this.id = "virtPad." + guid();

        this.canvas = document.createElement("canvas");
        this.context = this.canvas.getContext("2d");

        this.leftStick = true;
        this.rightStick = true;

        this.buttons = [];

        this.virtButtons = {};

        this.touchstickLeftX = -1;
        this.touchstickLeftY = -1;
        this.touchstickLeftId = null;
        this.touchstickLeftMX = -1;
        this.touchstickLeftMY = -1;

        this.touchstickRightX = -1;
        this.touchstickRightY = -1;
        this.touchstickRightId = null;
        this.touchstickRightMX = -1;
        this.touchstickRightMY = -1;

        this.touchstickRadius = 80;

        this.downFunc = null;
        this.moveFunc = null;
        this.upFunc = null;

        this.noRender = false;

        this.stickColor = "#ffffff";
        this.stickFill = "rgba(255, 255, 255, 0.4)";
    }
    
    render() {
        renderVirtPad(this);
    }
}

/**
 * Registers settings and listeners for gamepad handling.
 * @param {Object} options - Configuration options for gamepad handling.
 * @param {Object} [options.adl] - ADL instance for menu handling.
 * @param {boolean} [options.remotes=false] - Whether to handle remote controls.
 * @param {boolean} [options.singleOnly=false] - Whether to handle only a single gamepad.
 * @param {Function} [options.up] - Callback for button release events.
 * @param {Function} [options.down] - Callback for button press events.
 * @param {Function} [options.velocity] - Callback for axis movement events.
 * @param {Object} [options.vrSession] - WebXR VR session for VR controller handling.
 * @param {boolean} [options.ignoreKeyboard=false] - Whether to ignore keyboard events for remotes.
 * @param {Function} [options.onConnect] - Callback for gamepad connection events.
 * @param {Function} [options.onDisconnect] - Callback for gamepad disconnection events.
 * @param {Function} [options.forceAndroidTV] - Set forced Android TV mode
 */
export function register(options = {}) {

    if(options.adl != undefined) {
        adl = options.adl;
    }

    if(options.forceAndroidTV != undefined) {
        runningOnAndroidTV = options.forceAndroidTV;
    }

    if(options.remotes != undefined) {
        remotes = options.remotes;
    }

    if(options.singleOnly != undefined) {
        singleOnly = options.singleOnly;
    }

    if(options.up != undefined) {
        listeners.up = options.up;
    }

    if(options.down != undefined) {
        listeners.down = options.down;
    }

    if(options.velocity != undefined) {
        listeners.velocity = options.velocity;
    }

    if(options.vrSession != undefined) {
        vrSerssion = options.vrSession;
    }

    if(options.ignoreKeyboard != undefined) {
        ignoreKeyboard = options.ignoreKeyboard;
    }

    if(options.onConnect != undefined) {
        listeners.onConnect = options.onConnect;
    }

    if(options.onDisconnect != undefined) {
        listeners.onDisconnect = options.onDisconnect;
    }

    registered = true;
}

export function unregister() {
    listeners = {
        up: null,
        down: null,
        velocity: null,
        onConnect: null,
        onDisconnect: null
    };

    remotes = false;
    adl = null;
    singleOnly = false;
    registered = false;
}

export function standardButtonConversion(button) {
    if(STANDARD_BUTTONS[button]) {
        return STANDARD_BUTTONS[button];
    }

    return button;
}

export function vrPadButtonConversion(button, pad) {
    let prop = "RIGHT";

    if(pad == "left" || pad == "vrLeft") {
        prop = "LEFT";
    }

    if(VR_BUTTONS[prop][button]) {
        return VR_BUTTONS[prop][button];
    }

    return button;
}

export function vibrate(idx, duration) {
    const gamepad = navigator.getGamepads()[idx];

    if(gamepad && gamepad.vibrationActuator) {
        gamepad.vibrationActuator.playEffect("dual-rumble", {
            startDelay: 0,
            duration: duration,
            weakMagnitude: 1.0,
            strongMagnitude: 1.0,
        });
    } else {
        if(navigator.vibrate) {
            navigator.vibrate(duration);
        }
    }
}

export function forcePoll() {
    frameWasForced = true;
    onFrame();
    frameWasForced = false;
}

export function setManualPolling(setting) {
    manualPolling = setting;
}

export function setVRSession(session) {
    setTimeout(function(){
        pads = {
            traditional: {},
            traditionalVelocities: {},
            vrLeft: null,
            vrRight: null,
            vrNone: null
        };
    },500);

    vrSerssion = session;
}

// An ADL popup menu (spawnMenu) is a pad zone too, but it is NOT a dialog:
// isDialogOpen() stays false while one is open, so without this check pad
// input fell through to the host game and menus were uninteractable.
export function checkIfADLUp() {
    if(!adl) {
        return false;
    }

    if(adl.isDialogOpen()) {
        return true;
    }

    // Bundles can carry two ADL module instances (host copy + a nested
    // copy inside an engine dependency); the instance GamepadHelper was
    // handed may not be the one that opened the dialog, so its
    // isDialogOpen() state can be stale. The visible overlay host is
    // ground truth regardless of which instance created it.
    const host = document.querySelector(".adl-overlay-host");

    if(host && checkElementVisibility(host)) {
        return true;
    }

    if(getOpenPopupMenu()) {
        return true;
    }

    return false;
}

function getOpenPopupMenu() {
    const menus = document.querySelectorAll(".adl-menu");

    for(let i = 0; i < menus.length; i++) {
        if(checkElementVisibility(menus[i])) {
            return menus[i];
        }
    }

    return null;
}

export function setADLInstance(adlInstance) {
    adl = adlInstance;
}

export function handleUIGamepadSelection(element, btn) {
    

    const button = convertButtonForADL(standardButtonConversion(btn));


    if(gamepadTitleItem && (button == "left" || button == "right")) {


        // is gamepadTitleItem an input with type range
        if(gamepadTitleItem.tagName == "INPUT" && gamepadTitleItem.type == "range") {
            // Handle range input specific logic
            if(button == "right") {
                gamepadTitleItem.value = Math.min(parseInt(gamepadTitleItem.value) + 1, parseInt(gamepadTitleItem.max));
            }

            if(button == "left") {
                gamepadTitleItem.value = Math.max(parseInt(gamepadTitleItem.value) - 1, parseInt(gamepadTitleItem.min));
            }

            gamepadTitleItem.dispatchEvent(new Event("input"));
            gamepadTitleItem.dispatchEvent(new Event("change"));
            return true;
        }
    }

    if(button == "up" || button == "left" || button == "right" || button == "down") {

        if(!gamepadTitleItem) {
            gamepadTitleItem = document.querySelector(".gamepadHighlighted");
        }

        if(!gamepadTitleItem) {
            // Find visible .adlGamepadSelected elements instead of just the first one
            const adlSelected = document.querySelectorAll(".adlGamepadSelected");
            for(let i = 0; i < adlSelected.length; i++) {
                const element = adlSelected[i];
                if(checkElementVisibility(element)) {
                    gamepadTitleItem = element;
                    break;
                }
            }
        }

        if(gamepadTitleItem && gamepadTitleItem.blur) {
            gamepadTitleItem.blur();
        }

        if(gamepadTitleItem) {
            const vis = checkElementVisibility(gamepadTitleItem);

            if(!vis) {
                gamepadTitleItem = null;
            }
        }

        const selectedElement = gamepadXYCheck(button, gamepadTitleItem, element);

        if(selectedElement) {

            let ok = true;
            let test = selectedElement;

            while(test.parentElement && ok) {
                if(getComputedStyle(test).display == "none") {
                    ok = false;
                }
                    
                test = test.parentElement;
            }

            if(ok) {
                highlightSelectedTitleElement(selectedElement, element);
            }
                
                
        }

        return true;
    }

    if(button == "a" && gamepadTitleItem) {

        gamepadTitleItem.click();

        if(gamepadTitleItem && gamepadTitleItem.tagName && (gamepadTitleItem.tagName == "INPUT" || gamepadTitleItem.tagName == "TEXTAREA")) {
            if(window.Android && window.Android.forceOpenKeyboard) {
                window.Android.forceOpenKeyboard();
            }
    
            gamepadTitleItem.focus();
        }

        return true;
            
    }

    return false;
}

export function getADLPadZone() {
    const zones = document.querySelectorAll(".adlPadZone");
    let lastVisible = null;

    for(let i = 0; i < zones.length; i++) {
        const zone = zones[i];

        if(!checkElementVisibility(zone)) {
            continue;
        }

        // Dialogs outrank menus: a modal dialog is the active zone even
        // if a (stale) menu element still lingers in the DOM.
        if(zone.classList.contains("adl-dialog")) {
            return zone;
        }

        lastVisible = zone;
    }

    return lastVisible;
}

export function adlMenuPadDown(button) {
    button = convertButtonForADL(standardButtonConversion(button));

    if(button == "up" || button == "left" || button == "right" || button == "down") {

        const b = getADLPadZone();

        if(b) {

            if(adlSelectedItem) {
                if(button == "left" || button == "right") {
                    if(adlSelectedItem.tagName == "INPUT" && adlSelectedItem.type == "range") {
                        if(button == "right") {
                            adlSelectedItem.value = Math.min(parseInt(adlSelectedItem.value) + 1, parseInt(adlSelectedItem.max));
                        }

                        if(button == "left") {
                            adlSelectedItem.value = Math.max(parseInt(adlSelectedItem.value) - 1, parseInt(adlSelectedItem.min));
                        }

                        adlSelectedItem.dispatchEvent(new Event("input"));
                        adlSelectedItem.dispatchEvent(new Event("change"));
                        return true;
                    }
                }
            }

            const selectedElement = gamepadXYCheck(button,adlSelectedItem,b);

            if(selectedElement) {

                const allCur = document.querySelectorAll(".adlGamepadSelectable");

                for(let i = 0; i < allCur.length; i++) {
                    const cur = allCur[i];

                    cur.classList.remove("gamepadHighlighted");
                    cur.classList.remove("adlGamepadSelected");
                }

                selectedElement.classList.add("adlGamepadSelected");
                adlSelectedItem = selectedElement;

                adlSelectedItem.scrollIntoView({
                    behavior: scrollBehavior,
                    block: "center"
                });
            }
        }

    }

    if(button == "a" && adlSelectedItem) {
        const item = adlSelectedItem;

        if(adlSelectedItem.classList.contains("adl-popup-menu-item")) {
            item.dispatchEvent(new PointerEvent("pointerdown"));
            item.dispatchEvent(new PointerEvent("pointerup"));
        } else {
            item.click();

            if(item.tagName && (item.tagName == "input" || item.tagName == "textarea" || item.tagName == "INPUT" || item.tagName == "TEXTAREA")) {
                if(window.Android && window.Android.forceOpenKeyboard) {
                    window.Android.forceOpenKeyboard();
                }

                item.focus();
            }
        }

        adlSelectedItem = null;
    }

    if(button == "b") {
        adlSelectedItem = null;

        // A visible overlay host may belong to the other ADL instance;
        // dismissDialogWindow on either instance hides the shared host,
        // so prefer the held instance but fall back to DOM dismissal.
        if(adl.isDialogOpen() || document.querySelector(".adl-overlay-host")) {
            adl.dismissDialogWindow();
        }

        if(adl.closeAllPopupMenus) {
            adl.closeAllPopupMenus();
        }
    }
}

export function clearGamepadTitleItem() {
    if(gamepadTitleItem) {
        gamepadTitleItem.classList.remove("gamepadHighlighted");
    }

    gamepadTitleItem = null;
}

export function setGamepadTitleItem(ele) {
    clearGamepadTitleItem();

    if(ele) {
        ele.classList.add("gamepadHighlighted");
        gamepadTitleItem = ele;
    }
}

export function highlightSelectedTitleElement(element, baseElement) {
    if(!baseElement) {
        return;
    }

    const selectable = baseElement.querySelectorAll(".adlGamepadSelectable");

    for(let i = 0; i < selectable.length; i++) {
        const sel = selectable[i];

        if(sel == element) {
            sel.classList.add("gamepadHighlighted");
        } else {
            sel.classList.remove("gamepadHighlighted");
        }
    }

    if(element) {
        gamepadTitleItem = element;

        gamepadTitleItem.scrollIntoView({
            behavior: scrollBehavior,
            block: "center"
        });
    }
}

export function createVirtualPad(options) {
    const pad = new VirtualPad();

    if(options) {
        if(options.canvas != undefined) {
            pad.canvas = options.canvas;
            pad.context = pad.canvas.getContext("2d");
        }

        if(options.holder != undefined) {
            options.holder.appendChild(pad.canvas);

            pad.canvas.style.position = "absolute";
            pad.canvas.style.top = "0px";
            pad.canvas.style.left = "0px";
            pad.canvas.style.width = "100%";
            pad.canvas.style.height = "100%";
        }

        if(options.leftStick != undefined) {
            pad.leftStick = options.leftStick;
        }

        if(options.rightStick != undefined) {
            pad.rightStick = options.rightStick;
        }

        if(options.buttons != undefined && options.buttons != null) {
            pad.buttons = options.buttons;
        }

        if(options.touchstickRadius != undefined) {
            pad.touchstickRadius = options.touchstickRadius;
        }

        if(options.downFunc != undefined && options.downFunc != null) {
            pad.downFunc = options.downFunc;
        }

        if(options.upFunc != undefined && options.upFunc != null) {
            pad.upFunc = options.upFunc;
        }

        if(options.moveFunc != undefined && options.moveFunc != null) {
            pad.moveFunc = options.moveFunc;
        }

        if(options.stickColor != undefined && options.stickColor != null) {
            pad.stickColor = options.stickColor;

            const color = hexToRGB(options.stickColor);

            pad.stickFill = "rgba(" + color.r + ", " + color.g + ", " + color.b + ", 0.4)";
        }
    }

    IPH.handleInput({
        element: pad.canvas,
        suppressNative: true,
        down: function(e) {
            if(pad.downFunc) {
                pad.downFunc(e);
            }

            if(pad.buttons) {
                for(let i = 0; i < pad.buttons.length; i++) {
                    const button = pad.buttons[i];

                    const dist = distBetweenPoints(button.x, button.y, e.x, e.y);

                    if(dist < button.radius) {
                        button.pressed = true;
                        button.pressedId = e.id;

                        if(button.callback) {
                            button.callback();
                            return;
                        }

                        if(button.idx != undefined) {
                            reportDown(pad.id, button.idx);
                            return;
                        }
                    }
                }
            }

            if(e.type == "touch" && (pad.leftStick || pad.rightStick)) {
                let useStick = "left";

                if(!pad.leftStick) {
                    useStick = "right";
                }
        
                if(pad.rightStick && e.x > pad.canvas.width / 2) {
                    useStick = "right";
                }
        
                if(useStick == "left") {
                    pad.touchstickLeftX = e.x;
                    pad.touchstickLeftY = e.y;
                    pad.touchstickLeftId = e.id;
                    pad.touchstickLeftMX = e.x;
                    pad.touchstickLeftMY = e.y;
        
                    reportVirtLeftTouchMove(pad);
                } else {
                    pad.touchstickRightX = e.x;
                    pad.touchstickRightY = e.y;
                    pad.touchstickRightId = e.id;
                    pad.touchstickRightMX = e.x;
                    pad.touchstickRightMY = e.y;
        
                    reportVirtRightTouchMove(pad);
                }
            }
                    
            
        },
        move: function(e) {
            if(pad.moveFunc) {
                pad.moveFunc(e);
            }


            if(pad.leftStick && e.id == pad.touchstickLeftId) {
                pad.touchstickLeftMX = e.x;
                pad.touchstickLeftMY = e.y;

                reportVirtLeftTouchMove(pad);
            }

            if(pad.rightStick && e.id == pad.touchstickRightId) {
                pad.touchstickRightMX = e.x;
                pad.touchstickRightMY = e.y;

                reportVirtRightTouchMove(pad);
            }
            
        },
        up: function(e) {
            if(pad.upFunc) {
                pad.upFunc(e);
            }

            if(pad.buttons) {
                for(let i = 0; i < pad.buttons.length; i++) {
                    const button = pad.buttons[i];

                    if(button.pressed && button.pressedId == e.id) {
                        button.pressed = false;
                        button.pressedId = null;
            
                        if(button.upBack) {
                            button.upBack();
                            return;
                        }

                        if(button.idx != undefined) {
                            reportUp(pad.id, button.idx);
                            return;
                        }
                    }
                }
            }

            if(pad.leftStick && e.id == pad.touchstickLeftId) {
                pad.touchstickLeftX = -1;
                pad.touchstickLeftY = -1;
                pad.touchstickLeftId = null;
                pad.touchstickLeftMX = -1;
                pad.touchstickLeftMY = -1;

                if(pad.virtButtons["a0neg"]) {
                    pad.virtButtons["a0neg"] = false;
                    reportUp(pad.id, "a0neg");
                }

                if(pad.virtButtons["a0pos"]) {
                    pad.virtButtons["a0pos"] = false;
                    reportUp(pad.id, "a0pos");
                }

                if(pad.virtButtons["a1neg"]) {
                    pad.virtButtons["a1neg"] = false;
                    reportUp(pad.id, "a1neg");
                }

                if(pad.virtButtons["a1pos"]) {
                    pad.virtButtons["a1pos"] = false;
                    reportUp(pad.id, "a1pos");
                }

                reportVelocity(pad.id, 1, 0);
                reportVelocity(pad.id, 0, 0);
            }

            if(pad.rightStick && e.id == pad.touchstickRightId) {
                pad.touchstickRightX = -1;
                pad.touchstickRightY = -1;
                pad.touchstickRightId = null;
                pad.touchstickRightMX = -1;
                pad.touchstickRightMY = -1;

                if(pad.virtButtons["a2neg"]) {
                    pad.virtButtons["a2neg"] = false;
                    reportUp(pad.id, "a2neg");
                }

                if(pad.virtButtons["a2pos"]) {
                    pad.virtButtons["a2pos"] = false;
                    reportUp(pad.id, "a2pos");
                }

                if(pad.virtButtons["a3neg"]) {
                    pad.virtButtons["a3neg"] = false;
                    reportUp(pad.id, "a3neg");
                }

                if(pad.virtButtons["a3pos"]) {
                    pad.virtButtons["a3pos"] = false;
                    reportUp(pad.id, "a3pos");
                }

                reportVelocity(pad.id, 3, 0);
                reportVelocity(pad.id, 2, 0);
            }

            
        }
    });


    return pad;
}

export function setScrollBehavior(behavior) {
    scrollBehavior = behavior;
}

function onHostPadEvent(action, id, key) {

    const conv = ANDROID_HOST_BUTTONS[key];

    if(conv == undefined) {
        return;
    }

    // down
    if(action == 0) {
        reportDown(id, conv);
    }

    // up
    if(action == 1) {
        reportUp(id, conv);
    }

}

function reportDown(pad, button) {

    if(adl && checkIfADLUp()) {
        adlMenuPadDown(button);
        return;
    }

    if(pad == "remote" && ignoreKeyboard && !runningOnAndroidTV) {
        return;
    }

    if(singleOnly) {
        clearActivePadTimeout();
    }

    if(listeners.down) {
        listeners.down(pad, button);
    }
}

function reportUp(pad,button) {

    if(adl && checkIfADLUp()) {
        return;
    }

    if(pad == "remote" && ignoreKeyboard && !runningOnAndroidTV) {
        return;
    }

    if(listeners.up) {
        listeners.up(pad, button);
    }
}

function renderVirtPad(pad) {
    const parent = pad.canvas.parentElement;

    if(!parent || !pad || !pad.context) {
        return;
    }

    const w = parseInt(parent.offsetWidth);
    const h = parseInt(parent.offsetHeight);

    if(w == 0 || h == 0) {
        return;
    }

    // Re-allocating the canvas every frame can trigger rendering issues in
    // some embedded Android WebView hosts. Only resize when dimensions change.
    if(pad.canvas.width != w || pad.canvas.height != h) {
        pad.canvas.width = w;
        pad.canvas.height = h;
    }

    if(pad.noRender) {
        return;
    }

    pad.context.clearRect(0, 0, w, h);

    if(pad.leftStick && pad.touchstickLeftX > -1 && pad.touchstickLeftY > -1) {
        renderTouchStick(pad.context, pad.touchstickRadius, pad.touchstickLeftX, pad.touchstickLeftY, pad.touchstickLeftMX, pad.touchstickLeftMY, pad.stickColor, pad.stickFill);
    }

    if(pad.rightStick && pad.touchstickRightX > -1 && pad.touchstickRightY > -1) {
        renderTouchStick(pad.context, pad.touchstickRadius, pad.touchstickRightX, pad.touchstickRightY, pad.touchstickRightMX, pad.touchstickRightMY, pad.stickColor, pad.stickFill);
    }

    if(pad.buttons) {
        for(let i = 0; i < pad.buttons.length; i++) {
            const button = pad.buttons[i];
            renderTouchButton(pad.canvas, pad.context, button);
        }
    }
}

function renderTouchStick(context, rad, cx, cy, sx, sy, stickColor, stickFill) {
    const exWidth = context.lineWidth;

    context.strokeStyle = stickColor;
    context.fillStyle = stickFill;
    context.lineWidth = 1;

    // Keep the rendered inner knob on the same circular boundary used by input reporting.
    const diff = clampStickDiff(sx - cx, sy - cy, rad);
    const xDiff = diff.x;
    const yDiff = diff.y;

    const renderX = cx + xDiff;
    const renderY = cy + yDiff;

    context.beginPath();
    context.arc(cx, cy, rad, 0, Math.PI * 2);
    context.stroke();

    context.beginPath();
    context.arc(renderX, renderY, Math.ceil(rad * 0.3), 0, Math.PI * 2);
    context.fill();

    context.lineWidth = exWidth;
}

function clampStickDiff(xDiff, yDiff, radius) {
    const mag = Math.hypot(xDiff, yDiff);

    if(mag <= radius || mag == 0) {
        return {
            x: xDiff,
            y: yDiff
        };
    }

    const scale = radius / mag;

    return {
        x: xDiff * scale,
        y: yDiff * scale
    };
}

function renderTouchButton(canvas, context, button) {
    let x = 0;
    let y = 0;

    let radius = 24;

    if(button.radius) {
        radius = button.radius;
    }

    if(button.left != undefined) {
        x = button.left;
        x += radius;
    }

    if(button.right != undefined) {
        x = canvas.width - button.right;
        x -= radius;

    }

    if(button.top != undefined) {
        y = button.top;
        y += radius;
    }

    if(button.bottom != undefined) {
        y = canvas.height - button.bottom;
        y -= radius;
    }

    if(button.stroke) {
        context.strokeStyle = button.stroke;
    } else {
        context.strokeStyle = "#ffffff";
    }

    if(button.fill) {
        context.fillStyle = button.fill;
    } else {
        context.fillStyle = "rgba(255, 255, 255, 0.5)";
    }

    const exWidth = context.lineWidth;

    context.lineWidth = 1;

    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.fill();

    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.stroke();

    if(button.glyph) {
        const useIcon =  String.fromCharCode("0x" + button.glyph.replace("fluent.&#x","").replace("&#x","").replace(";",""));

        context.font = "bold " + Math.round(radius * 0.75) + "px fluent";
        context.textAlign = "center";
        context.textBaseline = "middle";

        if(button.glyphColor) {
            context.fillStyle = button.glyphColor;
        } else {
            context.fillStyle = "#ffffff";
        }
        
        context.strokeStyle = "#000000";
        context.lineWidth = 4;

        context.fillText(useIcon, x, y);
        context.strokeText(useIcon, x, y);
        context.fillText(useIcon, x, y);
    }

    context.lineWidth = exWidth;

    button.x = x;
    button.y = y;
    button.radius = radius;
}

function onFrame() {

    if(hostHandlesGamepad) {
        return;
    }

    if(!manualPolling && !frameWasForced) {
        requestAnimationFrame(onFrame);
    }
    

    if(!registered) {
        return;
    }

    if(!("getGamepads" in navigator)) {
        return;
    }

    const gamepads = navigator.getGamepads();

    for(let p = 0; p < gamepads.length; p++) {
        const gamepad = gamepads[p];

        if(!gamepad || !gamepad.connected) {
            continue;
        }

        const idx = gamepad.index;

        if(singleOnly) {
            if(activeSinglePad == null) {
                activeSinglePad = idx;

                // clear out any existing pads
                pads = {
                    traditional: {},
                    traditionalVelocities: {},
                    vrLeft: null,
                    vrRight: null,
                    vrNone: null
                };
            }

            if(activeSinglePad != idx) {
                continue;
            }
        }

        let buttonStates = pads.traditional[idx];

        if(!buttonStates) {
            pads.traditional[idx] = {};
            buttonStates = pads.traditional[idx];
        }

        for(let i = 0; i < gamepad.buttons.length; i++) {
            const button = gamepad.buttons[i];

            if(button.pressed) {
                if(!buttonStates[i]) {
                    buttonStates[i] = true;
                    reportDown(idx,i);
                }
            } else {
                if(buttonStates[i]) {
                    buttonStates[i] = false;
                    reportUp(idx,i);
                }
            }
        }

        for(let i = 0; i < gamepad.axes.length; i++) {
            const axis = gamepad.axes[i];
            const bName = "a" + i;

            const fName = bName + "pos";
            const gName = bName + "neg";

            if(axis > AXES_THRESHOLD) {
                if(!buttonStates[fName]) {
                    buttonStates[fName] = true;
                    reportDown(idx, fName);
                }
            } else {
                if(buttonStates[fName]) {
                    buttonStates[fName] = false;
                    reportUp(idx, fName);
                }
            }


            if(axis < -AXES_THRESHOLD) {
                if(!buttonStates[gName]) {
                    buttonStates[gName] = true;
                    reportDown(idx, gName);
                }
            } else {
                if(buttonStates[gName]) {
                    buttonStates[gName] = false;
                    reportUp(idx, gName);
                }
            }

            reportVelocity(idx, i, axis);
        }
    }

    if(vrSerssion && vrSerssion.inputSources) {
        for(let i = 0; i < vrSerssion.inputSources.length; i++) {
            const is = vrSerssion.inputSources[i];

            if(!is.gamepad) {
                continue;
            }

            const vrPad = is.gamepad;


            if(is.handedness && vrPad.buttons) {
                let padProp = "vrRight";

                if(is.handedness == "left") {
                    padProp = "vrLeft";
                }

                let buttonStates = pads[padProp];

                if(!buttonStates) {
                    pads[padProp] = {};
                    buttonStates = pads[padProp];
                }

                for(let i = 0; i < vrPad.buttons.length; i++) {
                    const button = vrPad.buttons[i];

                    if(button.pressed) {
                        if(!buttonStates[i]) {
                            buttonStates[i] = true;
                            reportDown(padProp, i);
                        }
                    } else {
                        if(buttonStates[i]) {
                            buttonStates[i] = false;
                            reportUp(padProp, i);
                        }
                    }
                }

                if(vrPad.axes) {
                    for(let i = 0; i < vrPad.axes.length; i++) {
                        const axisName = is.handedness + ".a" + i;

                        const axisNamePos = axisName + "pos";
                        const axisNameNeg = axisName + "neg";

                        const axis = vrPad.axes[i];

                        if(axis > AXES_THRESHOLD) {
                            if(!buttonStates[axisNamePos]) {
                                buttonStates[axisNamePos] = true;
                                reportDown(padProp,axisNamePos);
                            }
                        } else {
                            if(buttonStates[axisNamePos]) {
                                buttonStates[axisNamePos] = false;
                                reportUp(padProp,axisNamePos);
                            }
                        }

                        if(axis < -AXES_THRESHOLD) {
                            if(!buttonStates[axisNameNeg]) {
                                buttonStates[axisNameNeg] = true;
                                reportDown(padProp,axisNameNeg);
                            }
                        } else {
                            if(buttonStates[axisNameNeg]) {
                                buttonStates[axisNameNeg] = false;
                                reportUp(padProp,axisNameNeg);
                            }
                        }

                        reportVelocity(padProp, i, axis);
                    }

                    
                }
            }



        }
    }
}

function reportVelocity(pad, axis, val) {

    if(adl && checkIfADLUp()) {
        return;
    }

    let useConst = TRADITIONAL_AXES_NAMES;
    let usePads = pads.traditionalVelocities;

    if(pad == "vrLeft") {
        useConst = VR_AXES_NAMES.LEFT;
    }

    if(pad == "vrRight") {
        useConst = VR_AXES_NAMES.RIGHT;
    }

    const axisName = useConst[axis];

    if(!axisName) {
        return;
    }

    if(!usePads[pad]) {
        usePads[pad] = {};
    }

    if(!usePads[pad][axis]) {
        usePads[pad][axis] = 0;
    }

    const old = usePads[pad][axis];

    if(val == old) {
        return;
    }

    if(listeners.velocity) {
        listeners.velocity(pad, axisName, val);
    }

    usePads[pad][axis] = val;
}

function onGamepadConnected(e) {
    const gp = navigator.getGamepads()[e.gamepad.index];

    if(gp) {

        pads.traditional[gp.index] = {};

        if(listeners.onConnect) {
            listeners.onConnect({
                idx: e.gamepad.index,
                id: e.gamepad.id,
                buttons: e.gamepad.buttons.length,
                axes: e.gamepad.axes.length
            });
        }
    }
}

function onGamepadDisconnected(e) {
    if(!e || !e.gamepad) {
        return;
    }

    const idx = e.gamepad.index;

    const buttonStates = pads.traditional[idx] || {};
    const velocities = pads.traditionalVelocities[idx] || {};
    const directions = {};

    // Match a neutral poll: buttons first, then each axis direction and velocity.
    for(const button of Object.keys(buttonStates)) {
        if(!buttonStates[button]) {
            continue;
        }

        const direction = /^a(\d+)(pos|neg)$/.exec(button);

        if(direction) {
            directions[direction[1]] = button;
        } else {
            reportUp(idx, Number(button));
        }
    }

    // Extra axes can have digital directions without a named velocity.
    for(const axis of Object.keys({ ...velocities, ...directions })) {
        if(directions[axis]) {
            reportUp(idx, directions[axis]);
        }

        if(velocities[axis]) {
            reportVelocity(idx, Number(axis), 0);
        }
    }

    delete pads.traditional[idx];
    delete pads.traditionalVelocities[idx];

    if(listeners.onDisconnect) {
        listeners.onDisconnect({
            idx: idx
        });
    }

    if(singleOnly) {
        if(activeSinglePad == idx) {
            clearActivePadTimeout();
            activeSinglePad = null;
        }
    }
}

function onKeyDown(e) {

    if(!remotes) {
        return;
    }

    if(e && e.keyCode && !e.repeat) {
        const button = FIRE_REMOTE_BUTTONS[e.keyCode];

        if (runningOnAndroidTV && button != undefined) {
            e.preventDefault();
            reportDown("remote", button);
        }
    }
}

function onKeyUp(e) {

    if(!remotes) {
        return;
    }

    if(e && e.keyCode && !e.repeat) {
        const button = FIRE_REMOTE_BUTTONS[e.keyCode];

        if (runningOnAndroidTV && button != undefined) {
            e.preventDefault();

            reportUp("remote", button);
        }

    }
}

function convertButtonForADL(button) {
    if(button == "lleft") {
        return "left";
    }

    if(button == "lup") {
        return "up";
    }

    if(button == "lright") {
        return "right";
    }

    if(button == "ldown") {
        return "down";
    }

    return button;
}

function reportVirtLeftTouchMove(pad) {
    if(!pad.leftStick) {
        return;
    }

    let xDiff = pad.touchstickLeftMX - pad.touchstickLeftX;
    let yDiff = pad.touchstickLeftMY - pad.touchstickLeftY;

    const diff = clampStickDiff(xDiff, yDiff, pad.touchstickRadius);
    xDiff = diff.x;
    yDiff = diff.y;

    const xPer = xDiff / pad.touchstickRadius;
    const yPer = yDiff / pad.touchstickRadius;

    if(xPer > AXES_THRESHOLD) {
        if(!pad.virtButtons["a0pos"]) {
            pad.virtButtons["a0pos"] = true;
            reportDown(pad.id, "a0pos");
        }
    } else {
        if(pad.virtButtons["a0pos"]) {
            pad.virtButtons["a0pos"] = false;
            reportUp(pad.id, "a0pos");
        }
    }

    if(xPer < -AXES_THRESHOLD) {
        if(!pad.virtButtons["a0neg"]) {
            pad.virtButtons["a0neg"] = true;
            reportDown(pad.id, "a0neg");
        }
    } else {
        if(pad.virtButtons["a0neg"]) {
            pad.virtButtons["a0neg"] = false;
            reportUp(pad.id, "a0neg");
        }
    }

    if(yPer > AXES_THRESHOLD) {
        if(!pad.virtButtons["a1pos"]) {
            pad.virtButtons["a1pos"] = true;
            reportDown(pad.id, "a1pos");
        }
    } else {
        if(pad.virtButtons["a1pos"]) {
            pad.virtButtons["a1pos"] = false;
            reportUp(pad.id, "a1pos");
        }
    }

    if(yPer < -AXES_THRESHOLD) {
        if(!pad.virtButtons["a1neg"]) {
            pad.virtButtons["a1neg"] = true;
            reportDown(pad.id, "a1neg");
        }
    } else {
        if(pad.virtButtons["a1neg"]) {
            pad.virtButtons["a1neg"] = false;
            reportUp(pad.id, "a1neg");
        }
    }

    reportVelocity(pad.id, 1, yPer);
    reportVelocity(pad.id, 0, xPer);
}

function reportVirtRightTouchMove(pad) {

    if(!pad.rightStick) {
        return;
    }

    let xDiff = pad.touchstickRightMX - pad.touchstickRightX;
    let yDiff = pad.touchstickRightMY - pad.touchstickRightY;

    const diff = clampStickDiff(xDiff, yDiff, pad.touchstickRadius);
    xDiff = diff.x;
    yDiff = diff.y;

    const xPer = xDiff / pad.touchstickRadius;
    const yPer = yDiff / pad.touchstickRadius;

    if(xPer > AXES_THRESHOLD) {
        if(!pad.virtButtons["a2pos"]) {
            pad.virtButtons["a2pos"] = true;
            reportDown(pad.id, "a2pos");
        }
    } else {
        if(pad.virtButtons["a2pos"]) {
            pad.virtButtons["a2pos"] = false;
            reportUp(pad.id, "a2pos");
        }
    }

    if(xPer < -AXES_THRESHOLD) {
        if(!pad.virtButtons["a2neg"]) {
            pad.virtButtons["a2neg"] = true;
            reportDown(pad.id, "a2neg");
        }
    } else {
        if(pad.virtButtons["a2neg"]) {
            pad.virtButtons["a2neg"] = false;
            reportUp(pad.id, "a2neg");
        }
    }

    if(yPer > AXES_THRESHOLD) {
        if(!pad.virtButtons["a3pos"]) {
            pad.virtButtons["a3pos"] = true;
            reportDown(pad.id, "a3pos");
        }
    } else {
        if(pad.virtButtons["a3pos"]) {
            pad.virtButtons["a3pos"] = false;
            reportUp(pad.id, "a3pos");
        }
    }

    if(yPer < -AXES_THRESHOLD) {
        if(!pad.virtButtons["a3neg"]) {
            pad.virtButtons["a3neg"] = true;
            reportDown(pad.id, "a3neg");
        }
    } else {
        if(pad.virtButtons["a3neg"]) {
            pad.virtButtons["a3neg"] = false;
            reportUp(pad.id, "a3neg");
        }
    }

    reportVelocity(pad.id, 3, yPer);
    reportVelocity(pad.id, 2, xPer);
}

function gamepadXYCheck(direction, compareElement, useParent) {

    let nextElement = null;

    if(!useParent) {
        useParent = null;
    }

    const elements = getGamepadSelectableElements(useParent);

    if(elements.length == 0) {
        return nextElement;
    }

    if(!compareElement || elements.indexOf(compareElement) == -1) {
        compareElement = elements[0];
        return compareElement;
    }

    const checkBounds = compareElement.getBoundingClientRect();
    const centerCheck = getBoundsCenterPosition(checkBounds);

    let bestScore = Number.POSITIVE_INFINITY;

    for(let i = 0; i < elements.length; i++) {
        const element = elements[i];

        if(element == compareElement) {
            continue;
        }

        const bounds = element.getBoundingClientRect();

        let inDirection = false;
        let hasOverlap = false;

        if(direction == "right") {
            inDirection = bounds.left >= checkBounds.right - GP_HILIGHT_PADDING;
            hasOverlap = bounds.top <= checkBounds.bottom && bounds.bottom >= checkBounds.top;
        }

        if(direction == "left") {
            inDirection = bounds.right <= checkBounds.left + GP_HILIGHT_PADDING;
            hasOverlap = bounds.top <= checkBounds.bottom && bounds.bottom >= checkBounds.top;
        }

        if(direction == "up") {
            inDirection = bounds.bottom <= checkBounds.top + GP_HILIGHT_PADDING;
            hasOverlap = bounds.left <= checkBounds.right && bounds.right >= checkBounds.left;
        }

        if(direction == "down") {
            inDirection = bounds.top >= checkBounds.bottom - GP_HILIGHT_PADDING;
            hasOverlap = bounds.left <= checkBounds.right && bounds.right >= checkBounds.left;
        }

        if(!inDirection) {
            continue;
        }

        const center = getBoundsCenterPosition(bounds);

        const dx = center.x - centerCheck.x;
        const dy = center.y - centerCheck.y;

        const primary = (direction == "left" || direction == "right") ? Math.abs(dx) : Math.abs(dy);
        const secondary = (direction == "left" || direction == "right") ? Math.abs(dy) : Math.abs(dx);

        let score = (primary * 1.5) + secondary;

        if(!hasOverlap) {
            score += 10000;
        }

        if(score < bestScore) {
            nextElement = element;
            bestScore = score;
        }
    }

    if(!nextElement) {
        return compareElement;
    }

    return nextElement;
}

function getBoundsCenterPosition(bounds) {
    return {
        x: bounds.left + (bounds.width / 2),
        y: bounds.top + (bounds.height / 2)
    };
}

function getGamepadSelectableElements(useParent = null) {

    let checkEle = document;

    if(useParent) {
        checkEle = useParent;
    }

    if(checkIfADLUp()) {
        checkEle = getADLPadZone();
    }

    if(!checkEle) {
        checkEle = document;
    }

    const allEles = checkEle.querySelectorAll(".adlGamepadSelectable");
    const selectableEles = [];

    for(let i = 0; i < allEles.length; i++) {
        const element = allEles[i];
        const visible = checkElementVisibility(element);

        // Never leak selection into an inert background (modal dialogs
        // mark everything outside the overlay host inert).
        let inInert = false;
        let anc = element;

        while(anc) {
            if(anc.inert) {
                inInert = true;
                break;
            }
            anc = anc.parentElement;
        }

        if(visible && !inInert) {
            selectableEles.push(element);
        }
    }

    return selectableEles;
}

function checkElementVisibility(element) {
    if(!element) {
        return false;
    }

    const style = getComputedStyle(element);

    if(style.display == "none") {
        return false;
    }

    if(style.visibility == "hidden") {
        return false;
    }

    if(style.opacity == "0") {
        return false;
    }

    let parent = element.parentElement;

    if(parent) {
        return checkElementVisibility(parent);
    }

    return true;
}

function clearActivePadTimeout() {
    if(clearActiveTimeout) {
        clearTimeout(clearActiveTimeout);
    }

    clearActiveTimeout = setTimeout(function() {
        activeSinglePad = null;
    }, 20000);
}

export default {
    register,
    unregister,
    standardButtonConversion,
    vrPadButtonConversion,
    vibrate,
    forcePoll,
    setManualPolling,
    setVRSession,
    checkIfADLUp,
    getOpenPopupMenu,
    setADLInstance,
    handleUIGamepadSelection,
    adlMenuPadDown,
    clearGamepadTitleItem,
    setGamepadTitleItem,
    highlightSelectedTitleElement,
    createVirtualPad,
    setScrollBehavior,
    getADLPadZone,
    TRADITIONAL_AXES_NAMES,
    STANDARD_BUTTONS
};