/* TypeFight – synthesized sound (Web Audio, no files). 
 * - The AudioContext is created/resumed only from a user gesture (autoplay policy).
 * - Master chain: gain -> compressor; default level is modest, mute is instant.
 * - Every hit is pitch-randomised slightly so repeated punches do not sound identical.
 * - Ambience nodes are tracked and fully disconnected on stop().
 */
(function (root) {
  'use strict';
  var ctx = null, master = null, muted = false, ambience = null;
  var MASTER_LEVEL = 0.8;

  try { muted = localStorage.getItem('typefight.muted') === '1'; } catch (e) { /* storage blocked: fine */ }

  function unlock() {
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 6;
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
    // glove on body. victim 'opp' = your punch landing: tight, bright leather slap.
    // victim 'player' = you are hit: heavy, dull, gritty thud with a body-shock rumble.
    impact: function (c, t, o) {
      var out = pan(c, o.side * 0.35), s = o.strong ? 1 : 0.65;
      if (o.victim === 'player') {
        var sh = c.createWaveShaper(); sh.curve = driveCurve(o.strong ? 60 : 35); sh.oversample = '2x';
        var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; sh.connect(lp); lp.connect(out);
        tone(c, t, sh, 'sawtooth', jit(o.strong ? 230 : 190), 60, 0.2 + 0.08 * s, 0.34 * s);
        tone(c, t, out, 'sine', jit(o.strong ? 85 : 105), 30, 0.32 + 0.12 * s, 0.6 * s, 260);
        noise(c, t, out, 0.18, 0.34 * s, 'lowpass', 1500, 320, 0.7);
        if (o.strong) tone(c, t + 0.03, out, 'sine', 55, 26, 0.45, 0.45, 160);
      } else {
        tone(c, t, out, 'triangle', jit(o.strong ? 190 : 230), 70, 0.14 + 0.06 * s, 0.8 * s, 700);
        tone(c, t, out, 'square', jit(o.strong ? 640 : 520), 200, 0.05, 0.26 * s, 2400);
        noise(c, t, out, 0.06, 0.75 * s, 'bandpass', jit(3600), 1400, 1.4);
        if (o.strong) tone(c, t, out, 'sine', 95, 40, 0.28, 0.7, 300);
      }
    },
    // short pained "oof": you = low and long, opponent = higher and clipped (boss = very deep)
    grunt: function (c, t, o) {
      var out = pan(c, o.side * 0.3);
      if (o.victim === 'player') tone(c, t + 0.02, out, 'sawtooth', jit(135), 78, 0.26, 0.15, 520);
      else tone(c, t, out, 'sawtooth', jit(o.deep ? 105 : 225), o.deep ? 62 : 150, o.deep ? 0.24 : 0.13, 0.13, o.deep ? 480 : 900);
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

  /** Crowd ambience: looped, filtered noise with a slow swell. Returns nothing; stop() cleans up. */
  function startAmbience(boss) {
    var c = unlock(); if (!c || ambience) return;
    var len = c.sampleRate * 3, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0), lastv = 0;
    for (var i = 0; i < len; i++) { lastv = (lastv + (Math.random() * 2 - 1) * 0.08) * 0.985; d[i] = lastv * 6; } // brown-ish noise
    var src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = boss ? 520 : 700;
    var g = c.createGain(); g.gain.value = 0;
    var lfo = c.createOscillator(), lfoG = c.createGain();
    lfo.frequency.value = 0.18; lfoG.gain.value = 0.015;
    lfo.connect(lfoG); lfoG.connect(g.gain);
    src.connect(lp); lp.connect(g); g.connect(master);
    g.gain.linearRampToValueAtTime(boss ? 0.09 : 0.07, c.currentTime + 1.5);
    src.start(); lfo.start();
    ambience = { src: src, lfo: lfo, g: g, nodes: [lp, lfoG] };
  }
  function stopAmbience() {
    if (!ambience) return;
    var a = ambience; ambience = null;
    try {
      a.g.gain.cancelScheduledValues(ctx.currentTime);
      a.g.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      setTimeout(function () {
        try { a.src.stop(); a.lfo.stop(); a.src.disconnect(); a.lfo.disconnect(); a.g.disconnect(); a.nodes.forEach(function (n) { n.disconnect(); }); } catch (e) { /* already stopped */ }
      }, 600);
    } catch (e) { /* ignore */ }
  }
  /** Brief crowd swell on big moments. */
  function swell(amount) {
    if (!ambience || !ctx) return;
    var t = ctx.currentTime, base = ambience.g.gain.value;
    ambience.g.gain.cancelScheduledValues(t);
    ambience.g.gain.setValueAtTime(base, t);
    ambience.g.gain.linearRampToValueAtTime(base + (amount || 0.05), t + 0.08);
    ambience.g.gain.setTargetAtTime(0.07, t + 0.15, 0.5);
  }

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
