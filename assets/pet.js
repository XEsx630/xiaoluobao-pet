/* global window, document, Image, AudioContext, webkitAudioContext, requestAnimationFrame, performance */
(() => {
  'use strict';

  const LOGICAL_W = 380;
  const LOGICAL_H = 440;

  // Character placement inside 380x440 logical stage (original sprite 1122x1402)
  const CHAR_W = 296;
  const CHAR_H = Math.round(CHAR_W * (1402 / 1122)); // 370
  const CHAR_X = (LOGICAL_W - CHAR_W) * 0.5; // 42
  const CHAR_Y = 38;
  const SPRITE_SCALE = CHAR_W / 1122; // ~0.2638

  // Normalized feature anchors on xiaoluobao-rig.png (1122x1402)
  // Arm sprites arm-l.png / arm-r.png (160x300) share exact shoulder pivot (80, 46) and hand center (80, 254)
  const SPRITE_META = {
    eyeL: { cx: 0.3952, cy: 0.4258, rx: 0.027, ry: 0.031, bgLeft: '#f3d6d0', bgRight: '#f5dad4', bgTop: '#f5d9d3', bgBot: '#f3d7d1' },
    eyeR: { cx: 0.6356, cy: 0.4273, rx: 0.025, ry: 0.0305, bgLeft: '#efd1ca', bgRight: '#e6c3bb', bgTop: '#ebc9c1', bgBot: '#e9cac3' },
    mouth: { cx: 0.5161, cy: 0.5021, rx: 0.056, ry: 0.015, bgTop: '#eed2cc', bgBot: '#e5c4bd' },
    blushL: { cx: 0.336, cy: 0.484, rx: 0.044, ry: 0.018 },
    blushR: { cx: 0.682, cy: 0.484, rx: 0.044, ry: 0.018 },
    shoulderL: { x: 446.5 / 1122, y: 848.5 / 1402 },
    shoulderR: { x: 674.5 / 1122, y: 848.5 / 1402 },
    armPivotX: 80,
    armPivotY: 46,
    armSpriteW: 160,
    armSpriteH: 300,
    armNativeReachPx: 208, // px from pivot (80, 46) to palm center (80, 254)
  };

  // Compact 3D clay desk facing Luo Tianyi (from viewer's perspective: mousepad on left = her right hand, keyboard on right)
  const DESK = {
    x: 68,
    y: 289,
    w: 244,
    h: 82,
    depth: 7,
    padX: 79,
    padY: 296,
    padW: 53,
    padH: 58,
    kbX: 136,
    kbY: 296,
    kbW: 166,
    kbH: 64,
    kbPadX: 5,
    kbPadY: 5,
  };

  // Full 65% Windows VK map matching KuroCat/src/keyboardLayout.ts (15U x 5 rows)
  const KEYS_65 = [
    // Row 0
    { id: 'esc', label: 'Esc', row: 0, uStart: 0, uWidth: 1, accent: 'cyan', vks: [0x1b, 0xc0] },
    { id: '1', label: '1', row: 0, uStart: 1, uWidth: 1, vks: [0x31, 0x61, 0x70] },
    { id: '2', label: '2', row: 0, uStart: 2, uWidth: 1, vks: [0x32, 0x62, 0x71] },
    { id: '3', label: '3', row: 0, uStart: 3, uWidth: 1, vks: [0x33, 0x63, 0x72] },
    { id: '4', label: '4', row: 0, uStart: 4, uWidth: 1, vks: [0x34, 0x64, 0x73] },
    { id: '5', label: '5', row: 0, uStart: 5, uWidth: 1, vks: [0x35, 0x65, 0x74] },
    { id: '6', label: '6', row: 0, uStart: 6, uWidth: 1, vks: [0x36, 0x66, 0x75] },
    { id: '7', label: '7', row: 0, uStart: 7, uWidth: 1, vks: [0x37, 0x67, 0x76] },
    { id: '8', label: '8', row: 0, uStart: 8, uWidth: 1, vks: [0x38, 0x68, 0x77] },
    { id: '9', label: '9', row: 0, uStart: 9, uWidth: 1, vks: [0x39, 0x69, 0x78] },
    { id: '0', label: '0', row: 0, uStart: 10, uWidth: 1, vks: [0x30, 0x60, 0x79] },
    { id: 'minus', label: '-', row: 0, uStart: 11, uWidth: 1, vks: [0xbd, 0x6d, 0x7a] },
    { id: 'equal', label: '=', row: 0, uStart: 12, uWidth: 1, vks: [0xbb, 0x6b, 0x7b] },
    { id: 'bs', label: '⌫', row: 0, uStart: 13, uWidth: 2, accent: 'mod', vks: [0x08, 0x2e] },
    // Row 1
    { id: 'tab', label: 'Tab', row: 1, uStart: 0, uWidth: 1.5, accent: 'mod', vks: [0x09] },
    { id: 'q', label: 'Q', row: 1, uStart: 1.5, uWidth: 1, vks: [0x51] },
    { id: 'w', label: 'W', row: 1, uStart: 2.5, uWidth: 1, accent: 'cyan', vks: [0x57] },
    { id: 'e', label: 'E', row: 1, uStart: 3.5, uWidth: 1, vks: [0x45] },
    { id: 'r', label: 'R', row: 1, uStart: 4.5, uWidth: 1, vks: [0x52] },
    { id: 't', label: 'T', row: 1, uStart: 5.5, uWidth: 1, vks: [0x54] },
    { id: 'y', label: 'Y', row: 1, uStart: 6.5, uWidth: 1, vks: [0x59] },
    { id: 'u', label: 'U', row: 1, uStart: 7.5, uWidth: 1, vks: [0x55] },
    { id: 'i', label: 'I', row: 1, uStart: 8.5, uWidth: 1, vks: [0x49] },
    { id: 'o', label: 'O', row: 1, uStart: 9.5, uWidth: 1, vks: [0x4f] },
    { id: 'p', label: 'P', row: 1, uStart: 10.5, uWidth: 1, vks: [0x50] },
    { id: 'lb', label: '[', row: 1, uStart: 11.5, uWidth: 1, vks: [0xdb] },
    { id: 'rb', label: ']', row: 1, uStart: 12.5, uWidth: 1, vks: [0xdd] },
    { id: 'bslash', label: '\\', row: 1, uStart: 13.5, uWidth: 1.5, accent: 'mod', vks: [0xdc, 0x2d, 0x24] },
    // Row 2
    { id: 'caps', label: 'Caps', row: 2, uStart: 0, uWidth: 1.75, accent: 'mod', vks: [0x14] },
    { id: 'a', label: 'A', row: 2, uStart: 1.75, uWidth: 1, accent: 'cyan', vks: [0x41] },
    { id: 's', label: 'S', row: 2, uStart: 2.75, uWidth: 1, accent: 'cyan', vks: [0x53] },
    { id: 'd', label: 'D', row: 2, uStart: 3.75, uWidth: 1, accent: 'cyan', vks: [0x44] },
    { id: 'f', label: 'F', row: 2, uStart: 4.75, uWidth: 1, vks: [0x46] },
    { id: 'g', label: 'G', row: 2, uStart: 5.75, uWidth: 1, vks: [0x47] },
    { id: 'h', label: 'H', row: 2, uStart: 6.75, uWidth: 1, vks: [0x48] },
    { id: 'j', label: 'J', row: 2, uStart: 7.75, uWidth: 1, vks: [0x4a] },
    { id: 'k', label: 'K', row: 2, uStart: 8.75, uWidth: 1, vks: [0x4b] },
    { id: 'l', label: 'L', row: 2, uStart: 9.75, uWidth: 1, vks: [0x4c] },
    { id: 'semi', label: ';', row: 2, uStart: 10.75, uWidth: 1, vks: [0xba] },
    { id: 'quote', label: "'", row: 2, uStart: 11.75, uWidth: 1, vks: [0xde] },
    { id: 'enter', label: 'Enter', row: 2, uStart: 12.75, uWidth: 2.25, accent: 'cyan', vks: [0x0d, 0x10d] },
    // Row 3
    { id: 'lshift', label: '⇧', row: 3, uStart: 0, uWidth: 2.25, accent: 'mod', vks: [0xa0, 0x10] },
    { id: 'z', label: 'Z', row: 3, uStart: 2.25, uWidth: 1, vks: [0x5a] },
    { id: 'x', label: 'X', row: 3, uStart: 3.25, uWidth: 1, vks: [0x58] },
    { id: 'c', label: 'C', row: 3, uStart: 4.25, uWidth: 1, vks: [0x43] },
    { id: 'v', label: 'V', row: 3, uStart: 5.25, uWidth: 1, vks: [0x56] },
    { id: 'b', label: 'B', row: 3, uStart: 6.25, uWidth: 1, vks: [0x42] },
    { id: 'n', label: 'N', row: 3, uStart: 7.25, uWidth: 1, vks: [0x4e] },
    { id: 'm', label: 'M', row: 3, uStart: 8.25, uWidth: 1, vks: [0x4d] },
    { id: 'comma', label: ',', row: 3, uStart: 9.25, uWidth: 1, vks: [0xbc] },
    { id: 'dot', label: '.', row: 3, uStart: 10.25, uWidth: 1, vks: [0xbe, 0x6e] },
    { id: 'slash', label: '/', row: 3, uStart: 11.25, uWidth: 1, vks: [0xbf, 0x6f] },
    { id: 'rshift', label: '⇧', row: 3, uStart: 12.25, uWidth: 2.75, accent: 'mod', vks: [0xa1] },
    // Row 4
    { id: 'lctrl', label: 'Ctrl', row: 4, uStart: 0, uWidth: 1.25, accent: 'mod', vks: [0xa2, 0x11] },
    { id: 'lwin', label: 'Win', row: 4, uStart: 1.25, uWidth: 1.25, accent: 'mod', vks: [0x5b, 0x5c] },
    { id: 'lalt', label: 'Alt', row: 4, uStart: 2.5, uWidth: 1.25, accent: 'mod', vks: [0xa4, 0x12] },
    { id: 'space', label: '', row: 4, uStart: 3.75, uWidth: 6.25, accent: 'gold', vks: [0x20] },
    { id: 'ralt', label: 'Alt', row: 4, uStart: 10, uWidth: 1, accent: 'mod', vks: [0xa5, 0xa3] },
    { id: 'left', label: '←', row: 4, uStart: 11, uWidth: 1, accent: 'mod', vks: [0x25, 0x23] },
    { id: 'down', label: '↓', row: 4, uStart: 12, uWidth: 1, accent: 'mod', vks: [0x28, 0x22] },
    { id: 'up', label: '↑', row: 4, uStart: 13, uWidth: 1, accent: 'mod', vks: [0x26, 0x21] },
    { id: 'right', label: '→', row: 4, uStart: 14, uWidth: 1, accent: 'mod', vks: [0x27] },
  ];

  // Precompute 180-degree rotated key rectangles facing Luo Tianyi + viewer-side hand assignment
  const keyMapByVk = new Map();
  const keyStates = new Map();
  const keysWithGeom = KEYS_65.map((k) => {
    const innerW = DESK.kbW - DESK.kbPadX * 2;
    const innerH = DESK.kbH - DESK.kbPadY * 2;
    const unitW = innerW / 15;
    const rowH = innerH / 5;
    const gap = 1.4;
    const dispRow = 4 - k.row;
    const dispUStart = 15 - (k.uStart + k.uWidth);
    const x = DESK.kbX + DESK.kbPadX + dispUStart * unitW + gap * 0.5;
    const y = DESK.kbY + DESK.kbPadY + dispRow * rowH + gap * 0.5;
    const w = k.uWidth * unitW - gap;
    const h = rowH - gap;
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    // Viewer's right hand (handR = her left hand) covers WASD/left keys; viewer's left hand (handL = her right hand) covers Enter/space/right keys
    const side = k.id === 'space' ? 'left' : k.uStart + k.uWidth * 0.5 < 6.4 ? 'right' : 'left';
    const spec = { ...k, x, y, w, h, cx, cy, side };
    for (const vk of k.vks) {
      if (!keyMapByVk.has(vk)) keyMapByVk.set(vk, spec);
    }
    keyStates.set(k.id, { held: false, press: 0, lastHitAt: -10000 });
    return spec;
  });

  // Auto-typing key pools when AI is working
  const LEFT_CODING_VKS = [0x41, 0x53, 0x44, 0x46, 0x45, 0x52, 0x54, 0x57, 0x43, 0x56, 0x5a, 0x58];
  const RIGHT_CODING_VKS = [0x4a, 0x4b, 0x4c, 0x49, 0x4f, 0x55, 0x4e, 0x4d, 0xbc, 0xbe, 0x20, 0x0d];

  // Under-damped spring physics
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

  // Soft Web Audio API chime synthesizer (zero external audio files)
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
  const ctx = canvas.getContext('2d');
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

  const sprite = loadImage('./xiaoluobao-rig.png');
  const armLSprite = loadImage('./arm-l.png');
  const armRSprite = loadImage('./arm-r.png');

  const prefs = {
    showKeyBubbles: true,
    soundEnabled: true,
  };

  // Rest poses sitting along the wrist edge of the flipped mini keyboard
  const REST_HAND_L = { x: 174, y: 310 };
  const REST_HAND_R = { x: 236, y: 310 };

  // Runtime animation & interaction state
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

    // Expression override ('none' | 'happy' | 'thinking' | 'waiting' | 'error' | 'sleep')
    exprKind: 'none',
    exprUntil: 0,
    sleeping: false,

    // Smooth elastic blink + double-blink + idle eye saccades
    nextBlinkAt: performance.now() + 2400,
    blinkStartAt: -10000,
    blinkDur: 170,
    nextSaccadeAt: performance.now() + 2600,
    saccadeX: 0,
    saccadeY: 0,

    // Springs for character feel & subtle body lean
    bounceY: new Spring(0, 4.4, 0.58),
    headTilt: new Spring(0, 3.0, 0.74),
    bodyShiftX: new Spring(0, 3.8, 0.78),
    gazeX: new Spring(0, 6.2, 0.70),
    gazeY: new Spring(0, 6.2, 0.70),
    privacyCover: new Spring(0, 3.8, 0.76),
    mousePosX: new Spring(DESK.padX + DESK.padW * 0.5, 15.0, 0.90),
    mousePosY: new Spring(DESK.padY + DESK.padH * 0.48, 15.0, 0.90),

    // 3D clay hands (handL = viewer's left / her right hand with mouse; handR = viewer's right / her left hand)
    handL: {
      x: new Spring(REST_HAND_L.x, 7.0, 0.66),
      y: new Spring(REST_HAND_L.y, 7.0, 0.66),
      targetX: REST_HAND_L.x,
      targetY: REST_HAND_L.y,
      squash: 0,
      lastKeyAt: -10000,
      onMouse: false,
    },
    handR: {
      x: new Spring(REST_HAND_R.x, 7.0, 0.66),
      y: new Spring(REST_HAND_R.y, 7.0, 0.66),
      targetX: REST_HAND_R.x,
      targetY: REST_HAND_R.y,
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
    const x = 152 + Math.random() * 124;
    state.keyBubbles.push({
      label,
      x,
      y: DESK.kbY - 4 + (Math.random() - 0.5) * 6,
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
        state.bounceY.kick(22);
        state.headTilt.kick((spec.side === 'left' ? -1 : 1) * 0.22);
      }
      const hand = spec.side === 'left' ? state.handL : state.handR;
      // Keep hand tap tightly near upper key edge so 3D short arm rotates naturally without overreaching
      hand.targetX = clamp(spec.cx, DESK.kbX + 16, DESK.kbX + DESK.kbW - 18);
      hand.targetY = clamp(spec.cy - 2, DESK.kbY + 4, DESK.kbY + 30);
      hand.lastKeyAt = now;
      hand.squash = 1;
      if (spec.side === 'left') {
        hand.onMouse = false;
      }
      state.gazeX.step(clamp(((spec.cx - 190) / 95) * 0.85, -1, 1), 0.04);
    } else if (ks) {
      ks.held = false;
    }
  }

  function mouseTargetFromNormalized(nx, ny) {
    const padInnerX0 = DESK.padX + 16;
    const padInnerX1 = DESK.padX + DESK.padW - 15;
    const padInnerY0 = DESK.padY + 14;
    const padInnerY1 = DESK.padY + DESK.padH - 16;
    // Horizontal is mirrored for Luo Tianyi facing us (1 - nx); vertical matches natural screen cursor direction (ny)
    return {
      x: padInnerX0 + (1 - nx) * (padInnerX1 - padInnerX0),
      y: padInnerY0 + ny * (padInnerY1 - padInnerY0),
    };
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
    if (now - state.handL.lastKeyAt > 280) {
      state.handL.onMouse = true;
      state.handL.targetX = pt.x + 2;
      state.handL.targetY = pt.y - 5;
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
      state.handL.targetY = pt.y - 4.5;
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
        165 + (Math.random() - 0.5) * 70,
        125 + (Math.random() - 0.5) * 20,
        (Math.random() - 0.5) * 22,
        -28 - Math.random() * 18,
        13 + Math.random() * 4,
        1250
      );
    }
    if (fromUser) audio.pat();
  }

  // Multi-session AI companion controller (mirrors KuroCat AgentCompanionController)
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
          spawnParticle('sparkle', 248, 122, 6, -16, 12, 1100);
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
          spawnParticle('sweat', 248, 140, 8, -10, 12, 1200);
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

  // Handle events from Electron preload or ?demo=mode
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
    } else if (ly < 255 && lx > 70 && lx < 310) {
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

  // Drawing helpers
  function roundRectPath(c, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad);
    c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad);
    c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }

  function drawCharacter(charX, charY, drawW, drawH, now, bodyShiftX, bodyBounceY, bodyTilt) {
    if (!sprite._loaded) return;
    ctx.save();
    const pivotX = charX + drawW * 0.5 + bodyShiftX;
    const pivotY = charY + drawH * 0.62;
    const breathScale = 1 + Math.sin(now * 0.0024) * 0.007;
    ctx.translate(pivotX, pivotY + bodyBounceY);
    ctx.rotate(bodyTilt);
    ctx.scale(breathScale, 2 - breathScale);
    ctx.translate(-pivotX, -pivotY);

    ctx.drawImage(sprite, charX + bodyShiftX, charY, drawW, drawH);

    // Determine active face state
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

    // Elliptical spherical gaze normalization (larger, livelier +/-6.4px X, +/-4.5px Y travel)
    let rawGx = state.gazeX.x;
    let rawGy = state.gazeY.x;
    const mag = Math.hypot(rawGx, rawGy);
    if (mag > 1) {
      rawGx /= mag;
      rawGy /= mag;
    }
    const gazeDx = rawGx * 6.4;
    const gazeDy = rawGy * 4.5;
    const needMouthRedraw = activeExpr !== 'none';

    // Extra blush when typing fast, happy, or shyly covering eyes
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
        grad.addColorStop(0, `rgba(244, 122, 134, ${(0.36 * extraBlush).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(244, 122, 134, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(bx, by, brx, bry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Always render dynamic lively eyes with exact zero-seam cheek skin backing
    for (const eye of [SPRITE_META.eyeL, SPRITE_META.eyeR]) {
      const ex = charX + bodyShiftX + drawW * eye.cx;
      const ey = charY + drawH * eye.cy;
      const erx = drawW * eye.rx;
      const ery = drawH * eye.ry;

      // Exact horizontal cheek gradient matching local 3D lighting so static eyes stay cleanly hidden
      const patchGrad = ctx.createLinearGradient(ex - erx * 1.35, ey, ex + erx * 1.35, ey);
      patchGrad.addColorStop(0, eye.bgLeft);
      patchGrad.addColorStop(1, eye.bgRight);
      ctx.save();
      ctx.fillStyle = patchGrad;
      ctx.beginPath();
      ctx.ellipse(ex, ey, erx * 1.38, ery * 1.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#1b1a1e';
      ctx.fillStyle = '#1b1a1e';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (activeExpr === 'happy') {
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(ex, ey + 2, erx * 0.85, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else if (activeExpr === 'sleep' || blinkProg > 0.72 || state.privacyCover.x > 0.45) {
        const arcHalf = state.privacyCover.x > 0.45 ? erx * 0.62 : erx * 0.78;
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(ex - arcHalf, ey + 2);
        ctx.quadraticCurveTo(ex, ey + 5.5, ex + arcHalf, ey + 2);
        ctx.stroke();
      } else if (activeExpr === 'error') {
        ctx.lineWidth = 3.0;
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
        // Pure matte black bean eyes (preserving lively wide gaze & smooth elastic blink)
        const gx = ex + gazeDx;
        const gy = ey + gazeDy;
        const horizScale = 1 - Math.abs(rawGx) * 0.065;
        const vertScale = 1 - blinkProg * 0.82;
        const prx = erx * 0.88 * horizScale;
        const pry = Math.max(1.6, ery * 0.92 * vertScale);

        ctx.beginPath();
        ctx.ellipse(gx, gy + blinkProg * 2.0, prx, pry, 0, 0, Math.PI * 2);
        ctx.fill();

        if ((activeExpr === 'waiting' || activeExpr === 'thinking') && blinkProg < 0.35) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(gx - prx * 0.25, gy - pry * 0.3, 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(gx + prx * 0.24, gy + pry * 0.25, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (needMouthRedraw) {
      const m = SPRITE_META.mouth;
      const mx = charX + bodyShiftX + drawW * m.cx;
      const my = charY + drawH * m.cy;
      const mrx = drawW * m.rx;
      const mry = drawH * m.ry;

      const mGrad = ctx.createLinearGradient(mx, my - mry * 1.4, mx, my + mry * 1.6);
      mGrad.addColorStop(0, m.bgTop);
      mGrad.addColorStop(1, m.bgBot);
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.ellipse(mx, my + 1, mrx * 1.15, mry * 1.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#231f24';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (activeExpr === 'happy') {
        ctx.fillStyle = '#ee7b87';
        ctx.beginPath();
        ctx.moveTo(mx - mrx * 0.65, my - 1);
        ctx.quadraticCurveTo(mx, my + 12, mx + mrx * 0.65, my - 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (activeExpr === 'waiting') {
        ctx.fillStyle = '#e87c86';
        ctx.beginPath();
        ctx.ellipse(mx, my + 2, 4.5, 5.2, 0, 0, Math.PI * 2);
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
        ctx.ellipse(mx, my + 2, 3.4, 3.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawDeskAndPeripherals(mx, my) {
    // 1. 3D clay desk mat with soft bottom shadow & chunky Tianyi-blue side wall
    ctx.save();
    ctx.shadowColor = 'rgba(22, 48, 88, 0.28)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    roundRectPath(ctx, DESK.x, DESK.y + 3, DESK.w, DESK.h + DESK.depth - 3, 18);
    const sideGrad = ctx.createLinearGradient(DESK.x, DESK.y + DESK.h - 4, DESK.x, DESK.y + DESK.h + DESK.depth);
    sideGrad.addColorStop(0, '#8ad3fa');
    sideGrad.addColorStop(1, '#55b0e6');
    ctx.fillStyle = sideGrad;
    ctx.fill();
    ctx.restore();

    // Desk top surface (pillow-soft ivory -> ice blue clay gradient)
    roundRectPath(ctx, DESK.x, DESK.y, DESK.w, DESK.h, 16);
    const matGrad = ctx.createLinearGradient(DESK.x, DESK.y, DESK.x, DESK.y + DESK.h);
    matGrad.addColorStop(0, '#fcfeff');
    matGrad.addColorStop(0.55, '#eef8ff');
    matGrad.addColorStop(1, '#d9effe');
    ctx.fillStyle = matGrad;
    ctx.fill();

    // Inner bevel highlight around desk top rim
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, DESK.x + 1, DESK.y + 1, DESK.w - 2, DESK.h - 2, 15);
    ctx.stroke();

    // 2. 3D candy keyboard shell
    roundRectPath(ctx, DESK.kbX, DESK.kbY + 2, DESK.kbW, DESK.kbH + 2, 10);
    ctx.fillStyle = '#99cde8';
    ctx.fill();

    roundRectPath(ctx, DESK.kbX, DESK.kbY, DESK.kbW, DESK.kbH, 10);
    const kbGrad = ctx.createLinearGradient(DESK.kbX, DESK.kbY, DESK.kbX, DESK.kbY + DESK.kbH);
    kbGrad.addColorStop(0, '#ffffff');
    kbGrad.addColorStop(1, '#e1f0fa');
    ctx.fillStyle = kbGrad;
    ctx.fill();

    // 3. Soft 3D candy pudding keycaps (thick bevel base + rounded matte top)
    for (const k of keysWithGeom) {
      const ks = keyStates.get(k.id);
      const press = ks ? ks.press : 0;
      const sink = press * 2.1;
      const ky = k.y + sink;
      const kh = k.h - sink * 0.25;

      let sideCol = '#b9d4e6';
      let topA = '#ffffff';
      let topB = '#eef6fc';
      if (k.accent === 'cyan') {
        sideCol = '#3b9cd1';
        topA = '#86dbff';
        topB = '#59c2f7';
      } else if (k.accent === 'gold') {
        sideCol = '#d4af2e';
        topA = '#fff1a6';
        topB = '#fadc5e';
      } else if (k.accent === 'mod') {
        sideCol = '#a3c1d6';
        topA = '#ebf4fa';
        topB = '#d5e6f2';
      }
      if (press > 0.14) {
        sideCol = '#0284c7';
        topA = '#67d2ff';
        topB = '#2cb1f5';
      }

      // 3D base skirt of the keycap
      const skirtDrop = Math.max(0.8, 2.2 - sink * 0.7);
      roundRectPath(ctx, k.x, ky + skirtDrop, k.w, kh, 3.2);
      ctx.fillStyle = sideCol;
      ctx.fill();

      // Top rounded keycap face
      roundRectPath(ctx, k.x, ky, k.w, kh, 3.2);
      const capGrad = ctx.createLinearGradient(k.x, ky, k.x, ky + kh);
      capGrad.addColorStop(0, topA);
      capGrad.addColorStop(1, topB);
      ctx.fillStyle = capGrad;
      ctx.fill();

      // Subtle glossy highlight along top edge of each 3D candy keycap
      ctx.strokeStyle = press > 0.14 ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.82)';
      ctx.lineWidth = 0.7;
      roundRectPath(ctx, k.x + 0.5, ky + 0.5, k.w - 1, kh - 1, 2.8);
      ctx.stroke();
    }

    // 4. Recessed clay mousepad
    roundRectPath(ctx, DESK.padX, DESK.padY, DESK.padW, DESK.padH, 12);
    const padGrad = ctx.createLinearGradient(DESK.padX, DESK.padY, DESK.padX, DESK.padY + DESK.padH);
    padGrad.addColorStop(0, '#e3f3fe');
    padGrad.addColorStop(1, '#f8fcff');
    ctx.fillStyle = padGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 206, 245, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 5. Chubby 3D pebble wireless mouse rotated 180 deg facing Luo Tianyi (buttons & wheel point downward/forward)
    const mw = 24;
    const mh = 32;

    // Soft cast shadow on pad
    ctx.save();
    ctx.fillStyle = 'rgba(35, 85, 130, 0.18)';
    ctx.beginPath();
    ctx.ellipse(mx + 1, my + 4.5, mw * 0.54, mh * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Mouse lower 3D rim
    roundRectPath(ctx, mx - mw * 0.5, my - mh * 0.5 + 2.2, mw, mh, 12);
    ctx.fillStyle = '#a3d4f0';
    ctx.fill();

    // Mouse chubby clay top shell
    roundRectPath(ctx, mx - mw * 0.5, my - mh * 0.5, mw, mh, 12);
    const mGrad = ctx.createRadialGradient(mx - 4, my - 5, 2, mx, my, mh * 0.72);
    mGrad.addColorStop(0, '#ffffff');
    mGrad.addColorStop(0.75, '#f0f8ff');
    mGrad.addColorStop(1, '#d8ecfb');
    ctx.fillStyle = mGrad;
    ctx.fill();

    // Left / right click highlight zones (her index left-button is lower-right on screen; middle right-button is lower-left)
    if (state.mouseLeft) {
      ctx.save();
      roundRectPath(ctx, mx, my + 2, mw * 0.5, mh * 0.44, 11);
      ctx.fillStyle = 'rgba(102, 204, 255, 0.42)';
      ctx.fill();
      ctx.restore();
    }
    if (state.mouseRight) {
      ctx.save();
      roundRectPath(ctx, mx - mw * 0.5, my + 2, mw * 0.5, mh * 0.44, 11);
      ctx.fillStyle = 'rgba(102, 204, 255, 0.42)';
      ctx.fill();
      ctx.restore();
    }

    // Subtle groove & glowing Tianyi-blue scroll wheel pointing toward viewer (bottom half of mouse)
    ctx.strokeStyle = 'rgba(135, 185, 215, 0.55)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(mx - mw * 0.42, my + 2);
    ctx.lineTo(mx + mw * 0.42, my + 2);
    ctx.stroke();

    const wheelActive = performance.now() - state.mouseWheelAt < 220;
    roundRectPath(ctx, mx - 2.1, my + 4.3, 4.2, 7.2, 2.1);
    ctx.fillStyle = wheelActive ? '#38bdf8' : '#7ec8f2';
    ctx.fill();
  }

  function computeArmPose(sx, sy, targetX, targetY, squash, maxLenScale = 1.09, uniformBoost = 1.0) {
    const dx = targetX - sx;
    const dy = targetY - sy;
    const dist = Math.max(24, Math.hypot(dx, dy));
    const baseNativeLen = SPRITE_META.armNativeReachPx * SPRITE_SCALE;
    const nativeLen = baseNativeLen * uniformBoost;
    const relLenScale = clamp(dist / nativeLen, 0.92, maxLenScale);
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

  // Draw extracted 3D clay arm sprite from precomputed rigid-proportion pose
  function drawSpriteArmFromPose(armImg, sx, sy, pose, isRight) {
    if (!armImg._loaded) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(pose.ang);
    ctx.scale(pose.widthScale, pose.lenScale);
    ctx.shadowColor = 'rgba(28, 36, 56, 0.16)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;

    const drawW = SPRITE_META.armSpriteW * SPRITE_SCALE;
    const drawH = SPRITE_META.armSpriteH * SPRITE_SCALE;
    const pivX = SPRITE_META.armPivotX * SPRITE_SCALE;
    const pivY = SPRITE_META.armPivotY * SPRITE_SCALE;
    const xNudge = isRight ? 0.2 : -0.2;
    ctx.drawImage(armImg, -pivX + xNudge, -pivY, drawW, drawH);
    ctx.restore();
  }

  function drawParticlesAndKeyBubbles(now) {
    // Key bubbles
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
      roundRectPath(ctx, -tw * 0.5, -9.5, tw, 18, 8);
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

    // Emotion / music particles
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

  let lastFrameAt = performance.now();
  let lastSleepZAt = 0;

  function tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameAt) / 1000));
    lastFrameAt = now;

    // Resize DPI-aware canvas cleanly
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const cssW = stageEl.clientWidth || LOGICAL_W;
    const cssH = stageEl.clientHeight || LOGICAL_H;
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    // Sleep detection after 45s idle with no active AI task
    const hasActiveTask = agentController.bubbles.size > 0;
    if (!state.privacy && !hasActiveTask && now - state.lastInputAt > 45000) {
      if (!state.sleeping) {
        state.sleeping = true;
      }
    }
    if (state.sleeping && !state.privacy && now - lastSleepZAt > 1400) {
      lastSleepZAt = now;
      spawnParticle('z', 248, 122, 10, -20, 12, 1400);
    }

    // Smooth elastic blink + occasional playful double-blink
    if (now >= state.nextBlinkAt) {
      state.blinkStartAt = now;
      const doubleBlink = Math.random() < 0.25;
      state.nextBlinkAt = doubleBlink ? now + 260 : now + 2300 + Math.random() * 3200;
    }

    // Lively idle saccade when user has paused input > 2.2s and pet is awake
    if (!state.privacy && !state.sleeping && now - state.lastInputAt > 2200 && now >= state.nextSaccadeAt) {
      const lookBackCenter = Math.random() < 0.28;
      if (lookBackCenter) {
        state.saccadeX = 0;
        state.saccadeY = 0;
      } else {
        state.saccadeX = (Math.random() - 0.5) * 1.75;
        state.saccadeY = (Math.random() - 0.52) * 1.45;
      }
      state.nextSaccadeAt = now + 2200 + Math.random() * 2600;
    }

    // Typing heat (rolling 1.4s keystroke rate)
    while (state.keyStrikeTimes.length > 0 && now - state.keyStrikeTimes[0] > 1400) {
      state.keyStrikeTimes.shift();
    }
    const targetHeat = Math.min(1, state.keyStrikeTimes.length / 8);
    state.typingHeat += (targetHeat - state.typingHeat) * Math.min(1, dt * 6);

    // Key animation decay
    for (const ks of keyStates.values()) {
      const targetPress = ks.held ? 1 : 0;
      ks.press += (targetPress - ks.press) * Math.min(1, dt * 24);
    }

    // Rest hand positions on flipped mini keyboard (handL = her right hand, handR = her left hand)
    if (!state.privacy) {
      if (!state.handL.onMouse && now - state.handL.lastKeyAt > 700) {
        state.handL.targetX = REST_HAND_L.x;
        state.handL.targetY = REST_HAND_L.y;
      }
      if (now - state.handR.lastKeyAt > 700) {
        state.handR.targetX = REST_HAND_R.x;
        state.handR.targetY = REST_HAND_R.y;
      }
    }

    // Eye gaze target: responsive cursor tracking, typing focus, or playful idle saccade
    let targetGazeX = clamp((state.mouseNX - 0.5) * 2.1, -1, 1);
    let targetGazeY = clamp((state.mouseNY - 0.5) * 2.0, -1, 1);
    if (state.exprKind === 'thinking' && now < state.exprUntil) {
      targetGazeX = 0.78;
      targetGazeY = -0.68;
    } else if (now - state.lastKeyAt < 1200) {
      targetGazeX *= 0.45;
      targetGazeY = 0.72;
    } else if (now - state.lastInputAt > 2200) {
      targetGazeX = state.saccadeX;
      targetGazeY = state.saccadeY;
    }

    // Subtle body shift & lean toward active side (lean toward mousepad so short arm covers full pad effortlessly)
    let targetBodyShiftX = 0;
    let targetTilt = 0;
    if (!state.privacy) {
      if (state.handL.onMouse) {
        targetBodyShiftX = -11 - (1 - state.mouseNX) * 3.5;
        targetTilt = -0.05;
      } else if (now - state.handR.lastKeyAt < 350 && now - state.handL.lastKeyAt > 250) {
        targetBodyShiftX = 3.5;
        targetTilt = 0.025;
      }
      targetTilt += state.gazeX.x * 0.032;
    }
    if (state.exprKind === 'thinking' && now < state.exprUntil) {
      targetTilt = 0.095;
    }

    // Privacy cover weight (0 = desk, 1 = covering eyes)
    const pWeight = state.privacyCover.step(state.privacy ? 1 : 0, dt);

    // Step springs (high responsiveness when tracking mouse cursor, playful spring when typing)
    const ptM = mouseTargetFromNormalized(state.mouseNX, state.mouseNY);
    if (state.handL.onMouse && !state.privacy) {
      state.handL.x.hz = 15.0;
      state.handL.x.damping = 0.90;
      state.handL.y.hz = 15.0;
      state.handL.y.damping = 0.90;
      state.handL.targetX = ptM.x + 2;
      state.handL.targetY = ptM.y - 5;
    } else {
      state.handL.x.hz = 7.0;
      state.handL.x.damping = 0.66;
      state.handL.y.hz = 7.0;
      state.handL.y.damping = 0.66;
    }

    const bounceY = state.bounceY.step(0, dt) + Math.sin(now * 0.0024) * 1.3;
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

    // Compute exact shoulder pivots synced with body lean & breath, plus slight lower lean when reaching mouse bottom
    const pivotX = CHAR_X + CHAR_W * 0.5 + bodyShiftX;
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

    const mouseShrugY = (1 - pWeight) * (state.handL.onMouse ? 2 + state.mouseNY * 4.5 : 0);
    const sL = transformShoulder(
      SPRITE_META.shoulderL.x,
      SPRITE_META.shoulderL.y,
      1.5 * pWeight,
      -5.5 * pWeight + mouseShrugY
    );
    const sR = transformShoulder(SPRITE_META.shoulderR.x, SPRITE_META.shoulderR.y, -1.5 * pWeight, -5.5 * pWeight);

    // Eye targets for chubby hands in privacy mode (covers eyes completely with 1:1 foreground scaling)
    const eyeLX = CHAR_X + bodyShiftX + CHAR_W * SPRITE_META.eyeL.cx - 0.5;
    const eyeLY = CHAR_Y + CHAR_H * SPRITE_META.eyeL.cy - 1;
    const eyeRX = CHAR_X + bodyShiftX + CHAR_W * SPRITE_META.eyeR.cx + 0.5;
    const eyeRY = CHAR_Y + CHAR_H * SPRITE_META.eyeR.cy - 1;
    const privJitter =
      state.privacy && now - state.privacyTypingAt < 250 ? Math.sin(now * 0.04) * 2.2 : 0;

    const finalLX = deskLX * (1 - pWeight) + (eyeLX + privJitter) * pWeight;
    const finalLY = deskLY * (1 - pWeight) + eyeLY * pWeight;
    const finalRX = deskRX * (1 - pWeight) + (eyeRX - privJitter) * pWeight;
    const finalRY = deskRY * (1 - pWeight) + eyeRY * pWeight;

    const privBoost = 1 + 0.16 * pWeight;
    const poseL = computeArmPose(
      sL.x,
      sL.y,
      finalLX,
      finalLY,
      state.handL.squash,
      state.handL.onMouse && pWeight < 0.1 ? 1.16 : 1.09,
      privBoost
    );
    const poseR = computeArmPose(sR.x, sR.y, finalRX, finalRY, state.handR.squash, 1.09, privBoost);

    // Lock rendered mouse directly beneath actual chubby palm so it NEVER detaches or lags behind hand
    let renderMouseX = state.mousePosX.x;
    let renderMouseY = state.mousePosY.x;
    if (state.handL.onMouse && pWeight < 0.1) {
      const padMinX = DESK.padX + 14;
      const padMaxX = DESK.padX + DESK.padW - 14;
      const padMinY = DESK.padY + 15;
      const padMaxY = DESK.padY + DESK.padH - 16;
      renderMouseX = clamp(poseL.palmX - 1.5, padMinX, padMaxX);
      renderMouseY = clamp(poseL.palmY + 5.5, padMinY, padMaxY);
      state.mousePosX.x = renderMouseX;
      state.mousePosY.x = renderMouseY;
    }

    // Render frame scaled cleanly from 380x440 logical coordinates
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const scaleX = canvas.width / LOGICAL_W;
    const scaleY = canvas.height / LOGICAL_H;
    const s = Math.min(scaleX, scaleY);
    const offX = (canvas.width - LOGICAL_W * s) * 0.5;
    const offY = (canvas.height - LOGICAL_H * s) * 0.5;
    ctx.setTransform(s, 0, 0, s, offX, offY);

    // Layer 1: Character body & head
    drawCharacter(CHAR_X, CHAR_Y, CHAR_W, CHAR_H, now, bodyShiftX, bounceY, bodyTilt);

    // Layer 2: Compact 3D clay desk mat, candy keyboard & pebble mouse
    drawDeskAndPeripherals(renderMouseX, renderMouseY);

    // Layer 3: Original 3D clay arms & hands
    drawSpriteArmFromPose(armLSprite, sL.x, sL.y, poseL, false);
    drawSpriteArmFromPose(armRSprite, sR.x, sR.y, poseR, true);

    // Layer 4: Key bubbles & emotion particles
    drawParticlesAndKeyBubbles(now);

    requestAnimationFrame(tick);
  }

  // Optional deterministic demo mode for screenshot verification (?demo=idle|typing|mouse|privacy|waiting|done|error)
  const params = new URLSearchParams(window.location.search);
  const demo = params.get('demo');
  if (demo === 'typing') {
    triggerKey(0x41, true, false, false);
    triggerKey(0x4b, true, false, false);
    state.typingHeat = 0.85;
    state.handL.x.x = state.handL.targetX;
    state.handL.y.x = state.handL.targetY;
    state.handR.x.x = state.handR.targetX;
    state.handR.y.x = state.handR.targetY;
  } else if (demo === 'mouse' || demo === 'mouse-top' || demo === 'mouse-bottom') {
    const nx = demo === 'mouse-bottom' ? 0.75 : 0.25;
    const ny = demo === 'mouse-top' ? 0.05 : demo === 'mouse-bottom' ? 0.95 : 0.25;
    handleMouseMove(nx, ny);
    handleMouseButton('left', true);
    state.bodyShiftX.x = -11 - (1 - nx) * 3.5;
    state.headTilt.x = -0.05;
    state.gazeX.x = clamp((nx - 0.5) * 2.1, -1, 1);
    state.gazeY.x = clamp((ny - 0.5) * 2.0, -1, 1);
    state.mousePosX.x = mouseTargetFromNormalized(nx, ny).x;
    state.mousePosY.x = mouseTargetFromNormalized(nx, ny).y;
    state.handL.x.x = state.handL.targetX;
    state.handL.y.x = state.handL.targetY;
  } else if (demo === 'look') {
    state.mouseNX = 0.92;
    state.mouseNY = 0.18;
    state.gazeX.x = 0.85;
    state.gazeY.x = -0.62;
    state.headTilt.x = 0.04;
  } else if (demo === 'privacy') {
    setPrivacy(true);
    state.privacyCover.x = 1;
    state.privacyCover.v = 0;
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

  requestAnimationFrame(tick);
})();
