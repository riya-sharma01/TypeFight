/* TypeFight – boxing arena renderer (Canvas 2D).
 *
 * Static layers (hall, ring, foreground, light cones, haze) are pre-rendered
 * once per opponent theme / resize; each frame only draws them as images plus
 * the moving parts: crowd, fighters, particles. One rAF loop, started on entering
 * the fight and cancelled on leaving it.
 *
 * Logical size 960x440. On narrow screens the view crops to the ring so the
 * fighters stay large.
 */
(function (root, factory) {
  var api = factory(typeof require === 'function' ? require('./fighter.js') : root.TF.Fighter);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.TF = root.TF || {}; root.TF.Arena = api; }
})(typeof self !== 'undefined' ? self : this, function (FighterMod) {
  'use strict';
  var Fighter = FighterMod.Fighter;

  var W = 960, H = 440, GROUND = 368, PX = 398, OX = 562;
  // ring floor corners (perspective trapezoid)
  var BL = { x: 215, y: 262 }, BR = { x: 745, y: 262 }, FL = { x: 30, y: 414 }, FR = { x: 930, y: 414 };
  var POST_BACK = 122, POST_FRONT = 182;

  function lerp(a, b, t) { return a + (b - a) * t; }
  function seeded(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function floorPt(u, v) { var l = lerp(BL.x, FL.x, v), r = lerp(BR.x, FR.x, v); return { x: lerp(l, r, u), y: lerp(BL.y, FL.y, v) }; }

  var THEMES = {
    normal: {
      skyTop: '#050812', skyMid: '#0d1631', skyBot: '#0a0f20', tier: '#0b1226',
      floorA: '#2d3d68', floorB: '#222f52', border: '#e9edf6', apron: '#101830', apronTrim: '#e0b23a',
      ropes: ['#d2323f', '#eef0f4', '#2f6fd6'], postL: '#c8283a', postR: '#2b62c4',
      light: [255, 214, 150], lightA: 0.26, pool: 'rgba(255,224,170,0.30)', haze: 'rgba(255,230,190,0.05)',
      crowd: ['#111a36', '#142042', '#18274e', '#1c2d5a'], rim: 'rgba(255,214,150,0.30)', vignette: 0.55
    },
    boss: {
      skyTop: '#040307', skyMid: '#140a12', skyBot: '#0b0609', tier: '#100810',
      floorA: '#2b2a34', floorB: '#1b1a22', border: '#ff7a1f', apron: '#0a0709', apronTrim: '#ff7a1f',
      ropes: ['#ff7a1f', '#1b1a20', '#a3151f'], postL: '#c8283a', postR: '#15151a',
      light: [255, 88, 52], lightA: 0.30, pool: 'rgba(255,100,60,0.28)', haze: 'rgba(255,90,60,0.07)',
      crowd: ['#120a14', '#180d18', '#1e1020', '#241328'], rim: 'rgba(255,110,70,0.30)', vignette: 0.72
    }
  };

  function Arena(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.player = new Fighter('player', 1);
    this.opp = new Fighter('rookie', -1);
    this.player.groundY = this.opp.groundY = GROUND;
    this.player.x = PX; this.opp.x = OX; this.oppX = OX;
    this.theme = 'normal'; this.boss = false;
    this.particles = []; this.rings = []; this.bursts = []; this.flashes = [];
    this.shakeT = 0; this.shakeDur = 1; this.shakeAmp = 0;
    this.hitstop = 0; this.timeScale = 1; this.slowT = 0;
    this.flashA = 0; this.dim = 0; this.dimTarget = 0; this.spot = null;
    this.lights = 1; this.lightsTarget = 1; this.zoom = 1; this.zoomTarget = 1;
    this.excite = 0; this.t = 0; this.raf = 0; this.last = 0; this.running = false;
    this.reduced = false; this.view = { x0: 0, w: W }; this.ks = 1;
    this.statics = null; this.camFlash = 0;
    this._makeCrowd();
    var self = this;
    this._loop = function (now) { self._frame(now); };
    this._onResize = function () { self.resize(); };
    if (typeof ResizeObserver !== 'undefined') { this.ro = new ResizeObserver(this._onResize); this.ro.observe(canvas); }
    if (typeof matchMedia === 'function') {
      this.mq = matchMedia('(prefers-reduced-motion: reduce)');
      this.reduced = this.mq.matches;
      this._onMq = function (e) { self.reduced = e.matches; };
      if (this.mq.addEventListener) this.mq.addEventListener('change', this._onMq);
    }
  }

  // ------------------------------------------------------------- crowd
  Arena.prototype._makeCrowd = function () {
    var rng = seeded(7), rows = [
      { y: 128, r: 7.0, step: 13.5, amp: 1.0 }, { y: 166, r: 8.6, step: 17, amp: 1.4 },
      { y: 208, r: 10.5, step: 21, amp: 1.8 }, { y: 252, r: 12.6, step: 26, amp: 2.2 }];
    this.rows = rows.map(function (row, ri) {
      var people = [];
      for (var x = -10 + rng() * 6; x < W + 20; x += row.step * (0.85 + rng() * 0.3)) {
        people.push({ x: x, ph: rng() * 6.28, sp: 1.2 + rng() * 2.2, s: 0.85 + rng() * 0.3, dy: rng() * 3 });
      }
      return { y: row.y, r: row.r, amp: row.amp, people: people, i: ri };
    });
  };

  // ------------------------------------------------------------- sizing + statics
  Arena.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect(); if (!rect.width) return;
    var dpr = Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
    var narrow = rect.width < 560;
    this.view = narrow ? { x0: 150, w: 660 } : { x0: 0, w: W };
    var pw = Math.round(rect.width * dpr), ph = Math.round(pw * H / this.view.w);
    if (this.canvas.width !== pw || this.canvas.height !== ph) { this.canvas.width = pw; this.canvas.height = ph; }
    this.ks = pw / this.view.w;
    this._build();
  };

  Arena.prototype.setOpponent = function (look, boss) {
    this.opp = new Fighter(look, -1); this.opp.groundY = GROUND;
    this.oppX = OX + Math.round((this.opp.scale - 1) * 130);   // bigger boxers stand a little further back so reach stays equal
    this.opp.x = this.oppX;
    this.boss = !!boss; this.theme = boss ? 'boss' : 'normal';
    this.player.reset(); this.player.x = PX;
    this.particles.length = 0; this.rings.length = 0; this.bursts.length = 0;
    this.shakeT = 0; this.hitstop = 0; this.timeScale = 1; this.slowT = 0;
    this.flashA = 0; this.dim = 0; this.dimTarget = 0; this.spot = null;
    this.lights = this.lightsTarget = 1; this.zoom = this.zoomTarget = 1; this.excite = 0;
    this._build();
  };

  function mk(w, h) {
    var c = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(w, h) : document.createElement('canvas');
    c.width = w; c.height = h; return c;
  }

  Arena.prototype._build = function () {
    if (!this.ks) return;
    var th = THEMES[this.theme], k = this.ks, pw = Math.round(W * k), ph = Math.round(H * k);
    var self = this;
    function layer(fn) { var c = mk(pw, ph), g = c.getContext('2d'); g.scale(k, k); fn(g, th); return c; }
    this.statics = {
      hall: layer(function (g, t) { self._drawHall(g, t); }),
      ring: layer(function (g, t) { self._drawRing(g, t); }),
      fg: layer(function (g, t) { self._drawForeground(g, t); }),
      cones: layer(function (g, t) { self._drawCones(g, t); }),
      haze: layer(function (g, t) { self._drawHaze(g, t); })
    };
  };

  Arena.prototype._drawHall = function (g, th) {
    var grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, th.skyTop); grd.addColorStop(0.45, th.skyMid); grd.addColorStop(1, th.skyBot);
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    // upper-deck tiers with distant spectators
    var rng = seeded(11);
    for (var i = 0; i < 3; i++) {
      var y = 58 + i * 22;
      g.fillStyle = th.tier; g.fillRect(0, y, W, 22);
      g.fillStyle = 'rgba(255,255,255,0.025)'; g.fillRect(0, y, W, 1.5);
      for (var x = 4; x < W; x += 6 + rng() * 5) {
        g.fillStyle = 'rgba(' + (th === THEMES.boss ? '255,170,140' : '200,215,255') + ',' + (0.05 + rng() * 0.12) + ')';
        g.fillRect(x, y + 6 + rng() * 10, 2, 2);
      }
    }
    // hanging banners
    [[120, 'a'], [480, 'b'], [840, 'a']].forEach(function (b) {
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(b[0] - 44, 40, 88, 86);
      g.strokeStyle = th === THEMES.boss ? 'rgba(255,122,31,.5)' : 'rgba(224,178,58,.5)'; g.lineWidth = 2; g.strokeRect(b[0] - 44, 40, 88, 86);
      g.strokeStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.moveTo(b[0] - 44, 40); g.lineTo(b[0], 20); g.lineTo(b[0] + 44, 40); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.09)'; g.font = '40px Anton, Impact, sans-serif'; g.textAlign = 'center';
      g.fillText(b[1] === 'a' ? 'TF' : 'TYPE', b[0], 95);
      if (b[1] === 'b') { g.font = '30px Anton, Impact, sans-serif'; g.fillText('FIGHT', b[0], 122); }
    });
    // light truss
    g.fillStyle = '#05070d'; g.fillRect(0, 22, W, 9);
    g.strokeStyle = 'rgba(160,170,200,.22)'; g.lineWidth = 1.2; g.beginPath();
    for (var x2 = 0; x2 < W; x2 += 16) { g.moveTo(x2, 22); g.lineTo(x2 + 8, 31); g.lineTo(x2 + 16, 22); }
    g.stroke();
    g.fillStyle = 'rgba(190,200,230,.25)'; g.fillRect(0, 22, W, 1.5); g.fillRect(0, 30, W, 1);
    // fixtures
    var lc = th.light;
    [130, 305, 480, 655, 830].forEach(function (fx) {
      g.fillStyle = '#0a0d16'; g.beginPath(); g.moveTo(fx - 12, 31); g.lineTo(fx + 12, 31); g.lineTo(fx + 8, 46); g.lineTo(fx - 8, 46); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(170,180,210,.35)'; g.lineWidth = 1; g.stroke();
      var gl = g.createRadialGradient(fx, 47, 1, fx, 47, 16);
      gl.addColorStop(0, 'rgba(' + lc.join(',') + ',0.95)'); gl.addColorStop(1, 'rgba(' + lc.join(',') + ',0)');
      g.fillStyle = gl; g.fillRect(fx - 18, 38, 36, 24);
    });
  };

  Arena.prototype._drawRing = function (g, th) {
    var p = floorPt;
    // apron (ring skirt) behind floor and floor itself
    g.fillStyle = th.apron;
    g.beginPath(); g.moveTo(BL.x - 14, BL.y - 2); g.lineTo(BR.x + 14, BR.y - 2); g.lineTo(FR.x + 20, FR.y + 4); g.lineTo(FL.x - 20, FL.y + 4); g.closePath(); g.fill();
    var fl = g.createLinearGradient(0, BL.y, 0, FL.y);
    fl.addColorStop(0, th.floorB); fl.addColorStop(1, th.floorA);
    g.fillStyle = fl;
    g.beginPath(); g.moveTo(BL.x, BL.y); g.lineTo(BR.x, BR.y); g.lineTo(FR.x, FR.y); g.lineTo(FL.x, FL.y); g.closePath(); g.fill();
    // canvas panel seams (converge toward the horizon)
    g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 1;
    for (var i = 1; i < 12; i++) { var a = p(i / 12, 0), b = p(i / 12, 1); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
    for (var j = 1; j < 6; j++) { var c = p(0, j / 6), d = p(1, j / 6); g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(d.x, d.y); g.stroke(); }
    // inner boundary line
    g.strokeStyle = th.border; g.globalAlpha = 0.55; g.lineWidth = 3;
    var q = [p(0.04, 0.06), p(0.96, 0.06), p(0.96, 0.94), p(0.04, 0.94)];
    g.beginPath(); g.moveTo(q[0].x, q[0].y); for (var m = 1; m < 4; m++) g.lineTo(q[m].x, q[m].y); g.closePath(); g.stroke(); g.globalAlpha = 1;
    // centre logo, foreshortened
    g.save(); g.translate(480, 340); g.scale(1, 0.26);
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.font = '150px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('TYPEFIGHT', 0, 0);
    g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 6; g.beginPath(); g.ellipse(0, 0, 330, 120, 0, 0, Math.PI * 2); g.stroke();
    g.restore();
    // corner colour panels
    function corner(u, v, col) {
      var a = p(u, v), b = p(u + (u < 0.5 ? 0.12 : -0.12), v), c2 = p(u, v + (v < 0.5 ? 0.18 : -0.18));
      g.fillStyle = col; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c2.x, c2.y); g.closePath(); g.fill(); g.globalAlpha = 1;
    }
    corner(0.04, 0.06, th.postL); corner(0.96, 0.06, th.postR); corner(0.04, 0.94, th.postL); corner(0.96, 0.94, th.postR);

    // ropes + posts (back and sides). Heights are fractions of the post.
    var fr = [0.42, 0.66, 0.9];
    function postTop(pt, v) { return { x: pt.x, y: pt.y - lerp(POST_BACK, POST_FRONT, v) }; }
    function rope(a, b, va, vb, k) {
      var wa = lerp(3.5, 7.5, va), wb = lerp(3.5, 7.5, vb);
      var ha = lerp(POST_BACK, POST_FRONT, va) * fr[k], hb = lerp(POST_BACK, POST_FRONT, vb) * fr[k];
      var ax = a.x, ay = a.y - ha, bx = b.x, by = b.y - hb, sag = 3 + Math.abs(bx - ax) * 0.008;
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = (wa + wb) / 2 + 3;
      g.beginPath(); g.moveTo(ax, ay + 2); g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag + 2, bx, by + 2); g.stroke();
      g.strokeStyle = th.ropes[k]; g.lineWidth = (wa + wb) / 2;
      g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag, bx, by); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = Math.max(1, (wa + wb) / 7);
      g.beginPath(); g.moveTo(ax, ay - wa * 0.2); g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag - wa * 0.2, bx, by - wb * 0.2); g.stroke();
    }
    function post(pt, v, col, pad) {
      var top = postTop(pt, v), w = lerp(12, 24, v);
      var gr = g.createLinearGradient(pt.x - w / 2, 0, pt.x + w / 2, 0);
      gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(0.35, col); gr.addColorStop(1, 'rgba(0,0,0,.55)');
      g.fillStyle = '#10131c'; g.fillRect(pt.x - w / 2, top.y, w, pt.y - top.y);
      g.fillStyle = gr; g.fillRect(pt.x - w / 2, top.y, w, pt.y - top.y);
      g.fillStyle = '#0c0f16'; g.fillRect(pt.x - w * 0.8, pt.y - 5, w * 1.6, 6);
      fr.forEach(function (f2, k) {                      // turnbuckle pads
        var y = pt.y - lerp(POST_BACK, POST_FRONT, v) * f2;
        g.fillStyle = col; g.beginPath(); g.roundRect ? g.roundRect(pt.x - w * 0.65, y - 9 * (0.6 + v * 0.6), w * 1.3, 18 * (0.6 + v * 0.6), 4) : g.rect(pt.x - w * 0.65, y - 8, w * 1.3, 16); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 1.5; g.stroke();
      });
    }
    // draw order: back ropes, side ropes, then posts
    for (var k = 0; k < 3; k++) rope(BL, BR, 0, 0, k);
    for (var k2 = 0; k2 < 3; k2++) { rope(BL, FL, 0, 1, k2); rope(BR, FR, 0, 1, k2); }
    post(BL, 0, th.postL); post(BR, 0, th.postR);
    this._frontPosts = function (gg) { /* drawn in foreground */ };
    this._postFn = post;
  };

  Arena.prototype._drawForeground = function (g, th) {
    // front posts + apron edge + vignette (drawn after fighters)
    var p = floorPt;
    var fr = [0.42, 0.66, 0.9];
    var apr = g.createLinearGradient(0, FL.y, 0, H);
    apr.addColorStop(0, th.apron); apr.addColorStop(1, '#05070c');
    g.fillStyle = apr; g.beginPath(); g.moveTo(FL.x - 24, FL.y + 2); g.lineTo(FR.x + 24, FR.y + 2); g.lineTo(W + 10, H); g.lineTo(-10, H); g.closePath(); g.fill();
    g.fillStyle = th.apronTrim; g.fillRect(0, FL.y + 6, W, 3);
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, FL.y + 9, W, 1);
    [[FL, th.postL], [FR, th.postR]].forEach(function (pc) {
      var pt = pc[0], col = pc[1], w = 24, top = pt.y - POST_FRONT;
      var gr = g.createLinearGradient(pt.x - w / 2, 0, pt.x + w / 2, 0);
      gr.addColorStop(0, 'rgba(255,255,255,.2)'); gr.addColorStop(0.35, col); gr.addColorStop(1, 'rgba(0,0,0,.6)');
      g.fillStyle = gr; g.fillRect(pt.x - w / 2, top, w, pt.y - top);
      fr.forEach(function (f2) {
        var y = pt.y - POST_FRONT * f2;
        g.fillStyle = col; g.fillRect(pt.x - 17, y - 11, 34, 22); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 2; g.strokeRect(pt.x - 17, y - 11, 34, 22);
      });
    });
    var vg = g.createRadialGradient(W / 2, H * 0.52, H * 0.35, W / 2, H * 0.52, W * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,' + th.vignette + ')');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  };

  Arena.prototype._drawCones = function (g, th) {
    var c = th.light, A = th.lightA;
    [130, 305, 480, 655, 830].forEach(function (fx) {
      var tx = lerp(fx, 480, 0.55), spread = 78;
      var gr = g.createLinearGradient(0, 46, 0, 400);
      gr.addColorStop(0, 'rgba(' + c.join(',') + ',' + A + ')'); gr.addColorStop(0.7, 'rgba(' + c.join(',') + ',' + A * 0.35 + ')'); gr.addColorStop(1, 'rgba(' + c.join(',') + ',0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(fx - 5, 46); g.lineTo(fx + 5, 46); g.lineTo(tx + spread, 400); g.lineTo(tx - spread, 400); g.closePath(); g.fill();
    });
    var pool = g.createRadialGradient(480, 360, 10, 480, 360, 340);
    pool.addColorStop(0, th.pool); pool.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(0, 360); g.scale(1, 0.26); g.translate(0, -360); g.fillStyle = pool; g.fillRect(100, 0, 760, 720); g.restore();
  };

  Arena.prototype._drawHaze = function (g, th) {
    var rng = seeded(5);
    for (var i = 0; i < 6; i++) {
      var x = rng() * (W + 200) - 100, y = 90 + rng() * 240, r = 120 + rng() * 140;
      var gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, th.haze); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  };

  // ------------------------------------------------------------- effects API
  Arena.prototype.shake = function (amp, dur) {
    if (this.reduced) return;
    if (amp >= this.shakeAmp * (1 - this.shakeT / this.shakeDur) || this.shakeT <= 0) { this.shakeAmp = amp; this.shakeDur = dur; this.shakeT = dur; }
  };
  Arena.prototype.freeze = function (ms) { if (!this.reduced) this.hitstop = Math.max(this.hitstop, ms); };
  Arena.prototype.slowmo = function (scale, ms) { if (this.reduced) return; this.timeScale = scale; this.slowT = ms; };
  Arena.prototype.flash = function (a) { this.flashA = Math.max(this.flashA, this.reduced ? a * 0.35 : a); };
  Arena.prototype.setDim = function (v) { this.dimTarget = v; };
  Arena.prototype.setSpot = function (on) { this.spot = on ? { x: this.oppX || OX, y: GROUND - 110 } : null; };
  Arena.prototype.setLights = function (v) { this.lightsTarget = v; };
  Arena.prototype.setZoom = function (z) { this.zoomTarget = this.reduced ? 1 : z; };
  Arena.prototype.cheer = function (a) { this.excite = Math.min(1.6, this.excite + a); };
  Arena.prototype.fighter = function (side) { return side === 'player' ? this.player : this.opp; };
  Arena.prototype.pos = function (side) { return side === 'player' ? PX : (this.oppX || OX); };

  /** Contact feedback at a screen point. */
  Arena.prototype.impact = function (x, y, o) {
    o = o || {};
    var strong = !!o.strong, dir = o.dir || 1, boss = !!o.boss, n = strong ? 14 : 7;
    if (this.reduced) n = Math.ceil(n / 3);
    this.rings.push({ x: x, y: y, r: 4, max: strong ? 54 : 32, life: 1, w: strong ? 5 : 3, col: boss ? '255,140,60' : '255,236,190' });
    this.bursts.push({ x: x, y: y, life: 1, size: strong ? 34 : 20, rot: Math.random() * 3 });
    for (var i = 0; i < n; i++) {
      var a = (-0.9 + Math.random() * 1.8) + (dir > 0 ? 0 : Math.PI) - 0.2, sp = (strong ? 260 : 170) * (0.5 + Math.random());
      this._particle({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, g: 520, life: 0.35 + Math.random() * 0.3, size: 2 + Math.random() * 2, col: boss ? '255,150,70' : '255,240,200', kind: 'spark' });
    }
    var sweat = this.reduced ? 0 : (strong ? 7 : 3);
    for (var j = 0; j < sweat; j++) {
      var b = (dir > 0 ? -0.2 : Math.PI + 0.2) + (Math.random() - 0.5) * 1.6;
      this._particle({ x: x, y: y - 6, vx: Math.cos(b) * (80 + Math.random() * 120), vy: -40 - Math.random() * 120, g: 700, life: 0.6, size: 2.2, col: '210,230,255', kind: 'drop' });
    }
    this.cheer(strong ? 0.5 : 0.18);
  };

  Arena.prototype.dust = function (x, big) {
    var n = this.reduced ? 4 : (big ? 22 : 10);
    for (var i = 0; i < n; i++) {
      this._particle({ x: x + (Math.random() - 0.5) * 120, y: GROUND + 4, vx: (Math.random() - 0.5) * 150, vy: -20 - Math.random() * 40, g: -10, life: 0.9, size: 8 + Math.random() * 12, col: '190,196,214', kind: 'dust' });
    }
  };

  Arena.prototype._particle = function (p) { if (this.particles.length > 200) this.particles.shift(); p.max = p.life; this.particles.push(p); };

  // ------------------------------------------------------------- loop
  Arena.prototype.start = function () {
    if (this.running) return;
    this.running = true; this.last = 0;
    this.raf = requestAnimationFrame(this._loop);
  };
  Arena.prototype.stop = function () {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  };
  Arena.prototype.destroy = function () {
    this.stop();
    if (this.ro) this.ro.disconnect();
    if (this.mq && this.mq.removeEventListener && this._onMq) this.mq.removeEventListener('change', this._onMq);
  };

  Arena.prototype._frame = function (now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this._loop);
    var dt = this.last ? Math.min(50, now - this.last) : 16; this.last = now;
    this.update(dt); this.render();
    if (this.onFrame) this.onFrame(dt, now);
  };

  Arena.prototype.update = function (dt) {
    var raw = dt;
    this.t += raw / 1000;
    if (this.slowT > 0) { this.slowT -= raw; if (this.slowT <= 0) this.timeScale = 1; }
    var sim = raw * this.timeScale;
    if (this.hitstop > 0) { this.hitstop -= raw; sim = 0; }
    this.player.update(sim); this.opp.update(sim);
    var s = raw / 1000;
    if (this.shakeT > 0) this.shakeT -= raw;
    this.flashA = Math.max(0, this.flashA - s * 3.2);
    this.dim += (this.dimTarget - this.dim) * Math.min(1, s * 3.2);
    this.lights += (this.lightsTarget - this.lights) * Math.min(1, s * 2.4);
    this.zoom += (this.zoomTarget - this.zoom) * Math.min(1, s * 2.6);
    this.excite = Math.max(0, this.excite - s * 0.35);
    if (!this.reduced && Math.random() < s * 2.2 && this.excite > 0.05 || (!this.reduced && Math.random() < s * 0.9)) {
      var row = this.rows[1 + Math.floor(Math.random() * 3)], pp = row.people[Math.floor(Math.random() * row.people.length)];
      this.flashes.push({ x: pp.x, y: row.y - row.r * 0.2, life: 0.18 });
    }
    for (var i = this.flashes.length - 1; i >= 0; i--) { this.flashes[i].life -= s; if (this.flashes[i].life <= 0) this.flashes.splice(i, 1); }
    for (var j = this.particles.length - 1; j >= 0; j--) {
      var p = this.particles[j]; p.life -= s;
      if (p.life <= 0) { this.particles.splice(j, 1); continue; }
      p.x += p.vx * s; p.y += p.vy * s; p.vy += p.g * s;
      if (p.kind === 'dust') { p.size += 14 * s; p.vx *= 0.97; }
    }
    for (var r = this.rings.length - 1; r >= 0; r--) { var rg = this.rings[r]; rg.life -= s * 3.2; rg.r += (rg.max - rg.r) * Math.min(1, s * 14); if (rg.life <= 0) this.rings.splice(r, 1); }
    for (var b = this.bursts.length - 1; b >= 0; b--) { this.bursts[b].life -= s * 9; if (this.bursts[b].life <= 0) this.bursts.splice(b, 1); }
    // boss embers
    if (this.boss && !this.reduced && Math.random() < s * 14) {
      this._particle({ x: 120 + Math.random() * 720, y: GROUND + 20, vx: (Math.random() - 0.5) * 20, vy: -30 - Math.random() * 50, g: -4, life: 2.2, size: 1.6, col: '255,130,50', kind: 'ember' });
    }
  };

  Arena.prototype._drawCrowd = function (g, th) {
    var t = this.t, ex = this.excite, calm = this.reduced ? 0.15 : 1;
    for (var ri = 0; ri < this.rows.length; ri++) {
      var row = this.rows[ri], col = th.crowd[ri], r = row.r;
      g.fillStyle = col; g.beginPath();
      for (var i = 0; i < row.people.length; i++) {
        var p = row.people[i];
        var bob = (Math.sin(t * p.sp + p.ph) * 0.6 + 0.6) * row.amp * (0.45 + ex * 2.6) * calm + p.dy;
        var cx = p.x, cy = row.y - bob, rr = r * p.s;
        g.moveTo(cx + rr, cy); g.arc(cx, cy, rr, 0, 6.2832);
        g.moveTo(cx + rr * 1.75, cy + rr * 2.4); g.ellipse(cx, cy + rr * 2.0, rr * 1.75, rr * 1.5, 0, 0, 6.2832);
      }
      g.fill();
      // light catching the tops of the heads
      g.strokeStyle = th.rim; g.lineWidth = 1.4; g.beginPath();
      for (var k = 0; k < row.people.length; k += 2) {
        var q = row.people[k], by = (Math.sin(t * q.sp + q.ph) * 0.6 + 0.6) * row.amp * (0.45 + ex * 2.6) * calm + q.dy, rq = r * q.s;
        g.moveTo(q.x - rq * 0.8, row.y - by - rq * 0.35); g.arc(q.x, row.y - by, rq, 3.6, 5.8);
      }
      g.stroke();
      // raised arms during big moments
      if (ex > 0.55 && !this.reduced) {
        g.strokeStyle = col; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath();
        for (var m = 0; m < row.people.length; m += 5) {
          var a = row.people[m], ab = Math.sin(t * 7 + a.ph) * 4;
          g.moveTo(a.x - r * 1.2, row.y + r * 1.6); g.lineTo(a.x - r * 1.6, row.y - r * 1.8 + ab);
        }
        g.stroke();
      }
    }
    for (var f = 0; f < this.flashes.length; f++) {
      var fl = this.flashes[f]; g.fillStyle = 'rgba(255,255,255,' + Math.min(1, fl.life * 5) + ')'; g.beginPath(); g.arc(fl.x, fl.y, 2.2 + (0.18 - fl.life) * 14, 0, 6.2832); g.fill();
    }
  };

  Arena.prototype.render = function () {
    var g = this.ctx, S = this.statics; if (!S) return;
    var th = THEMES[this.theme], k = this.ks, vw = this.view.w, x0 = this.view.x0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(k, 0, 0, k, -x0 * k, 0);

    // camera: zoom around the centre of the ring + shake
    var cx = x0 + vw / 2, cy = GROUND - 80, sx = 0, sy = 0;
    if (this.shakeT > 0) { var m = this.shakeAmp * (this.shakeT / this.shakeDur); sx = (Math.random() - 0.5) * 2 * m; sy = (Math.random() - 0.5) * 2 * m * 0.6; }
    g.save();
    g.translate(cx + sx, cy + sy); g.scale(this.zoom, this.zoom); g.translate(-cx, -cy);

    g.drawImage(S.hall, 0, 0, W, H);
    this._drawCrowd(g, th);
    g.drawImage(S.ring, 0, 0, W, H);

    // fighters: whoever is attacking is drawn on top
    var pFirst = !(this.player.clipName && /^(jab|cross|strong)$/.test(this.player.clipName));
    var a = pFirst ? this.player : this.opp, b = pFirst ? this.opp : this.player;
    a.draw(g); b.draw(g);

    // effects
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i], al = Math.max(0, p.life / p.max);
      if (p.kind === 'spark') {
        g.strokeStyle = 'rgba(' + p.col + ',' + al + ')'; g.lineWidth = p.size * 0.7; g.lineCap = 'round';
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); g.stroke();
      } else if (p.kind === 'dust') {
        g.fillStyle = 'rgba(' + p.col + ',' + al * 0.28 + ')'; g.beginPath(); g.arc(p.x, p.y, p.size, 0, 6.2832); g.fill();
      } else {
        g.fillStyle = 'rgba(' + p.col + ',' + al * (p.kind === 'ember' ? 0.9 : 0.85) + ')'; g.beginPath(); g.arc(p.x, p.y, p.size, 0, 6.2832); g.fill();
      }
    }
    for (var r = 0; r < this.rings.length; r++) {
      var rg = this.rings[r]; g.strokeStyle = 'rgba(' + rg.col + ',' + Math.max(0, rg.life) + ')'; g.lineWidth = rg.w * Math.max(0.2, rg.life);
      g.beginPath(); g.arc(rg.x, rg.y, rg.r, 0, 6.2832); g.stroke();
    }
    for (var bi = 0; bi < this.bursts.length; bi++) {
      var bu = this.bursts[bi], sz = bu.size * (1.3 - bu.life * 0.3); g.fillStyle = 'rgba(255,248,225,' + Math.max(0, bu.life) + ')';
      g.beginPath();
      for (var s = 0; s < 8; s++) { var ang = bu.rot + s * Math.PI / 4, rad = (s % 2 ? sz * 0.38 : sz); g.lineTo(bu.x + Math.cos(ang) * rad, bu.y + Math.sin(ang) * rad); }
      g.closePath(); g.fill();
    }
    g.drawImage(S.fg, 0, 0, W, H);

    // lighting
    g.globalCompositeOperation = 'lighter';
    var flick = this.boss && !this.reduced ? (0.9 + 0.1 * Math.sin(this.t * 31) * Math.sin(this.t * 7.3)) : (this.reduced ? 1 : 0.96 + 0.04 * Math.sin(this.t * 1.7));
    g.globalAlpha = Math.max(0, this.lights * flick); g.drawImage(S.cones, 0, 0, W, H);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    if (!this.reduced) {
      g.globalAlpha = 1; var hx = Math.sin(this.t * 0.07) * 36;
      g.save(); g.translate(hx, 0); g.drawImage(S.haze, 0, 0, W, H); g.restore();
    }
    g.restore();

    // darkness / spotlight (entrance, knockout dimming)
    if (this.dim > 0.01) {
      g.fillStyle = 'rgba(0,0,0,' + Math.min(0.97, this.dim) + ')';
      if (this.spot) {
        var sp = this.spot, gr = g.createRadialGradient(sp.x, sp.y, 20, sp.x, sp.y, 190);
        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,' + Math.min(0.97, this.dim) + ')');
        g.fillStyle = gr;
      }
      g.fillRect(x0, 0, vw, H);
      if (this.spot) { g.globalCompositeOperation = 'lighter'; var sg = g.createRadialGradient(this.spot.x, this.spot.y, 10, this.spot.x, this.spot.y, 150); sg.addColorStop(0, 'rgba(255,90,50,' + 0.22 * this.dim + ')'); sg.addColorStop(1, 'rgba(255,90,50,0)'); g.fillStyle = sg; g.fillRect(x0, 0, vw, H); g.globalCompositeOperation = 'source-over'; }
    }
    if (this.flashA > 0.01) { g.fillStyle = 'rgba(255,255,255,' + this.flashA + ')'; g.fillRect(x0, 0, vw, H); }
  };

  return { Arena: Arena, W: W, H: H, GROUND: GROUND, PX: PX, OX: OX };
});
