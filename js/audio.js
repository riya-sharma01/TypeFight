/* TypeFight – synthesized sound (Web Audio, no files). 
 * - The AudioContext is created/resumed only from a user gesture (autoplay policy).
 * - Master chain: gain -> compressor; default level is modest, mute is instant.
 * - Every hit is pitch-randomised slightly so repeated punches do not sound identical.
 * - Ambience nodes are tracked and fully disconnected on stop().
 */
(function (root) {
  'use strict';
  var ctx = null, master = null, muted = false, ambience = null;
  var MASTER_LEVEL = 1.15;

  try { muted = localStorage.getItem('typefight.muted') === '1'; } catch (e) { /* storage blocked: fine */ }

  function unlock() {
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12; comp.knee.value = 18; comp.ratio.value = 6;
      comp.attack.value = 0.003; comp.release.value = 0.2;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER_LEVEL;
      master.connect(comp); comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function jit(v, amt) { return v * (1 + (Math.random() * 2 - 1) * (amt || 0.06)); }

  function driveCurve(k) {
    var n = 2048, cv = new Float32Array(n);
    for (var i = 0; i < n; i++) { var x = i * 2 / n - 1; cv[i] = (3 + k) * x * 20 * (Math.PI / 180) / (Math.PI + k * Math.abs(x)); }
    return cv;
  }

  function pan(c, p) {
    if (!c.createStereoPanner) return master;
    var n = c.createStereoPanner(); n.pan.value = p; n.connect(master); return n;
  }

  function tone(c, t, out, type, f0, f1, dur, gain, lp) {
    var o = c.createOscillator(), g = c.createGain(), last = g;
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    if (lp) { var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; g.connect(f); last = f; }
    last.connect(out);
    o.start(t); o.stop(t + dur + 0.03);
  }

  function noise(c, t, out, dur, gain, type, f0, f1, q) {
    var n = Math.max(1, Math.floor(c.sampleRate * dur)), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1);
    var s = c.createBufferSource(); s.buffer = b;
    var f = c.createBiquadFilter(); f.type = type; f.Q.value = q || 0.8;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t + dur);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t);
  }

  var SOUNDS = {
    // air moving past a glove; pan puts the player left, opponent right
    whoosh: function (c, t, o) {
      var out = pan(c, o.side * 0.35), s = o.strong ? 1 : 0.7;
      noise(c, t, out, o.strong ? 0.2 : 0.14, 0.16 * s, 'bandpass', jit(1400, .1), 380, 0.9);
    },
    // YOUR punch landing on the opponent: sharp, bright leather SNAP + clap (mid/high, cuts through small speakers)
    // YOU being hit: dull, crunchy, heavy THUD with a long distorted body tail (low-mid, longer)
    impact: function (c, t, o) {
      var out = pan(c, o.side * 0.3), s = o.strong ? 1 : 0.7;
      if (o.victim === 'player') {
        var sh = c.createWaveShaper(); sh.curve = driveCurve(o.strong ? 80 : 50); sh.oversample = '2x';
        var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; sh.connect(lp); lp.connect(out);
        tone(c, t, sh, 'sawtooth', jit(o.strong ? 320 : 260), 90, 0.26 + 0.1 * s, 0.9 * s);
        tone(c, t, out, 'sine', jit(o.strong ? 150 : 175), 70, 0.3 + 0.1 * s, 1.0 * s);
        noise(c, t, out, 0.22, 0.9 * s, 'lowpass', 2200, 400, 0.7);
        if (o.strong) tone(c, t + 0.04, out, 'triangle', 120, 55, 0.4, 0.7);
      } else {
        noise(c, t, out, 0.09, 2.4 * s, 'bandpass', jit(3200), 1600, 1.2);
        tone(c, t, out, 'square', jit(o.strong ? 1000 : 850), 260, 0.07, 0.7 * s, 3500);
        tone(c, t, out, 'triangle', jit(o.strong ? 330 : 400), 150, 0.12, 1.8 * s);
        noise(c, t + 0.025, out, 0.05, 1.2 * s, 'highpass', 5000, 3000, 0.8);
        if (o.strong) tone(c, t, out, 'sine', 180, 80, 0.22, 0.6);
      }
    },
    // voiced "oof": sawtooth through two vowel formants. you = low/long, opponent = higher/short, boss = very deep
    grunt: function (c, t, o) {
      var out = pan(c, o.side * 0.3), f0, f1, dur, g;
      if (o.victim === 'player') { f0 = jit(125); f1 = 80; dur = 0.3; g = 0.5; }
      else if (o.deep) { f0 = jit(95); f1 = 58; dur = 0.34; g = 0.55; }
      else { f0 = jit(200); f1 = 140; dur = 0.16; g = 0.45; }
      var osc = c.createOscillator(); osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, t + 0.02); osc.frequency.exponentialRampToValueAtTime(f1, t + 0.02 + dur);
      var env = c.createGain(); env.gain.setValueAtTime(0.0001, t + 0.02);
      env.gain.exponentialRampToValueAtTime(g, t + 0.04); env.gain.exponentialRampToValueAtTime(0.0001, t + 0.02 + dur);
      [[o.victim === 'player' ? 520 : 750, 0.8], [o.victim === 'player' ? 1000 : 1300, 0.45]].forEach(function (fm) {
        var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fm[0]; bp.Q.value = 4;
        var gg = c.createGain(); gg.gain.value = fm[1]; osc.connect(bp); bp.connect(gg); gg.connect(env);
      });
      env.connect(out); osc.start(t); osc.stop(t + dur + 0.1);
    },
    block: function (c, t) {
      noise(c, t, master, 0.06, 0.18, 'bandpass', 1800, 900, 1.4);
      tone(c, t, master, 'triangle', 240, 140, 0.08, 0.12);
    },
    mistake: function (c, t) { tone(c, t, master, 'square', 150, 110, 0.09, 0.07, 900); },
    ui: function (c, t) { tone(c, t, master, 'triangle', 620, 760, 0.06, 0.1); },
    combo: function (c, t, o) {
      var base = 520 + Math.min(o.n || 2, 12) * 28;
      tone(c, t, master, 'triangle', base, base * 1.5, 0.12, 0.13);
      tone(c, t + 0.06, master, 'triangle', base * 1.5, base * 2, 0.14, 0.1);
    },
    // two slow low pulses: "you are gassed"
    winded: function (c, t) {
      tone(c, t, master, 'sine', 70, 50, 0.22, 0.4);
      tone(c, t + 0.3, master, 'sine', 66, 46, 0.24, 0.34);
    },
    critical: function (c, t) {
      tone(c, t, master, 'sine', 90, 55, 0.18, 0.4);
      tone(c, t + 0.22, master, 'sine', 90, 55, 0.18, 0.3);
    },
    bell: function (c, t, o) {
      var n = o.rings || 1;
      for (var i = 0; i < n; i++) {
        var tt = t + i * 0.42;
        [1, 2.76, 5.4].forEach(function (m, k) {
          tone(c, tt, master, 'sine', 880 * m, 870 * m, 1.1 - k * 0.25, 0.14 / (k + 1));
        });
      }
    },
    ko: function (c, t) {
      tone(c, t, master, 'sine', 100, 28, 0.6, 0.75, 300);
      noise(c, t, master, 0.5, 0.3, 'lowpass', 1200, 120, 0.7);
      noise(c, t + 0.15, master, 1.4, 0.22, 'bandpass', 700, 1600, 0.5); // crowd gasp rising
    },
    cheer: function (c, t) {
      noise(c, t, master, 2.0, 0.26, 'bandpass', 900, 1500, 0.5);
      noise(c, t + 0.1, master, 1.8, 0.2, 'bandpass', 1500, 800, 0.4);
    },
    boo: function (c, t) {
      tone(c, t, master, 'sawtooth', 130, 100, 1.1, 0.07, 500);
      tone(c, t + 0.05, master, 'sawtooth', 138, 104, 1.0, 0.06, 500);
    }
  };

  /** Deliberately silent: any continuous noise bed (crowd, wind, hiss) was heard as a "whoosh".
   *  The crowd is heard only through short reactions (cheer / boo / bell) tied to real events. */
  function startAmbience() { unlock(); }
  function stopAmbience() {
    if (!ambience) return;
    var a = ambience; ambience = null;
    try {
      a.g.gain.cancelScheduledValues(ctx.currentTime);
      a.g.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      setTimeout(function () {
        try { a.srcs.forEach(function (s) { s.stop(); s.disconnect(); }); a.nodes.forEach(function (n) { n.disconnect(); }); } catch (e) { /* already stopped */ }
      }, 700);
    } catch (e) { /* ignore */ }
  }
  function swell() { /* no continuous bed to swell */ }

  function play(name, opts) {
    if (muted) return;
    var c = unlock(); if (!c || !SOUNDS[name]) return;
    try { SOUNDS[name](c, c.currentTime + 0.001, opts || {}); } catch (e) { /* never break the game for sound */ }
  }

  function setMuted(m) {
    muted = !!m;
    try { localStorage.setItem('typefight.muted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
    if (master) master.gain.setTargetAtTime(muted ? 0 : MASTER_LEVEL, ctx.currentTime, 0.02);
    return muted;
  }

  root.TF = root.TF || {};
  root.TF.Audio = {
    unlock: unlock, play: play, startAmbience: startAmbience, stopAmbience: stopAmbience, swell: swell,
    setMuted: setMuted, isMuted: function () { return muted; }
  };
})(typeof self !== 'undefined' ? self : this);
