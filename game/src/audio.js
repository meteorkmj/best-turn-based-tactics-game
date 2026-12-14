// Emberfall — all sound is synthesised with WebAudio: no audio files, works offline.
// A soft lute-like pad loops under the battle; effects are short oscillator/noise shapes.
(function () {
  'use strict';
  var EF = window.EF;
  var ctx = null, master = null, muted = false, padTimer = null, padStep = 0;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  }
  EF.audioUnlock = function () { if (ensure()) startPad(); };
  EF.audioMuted = function () { return muted; };
  EF.audioToggle = function () {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  };

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ensure()) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.2, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  function noise(dur, vol, filterFreq, delay) {
    if (!ensure()) return;
    var t0 = ctx.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buffer;
    var filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = filterFreq || 1200;
    var gain = ctx.createGain(); gain.gain.value = vol || 0.2;
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(t0);
  }

  // Gentle D-minor arpeggio pad, quiet enough to think over.
  var CHORDS = [[146.8, 220, 293.7, 349.2], [130.8, 196, 261.6, 329.6], [116.5, 174.6, 233.1, 293.7], [110, 164.8, 220, 261.6]];
  function startPad() {
    if (padTimer || !ctx) return;
    padTimer = setInterval(function () {
      if (muted || !ctx || ctx.state !== 'running') return;
      var chord = CHORDS[Math.floor(padStep / 4) % CHORDS.length];
      var note = chord[padStep % 4];
      tone(note, 1.6, 'triangle', 0.045);
      tone(note * 2, 0.9, 'sine', 0.016);
      padStep += 1;
    }, 620);
  }

  EF.sfx = function (name) {
    if (muted) return;
    switch (name) {
      case 'select': tone(660, 0.09, 'triangle', 0.12); tone(990, 0.12, 'sine', 0.08, null, 0.05); break;
      case 'cursor': tone(440, 0.05, 'triangle', 0.05); break;
      case 'move': noise(0.16, 0.10, 500); tone(196, 0.14, 'triangle', 0.06, 147); break;
      case 'step': noise(0.05, 0.05, 700); break;
      case 'sword': noise(0.18, 0.22, 2600); tone(880, 0.16, 'sawtooth', 0.05, 220); break;
      case 'bow': noise(0.12, 0.16, 1800); tone(520, 0.2, 'triangle', 0.07, 1300); break;
      case 'spell': tone(220, 0.45, 'sawtooth', 0.07, 880); noise(0.4, 0.14, 900); tone(1174, 0.3, 'sine', 0.08, 587, 0.08); break;
      case 'heal': [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.35, 'sine', 0.09, null, i * 0.09); }); break;
      case 'hit': noise(0.14, 0.26, 800); tone(140, 0.18, 'square', 0.10, 70); break;
      case 'crit': noise(0.25, 0.3, 2000); tone(1568, 0.3, 'square', 0.08, 392); tone(104, 0.3, 'square', 0.14, 52, 0.03); break;
      case 'miss': noise(0.16, 0.10, 3000); break;
      case 'death': tone(392, 0.5, 'triangle', 0.14, 98); noise(0.4, 0.12, 400); break;
      case 'levelup': [392, 523, 659, 784].forEach(function (f, i) { tone(f, 0.4, 'triangle', 0.12, null, i * 0.1); }); break;
      case 'banner': tone(196, 0.5, 'triangle', 0.14); tone(294, 0.5, 'triangle', 0.12, null, 0.12); break;
      case 'victory': [262, 330, 392, 523, 659, 784].forEach(function (f, i) { tone(f, 0.7, 'triangle', 0.14, null, i * 0.14); }); break;
      case 'defeat': [330, 294, 262, 196].forEach(function (f, i) { tone(f, 0.8, 'triangle', 0.13, null, i * 0.22); }); break;
      case 'denied': tone(160, 0.16, 'square', 0.07, 120); break;
    }
  };
})();
