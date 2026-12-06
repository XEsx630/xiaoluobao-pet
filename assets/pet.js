/* global window, document, Image, AudioContext, webkitAudioContext, requestAnimationFrame, performance */
(() => {
  'use strict';

  const LOGICAL_W = 440;
  const LOGICAL_H = 400;

  // 3/4 oblique seated character placement inside 440x400 logical stage (1024x1024 rig sprite)
  const CHAR_W = 304;
  const CHAR_H = 304;
  const CHAR_X = 114;
  const CHAR_Y = 50;
  const ARM_SCALE_L = 0.264; // balanced far-side arm scale matching right arm
  const ARM_SCALE_R = 0.274; // near-side arm scale for gentle 3/4 depth

  // Normalized feature anchors measured on xiaoluobao-3q-rig.png (1024x1024)
  const SPRITE_META = {
    eyeL: {
      cx: 0.3314,
      cy: 0.4362,
      rx: 0.0145,
      ry: 0.0298,
      bgLeft: '#eecfc8',
      bgRight: '#f4d8d3',
      gazeScaleX: 0.72,
    },
    eyeR: {
      cx: 0.5074,
      cy: 0.4384,
      rx: 0.0225,
      ry: 0.0308,
      bgLeft: '#efd1cd',
      bgRight: '#eac8c2',
      gazeScaleX: 1.0,
    },
    mouth: {
      cx: 0.4157,
      cy: 0.5141,
      rx: 0.0366,
      ry: 0.013,
      bgTop: '#ebcec8',
      bgBot: '#e2c2bc',
    },
    blushL: { cx: 0.3172, cy: 0.494, rx: 0.021, ry: 0.018 },
    blushR: { cx: 0.5608, cy: 0.4967, rx: 0.044, ry: 0.022 },
    collarRect: { x: 410 / 1024, y: 576 / 1024, w: 180 / 1024, h: 83 / 1024 },
    shoulderL: { x: 416.0 / 1024, y: 632.0 / 1024 }, // far shoulder tucked cleanly under white collar
    shoulderR: { x: 556.0 / 1024, y: 632.0 / 1024 }, // near shoulder level with left under white collar
    armPivotX: 80,
    armPivotY: 46,
    armSpriteW: 160,
    armSpriteH: 300,
    armNativeReachPx: 208,
  };

  // Unified 3/4 oblique desk projection matching the figurine's ~28 deg front-left seating angle
  const DESK_ORIGIN = { x: 206, y: 292 };
  const AXIS_U = { x: 0.92, y: 0.28 }; // along keyboard width (back-left -> front-right)
  const AXIS_V = { x: -0.80, y: 0.46 }; // toward mini laptop & viewer front-left

  function deskPt(u, v, z = 0) {
    return {
      x: DESK_ORIGIN.x + u * AXIS_U.x + v * AXIS_V.x,
      y: DESK_ORIGIN.y + u * AXIS_U.y + v * AXIS_V.y - z,
    };
  }

  // Desk regions in (u, v) coordinates
  const DESK = {
    matU0: -88,
    matU1: 114,
    matV0: -42,
    matV1: 82,
    matDepth: 11,
    // Keyboard positioned slightly right in front of torso
    kbU0: -6,
    kbU1: 102,
    kbV0: -32,
    kbV1: 12,
    kbPadU: 3.5,
    kbPadV: 3.2,
    // Mouse area sits to her right side (viewer's left of keyboard) directly on cream mat
    padU0: -54,
    padU1: -12,
    padV0: -28,
    padV1: 14,
    // Chunky clay mini Tianyi-blue laptop positioned directly ahead of Luo Tianyi
    lapU0: -48,
    lapU1: 38,
    lapV0: 20,
    lapV1: 68,
  };

  // Full 65% Windows VK map matching KuroCat/src/keyboardLayout.ts (15U x 5 rows)
  const KEYS_65 = [
    { id: 'esc', label: 'Esc', row: 0, uStart: 0, uWidth: 1, accent: 'gold', vks: [0x1b, 0xc0] },
    { id: '1', label: '1', row: 0, uStart: 1, uWidth: 1, accent: 'gold', vks: [0x31, 0x61, 0x70] },
    { id: '2', label: '2', row: 0, uStart: 2, uWidth: 1, accent: 'cyan', vks: [0x32, 0x62, 0x71] },
    { id: '3', label: '3', row: 0, uStart: 3, uWidth: 1, vks: [0x33, 0x63, 0x72] },
    { id: '4', label: '4', row: 0, uStart: 4, uWidth: 1, vks: [0x34, 0x64, 0x73] },
    { id: '5', label: '5', row: 0, uStart: 5, uWidth: 1, vks: [0x35, 0x65, 0x74] },
    { id: '6', label: '6', row: 0, uStart: 6, uWidth: 1, vks: [0x36, 0x66, 0x75] },
    { id: '7', label: '7', row: 0, uStart: 7, uWidth: 1, vks: [0x37, 0x67, 0x76] },
    { id: '8', label: '8', row: 0, uStart: 8, uWidth: 1, vks: [0x38, 0x68, 0x77] },
    { id: '9', label: '9', row: 0, uStart: 9, uWidth: 1, vks: [0x39, 0x69, 0x78] },
    { id: '0', label: '0', row: 0, uStart: 10, uWidth: 1, vks: [0x30, 0x60, 0x79] },
    { id: 'minus', label: '-', row: 0, uStart: 11, uWidth: 1, vks: [0xbd, 0x6d, 0x7a] },
    { id: 'equal', label: '=', row: 0, uStart: 12, uWidth: 1, accent: 'cyan', vks: [0xbb, 0x6b, 0x7b] },
    { id: 'bs', label: '⌫', row: 0, uStart: 13, uWidth: 2, accent: 'cyan', vks: [0x08, 0x2e] },

    { id: 'tab', label: 'Tab', row: 1, uStart: 0, uWidth: 1.5, accent: 'cyan', vks: [0x09] },
    { id: 'q', label: 'Q', row: 1, uStart: 1.5, uWidth: 1, vks: [0x51] },
    { id: 'w', label: 'W', row: 1, uStart: 2.5, uWidth: 1, vks: [0x57] },
    { id: 'e', label: 'E', row: 1, uStart: 3.5, uWidth: 1, vks: [0x45] },
    { id: 'r', label: 'R', row: 1, uStart: 4.5, uWidth: 1, vks: [0x52] },
    { id: 't', label: 'T', row: 1, uStart: 5.5, uWidth: 1, vks: [0x54] },
    { id: 'y', label: 'Y', row: 1, uStart: 6.5, uWidth: 1, vks: [0x59] },
    { id: 'u', label: 'U', row: 1, uStart: 7.5, uWidth: 1, vks: [0x55] },
    { id: 'i', label: 'I', row: 1, uStart: 8.5, uWidth: 1, vks: [0x49] },
    { id: 'o', label: 'O', row: 1, uStart: 9.5, uWidth: 1, vks: [0x4f] },
    { id: 'p', label: 'P', row: 1, uStart: 10.5, uWidth: 1, vks: [0x50] },
    { id: 'lb', label: '[', row: 1, uStart: 11.5, uWidth: 1, vks: [0xdb] },
    { id: 'rb', label: ']', row: 1, uStart: 12.5, uWidth: 1, accent: 'cyan', vks: [0xdd] },
    { id: 'bslash', label: '\\', row: 1, uStart: 13.5, uWidth: 1.5, accent: 'cyan', vks: [0xdc, 0x2d, 0x24] },

    { id: 'caps', label: 'Caps', row: 2, uStart: 0, uWidth: 1.75, accent: 'cyan', vks: [0x14] },
    { id: 'a', label: 'A', row: 2, uStart: 1.75, uWidth: 1, vks: [0x41] },
    { id: 's', label: 'S', row: 2, uStart: 2.75, uWidth: 1, vks: [0x53] },
    { id: 'd', label: 'D', row: 2, uStart: 3.75, uWidth: 1, vks: [0x44] },
    { id: 'f', label: 'F', row: 2, uStart: 4.75, uWidth: 1, vks: [0x46] },
    { id: 'g', label: 'G', row: 2, uStart: 5.75, uWidth: 1, vks: [0x47] },
    { id: 'h', label: 'H', row: 2, uStart: 6.75, uWidth: 1, vks: [0x48] },
    { id: 'j', label: 'J', row: 2, uStart: 7.75, uWidth: 1, vks: [0x4a] },
    { id: 'k', label: 'K', row: 2, uStart: 8.75, uWidth: 1, vks: [0x4b] },
    { id: 'l', label: 'L', row: 2, uStart: 9.75, uWidth: 1, vks: [0x4c] },
    { id: 'semi', label: ';', row: 2, uStart: 10.75, uWidth: 1, vks: [0xba] },
    { id: 'quote', label: "'", row: 2, uStart: 11.75, uWidth: 1, vks: [0xde] },
    { id: 'enter', label: 'Enter', row: 2, uStart: 12.75, uWidth: 2.25, accent: 'cyan', vks: [0x0d, 0x10d] },

    { id: 'lshift', label: '⇧', row: 3, uStart: 0, uWidth: 2.25, accent: 'gold', vks: [0xa0, 0x10] },
    { id: 'z', label: 'Z', row: 3, uStart: 2.25, uWidth: 1, vks: [0x5a] },
    { id: 'x', label: 'X', row: 3, uStart: 3.25, uWidth: 1, vks: [0x58] },
    { id: 'c', label: 'C', row: 3, uStart: 4.25, uWidth: 1, vks: [0x43] },
    { id: 'v', label: 'V', row: 3, uStart: 5.25, uWidth: 1, vks: [0x56] },
    { id: 'b', label: 'B', row: 3, uStart: 6.25, uWidth: 1, vks: [0x42] },
    { id: 'n', label: 'N', row: 3, uStart: 7.25, uWidth: 1, vks: [0x4e] },
    { id: 'm', label: 'M', row: 3, uStart: 8.25, uWidth: 1, vks: [0x4d] },
    { id: 'comma', label: ',', row: 3, uStart: 9.25, uWidth: 1, vks: [0xbc] },
    { id: 'dot', label: '.', row: 3, uStart: 10.25, uWidth: 1, vks: [0xbe, 0x6e] },
    { id: 'slash', label: '/', row: 3, uStart: 11.25, uWidth: 1, accent: 'cyan', vks: [0xbf, 0x6f] },
    { id: 'rshift', label: '⇧', row: 3, uStart: 12.25, uWidth: 2.75, accent: 'gold', vks: [0xa1] },

    { id: 'lctrl', label: 'Ctrl', row: 4, uStart: 0, uWidth: 1.25, accent: 'gold', vks: [0xa2, 0x11] },
    { id: 'lwin', label: 'Win', row: 4, uStart: 1.25, uWidth: 1.25, accent: 'cyan', vks: [0x5b, 0x5c] },
    { id: 'lalt', label: 'Alt', row: 4, uStart: 2.5, uWidth: 1.25, accent: 'gold', vks: [0xa4, 0x12] },
    { id: 'space', label: '', row: 4, uStart: 3.75, uWidth: 6.25, vks: [0x20] },
    { id: 'ralt', label: 'Alt', row: 4, uStart: 10, uWidth: 1, accent: 'cyan', vks: [0xa5, 0xa3] },
    { id: 'left', label: '←', row: 4, uStart: 11, uWidth: 1, accent: 'cyan', vks: [0x25, 0x23] },
    { id: 'down', label: '↓', row: 4, uStart: 12, uWidth: 1, accent: 'cyan', vks: [0x28, 0x22] },
    { id: 'up', label: '↑', row: 4, uStart: 13, uWidth: 1, accent: 'cyan', vks: [0x26, 0x21] },
    { id: 'right', label: '→', row: 4, uStart: 14, uWidth: 1, accent: 'gold', vks: [0x27] },
  ];

  // Precompute 180-degree flipped keys on the 3/4 oblique (u, v) keyboard surface facing Luo Tianyi
  const keyMapByVk = new Map();
  const keyStates = new Map();
  const keysWithGeom = KEYS_65.map((k) => {
    const innerW = DESK.kbU1 - DESK.kbU0 - DESK.kbPadU * 2;
    const innerH = DESK.kbV1 - DESK.kbV0 - DESK.kbPadV * 2;
    const unitU = innerW / 15;
    const rowV = innerH / 5;
    const gapU = 0.85;
    const gapV = 0.75;

    const dispRow = 4 - k.row;
    const dispUStart = 15 - (k.uStart + k.uWidth);
    const u0 = DESK.kbU0 + DESK.kbPadU + dispUStart * unitU + gapU * 0.5;
    const v0 = DESK.kbV0 + DESK.kbPadV + dispRow * rowV + gapV * 0.5;
    const uw = k.uWidth * unitU - gapU;
    const vh = rowV - gapV;
    const cu = u0 + uw * 0.5;
    const cv = v0 + vh * 0.5;
    const pt = deskPt(cu, cv, 6.2);
    // Viewer's right hand (handR = her left) hits WASD/left keys; viewer's left hand (handL = her right) hits Enter/space/right keys
    const side = k.id === 'space' ? 'left' : k.uStart + k.uWidth * 0.5 < 6.4 ? 'right' : 'left';
    const spec = { ...k, u0, v0, uw, vh, cu, cv, cx: pt.x, cy: pt.y, side };
    for (const vk of k.vks) {
      if (!keyMapByVk.has(vk)) keyMapByVk.set(vk, spec);
    }
    keyStates.set(k.id, { held: false, press: 0, lastHitAt: -10000 });
    return spec;
  });

  // Pre-sorted back-to-front keycap order (u + v projection depth never changes at runtime)
  const sortedKeys = keysWithGeom.slice().sort((a, b) => (a.cv - b.cv) || (a.cu - b.cu));

  const LEFT_CODING_VKS = [0x41, 0x53, 0x44, 0x46, 0x45, 0x52, 0x54, 0x57, 0x43, 0x56, 0x5a, 0x58];
  const RIGHT_CODING_VKS = [0x4a, 0x4b, 0x4c, 0x49, 0x4f, 0x55, 0x4e, 0x4d, 0xbc, 0xbe, 0x20, 0x0d];

  class Spring {
    constructor(initial = 0, hz = 6.5, damping = 0.65) {
      this.x = initial;
      this.v = 0;
      this.hz = hz;
      this.damping = damping;
    }
    step(target, dt) {
      const w = 2 * Math.PI * this.hz;
      const n = Math.max(1, Math.min(16, Math.ceil(dt * 180)));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        this.v += (w * w * (target - this.x) - 2 * this.damping * w * this.v) * h;
        this.x += this.v * h;
      }
      return this.x;
    }
    kick(dv) {
      this.v += dv;
    }
  }

  class ChimeAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.lastPlayedAt = 0;
    }
    ensureCtx() {
      if (!this.ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (Ctor) {
          try {
            this.ctx = new Ctor();
          } catch {}
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    playTone(freqs, dur = 0.12, gainPeak = 0.055, type = 'sine', gap = 0.08) {
      if (!this.enabled) return;
      const nowMs = performance.now();
      if (nowMs - this.lastPlayedAt < 260) return;
      this.lastPlayedAt = nowMs;
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const t0 = ctx.currentTime + 0.01;
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f, t0 + idx * gap);
        gain.gain.setValueAtTime(0.0001, t0 + idx * gap);
        gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + idx * gap + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + idx * gap + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0 + idx * gap);
        osc.stop(t0 + idx * gap + dur + 0.02);
      });
    }
    pat() {
      this.playTone([659.25, 880], 0.11, 0.045, 'triangle', 0.055);
    }
    waiting() {
      this.playTone([587.33, 783.99], 0.16, 0.05, 'sine', 0.09);
    }
    done() {
      this.playTone([523.25, 659.25, 783.99], 0.15, 0.048, 'triangle', 0.075);
    }
    error() {
      this.playTone([349.23, 277.18], 0.16, 0.05, 'triangle', 0.09);
    }
  }

  const audio = new ChimeAudio();

  const canvas = document.getElementById('pet-canvas');
  const mainCtx = canvas.getContext('2d');
  let ctx = mainCtx;
  function withCanvasCtx(targetCtx, fn) {
    const prev = ctx;
    ctx = targetCtx;
    try {
      fn();
    } finally {
      ctx = prev;
    }
  }
  const stageEl = document.getElementById('stage');
  const bubbleStackEl = document.getElementById('agent-bubble-stack');
  const privacyBadgeEl = document.getElementById('privacy-badge');

  function loadImage(src) {
    const img = new Image();
    img._loaded = false;
    img.onload = () => {
      img._loaded = true;
    };
    img.src = src;
    return img;
  }

  const sprite = loadImage('./xiaoluobao-3q-rig.png');
  const armLSprite = loadImage('./arm-l.png');
  const armRSprite = loadImage('./arm-r.png');
  const ltyLogoSprite = loadImage('./lty-logo.png');
  const collarOverlaySprite = loadImage('./collar-overlay.png');

  const prefs = {
    showKeyBubbles: true,
    soundEnabled: true,
  };

  // Comfortable relaxed rest poses over her right/left keyboard areas
  const REST_PT_L = deskPt(12, -10, 10.0);
  const REST_PT_R = deskPt(72, -14, 10.0);
  const MOUSE_HOME_PT = deskPt(-32, -8, 9.0);

  const state = {
    connected: false,
    privacy: false,
    privacyTypingAt: -10000,
    lastInputAt: performance.now(),
    lastKeyAt: -10000,
    lastMouseAt: -10000,
    lastMouseClickAt: -10000,
    mouseNX: 0.5,
    mouseNY: 0.5,
    mouseLeft: false,
    mouseRight: false,
    mouseMiddle: false,
    mouseWheelAt: -10000,
    mouseWheelDir: 0,
    typingHeat: 0,
    keyStrikeTimes: [],

    exprKind: 'none',
    exprUntil: 0,
    sleeping: false,

    // Smooth elastic blink + double-blink + idle eye saccades
    nextBlinkAt: performance.now() + 2400,
    blinkStartAt: -10000,
    blinkDur: 170,
    nextSaccadeAt: performance.now() + 2600,
    saccadeX: -0.35,
    saccadeY: 0.15,

    bounceY: new Spring(0, 4.4, 0.58),
    headTilt: new Spring(0, 3.0, 0.74),
    bodyShiftX: new Spring(0, 3.8, 0.78),
    gazeX: new Spring(-0.35, 6.2, 0.70),
    gazeY: new Spring(0.15, 6.2, 0.70),
    privacyCover: new Spring(0, 3.8, 0.76),
    mousePosX: new Spring(MOUSE_HOME_PT.x, 15.0, 0.90),
    mousePosY: new Spring(MOUSE_HOME_PT.y, 15.0, 0.90),
    mouseU: -32,
    mouseV: -8,

    handL: {
      x: new Spring(REST_PT_L.x, 7.0, 0.66),
      y: new Spring(REST_PT_L.y, 7.0, 0.66),
      targetX: REST_PT_L.x,
      targetY: REST_PT_L.y,
      squash: 0,
      lastKeyAt: -10000,
      onMouse: false,
    },
    handR: {
      x: new Spring(REST_PT_R.x, 7.0, 0.66),
      y: new Spring(REST_PT_R.y, 7.0, 0.66),
      targetX: REST_PT_R.x,
      targetY: REST_PT_R.y,
      squash: 0,
      lastKeyAt: -10000,
    },

    keyBubbles: [],
    particles: [],
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function spawnParticle(kind, x, y, vx, vy, size = 13, lifetime = 1150) {
    if (state.particles.length > 28) state.particles.shift();
    state.particles.push({
      kind,
      x,
      y,
      vx,
      vy,
      size,
      createdAt: performance.now(),
      lifetime,
    });
  }

  function spawnKeyBubble(label) {
    if (!prefs.showKeyBubbles || state.privacy || !label) return;
    if (state.keyBubbles.length > 10) state.keyBubbles.shift();
    const x = 195 + Math.random() * 115;
    state.keyBubbles.push({
      label,
      x,
      y: 274 + (Math.random() - 0.5) * 8,
      vx: (Math.random() - 0.5) * 14,
      vy: -34 - Math.random() * 14,
      rot: (Math.random() - 0.5) * 0.14,
      createdAt: performance.now(),
      lifetime: 760,
    });
  }

  function triggerKey(vk, isDown, repeat = false, isVirtual = false) {
    const now = performance.now();
    if (state.privacy) {
      if (isDown) state.privacyTypingAt = now;
      return;
    }
    if (!isVirtual) {
      state.lastInputAt = now;
      state.sleeping = false;
      agentController.notifyRealUserInput();
    }
    const spec = keyMapByVk.get(vk) || keysWithGeom[vk % keysWithGeom.length];
    const ks = keyStates.get(spec.id);
    if (isDown) {
      state.lastKeyAt = now;
      if (ks) {
        ks.held = true;
        ks.press = 1;
        ks.lastHitAt = now;
      }
      if (!repeat) {
        state.keyStrikeTimes.push(now);
        spawnKeyBubble(spec.label || 'Space');
        state.bounceY.kick(20);
        state.headTilt.kick((spec.side === 'left' ? -1 : 1) * 0.18);
      }
      const hand = spec.side === 'left' ? state.handL : state.handR;
      // Bias slightly toward upper-inner keyboard edge so 3/4 short arms reach cleanly
      const tapU = clamp(spec.cu, DESK.kbU0 + 12, DESK.kbU1 - 12);
      const tapV = clamp(spec.cv, DESK.kbV0 + 6, DESK.kbV0 + 22);
      const tapPt = deskPt(tapU, tapV, 7);
      hand.targetX = tapPt.x;
      hand.targetY = tapPt.y;
      hand.lastKeyAt = now;
      hand.squash = 1;
      if (spec.side === 'left') {
        hand.onMouse = false;
      }
      // Look subtly toward laptop & active hand
      state.gazeX.step(clamp(((tapPt.x - 245) / 100) * 0.7, -0.9, 0.7), 0.04);
    } else if (ks) {
      ks.held = false;
    }
  }

  function mouseUVFromNormalized(nx, ny) {
    // Horizontal mirrored for Luo Tianyi facing us (1 - nx); vertical positive ny (up=back-top, down=front-bottom)
    const u = DESK.padU0 + 11 + (1 - nx) * (DESK.padU1 - DESK.padU0 - 22);
    const v = DESK.padV0 + 11 + ny * (DESK.padV1 - DESK.padV0 - 22);
    return { u, v };
  }

  function mouseTargetFromNormalized(nx, ny) {
    const uv = mouseUVFromNormalized(nx, ny);
    const pt = deskPt(uv.u, uv.v, 6);
    return { ...pt, u: uv.u, v: uv.v };
  }

  function handleMouseMove(nx, ny) {
    const now = performance.now();
    state.mouseNX = clamp(Number(nx) || 0.5, 0, 1);
    state.mouseNY = clamp(Number(ny) || 0.5, 0, 1);
    if (state.privacy) return;
    state.lastInputAt = now;
    state.lastMouseAt = now;
    state.sleeping = false;
    agentController.notifyRealUserInput();

    const pt = mouseTargetFromNormalized(state.mouseNX, state.mouseNY);
    state.mouseU = pt.u;
    state.mouseV = pt.v;
    if (now - state.handL.lastKeyAt > 280) {
      state.handL.onMouse = true;
      state.handL.targetX = pt.x + 2;
      state.handL.targetY = pt.y - 4.5;
    }
  }

  function handleMouseButton(button, isDown) {
    const now = performance.now();
    const btn = String(button || 'left').toLowerCase();
    if (btn === 'right') state.mouseRight = isDown;
    else if (btn === 'middle') state.mouseMiddle = isDown;
    else state.mouseLeft = isDown;

    if (state.privacy) return;
    state.lastInputAt = now;
    state.lastMouseAt = now;
    state.sleeping = false;
    agentController.notifyRealUserInput();

    if (isDown) {
      state.lastMouseClickAt = now;
      state.handL.onMouse = true;
      const pt = mouseTargetFromNormalized(state.mouseNX, state.mouseNY);
      state.handL.targetX = pt.x + 2;
      state.handL.targetY = pt.y - 4;
      state.handL.squash = 0.9;
      state.bounceY.kick(14);
    }
  }

  function handleMouseWheel(delta) {
    const now = performance.now();
    if (state.privacy) return;
    state.lastInputAt = now;
    state.lastMouseAt = now;
    state.mouseWheelAt = now;
    state.mouseWheelDir = delta >= 0 ? 1 : -1;
    state.sleeping = false;
    state.handL.onMouse = true;
    state.handL.squash = Math.max(state.handL.squash, 0.45);
  }

  function setPrivacy(active) {
    const next = Boolean(active);
    if (state.privacy === next) return;
    state.privacy = next;
    privacyBadgeEl.classList.toggle('visible', next);
    if (next) {
      state.keyBubbles.length = 0;
      for (const ks of keyStates.values()) {
        ks.held = false;
        ks.press = 0;
      }
    }
    agentController.setPrivacyMode(next);
  }

  function triggerPat(fromUser = true) {
    const now = performance.now();
    state.exprKind = 'happy';
    state.exprUntil = now + 2400;
    state.sleeping = false;
    state.lastInputAt = now;
    state.bounceY.kick(-36);
    state.headTilt.kick((Math.random() > 0.5 ? 1 : -1) * 0.42);
    for (let i = 0; i < 4; i++) {
      spawnParticle(
        i % 2 === 0 ? 'heart' : 'note',
        250 + (Math.random() - 0.5) * 70,
        123 + (Math.random() - 0.5) * 20,
        (Math.random() - 0.5) * 22,
        -28 - Math.random() * 18,
        13 + Math.random() * 4,
        1250
      );
    }
    if (fromUser) audio.pat();
  }

  function resolveLabel(session, source, fallbackKey) {
    const raw = (source || session || fallbackKey || 'AI').trim();
    const lower = raw.toLowerCase();
    if (lower.includes('codex')) return 'Codex';
    if (lower.includes('antigravity')) return 'Antigravity';
    if (lower.includes('claude')) return 'Claude';
    if (lower.includes('cursor')) return 'Cursor';
    if (lower.includes('deepseek')) return 'DeepSeek';
    if (lower.includes('workbuddy')) return 'WorkBuddy';
    if (lower.includes('copilot')) return 'Copilot';
    if (lower.includes('gemini')) return 'Gemini';
    return raw.slice(0, 18);
  }

  class AgentCompanionController {
    constructor() {
      this.bubbles = new Map();
      this.sessionGuards = new Map();
      this.groupEls = new Map();
      this.privacyPaused = false;
      this.autoTyping = false;
      this.realUserInputUntil = 0;
      this.typeTimer = null;
      this.heldVirtualVks = new Set();
      this.lastHand = 'L';
      this.lastVirtualVk = 0;
      this.burstRemaining = 0;
    }

    setPrivacyMode(active) {
      this.privacyPaused = Boolean(active);
      if (this.privacyPaused) {
        this.releaseAllVirtualKeys();
        bubbleStackEl.classList.add('hidden');
      } else {
        if (this.bubbles.size > 0) bubbleStackEl.classList.remove('hidden');
        this.syncTyping();
      }
    }

    notifyRealUserInput() {
      if (!this.autoTyping) return;
      this.realUserInputUntil = performance.now() + 2400;
      this.releaseAllVirtualKeys();
    }

    handleEvent(ev) {
      if (!ev || typeof ev !== 'object') return;
      const sessionKey = String(ev.session || ev.source || 'AI').trim() || 'AI';
      const label = resolveLabel(ev.session, ev.source, sessionKey);
      const nowPerf = performance.now();

      let guard = this.sessionGuards.get(sessionKey);
      if (!guard) {
        guard = { lastTs: 0, doneAt: 0 };
        this.sessionGuards.set(sessionKey, guard);
        if (this.sessionGuards.size > 64) {
          const oldest = this.sessionGuards.keys().next().value;
          if (oldest && oldest !== sessionKey && !this.bubbles.has(oldest)) {
            this.sessionGuards.delete(oldest);
          }
        }
      }

      const evTs = typeof ev.ts === 'number' && Number.isFinite(ev.ts) ? ev.ts : 0;
      if (evTs > 0 && guard.lastTs > 0 && evTs < guard.lastTs) return;

      const kind = String(ev.kind || 'status').toLowerCase();
      const rawStatus = kind === 'status' ? String(ev.status || 'idle').toLowerCase() : '';

      if (
        kind === 'status' &&
        rawStatus === 'working' &&
        Boolean(ev.tool) &&
        guard.doneAt > 0 &&
        nowPerf - guard.doneAt < 1500
      ) {
        return;
      }
      if (evTs > 0) guard.lastTs = evTs;

      state.sleeping = false;
      state.lastInputAt = nowPerf;
      const ttl = Math.max(1200, Math.min(300000, ev.ttlMs ?? 6500));

      if (kind === 'action' && ev.action) {
        const act = String(ev.action).toLowerCase();
        if (act === 'happy' || act === 'pet') {
          triggerPat(false);
          if (ev.sound) audio.pat();
        } else if (act === 'angry') {
          state.exprKind = 'error';
          state.exprUntil = nowPerf + 2600;
          if (ev.sound) audio.error();
        } else if (act === 'sleep') {
          state.sleeping = true;
          state.exprKind = 'sleep';
          state.exprUntil = nowPerf + 60000;
        } else if (act === 'wake') {
          state.sleeping = false;
          state.exprKind = 'none';
        } else if (act === 'curious' || act === 'boop' || act === 'chin' || act === 'dizzy') {
          state.exprKind = 'thinking';
          state.exprUntil = nowPerf + 2400;
          state.headTilt.kick(0.5);
        }
        if (ev.text) {
          this.showBubble(sessionKey, label, ev.text, 'info', 'idle', false, ttl);
        }
        this.syncTyping();
        return;
      }

      if (kind === 'bubble') {
        if (ev.text) {
          const existing = this.bubbles.get(sessionKey);
          this.showBubble(
            sessionKey,
            label,
            ev.text,
            'info',
            existing ? existing.status : 'idle',
            existing ? existing.autoType : false,
            ttl
          );
        } else {
          this.hideBubble(sessionKey);
        }
        this.syncTyping();
        return;
      }

      const status = rawStatus || 'idle';
      switch (status) {
        case 'working':
          guard.doneAt = 0;
          state.exprKind = 'none';
          this.showBubble(
            sessionKey,
            label,
            ev.text || '写代码中…',
            'working',
            'working',
            ev.autoType !== false,
            ev.ttlMs ?? 180000
          );
          break;
        case 'thinking':
          guard.doneAt = 0;
          state.exprKind = 'thinking';
          state.exprUntil = nowPerf + 3200;
          state.headTilt.kick(-0.35);
          spawnParticle('sparkle', 310, 123, 6, -16, 12, 1100);
          this.showBubble(
            sessionKey,
            label,
            ev.text || '思考中…',
            'thinking',
            'thinking',
            Boolean(ev.autoType),
            ev.ttlMs ?? 180000
          );
          break;
        case 'waiting':
          guard.doneAt = 0;
          state.exprKind = 'waiting';
          state.exprUntil = nowPerf + 180000;
          state.bounceY.kick(-26);
          if (!this.privacyPaused && ev.sound !== false) audio.waiting();
          this.showBubble(
            sessionKey,
            label,
            ev.text || '等你确认操作',
            'waiting',
            'waiting',
            false,
            ev.ttlMs ?? 180000
          );
          break;
        case 'done':
          guard.doneAt = nowPerf;
          triggerPat(false);
          if (!this.privacyPaused && ev.sound !== false) audio.done();
          this.showBubble(
            sessionKey,
            label,
            ev.text || '任务完成！',
            'done',
            'done',
            false,
            ev.ttlMs ?? 6500
          );
          break;
        case 'error':
          guard.doneAt = nowPerf;
          state.exprKind = 'error';
          state.exprUntil = nowPerf + 4500;
          state.bounceY.kick(22);
          spawnParticle('sweat', 310, 140, 8, -10, 12, 1200);
          if (!this.privacyPaused && ev.sound !== false) audio.error();
          this.showBubble(
            sessionKey,
            label,
            ev.text || '任务出错了',
            'error',
            'error',
            false,
            ev.ttlMs ?? 8500
          );
          break;
        default:
          guard.doneAt = nowPerf;
          if (state.exprKind === 'waiting') {
            state.exprKind = 'none';
          }
          this.hideBubble(sessionKey);
          break;
      }
      this.syncTyping();
    }

    showBubble(key, label, text, tone, status, autoType, ttlMs) {
      const existing = this.bubbles.get(key);
      if (existing && existing.ttlTimer !== null) {
        window.clearTimeout(existing.ttlTimer);
      }
      if (!existing && this.bubbles.size >= 12) {
        const oldestKey = this.bubbles.keys().next().value;
        if (oldestKey) this.hideBubble(oldestKey);
      }
      const ttl = Math.max(1200, Math.min(300000, ttlMs));
      const ttlTimer = window.setTimeout(() => this.hideBubble(key), ttl);
      this.bubbles.set(key, {
        key,
        label,
        text: String(text).trim().slice(0, 72),
        tone,
        status,
        autoType,
        ttlTimer,
      });
      this.renderBubbles();
    }

    hideBubble(key) {
      const entry = this.bubbles.get(key);
      if (!entry) return;
      if (entry.ttlTimer !== null) window.clearTimeout(entry.ttlTimer);
      this.bubbles.delete(key);
      this.renderBubbles();
      this.syncTyping();
    }

    renderBubbles() {
      const groups = new Map();
      for (const entry of this.bubbles.values()) {
        const gk = `${entry.tone}\u0000${entry.label}\u0000${entry.text}`;
        let g = groups.get(gk);
        if (!g) {
          g = { gk, label: entry.label, text: entry.text, tone: entry.tone, count: 0 };
          groups.set(gk, g);
        }
        g.count += 1;
      }

      const visible = Array.from(groups.values()).slice(-4);
      const visibleKeys = new Set(visible.map((g) => g.gk));

      for (const [gk, el] of this.groupEls.entries()) {
        if (!visibleKeys.has(gk)) {
          el.remove();
          this.groupEls.delete(gk);
        }
      }

      const iconFor = {
        working: '💻',
        thinking: '💭',
        waiting: '⏳',
        done: '✨',
        error: '⚠️',
        info: '🎵',
      };

      for (const g of visible) {
        let el = this.groupEls.get(g.gk);
        if (!el) {
          el = document.createElement('div');
          el.className = 'agent-bubble';
          const textSpan = document.createElement('span');
          textSpan.className = 'agent-bubble-text';
          el.appendChild(textSpan);
          this.groupEls.set(g.gk, el);
        }
        el.dataset.tone = g.tone;
        const badge = g.count > 1 ? `${g.label} ×${g.count}` : g.label;
        const icon = iconFor[g.tone] || '🎵';
        el.firstElementChild.textContent = `${icon} ${badge} · ${g.text}`;
        bubbleStackEl.appendChild(el);
      }

      if (visible.length === 0 || this.privacyPaused) {
        bubbleStackEl.classList.add('hidden');
      } else {
        bubbleStackEl.classList.remove('hidden');
      }
    }

    syncTyping() {
      let wantAutoType = false;
      for (const b of this.bubbles.values()) {
        if (b.autoType) {
          wantAutoType = true;
          break;
        }
      }
      if (!wantAutoType || this.privacyPaused) {
        this.autoTyping = false;
        this.releaseAllVirtualKeys();
        return;
      }
      if (!this.autoTyping) {
        this.autoTyping = true;
        this.scheduleNextKey(40);
      }
    }

    releaseAllVirtualKeys() {
      if (this.typeTimer !== null) {
        window.clearTimeout(this.typeTimer);
        this.typeTimer = null;
      }
      for (const vk of this.heldVirtualVks) {
        triggerKey(vk, false, false, true);
      }
      this.heldVirtualVks.clear();
    }

    scheduleNextKey(delayMs) {
      if (!this.autoTyping || this.privacyPaused) return;
      if (this.typeTimer !== null) window.clearTimeout(this.typeTimer);
      this.typeTimer = window.setTimeout(() => {
        this.typeTimer = null;
        if (!this.autoTyping || this.privacyPaused) return;
        const now = performance.now();
        if (now < this.realUserInputUntil) {
          this.scheduleNextKey(Math.max(120, this.realUserInputUntil - now + 40));
          return;
        }
        this.lastHand = this.lastHand === 'L' ? 'R' : 'L';
        const pool = this.lastHand === 'L' ? LEFT_CODING_VKS : RIGHT_CODING_VKS;
        let vk = pool[Math.floor(Math.random() * pool.length)];
        if (vk === this.lastVirtualVk) {
          vk = pool[(pool.indexOf(vk) + 1) % pool.length];
        }
        this.lastVirtualVk = vk;

        triggerKey(vk, true, false, true);
        this.heldVirtualVks.add(vk);
        window.setTimeout(() => {
          if (this.heldVirtualVks.delete(vk)) {
            triggerKey(vk, false, false, true);
          }
        }, 65 + Math.random() * 45);

        if (this.burstRemaining <= 0) {
          this.burstRemaining = 4 + Math.floor(Math.random() * 7);
        } else {
          this.burstRemaining -= 1;
        }
        const pause = this.burstRemaining === 0 ? 340 + Math.random() * 260 : 85 + Math.random() * 85;
        this.scheduleNextKey(pause);
      }, delayMs);
    }
  }

  const agentController = new AgentCompanionController();

  function handleIncomingEvent(payload) {
    if (!payload || typeof payload !== 'object') return;
    switch (payload.type) {
      case 'connection':
        state.connected = Boolean(payload.connected);
        break;
      case 'privacy':
        setPrivacy(Boolean(payload.active));
        break;
      case 'privacyTyping':
        state.privacyTypingAt = performance.now();
        break;
      case 'keyDown':
        triggerKey(Number(payload.vk) || 0, true, Boolean(payload.repeat), false);
        break;
      case 'keyUp':
        triggerKey(Number(payload.vk) || 0, false, false, false);
        break;
      case 'mouseMove':
        handleMouseMove(payload.nx, payload.ny);
        break;
      case 'mouseDown':
        handleMouseButton(payload.button, true);
        break;
      case 'mouseUp':
        handleMouseButton(payload.button, false);
        break;
      case 'mouseWheel':
        handleMouseWheel(Number(payload.delta) || 0);
        break;
      case 'agentEvent':
        agentController.handleEvent(payload.event || payload);
        break;
      case 'pat':
        triggerPat(true);
        break;
      case 'visibility':
        if (!isDemoMode) setRenderPaused(!payload.visible);
        break;
      case 'prefs':
        if (typeof payload.showKeyBubbles === 'boolean') {
          prefs.showKeyBubbles = payload.showKeyBubbles;
          if (!prefs.showKeyBubbles) state.keyBubbles.length = 0;
        }
        if (typeof payload.soundEnabled === 'boolean') {
          prefs.soundEnabled = payload.soundEnabled;
          audio.enabled = prefs.soundEnabled;
        }
        break;
      default:
        break;
    }
  }

  if (window.xiaoLuoBao && typeof window.xiaoLuoBao.onEvent === 'function') {
    window.xiaoLuoBao.onEvent(handleIncomingEvent);
  }
  window.addEventListener('message', (event) => {
    if (event.origin === window.location.origin && event.data && typeof event.data === 'object') {
      handleIncomingEvent(event.data);
    }
  });

  // Pointer interactions: drag window, pat head, or right-click menu
  let dragInfo = null;
  stageEl.addEventListener('pointerdown', (e) => {
    if (e.button === 2) {
      e.preventDefault();
      window.xiaoLuoBao?.openContextMenu?.();
      return;
    }
    if (e.button !== 0) return;
    audio.ensureCtx();
    dragInfo = {
      pointerId: e.pointerId,
      startX: e.screenX,
      startY: e.screenY,
      clientX: e.clientX,
      clientY: e.clientY,
      moved: false,
    };
    stageEl.setPointerCapture(e.pointerId);
  });

  stageEl.addEventListener('pointermove', (e) => {
    if (!dragInfo || e.pointerId !== dragInfo.pointerId) return;
    const dx = e.screenX - dragInfo.startX;
    const dy = e.screenY - dragInfo.startY;
    if (!dragInfo.moved && Math.hypot(dx, dy) > 4) {
      dragInfo.moved = true;
      stageEl.classList.add('dragging');
      window.xiaoLuoBao?.dragStart?.();
    }
    if (dragInfo.moved) {
      window.xiaoLuoBao?.dragMove?.();
    }
  });

  function finishPointer(e) {
    if (!dragInfo || e.pointerId !== dragInfo.pointerId) return;
    const wasMoved = dragInfo.moved;
    const rect = stageEl.getBoundingClientRect();
    const lx = (dragInfo.clientX - rect.left) * (LOGICAL_W / Math.max(1, rect.width));
    const ly = (dragInfo.clientY - rect.top) * (LOGICAL_H / Math.max(1, rect.height));
    dragInfo = null;
    stageEl.classList.remove('dragging');
    try {
      stageEl.releasePointerCapture(e.pointerId);
    } catch {}

    if (wasMoved) {
      window.xiaoLuoBao?.dragEnd?.();
    } else if (ly < 233 && lx > 140 && lx < 370) {
      triggerPat(true);
    } else if (!state.privacy) {
      state.bounceY.kick(-22);
      state.typingHeat = Math.min(1, state.typingHeat + 0.35);
    }
  }

  stageEl.addEventListener('pointerup', finishPointer);
  stageEl.addEventListener('pointercancel', finishPointer);
  stageEl.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    window.xiaoLuoBao?.openContextMenu?.();
  });

  // Drawing helpers for 3/4 oblique 3D clay desk & props
  function drawPoly(pts, fill, stroke = null, lineWidth = 1, join = 'round') {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = join;
      ctx.stroke();
    }
  }

  // Draw arbitrary rounded 4-vertex quadrilateral path for smooth 3D clay laptop panels
  function roundQuadPath(pts, radius) {
    const n = pts.length;
    const corners = pts.map((p, i) => {
      const prev = pts[(i - 1 + n) % n];
      const next = pts[(i + 1) % n];
      const dPrev = Math.hypot(prev.x - p.x, prev.y - p.y) || 1;
      const dNext = Math.hypot(next.x - p.x, next.y - p.y) || 1;
      const rPrev = Math.min(radius, dPrev * 0.35);
      const rNext = Math.min(radius, dNext * 0.35);
      return {
        p,
        inPt: { x: p.x + ((prev.x - p.x) / dPrev) * rPrev, y: p.y + ((prev.y - p.y) / dPrev) * rPrev },
        outPt: { x: p.x + ((next.x - p.x) / dNext) * rNext, y: p.y + ((next.y - p.y) / dNext) * rNext },
      };
    });
    ctx.beginPath();
    ctx.moveTo(corners[0].outPt.x, corners[0].outPt.y);
    for (let i = 1; i <= n; i++) {
      const c = corners[i % n];
      ctx.lineTo(c.inPt.x, c.inPt.y);
      ctx.quadraticCurveTo(c.p.x, c.p.y, c.outPt.x, c.outPt.y);
    }
    ctx.closePath();
  }

  // Draw rounded oblique quadrilateral in (u, v) plane
  function roundDeskQuadPath(u0, u1, v0, v1, z, ru, rv) {
    const p00 = deskPt(u0, v0, z);
    const p10 = deskPt(u1, v0, z);
    const p11 = deskPt(u1, v1, z);
    const p01 = deskPt(u0, v1, z);

    const a0 = deskPt(u0 + ru, v0, z);
    const b0 = deskPt(u1 - ru, v0, z);
    const c0 = deskPt(u1, v0 + rv, z);
    const d0 = deskPt(u1, v1 - rv, z);
    const e0 = deskPt(u1 - ru, v1, z);
    const f0 = deskPt(u0 + ru, v1, z);
    const g0 = deskPt(u0, v1 - rv, z);
    const h0 = deskPt(u0, v0 + rv, z);

    ctx.beginPath();
    ctx.moveTo(a0.x, a0.y);
    ctx.lineTo(b0.x, b0.y);
    ctx.quadraticCurveTo(p10.x, p10.y, c0.x, c0.y);
    ctx.lineTo(d0.x, d0.y);
    ctx.quadraticCurveTo(p11.x, p11.y, e0.x, e0.y);
    ctx.lineTo(f0.x, f0.y);
    ctx.quadraticCurveTo(p01.x, p01.y, g0.x, g0.y);
    ctx.lineTo(h0.x, h0.y);
    ctx.quadraticCurveTo(p00.x, p00.y, a0.x, a0.y);
    ctx.closePath();
  }

  // Draw crisp 3D extruded prism in (u, v, z) desk coordinates (renders front-left + front-right + top face)
  function drawPrism3D(u0, u1, v0, v1, zBot, zTop, topFill, leftFill, frontFill, topStroke = null) {
    const b01 = deskPt(u0, v1, zBot);
    const b11 = deskPt(u1, v1, zBot);
    const b00 = deskPt(u0, v0, zBot);
    const b10 = deskPt(u1, v0, zBot);

    const t01 = deskPt(u0, v1, zTop);
    const t11 = deskPt(u1, v1, zTop);
    const t00 = deskPt(u0, v0, zTop);
    const t10 = deskPt(u1, v0, zTop);

    // Front-left face along u0 (facing viewer's left / laptop side)
    drawPoly([b00, b01, t01, t00], leftFill);
    // Front-right face along v1 (facing viewer's bottom-right)
    drawPoly([b01, b11, t11, t01], frontFill);
    // Right-most thickness if angled forward
    drawPoly([b10, b11, t11, t10], frontFill);
    // Top face
    drawPoly([t00, t10, t11, t01], topFill, topStroke, 0.7);
  }

  function drawCharacter(charX, charY, drawW, drawH, now, bodyShiftX, bodyBounceY, bodyTilt) {
    if (!sprite._loaded) return;
    ctx.save();
    const pivotX = charX + drawW * 0.45 + bodyShiftX;
    const pivotY = charY + drawH * 0.62;
    const breathScale = 1 + Math.sin(now * 0.0024) * 0.007;
    ctx.translate(pivotX, pivotY + bodyBounceY);
    ctx.rotate(bodyTilt);
    ctx.scale(breathScale, 2 - breathScale);
    ctx.translate(-pivotX, -pivotY);

    ctx.drawImage(sprite, charX + bodyShiftX, charY, drawW, drawH);

    const activeExpr =
      state.exprKind !== 'none' && (now < state.exprUntil || state.exprKind === 'waiting' || state.sleeping)
        ? state.exprKind
        : state.sleeping
          ? 'sleep'
          : 'none';

    // Smooth elastic blink progress (0 = open, 1 = closed)
    let blinkProg = 0;
    const blinkElapsed = now - state.blinkStartAt;
    if (blinkElapsed >= 0 && blinkElapsed < state.blinkDur) {
      const half = state.blinkDur * 0.38;
      blinkProg = blinkElapsed < half ? blinkElapsed / half : 1 - (blinkElapsed - half) / (state.blinkDur - half);
      blinkProg = clamp(blinkProg, 0, 1);
    }

    let rawGx = state.gazeX.x;
    let rawGy = state.gazeY.x;
    const mag = Math.hypot(rawGx, rawGy);
    if (mag > 1) {
      rawGx /= mag;
      rawGy /= mag;
    }

    const extraBlush = Math.max(
      state.typingHeat * 0.45,
      state.privacyCover.x * 0.25,
      activeExpr === 'happy' ? 0.55 : activeExpr === 'waiting' ? 0.25 : 0
    );
    if (extraBlush > 0.04) {
      for (const b of [SPRITE_META.blushL, SPRITE_META.blushR]) {
        const bx = charX + bodyShiftX + drawW * b.cx;
        const by = charY + drawH * b.cy;
        const brx = drawW * b.rx * (1 + extraBlush * 0.2);
        const bry = drawH * b.ry * (1 + extraBlush * 0.2);
        const grad = ctx.createRadialGradient(bx, by, 1, bx, by, brx);
        grad.addColorStop(0, `rgba(244, 122, 134, ${(0.34 * extraBlush).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(244, 122, 134, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(bx, by, brx, bry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Dynamic 3/4 eyes with exact cheek skin backing (matte black bean style + lively gaze)
    for (const eye of [SPRITE_META.eyeL, SPRITE_META.eyeR]) {
      const ex = charX + bodyShiftX + drawW * eye.cx;
      const ey = charY + drawH * eye.cy;
      const erx = drawW * eye.rx;
      const ery = drawH * eye.ry;

      const patchGrad = ctx.createLinearGradient(ex - erx * 1.4, ey, ex + erx * 1.4, ey);
      patchGrad.addColorStop(0, eye.bgLeft);
      patchGrad.addColorStop(1, eye.bgRight);
      ctx.save();
      ctx.fillStyle = patchGrad;
      ctx.beginPath();
      ctx.ellipse(ex, ey, erx * 1.45, ery * 1.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#1b1a1e';
      ctx.fillStyle = '#1b1a1e';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (activeExpr === 'happy') {
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(ex, ey + 2, erx * 0.85, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else if (activeExpr === 'sleep' || blinkProg > 0.72 || state.privacyCover.x > 0.45) {
        const arcHalf = state.privacyCover.x > 0.45 ? erx * 0.62 : erx * 0.80;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(ex - arcHalf, ey + 2);
        ctx.quadraticCurveTo(ex, ey + 5.2, ex + arcHalf, ey + 2);
        ctx.stroke();
      } else if (activeExpr === 'error') {
        ctx.lineWidth = 2.8;
        const isLeft = eye === SPRITE_META.eyeL;
        ctx.beginPath();
        if (isLeft) {
          ctx.moveTo(ex - erx * 0.65, ey - ery * 0.45);
          ctx.lineTo(ex + erx * 0.55, ey);
          ctx.lineTo(ex - erx * 0.65, ey + ery * 0.45);
        } else {
          ctx.moveTo(ex + erx * 0.65, ey - ery * 0.45);
          ctx.lineTo(ex - erx * 0.55, ey);
          ctx.lineTo(ex + erx * 0.65, ey + ery * 0.45);
        }
        ctx.stroke();
      } else {
        const gazeDx = rawGx * 5.2 * eye.gazeScaleX;
        const gazeDy = rawGy * 4.0;
        const gx = ex + gazeDx;
        const gy = ey + gazeDy;
        const horizScale = 1 - Math.abs(rawGx) * 0.065;
        const vertScale = 1 - blinkProg * 0.82;
        const prx = erx * 0.90 * horizScale;
        const pry = Math.max(1.5, ery * 0.92 * vertScale);

        ctx.beginPath();
        ctx.ellipse(gx, gy + blinkProg * 1.8, prx, pry, 0, 0, Math.PI * 2);
        ctx.fill();

        if ((activeExpr === 'waiting' || activeExpr === 'thinking') && blinkProg < 0.35) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(gx - prx * 0.22, gy - pry * 0.3, 1.9, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(gx + prx * 0.22, gy + pry * 0.25, 0.95, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (activeExpr !== 'none') {
      const m = SPRITE_META.mouth;
      const mx = charX + bodyShiftX + drawW * m.cx;
      const my = charY + drawH * m.cy;
      const mrx = drawW * m.rx;
      const mry = drawH * m.ry;

      const mGrad = ctx.createLinearGradient(mx, my - mry * 1.5, mx, my + mry * 1.7);
      mGrad.addColorStop(0, m.bgTop);
      mGrad.addColorStop(1, m.bgBot);
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.ellipse(mx, my + 1, mrx * 1.18, mry * 1.55, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#231f24';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (activeExpr === 'happy') {
        ctx.fillStyle = '#ee7b87';
        ctx.beginPath();
        ctx.moveTo(mx - mrx * 0.65, my - 1);
        ctx.quadraticCurveTo(mx, my + 10, mx + mrx * 0.65, my - 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (activeExpr === 'waiting') {
        ctx.fillStyle = '#e87c86';
        ctx.beginPath();
        ctx.ellipse(mx, my + 2, 4.0, 4.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (activeExpr === 'thinking') {
        ctx.beginPath();
        ctx.moveTo(mx - mrx * 0.45, my + 2);
        ctx.quadraticCurveTo(mx, my - 1, mx + mrx * 0.48, my + 1.5);
        ctx.stroke();
      } else if (activeExpr === 'error') {
        ctx.beginPath();
        ctx.moveTo(mx - mrx * 0.65, my + 3);
        ctx.quadraticCurveTo(mx - mrx * 0.3, my - 2, mx, my + 3);
        ctx.quadraticCurveTo(mx + mrx * 0.3, my + 7, mx + mrx * 0.65, my + 2);
        ctx.stroke();
      } else if (activeExpr === 'sleep') {
        ctx.fillStyle = '#e88b94';
        ctx.beginPath();
        ctx.ellipse(mx, my + 2, 3.0, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  // Static offscreen 3D caches rebuilt only on resize, logo load, or privacy toggle
  const staticCache = {
    w: 0,
    h: 0,
    logoLoaded: false,
    laptopPrivacy: null,
    deskBaseCanvas: document.createElement('canvas'),
    deskStaticFullCanvas: document.createElement('canvas'),
    laptopStaticCanvas: document.createElement('canvas'),
  };

  const perfStats = {
    framesRendered: 0,
    targetFps: 60,
    cacheRebuilds: 0,
    lastDrawMs: 0,
    paused: false,
    usedStaticDeskCache: false,
  };
  window.__xlbPerf = perfStats;

  function drawDeskMatAndKeyboardShell() {
    // 1. Oblique 3D clay desk mat: chunky Tianyi-blue outer rim + matte cream inner surface
    ctx.save();
    ctx.shadowColor = 'rgba(10, 24, 46, 0.40)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    roundDeskQuadPath(DESK.matU0, DESK.matU1, DESK.matV0, DESK.matV1, -DESK.matDepth, 18, 18);
    ctx.fillStyle = '#499ed6';
    ctx.fill();
    ctx.restore();

    for (let z = -DESK.matDepth + 1.2; z <= 0; z += 1.4) {
      roundDeskQuadPath(DESK.matU0, DESK.matU1, DESK.matV0, DESK.matV1, z, 18, 18);
      ctx.fillStyle = z < -5 ? '#4ca3db' : z < -1.5 ? '#5cb4eb' : '#76c9f7';
      ctx.fill();
    }

    // Creamy matte inner pad inset 6.5 units inside the Tianyi-blue border
    const inset = 6.5;
    roundDeskQuadPath(DESK.matU0 + inset, DESK.matU1 - inset, DESK.matV0 + inset, DESK.matV1 - inset, 0.35, 13, 13);
    const tlMat = deskPt(DESK.matU0 + inset, DESK.matV0 + inset, 0.35);
    const brMat = deskPt(DESK.matU1 - inset, DESK.matV1 - inset, 0.35);
    const matGrad = ctx.createLinearGradient(tlMat.x, tlMat.y, brMat.x, brMat.y);
    matGrad.addColorStop(0, '#f7f3e8');
    matGrad.addColorStop(0.55, '#f2eee2');
    matGrad.addColorStop(1, '#e9e4d7');
    ctx.fillStyle = matGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // 2. Chunky matte cream 3D candy 65% keyboard shell
    roundDeskQuadPath(DESK.kbU0 - 2.0, DESK.kbU1 + 2.0, DESK.kbV0 - 1.5, DESK.kbV1 + 2.2, 0.35, 7.5, 7.5);
    ctx.fillStyle = 'rgba(20, 36, 58, 0.22)';
    ctx.fill();

    for (let z = 0.4; z <= 6.2; z += 1.45) {
      roundDeskQuadPath(DESK.kbU0, DESK.kbU1, DESK.kbV0, DESK.kbV1, z, 7, 7);
      ctx.fillStyle = z < 3.4 ? '#cbc4b5' : '#e2dcd0';
      ctx.fill();
    }
    roundDeskQuadPath(DESK.kbU0, DESK.kbU1, DESK.kbV0, DESK.kbV1, 6.8, 7, 7);
    ctx.fillStyle = '#f7f4ec';
    ctx.fill();
    ctx.strokeStyle = '#d7d0c2';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  function drawKeycaps3D(useLivePress) {
    for (const k of sortedKeys) {
      let press = 0;
      if (useLivePress) {
        const ks = keyStates.get(k.id);
        press = ks ? ks.press : 0;
      }
      const zBot = 6.2;
      const zTop = Math.max(7.2, 10.6 - press * 2.4);

      let topCol = '#ffffff';
      let leftCol = '#dce3ec';
      let frontCol = '#bcc8d6';
      let strokeCol = 'rgba(225, 232, 240, 0.85)';
      if (k.accent === 'cyan') {
        topCol = '#75cfff';
        leftCol = '#4aa0d6';
        frontCol = '#3888bd';
        strokeCol = 'rgba(255, 255, 255, 0.55)';
      } else if (k.accent === 'gold') {
        topCol = '#ffe25e';
        leftCol = '#dfb728';
        frontCol = '#c79d16';
        strokeCol = 'rgba(255, 255, 255, 0.55)';
      } else if (k.accent === 'mod') {
        topCol = '#eef2f7';
        leftCol = '#c3cdd9';
        frontCol = '#a7b4c4';
      }
      if (press > 0.14) {
        topCol = '#38bdf8';
        leftCol = '#0284c7';
        frontCol = '#0369a1';
        strokeCol = 'rgba(255, 255, 255, 0.85)';
      }

      drawPrism3D(k.u0, k.u0 + k.uw, k.v0, k.v0 + k.vh, zBot, zTop, topCol, leftCol, frontCol, strokeCol);
    }
  }

  function drawMiniLaptopGeometry() {
    const u0 = DESK.lapU0;
    const u1 = DESK.lapU1;
    const v0 = DESK.lapV0;
    const v1 = DESK.lapV1;

    // 1. Contact shadow beneath rounded silver deck
    roundDeskQuadPath(u0 - 2.2, u1 + 2.2, v0 - 1.5, v1 + 2.4, 0.35, 7, 7);
    ctx.fillStyle = 'rgba(20, 36, 58, 0.24)';
    ctx.fill();

    // 2. Smooth rounded silver-white base deck extruded vertically (z=0.5..6.2)
    for (let z = 0.5; z <= 5.4; z += 1.2) {
      roundDeskQuadPath(u0, u1, v0, v1, z, 6.5, 6.5);
      ctx.fillStyle = z < 3.0 ? '#b3bec9' : '#cfd8e2';
      ctx.fill();
    }
    roundDeskQuadPath(u0, u1, v0, v1, 6.2, 6.5, 6.5);
    const tlDeck = deskPt(u0, v0, 6.2);
    const brDeck = deskPt(u1, v1, 6.2);
    const deckGrad = ctx.createLinearGradient(tlDeck.x, tlDeck.y, brDeck.x, brDeck.y);
    deckGrad.addColorStop(0, '#eff2f6');
    deckGrad.addColorStop(1, '#dce3ec');
    ctx.fillStyle = deckGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Recessed rounded trackpad (-v side facing Luo Tianyi) & 3x6 sky-blue chicklet keys (+v hinge side)
    roundDeskQuadPath(u0 + 26, u1 - 26, v0 + 4, v0 + 15, 6.4, 2.5, 2.5);
    ctx.fillStyle = '#cdd6e1';
    ctx.fill();

    const keyRows = 3;
    const keyCols = 6;
    for (let r = 0; r < keyRows; r++) {
      const kv0 = v0 + 19 + r * 8.5;
      for (let c = 0; c < keyCols; c++) {
        const ku0 = u0 + 8 + c * 12.0;
        drawPrism3D(ku0, ku0 + 9.4, kv0, kv0 + 6.4, 6.2, 7.6, '#7fd1fb', '#56b2e5', '#429fd4', 'rgba(255,255,255,0.45)');
      }
    }

    // 3. Tall chunky rounded Tianyi-blue laptop lid hinged smoothly at v = v1
    const lidTopV = v1 + 10;
    const lidZTop = 62;
    const lidThickV = 5.5;

    const innerQuad = [
      deskPt(u0, lidTopV, lidZTop),
      deskPt(u1, lidTopV, lidZTop),
      deskPt(u1, v1, 4.4),
      deskPt(u0, v1, 4.4),
    ];
    const outerQuad = [
      deskPt(u0, lidTopV + lidThickV, lidZTop),
      deskPt(u1, lidTopV + lidThickV, lidZTop),
      deskPt(u1, v1 + lidThickV, 4.4),
      deskPt(u0, v1 + lidThickV, 4.4),
    ];

    const lidEdgeGrad = ctx.createLinearGradient(innerQuad[0].x, innerQuad[0].y, outerQuad[2].x, outerQuad[2].y);
    lidEdgeGrad.addColorStop(0, '#9be0ff');
    lidEdgeGrad.addColorStop(0.5, '#59b5ea');
    lidEdgeGrad.addColorStop(1, '#3e97cc');

    const steps = 10;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const q = innerQuad.map((p, idx) => ({
        x: p.x + (outerQuad[idx].x - p.x) * t,
        y: p.y + (outerQuad[idx].y - p.y) * t,
      }));
      roundQuadPath(q, 6.5);
      ctx.fillStyle = lidEdgeGrad;
      ctx.fill();
    }

    // Smooth matte Tianyi-blue clay A-side facing viewer
    const [t0Out, t1Out, h1Out, h0Out] = outerQuad;
    roundQuadPath(outerQuad, 6.5);
    const lidGrad = ctx.createLinearGradient(t0Out.x, t0Out.y, h1Out.x, h1Out.y);
    lidGrad.addColorStop(0, '#8cdbff');
    lidGrad.addColorStop(0.55, '#64c3f9');
    lidGrad.addColorStop(1, '#4daae3');
    ctx.fillStyle = lidGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(182, 234, 255, 0.85)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Official Luo Tianyi signature emblem (concentric rings + Devanagari Pa / 羽) onto A-side
    const lidCx = (t0Out.x + t1Out.x + h0Out.x + h1Out.x) * 0.25;
    const lidCy = (t0Out.y + t1Out.y + h0Out.y + h1Out.y) * 0.25;
    const ux = t1Out.x - t0Out.x;
    const uy = t1Out.y - t0Out.y;
    const uLen = Math.hypot(ux, uy) || 1;
    const vx = h0Out.x - t0Out.x;
    const vy = h0Out.y - t0Out.y;
    const vLen = Math.hypot(vx, vy) || 1;
    const ex = { x: ux / uLen, y: uy / uLen };
    const ey = { x: vx / vLen, y: vy / vLen };

    if (ltyLogoSprite._loaded) {
      ctx.save();
      ctx.transform(ex.x, ex.y, ey.x, ey.y, lidCx, lidCy);
      ctx.globalAlpha = state.privacy ? 0.35 : 0.94;
      ctx.drawImage(ltyLogoSprite, -17, -17, 34, 34);
      ctx.restore();
    }
  }

  function ensureStaticCaches(targetW, targetH, s, offX, offY) {
    const sizeChanged = staticCache.w !== targetW || staticCache.h !== targetH;
    const logoFlag = Boolean(ltyLogoSprite._loaded);
    const privFlag = Boolean(state.privacy);

    if (sizeChanged) {
      staticCache.w = targetW;
      staticCache.h = targetH;

      staticCache.deskBaseCanvas.width = targetW;
      staticCache.deskBaseCanvas.height = targetH;
      const baseCtx = staticCache.deskBaseCanvas.getContext('2d');
      baseCtx.setTransform(1, 0, 0, 1, 0, 0);
      baseCtx.clearRect(0, 0, targetW, targetH);
      baseCtx.setTransform(s, 0, 0, s, offX, offY);
      withCanvasCtx(baseCtx, drawDeskMatAndKeyboardShell);

      staticCache.deskStaticFullCanvas.width = targetW;
      staticCache.deskStaticFullCanvas.height = targetH;
      const fullCtx = staticCache.deskStaticFullCanvas.getContext('2d');
      fullCtx.setTransform(1, 0, 0, 1, 0, 0);
      fullCtx.clearRect(0, 0, targetW, targetH);
      fullCtx.drawImage(staticCache.deskBaseCanvas, 0, 0);
      fullCtx.setTransform(s, 0, 0, s, offX, offY);
      withCanvasCtx(fullCtx, () => drawKeycaps3D(false));
      perfStats.cacheRebuilds += 1;
    }

    if (sizeChanged || staticCache.logoLoaded !== logoFlag || staticCache.laptopPrivacy !== privFlag) {
      staticCache.logoLoaded = logoFlag;
      staticCache.laptopPrivacy = privFlag;
      staticCache.laptopStaticCanvas.width = targetW;
      staticCache.laptopStaticCanvas.height = targetH;
      const lapCtx = staticCache.laptopStaticCanvas.getContext('2d');
      lapCtx.setTransform(1, 0, 0, 1, 0, 0);
      lapCtx.clearRect(0, 0, targetW, targetH);
      lapCtx.setTransform(s, 0, 0, s, offX, offY);
      withCanvasCtx(lapCtx, drawMiniLaptopGeometry);
      if (!sizeChanged) perfStats.cacheRebuilds += 1;
    }
  }

  function drawObliqueDeskAndPeripherals(mx, my, mouseU, mouseV, now, hasPressedKey) {
    // 1-3. Blit cached 3D desk mat + candy keyboard shell (+ static or live keycaps)
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!hasPressedKey) {
      ctx.drawImage(staticCache.deskStaticFullCanvas, 0, 0);
      perfStats.usedStaticDeskCache = true;
    } else {
      ctx.drawImage(staticCache.deskBaseCanvas, 0, 0);
      perfStats.usedStaticDeskCache = false;
    }
    ctx.restore();

    if (hasPressedKey) {
      drawKeycaps3D(true);
    }

    // Subtle soft ambient screen glow ahead of the mini laptop
    const hasActiveAI = agentController.bubbles.size > 0;
    if (hasActiveAI || !state.privacy) {
      const glowPulse = state.privacy ? 0.06 : hasActiveAI ? 0.11 + 0.03 * Math.sin(now * 0.004) : 0.08;
      const glowCenter = deskPt(-5, 16, 0.5);
      const scrGlow = ctx.createRadialGradient(glowCenter.x, glowCenter.y, 4, glowCenter.x, glowCenter.y, 58);
      scrGlow.addColorStop(0, `rgba(102, 204, 255, ${glowPulse.toFixed(3)})`);
      scrGlow.addColorStop(1, 'rgba(102, 204, 255, 0)');
      ctx.fillStyle = scrGlow;
      ctx.beginPath();
      ctx.arc(glowCenter.x, glowCenter.y, 58, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Chubby 3D pebble wireless mouse resting directly on the cream desk mat
    const mouseAngle = Math.atan2(AXIS_V.y, AXIS_V.x) - Math.PI * 0.5;
    const mw = 27;
    const mh = 35;
    ctx.save();
    ctx.translate(mx + 1.5, my + 3.2);
    ctx.rotate(mouseAngle);
    ctx.fillStyle = 'rgba(20, 38, 64, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 0, mw * 0.56, mh * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(mouseAngle);

    // Thick visible Tianyi-blue egg lower shell
    const baseGrad = ctx.createLinearGradient(-mw * 0.5, 0, mw * 0.5, mh * 0.4);
    baseGrad.addColorStop(0, '#75cbf9');
    baseGrad.addColorStop(1, '#56afe7');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.ellipse(0, 3.0, mw * 0.52, mh * 0.49, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tall plump matte cream upper dome
    const mGrad = ctx.createRadialGradient(-3.5, -5, 2, 0, -1, mh * 0.65);
    mGrad.addColorStop(0, '#ffffff');
    mGrad.addColorStop(0.7, '#f7f4eb');
    mGrad.addColorStop(1, '#d8e1ea');
    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.ellipse(0, -1.8, mw * 0.50, mh * 0.47, 0, 0, Math.PI * 2);
    ctx.fill();

    if (state.mouseLeft) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, -1.8, mw * 0.50, mh * 0.47, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(102, 204, 255, 0.45)';
      ctx.fillRect(0, 1, mw * 0.55, mh * 0.55);
      ctx.restore();
    }
    if (state.mouseRight) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, -1.8, mw * 0.50, mh * 0.47, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(102, 204, 255, 0.45)';
      ctx.fillRect(-mw * 0.55, 1, mw * 0.55, mh * 0.55);
      ctx.restore();
    }

    ctx.strokeStyle = 'rgba(145, 175, 200, 0.55)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-mw * 0.44, 0.8);
    ctx.lineTo(mw * 0.44, 0.8);
    ctx.stroke();

    const wheelActive = performance.now() - state.mouseWheelAt < 220;
    ctx.fillStyle = wheelActive ? '#38bdf8' : '#65c2f6';
    ctx.beginPath();
    ctx.roundRect(-2.1, 3.0, 4.2, 7.2, 2.1);
    ctx.fill();
    ctx.restore();
  }

  // Layer 5 foreground prop: blit pre-rendered chunky rounded 3D mini laptop + official emblem
  function drawMiniLaptopForeground() {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(staticCache.laptopStaticCanvas, 0, 0);
    ctx.restore();
  }

  function computeArmPose(sx, sy, targetX, targetY, squash, baseArmScale, maxLenScale = 1.09, uniformBoost = 1.0) {
    const dx = targetX - sx;
    const dy = targetY - sy;
    const dist = Math.max(22, Math.hypot(dx, dy));
    const baseNativeLen = SPRITE_META.armNativeReachPx * baseArmScale;
    const nativeLen = baseNativeLen * uniformBoost;
    const relLenScale = clamp(dist / nativeLen, 0.90, maxLenScale);
    const lenScale = relLenScale * uniformBoost;
    const widthScale = clamp(1 + (1 - relLenScale) * 0.42 + squash * 0.08, 0.96, 1.07) * uniformBoost;
    const ang = Math.atan2(dy, dx) - Math.PI * 0.5;
    const actualReach = baseNativeLen * lenScale;
    return {
      ang,
      lenScale,
      widthScale,
      palmX: sx + (dx / dist) * actualReach,
      palmY: sy + (dy / dist) * actualReach,
    };
  }

  function drawSpriteArmFromPose(armImg, sx, sy, pose, baseArmScale, isRight) {
    if (!armImg._loaded) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(pose.ang);
    ctx.scale(pose.widthScale, pose.lenScale);
    ctx.shadowColor = 'rgba(24, 34, 54, 0.18)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;

    const drawW = SPRITE_META.armSpriteW * baseArmScale;
    const drawH = SPRITE_META.armSpriteH * baseArmScale;
    const pivX = SPRITE_META.armPivotX * baseArmScale;
    const pivY = SPRITE_META.armPivotY * baseArmScale;
    const xNudge = isRight ? 0.2 : -0.2;
    ctx.drawImage(armImg, -pivX + xNudge, -pivY, drawW, drawH);
    ctx.restore();
  }

  function drawCollarOverlay(charX, charY, drawW, drawH, now, bodyShiftX, bodyBounceY, bodyTilt, pWeight) {
    if (!collarOverlaySprite._loaded || pWeight >= 0.35) return;
    const alpha = clamp(1 - pWeight * 3.2, 0, 1);
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const pivotX = charX + drawW * 0.45 + bodyShiftX;
    const pivotY = charY + drawH * 0.62;
    const breathScale = 1 + Math.sin(now * 0.0024) * 0.007;
    ctx.translate(pivotX, pivotY + bodyBounceY);
    ctx.rotate(bodyTilt);
    ctx.scale(breathScale, 2 - breathScale);
    ctx.translate(-pivotX, -pivotY);
    const cr = SPRITE_META.collarRect;
    ctx.drawImage(
      collarOverlaySprite,
      charX + bodyShiftX + drawW * cr.x,
      charY + drawH * cr.y,
      drawW * cr.w,
      drawH * cr.h
    );
    ctx.restore();
  }

  function drawParticlesAndKeyBubbles(now) {
    for (let i = state.keyBubbles.length - 1; i >= 0; i--) {
      const b = state.keyBubbles[i];
      const age = now - b.createdAt;
      if (age >= b.lifetime) {
        state.keyBubbles.splice(i, 1);
        continue;
      }
      const p = age / b.lifetime;
      const alpha = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
      const bx = b.x + b.vx * (age * 0.001);
      const by = b.y + b.vy * (age * 0.001);

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(bx, by);
      ctx.rotate(b.rot);
      ctx.font = '700 10px "Segoe UI", sans-serif';
      const tw = Math.max(18, ctx.measureText(b.label).width + 11);
      ctx.beginPath();
      ctx.roundRect(-tw * 0.5, -9.5, tw, 18, 8);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.fill();
      ctx.strokeStyle = '#66ccff';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#1b5e85';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, 0, 0);
      ctx.restore();
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      const age = now - pt.createdAt;
      if (age >= pt.lifetime) {
        state.particles.splice(i, 1);
        continue;
      }
      const p = age / pt.lifetime;
      const alpha = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8;
      const px = pt.x + pt.vx * (age * 0.001);
      const py = pt.y + pt.vy * (age * 0.001);

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `700 ${pt.size}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (pt.kind === 'heart') {
        ctx.fillStyle = '#ff6b8b';
        ctx.fillText('♥', px, py);
      } else if (pt.kind === 'note') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('♪', px, py);
      } else if (pt.kind === 'sparkle') {
        ctx.fillStyle = '#a78bfa';
        ctx.fillText('✦', px, py);
      } else if (pt.kind === 'sweat') {
        ctx.fillStyle = '#60a5fa';
        ctx.fillText('💧', px, py);
      } else if (pt.kind === 'z') {
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText('Z', px, py);
      }
      ctx.restore();
    }
  }

  const params = new URLSearchParams(window.location.search);
  const demo = params.get('demo');
  const isDemoMode = Boolean(demo);

  let lastFrameAt = performance.now();
  let lastRenderTime = 0;
  let lastSleepZAt = 0;
  let renderPaused = false;
  let rafId = 0;

  function scheduleTick() {
    if (!renderPaused && !rafId) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function setRenderPaused(paused) {
    const next = Boolean(paused);
    if (renderPaused === next) return;
    renderPaused = next;
    perfStats.paused = next;
    if (next) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else {
      lastFrameAt = performance.now();
      lastRenderTime = 0;
      scheduleTick();
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!isDemoMode) setRenderPaused(document.hidden);
  });

  function computeTargetFps(now, hasPressedKey) {
    if (isDemoMode) return 60;
    const activeMotion =
      now - state.lastInputAt < 2500 ||
      now - state.lastKeyAt < 1800 ||
      now - state.lastMouseAt < 1800 ||
      hasPressedKey ||
      state.keyBubbles.length > 0 ||
      state.particles.length > 0 ||
      agentController.autoTyping ||
      dragInfo !== null ||
      Math.abs(state.privacyCover.v) > 0.01 ||
      Math.abs(state.bounceY.v) > 0.2 ||
      Math.abs(state.headTilt.v) > 0.005 ||
      Math.abs(state.handL.x.v) > 0.3 ||
      Math.abs(state.handL.y.v) > 0.3 ||
      Math.abs(state.handR.x.v) > 0.3 ||
      Math.abs(state.handR.y.v) > 0.3 ||
      (now >= state.blinkStartAt && now - state.blinkStartAt <= state.blinkDur + 30);
    if (activeMotion) return 60;
    if (state.sleeping) return 15;
    return 24;
  }

  function tick(now) {
    rafId = 0;
    if (renderPaused) return;

    let hasAnyKeyActive = false;
    for (const ks of keyStates.values()) {
      if (ks.held || ks.press > 0.008) {
        hasAnyKeyActive = true;
        break;
      }
    }

    const targetFps = computeTargetFps(now, hasAnyKeyActive);
    perfStats.targetFps = targetFps;
    const minIntervalMs = targetFps === 60 ? 15.5 : targetFps === 24 ? 41 : 65;
    if (!isDemoMode && lastRenderTime > 0 && now - lastRenderTime < minIntervalMs) {
      scheduleTick();
      return;
    }

    const drawStartMs = performance.now();
    lastRenderTime = now;
    const dt = Math.min(0.085, Math.max(0.001, (now - lastFrameAt) / 1000));
    lastFrameAt = now;

    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const cssW = stageEl.clientWidth || LOGICAL_W;
    const cssH = stageEl.clientHeight || LOGICAL_H;
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const hasActiveTask = agentController.bubbles.size > 0;
    if (!state.privacy && !hasActiveTask && now - state.lastInputAt > 45000) {
      if (!state.sleeping) {
        state.sleeping = true;
      }
    }
    if (state.sleeping && !state.privacy && now - lastSleepZAt > 1400) {
      lastSleepZAt = now;
      spawnParticle('z', 310, 123, 10, -20, 12, 1400);
    }

    // Smooth elastic blink + occasional double-blink
    if (now >= state.nextBlinkAt) {
      state.blinkStartAt = now;
      const doubleBlink = Math.random() < 0.25;
      state.nextBlinkAt = doubleBlink ? now + 260 : now + 2300 + Math.random() * 3200;
    }

    // Idle saccade: occasionally look from laptop toward viewer or around desk
    if (!state.privacy && !state.sleeping && now - state.lastInputAt > 2200 && now >= state.nextSaccadeAt) {
      const glanceLaptop = Math.random() < 0.45;
      if (glanceLaptop) {
        state.saccadeX = -0.45;
        state.saccadeY = 0.2;
      } else {
        state.saccadeX = (Math.random() - 0.5) * 1.65;
        state.saccadeY = (Math.random() - 0.5) * 1.4;
      }
      state.nextSaccadeAt = now + 2200 + Math.random() * 2600;
    }

    while (state.keyStrikeTimes.length > 0 && now - state.keyStrikeTimes[0] > 1400) {
      state.keyStrikeTimes.shift();
    }
    const targetHeat = Math.min(1, state.keyStrikeTimes.length / 8);
    state.typingHeat += (targetHeat - state.typingHeat) * Math.min(1, dt * 6);

    let hasPressedKey = false;
    for (const ks of keyStates.values()) {
      const targetPress = ks.held ? 1 : 0;
      if (ks.press > 0.008 || targetPress > 0) {
        ks.press += (targetPress - ks.press) * Math.min(1, dt * 24);
        if (ks.press <= 0.004 && !ks.held) ks.press = 0;
        if (ks.press > 0.008) hasPressedKey = true;
      }
    }

    if (!state.privacy) {
      if (!state.handL.onMouse && now - state.handL.lastKeyAt > 700) {
        state.handL.targetX = REST_PT_L.x;
        state.handL.targetY = REST_PT_L.y;
      }
      if (now - state.handR.lastKeyAt > 700) {
        state.handR.targetX = REST_PT_R.x;
        state.handR.targetY = REST_PT_R.y;
      }
    }

    // Eye gaze target (keeps focus toward front-left laptop/user cursor)
    let targetGazeX = clamp((state.mouseNX - 0.52) * 2.0, -1, 1);
    let targetGazeY = clamp((state.mouseNY - 0.48) * 1.9, -1, 1);
    if (state.exprKind === 'thinking' && now < state.exprUntil) {
      targetGazeX = -0.68;
      targetGazeY = -0.58;
    } else if (now - state.lastKeyAt < 1200) {
      targetGazeX = clamp(targetGazeX * 0.45 - 0.25, -1, 0.7);
      targetGazeY = 0.62;
    } else if (now - state.lastInputAt > 2200) {
      targetGazeX = state.saccadeX;
      targetGazeY = state.saccadeY;
    }

    // Subtle body shift & lean toward mouse when using mouse
    let targetBodyShiftX = 0;
    let targetTilt = 0;
    if (!state.privacy) {
      if (state.handL.onMouse) {
        targetBodyShiftX = -10 - (1 - state.mouseNX) * 3.5;
        targetTilt = -0.045;
      } else if (now - state.handR.lastKeyAt < 350 && now - state.handL.lastKeyAt > 250) {
        targetBodyShiftX = 3.5;
        targetTilt = 0.025;
      }
      targetTilt += state.gazeX.x * 0.03;
    }
    if (state.exprKind === 'thinking' && now < state.exprUntil) {
      targetTilt = 0.085;
    }

    const pWeight = state.privacyCover.step(state.privacy ? 1 : 0, dt);

    const ptM = mouseTargetFromNormalized(state.mouseNX, state.mouseNY);
    if (state.handL.onMouse && !state.privacy) {
      state.handL.x.hz = 15.0;
      state.handL.x.damping = 0.90;
      state.handL.y.hz = 15.0;
      state.handL.y.damping = 0.90;
      state.handL.targetX = ptM.x + 2;
      state.handL.targetY = ptM.y - 4.5;
    } else {
      state.handL.x.hz = 7.0;
      state.handL.x.damping = 0.66;
      state.handL.y.hz = 7.0;
      state.handL.y.damping = 0.66;
    }

    const bounceY = state.bounceY.step(0, dt) + Math.sin(now * 0.0024) * 1.2;
    const bodyTilt = state.headTilt.step(targetTilt, dt);
    const bodyShiftX = state.bodyShiftX.step(targetBodyShiftX, dt);
    state.gazeX.step(targetGazeX, dt);
    state.gazeY.step(targetGazeY, dt);

    state.mousePosX.step(ptM.x, dt);
    state.mousePosY.step(ptM.y, dt);

    const deskLX = state.handL.x.step(state.handL.targetX, dt);
    const deskLY = state.handL.y.step(state.handL.targetY, dt);
    const deskRX = state.handR.x.step(state.handR.targetX, dt);
    const deskRY = state.handR.y.step(state.handR.targetY, dt);

    state.handL.squash = Math.max(0, state.handL.squash - dt * 6);
    state.handR.squash = Math.max(0, state.handR.squash - dt * 6);

    const pivotX = CHAR_X + CHAR_W * 0.45 + bodyShiftX;
    const pivotY = CHAR_Y + CHAR_H * 0.62;
    const cosT = Math.cos(bodyTilt);
    const sinT = Math.sin(bodyTilt);
    function transformShoulder(nx, ny, shrugX, shrugY) {
      const wx = CHAR_X + bodyShiftX + CHAR_W * nx + shrugX - pivotX;
      const wy = CHAR_Y + CHAR_H * ny + shrugY - pivotY;
      return {
        x: pivotX + wx * cosT - wy * sinT,
        y: pivotY + bounceY + wx * sinT + wy * cosT,
      };
    }

    const sL = transformShoulder(SPRITE_META.shoulderL.x, SPRITE_META.shoulderL.y, 1.5 * pWeight, -4.5 * pWeight);
    const sR = transformShoulder(SPRITE_META.shoulderR.x, SPRITE_META.shoulderR.y, -1.5 * pWeight, -4.5 * pWeight);

    // 3/4 eye-cover targets with gentle 1:1 foreground boost
    const eyeLX = CHAR_X + bodyShiftX + CHAR_W * SPRITE_META.eyeL.cx - 0.5;
    const eyeLY = CHAR_Y + CHAR_H * SPRITE_META.eyeL.cy - 0.5;
    const eyeRX = CHAR_X + bodyShiftX + CHAR_W * SPRITE_META.eyeR.cx + 0.5;
    const eyeRY = CHAR_Y + CHAR_H * SPRITE_META.eyeR.cy - 0.5;
    const privJitter =
      state.privacy && now - state.privacyTypingAt < 250 ? Math.sin(now * 0.04) * 2.2 : 0;

    const finalLX = deskLX * (1 - pWeight) + (eyeLX + privJitter) * pWeight;
    const finalLY = deskLY * (1 - pWeight) + eyeLY * pWeight;
    const finalRX = deskRX * (1 - pWeight) + (eyeRX - privJitter) * pWeight;
    const finalRY = deskRY * (1 - pWeight) + eyeRY * pWeight;

    const privBoost = 1 + 0.08 * pWeight;
    const poseL = computeArmPose(
      sL.x,
      sL.y,
      finalLX,
      finalLY,
      state.handL.squash,
      ARM_SCALE_L,
      state.handL.onMouse && pWeight < 0.1 ? 1.15 : 1.09,
      privBoost
    );
    const poseR = computeArmPose(sR.x, sR.y, finalRX, finalRY, state.handR.squash, ARM_SCALE_R, 1.09, privBoost);

    // Rigidly attach rendered mouse under her actual palm so mouse & hand never separate
    let renderMouseX = state.mousePosX.x;
    let renderMouseY = state.mousePosY.x;
    if (state.handL.onMouse && pWeight < 0.1) {
      const minPt = deskPt(DESK.padU0 + 10, DESK.padV0 + 10, 6);
      const maxPt = deskPt(DESK.padU1 - 10, DESK.padV1 - 10, 6);
      const loX = Math.min(minPt.x, maxPt.x) - 10;
      const hiX = Math.max(minPt.x, maxPt.x) + 10;
      const loY = Math.min(minPt.y, maxPt.y) - 4;
      const hiY = Math.max(minPt.y, maxPt.y) + 4;
      renderMouseX = clamp(poseL.palmX - 1.5, loX, hiX);
      renderMouseY = clamp(poseL.palmY + 4.5, loY, hiY);
      state.mousePosX.x = renderMouseX;
      state.mousePosY.x = renderMouseY;
    }

    const scaleX = targetW / LOGICAL_W;
    const scaleY = targetH / LOGICAL_H;
    const s = Math.min(scaleX, scaleY);
    const offX = (targetW - LOGICAL_W * s) * 0.5;
    const offY = (targetH - LOGICAL_H * s) * 0.5;

    ensureStaticCaches(targetW, targetH, s, offX, offY);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(s, 0, 0, s, offX, offY);

    // Layer 1: 3/4 Seated Luo Tianyi body & head
    drawCharacter(CHAR_X, CHAR_Y, CHAR_W, CHAR_H, now, bodyShiftX, bounceY, bodyTilt);

    // Layer 2: 3/4 Oblique clay desk mat, candy keyboard & pebble mouse (cached static layers + dynamic mouse/pressed keys)
    drawObliqueDeskAndPeripherals(renderMouseX, renderMouseY, state.mouseU, state.mouseV, now, hasPressedKey);

    // Layer 3: Original 3D clay short arms (far arm slightly smaller, near arm slightly larger)
    drawSpriteArmFromPose(armLSprite, sL.x, sL.y, poseL, ARM_SCALE_L, false);
    drawSpriteArmFromPose(armRSprite, sR.x, sR.y, poseR, ARM_SCALE_R, true);

    // Layer 3.5: Crisp white collar foreground overlap so arms emerge naturally from beneath the collar
    drawCollarOverlay(CHAR_X, CHAR_Y, CHAR_W, CHAR_H, now, bodyShiftX, bounceY, bodyTilt, pWeight);

    // Layer 4: Cached chunky rounded 3D Tianyi-blue laptop with official emblem
    drawMiniLaptopForeground();

    // Layer 5: Floating key bubbles & emotion particles
    drawParticlesAndKeyBubbles(now);

    perfStats.framesRendered += 1;
    perfStats.lastDrawMs = performance.now() - drawStartMs;
    scheduleTick();
  }

  // Deterministic demo modes for screenshot verification
  if (demo === 'typing') {
    triggerKey(0x41, true, false, false);
    triggerKey(0x4b, true, false, false);
    state.typingHeat = 0.85;
    state.handL.x.x = state.handL.targetX;
    state.handL.y.x = state.handL.targetY;
    state.handR.x.x = state.handR.targetX;
    state.handR.y.x = state.handR.targetY;
  } else if (demo === 'mouse' || demo === 'mouse-top' || demo === 'mouse-bottom') {
    const nx = demo === 'mouse-bottom' ? 0.72 : 0.25;
    const ny = demo === 'mouse-top' ? 0.08 : demo === 'mouse-bottom' ? 0.92 : 0.35;
    handleMouseMove(nx, ny);
    handleMouseButton('left', true);
    state.bodyShiftX.x = -10 - (1 - nx) * 3.5;
    state.headTilt.x = -0.045;
    state.gazeX.x = clamp((nx - 0.52) * 2.0, -1, 1);
    state.gazeY.x = clamp((ny - 0.48) * 1.9, -1, 1);
    const pt = mouseTargetFromNormalized(nx, ny);
    state.mousePosX.x = pt.x;
    state.mousePosY.x = pt.y;
    state.handL.x.x = state.handL.targetX;
    state.handL.y.x = state.handL.targetY;
  } else if (demo === 'look') {
    state.mouseNX = 0.92;
    state.mouseNY = 0.20;
    state.gazeX.x = 0.80;
    state.gazeY.x = -0.55;
    state.headTilt.x = 0.035;
  } else if (demo === 'privacy') {
    setPrivacy(true);
    state.privacyCover.x = 1;
    state.privacyCover.v = 0;
  } else if (demo === 'working') {
    agentController.handleEvent({
      kind: 'status',
      status: 'working',
      source: 'Antigravity',
      text: '思考写代码中...',
      autoType: false,
      sound: false,
    });
  } else if (demo === 'waiting') {
    agentController.handleEvent({
      kind: 'status',
      status: 'waiting',
      source: 'Codex',
      text: '等你确认操作',
      sound: false,
    });
  } else if (demo === 'done') {
    agentController.handleEvent({
      kind: 'status',
      status: 'done',
      source: 'Antigravity',
      text: '任务完成！',
      sound: false,
    });
  } else if (demo === 'error') {
    agentController.handleEvent({
      kind: 'status',
      status: 'error',
      source: 'Codex',
      text: '工具执行出错',
      sound: false,
    });
  }

  scheduleTick();
})();
