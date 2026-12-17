/*
 * 群玉仙途 · 程序化音效
 * 不加载任何音频文件，全部用 Web Audio 合成；首次用户交互后才创建 AudioContext。
 */
(function (root) {
  'use strict';
  let ctx = null;
  let master = null;
  let enabled = true;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.75;
      master.connect(ctx.destination);
    } catch (err) {
      ctx = null;
      return null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (!c) return;
    if (c.state === 'suspended') c.resume().catch(function () {});
  }

  function setEnabled(value) {
    enabled = !!value;
    if (enabled) unlock();
  }

  function isEnabled() { return enabled; }

  function tone(freq, when, dur, options) {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    const o = options || {};
    const t0 = c.currentTime + (when || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.endFreq), t0 + dur);
    if (o.detune) osc.detune.setValueAtTime(o.detune, t0);
    const peak = Math.max(0.0001, (o.gain || 0.08));
    const attack = o.attack || 0.008;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = gain;
    if (o.lowpass && c.createBiquadFilter) {
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = o.lowpass;
      gain.connect(filter);
      node = filter;
    }
    osc.connect(gain);
    node.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(when, dur, options) {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    const o = options || {};
    const t0 = c.currentTime + (when || 0);
    const length = Math.floor(c.sampleRate * dur);
    const buffer = c.createBuffer(1, length, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = o.filter || 'lowpass';
    filter.frequency.setValueAtTime(o.startFreq || 900, t0);
    filter.frequency.exponentialRampToValueAtTime(o.endFreq || 180, t0 + dur);
    const gain = c.createGain();
    gain.gain.setValueAtTime(o.gain || 0.05, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  const PENTA = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77];

  const players = {
    ui: function () { tone(620, 0, 0.09, { type: 'sine', gain: 0.035 }); },
    deny: function () { tone(150, 0, 0.16, { type: 'square', gain: 0.025, lowpass: 600 }); },
    play: function (opts) {
      const step = Math.max(0, Math.min(PENTA.length - 1, opts && typeof opts.step === 'number' ? opts.step : 3));
      tone(PENTA[step], 0, 0.32, { type: 'triangle', gain: 0.06, lowpass: 2600 });
      tone(PENTA[step] * 2, 0, 0.18, { type: 'sine', gain: 0.018 });
    },
    undo: function () {
      tone(520, 0, 0.12, { type: 'triangle', gain: 0.04, endFreq: 390 });
    },
    turn: function () {
      tone(110, 0, 0.18, { type: 'sine', gain: 0.06, endFreq: 70 });
      noise(0, 0.14, { gain: 0.022, startFreq: 700, endFreq: 200 });
    },
    hit: function (opts) {
      const combo = Math.max(1, (opts && opts.combo) || 1);
      const idx = Math.min(PENTA.length - 1, 2 + combo);
      const f = PENTA[idx];
      tone(f, 0, 0.55, { type: 'sine', gain: 0.105 });
      tone(f * 1.5, 0, 0.45, { type: 'sine', gain: 0.05 });
      tone(f * 2, 0.015, 0.5, { type: 'triangle', gain: 0.03 });
      tone(92, 0, 0.24, { type: 'sine', gain: 0.11, endFreq: 48 });
      noise(0, 0.1, { gain: 0.028, filter: 'bandpass', startFreq: 2600, endFreq: 500 });
    },
    reward: function () {
      [0, 2, 4].forEach(function (n, i) { tone(PENTA[n + 3], i * 0.085, 0.5, { type: 'sine', gain: 0.055 }); });
    },
    ascend: function () {
      [2, 4, 5, 7, 9].forEach(function (n, i) {
        tone(PENTA[n], i * 0.11, 0.9, { type: 'sine', gain: 0.06 });
        tone(PENTA[n] * 1.5, i * 0.11 + 0.02, 0.55, { type: 'triangle', gain: 0.018 });
      });
      noise(0.05, 0.9, { gain: 0.018, filter: 'bandpass', startFreq: 1800, endFreq: 420 });
    },
    attack: function () {
      noise(0, 0.34, { gain: 0.12, startFreq: 1300, endFreq: 90 });
      tone(82, 0, 0.45, { type: 'sawtooth', gain: 0.08, endFreq: 38, lowpass: 320 });
      tone(160, 0.02, 0.28, { type: 'square', gain: 0.025, endFreq: 55, lowpass: 420 });
    },
    victory: function () {
      [0, 2, 4, 5, 7, 9].forEach(function (n, i) {
        tone(PENTA[n], i * 0.075, 0.75, { type: 'sine', gain: 0.065 });
      });
      tone(PENTA[3] * 0.5, 0, 1.0, { type: 'triangle', gain: 0.035 });
    },
    defeat: function () {
      [6, 4, 2, 0].forEach(function (n, i) {
        tone(PENTA[n] * 0.5, i * 0.18, 0.8, { type: 'sine', gain: 0.06, endFreq: PENTA[Math.max(0, n - 1)] * 0.45 });
      });
      noise(0, 0.8, { gain: 0.035, startFreq: 500, endFreq: 70 });
    },
    ending: function () {
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].forEach(function (n, i) {
        tone(PENTA[n], i * 0.12, 1.4, { type: 'sine', gain: 0.055 });
        if (i % 2 === 0) tone(PENTA[n] * 0.5, i * 0.12, 1.8, { type: 'triangle', gain: 0.03 });
      });
    }
  };

  function play(name, opts) {
    if (!enabled) return;
    try {
      const c = ensure();
      if (!c) return;
      if (c.state === 'suspended') c.resume().catch(function () {});
      const fn = players[name];
      if (fn) fn(opts || {});
    } catch (err) { /* 音效失败不影响游戏 */ }
  }

  root.QY = root.QY || {};
  root.QY.Audio = { unlock: unlock, setEnabled: setEnabled, isEnabled: isEnabled, play: play };
})(typeof globalThis !== 'undefined' ? globalThis : this);
