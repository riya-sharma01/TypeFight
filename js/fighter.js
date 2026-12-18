/* TypeFight – procedural 2D boxer.
 *
 * Why canvas instead of nested CSS divs: a jointed rig (two-bone leg IK, arm
 * chains, torso lean/twist, whole-body rotation for knockdowns) is computed
 * every frame from a numeric pose, so weight shifts, step-ins, hip rotation and
 * falls blend smoothly and can be interrupted without CSS-animation fights.
 * The same pose maths draws both fighters (the opponent is mirrored).
 *
 * Animation = base guard pose + procedural idle, overridden by a CLIP (list of
 * keyframes). Clips are finite and always blend back to idle; only KO / victory
 * clips "hold". A clip can fire an `onImpact` callback at its contact frame, which
 * is what the game uses to apply the hit to the other boxer, so a punch and its
 * reaction are always in sync.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.TF = root.TF || {}; root.TF.Fighter = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var D2R = Math.PI / 180;
  var L = { thigh: 52, shin: 52, torso: 62, upper: 40, fore: 38, head: 17, glove: 14 };

  // ---------------------------------------------------------------- POSES
  // ua/fa = upper-arm / forearm absolute angle in degrees (0 = toward opponent, + = down)
  var BASE = {
    x: 0, y: 0, crouch: 6, lean: 0.10, tw: 0, headX: 0, headY: 0,
    lUa: 55, lFa: -65, rUa: 75, rFa: -100,
    lFoot: 34, rFoot: -28, lLift: 0, rLift: 0, rot: 0
  };
  var KEYS = Object.keys(BASE);

  function copy(p) { var o = {}; for (var i = 0; i < KEYS.length; i++) o[KEYS[i]] = p[KEYS[i]]; return o; }
  function merge(over) { var o = copy(BASE); for (var k in over) if (k in o) o[k] = over[k]; return o; }
  function lerpPose(a, b, t) { var o = {}; for (var i = 0; i < KEYS.length; i++) { var k = KEYS[i]; o[k] = a[k] + (b[k] - a[k]) * t; } return o; }
  var EASE = {
    io: function (t) { return t * t * (3 - 2 * t); },
    out: function (t) { return 1 - Math.pow(1 - t, 3); },
    in: function (t) { return t * t * t; }
  };

  // ---------------------------------------------------------------- CLIPS
  // [timeMs, pose overrides, easing-into-this-key]
  var JAB_X = { x: 32, lean: 0.22, tw: -0.8, lUa: 4, lFa: -2, lFoot: 58, rFoot: -18, headY: 3 };
  var CROSS_X = { x: 40, lean: 0.34, tw: 1, rUa: -2, rFa: -4, lUa: 68, lFa: -98, lFoot: 52, rFoot: -10, rLift: 3, headY: 4 };
  var OVER_X = { x: 54, lean: 0.52, tw: 1, crouch: 12, rUa: -8, rFa: 6, lUa: 70, lFa: -100, lFoot: 62, rFoot: -8, headY: 6 };

  var CLIPS = {
    jab: { dur: 330, pri: 4, impact: 96, keys: [
      [0, {}], [58, { x: -4, lean: 0.03, tw: 0.3, lUa: 72, lFa: -38 }], [96, JAB_X, 'out'], [150, JAB_X], [330, {}] ] },
    cross: { dur: 410, pri: 4, impact: 125, rearFront: true, keys: [
      [0, {}], [70, { x: -7, lean: 0.04, tw: -0.5, rUa: 62, rFa: -88, rFoot: -32, lUa: 62, lFa: -86 }],
      [125, CROSS_X, 'out'], [190, CROSS_X], [410, {}] ] },
    strong: { dur: 660, pri: 4, impact: 310, rearFront: true, keys: [
      [0, {}],
      [130, { x: -12, lean: -0.14, crouch: 17, tw: -0.5, rUa: -150, rFa: -76, lUa: 70, lFa: -96, rFoot: -36, lFoot: 30 }],
      [225, { x: -14, lean: -0.16, crouch: 18, tw: -0.6, rUa: -155, rFa: -80, lUa: 70, lFa: -96, rFoot: -36, lFoot: 30 }],
      [310, OVER_X, 'out'], [390, OVER_X], [660, {}] ] },
    // opponent-only heavy variant: slower, bigger wind-up and lunge
    slam: { dur: 760, pri: 4, impact: 400, rearFront: true, keys: [
      [0, {}],
      [190, { x: -18, lean: -0.22, crouch: 22, tw: -0.7, rUa: -160, rFa: -70, lUa: 20, lFa: -60, rFoot: -38, lFoot: 28 }],
      [320, { x: -20, lean: -0.25, crouch: 24, tw: -0.8, rUa: -165, rFa: -75, lUa: 20, lFa: -60, rFoot: -38, lFoot: 28 }],
      [400, { x: 52, lean: 0.56, tw: 1, crouch: 16, rUa: -4, rFa: 8, lUa: 70, lFa: -100, lFoot: 62, rFoot: -6, headY: 7 }, 'out'],
      [500, { x: 52, lean: 0.56, tw: 1, crouch: 16, rUa: -4, rFa: 8, lUa: 70, lFa: -100, lFoot: 62, rFoot: -6, headY: 7 }],
      [760, {}] ] },
    hit: { dur: 400, pri: 5, keys: [
      [0, {}], [55, { x: -15, lean: -0.30, headX: -9, headY: -2, lUa: 42, lFa: -46, rUa: 62, rFa: -82, crouch: 4 }, 'out'],
      [150, { x: -13, lean: -0.26, headX: -7, lUa: 44, lFa: -50, rUa: 64, rFa: -84 }], [400, {}] ] },
    hitStrong: { dur: 600, pri: 6, keys: [
      [0, {}],
      [70, { x: -38, lean: -0.58, headX: -15, headY: -3, crouch: 14, lFoot: 26, rFoot: -42, lLift: 5, lUa: 14, lFa: -22, rUa: 24, rFa: -12 }, 'out'],
      [230, { x: -30, lean: -0.42, headX: -10, crouch: 12, lFoot: 28, rFoot: -40, lUa: 30, lFa: -40, rUa: 40, rFa: -50 }], [600, {}] ] },
    // the final boss shrugs most punches off: small recoil, then a glare
    hitBoss: { dur: 300, pri: 5, keys: [
      [0, {}], [60, { x: -7, lean: -0.08, headX: -5, lUa: 50, lFa: -58, crouch: 8 }, 'out'], [300, {}] ] },
    hitStrongBoss: { dur: 520, pri: 6, keys: [
      [0, {}], [80, { x: -20, lean: -0.30, headX: -8, crouch: 16, lFoot: 30, rFoot: -34, lUa: 30, lFa: -40 }, 'out'],
      [220, { x: -12, lean: -0.10, crouch: 12 }], [520, {}] ] },
    hitBody: { dur: 400, pri: 5, keys: [
      [0, {}], [60, { x: -12, lean: 0.42, crouch: 15, headX: 4, headY: 5, lUa: 82, lFa: -26, rUa: 86, rFa: -44 }, 'out'],
      [170, { x: -10, lean: 0.38, crouch: 14, lUa: 82, lFa: -30, rUa: 86, rFa: -50 }], [400, {}] ] },
    stagger: { dur: 900, pri: 6, keys: [
      [0, {}], [90, { x: -30, lean: -0.30, headX: -9, crouch: 12, lUa: 30, lFa: -30, rUa: 40, rFa: -40, lFoot: 28, rFoot: -42, lLift: 4 }, 'out'],
      [300, { x: -8, lean: 0.16, crouch: 10, lUa: 40, lFa: -40, rUa: 55, rFa: -60 }],
      [520, { x: -22, lean: -0.12, crouch: 10, lUa: 36, lFa: -36, rUa: 56, rFa: -60, rLift: 3 }],
      [720, { x: -4, lean: 0.08 }], [900, {}] ] },
    block: { dur: 360, pri: 3, keys: [
      [0, {}], [60, { x: -6, crouch: 13, lean: 0.20, lUa: 70, lFa: -80, rUa: 82, rFa: -96, headY: 4 }, 'out'],
      [250, { x: -5, crouch: 12, lean: 0.18, lUa: 70, lFa: -80, rUa: 82, rFa: -96, headY: 4 }], [360, {}] ] },
    shuffle: { dur: 300, pri: 1, keys: [
      [0, {}], [90, { x: 8, lFoot: 46, lLift: 7 }], [180, { x: 10, lFoot: 46, rFoot: -18, rLift: 5 }], [300, {}] ] },
    ko: { dur: 1500, pri: 9, hold: true, keys: [
      [0, {}],
      [100, { x: -22, lean: -0.50, headX: -13, headY: -3, lUa: 10, lFa: -10, rUa: 20, rFa: -4, lFoot: 28, rFoot: -42 }, 'out'],
      [300, { x: -42, lean: -0.30, crouch: 32, lUa: 40, lFa: 20, rUa: 50, rFa: 30, lFoot: 22, rFoot: -46, lLift: 6 }],
      [560, { x: -62, lean: -0.65, crouch: 22, rot: -38, lUa: 20, lFa: 10, rUa: 30, rFa: 20, lFoot: 18, rFoot: -46 }, 'in'],
      [900, { x: -70, y: 0, lean: -0.05, crouch: 4, rot: -86, lUa: 35, lFa: 55, rUa: 45, rFa: 70, lFoot: 20, rFoot: -34 }, 'out'],
      [1050, { x: -66, lean: -0.05, crouch: 4, rot: -83, lUa: 32, lFa: 50, rUa: 42, rFa: 66, lFoot: 20, rFoot: -34 }],
      [1500, { x: -66, lean: -0.05, crouch: 4, rot: -84, lUa: 34, lFa: 52, rUa: 44, rFa: 68, lFoot: 20, rFoot: -34 }] ] },
    // boss: knees buckle, kneels swaying, then topples
    koBoss: { dur: 3300, pri: 9, hold: true, keys: [
      [0, {}],
      [120, { x: -20, lean: -0.46, headX: -14, lUa: 10, lFa: -10, rUa: 20, rFa: -4, lFoot: 28, rFoot: -42 }, 'out'],
      [700, { x: -26, lean: 0.10, crouch: 38, lUa: 70, lFa: 60, rUa: 76, rFa: 66, lFoot: 22, rFoot: -42, lLift: 6 }],
      [1300, { x: -20, lean: 0.34, crouch: 52, headX: 3, headY: 8, lUa: 92, lFa: 98, rUa: 96, rFa: 100, lFoot: 18, rFoot: -38, lLift: 12 }],
      [1750, { x: -24, lean: 0.26, crouch: 50, headY: 6, lUa: 90, lFa: 96, rUa: 94, rFa: 98, lFoot: 18, rFoot: -38, lLift: 12 }],
      [2150, { x: -50, lean: -0.55, crouch: 34, rot: -34, lUa: 40, lFa: 40, rUa: 50, rFa: 50, lFoot: 18, rFoot: -42 }, 'in'],
      [2650, { x: -76, lean: -0.05, crouch: 4, rot: -87, lUa: 38, lFa: 58, rUa: 48, rFa: 72, lFoot: 20, rFoot: -34 }, 'out'],
      [2800, { x: -72, lean: -0.05, crouch: 4, rot: -83, lUa: 34, lFa: 52, rUa: 44, rFa: 68, lFoot: 20, rFoot: -34 }],
      [3300, { x: -72, lean: -0.05, crouch: 4, rot: -84, lUa: 35, lFa: 54, rUa: 45, rFa: 70, lFoot: 20, rFoot: -34 }] ] },
    victory: { dur: 900, pri: 8, hold: true, keys: [
      [0, {}], [200, { y: -20, crouch: 0, lean: -0.08, lUa: -96, lFa: -102, rUa: -82, rFa: -86, lLift: 8, rLift: 8 }, 'out'],
      [420, { y: 0, crouch: 12, lean: -0.06, lUa: -96, lFa: -102, rUa: -82, rFa: -86 }],
      [900, { y: 0, crouch: 8, lean: -0.08, lUa: -96, lFa: -102, rUa: -82, rFa: -86 }] ],
      after: function (p, ts) {
        p.y -= Math.abs(Math.sin(ts * 0.0065)) * 9;
        p.lUa += Math.sin(ts * 0.009) * 10; p.rUa -= Math.sin(ts * 0.009) * 10;
      } },
    // the winning opponent: arms flung wide, head back
    roar: { dur: 1000, pri: 8, hold: true, keys: [
      [0, {}], [350, { lean: -0.16, crouch: 2, headY: -3, headX: -3, lUa: -28, lFa: -50, rUa: -150, rFa: -128 }, 'out'],
      [1000, { lean: -0.14, crouch: 4, headY: -3, headX: -3, lUa: -28, lFa: -50, rUa: -150, rFa: -128 }] ],
      after: function (p, ts) { p.lean += Math.sin(ts * 0.004) * 0.03; p.lUa += Math.sin(ts * 0.006) * 5; } },
    // boss ring entrance: rises from a crouch, then beats his chest
    entrance: { dur: 2300, pri: 7, keys: [
      [0, { crouch: 34, lean: 0.42, lUa: 96, lFa: 98, rUa: 96, rFa: 98, headY: 6 }],
      [1100, { crouch: 34, lean: 0.42, lUa: 96, lFa: 98, rUa: 96, rFa: 98, headY: 6 }],
      [1650, { crouch: 0, lean: -0.16, lUa: -30, lFa: -52, rUa: -150, rFa: -128, headX: -3, headY: -3 }, 'out'],
      [2300, {}] ] }
  };

  // normalise: every keyframe becomes a complete pose
  Object.keys(CLIPS).forEach(function (name) {
    var c = CLIPS[name];
    c.keys = c.keys.map(function (k) { return { t: k[0], pose: merge(k[1]), ease: k[2] || 'io' }; });
  });

  function evalClip(clip, t) {
    var ks = clip.keys;
    if (t <= ks[0].t) return copy(ks[0].pose);
    for (var i = 1; i < ks.length; i++) {
      if (t <= ks[i].t) {
        var a = ks[i - 1], b = ks[i], u = (t - a.t) / Math.max(1, b.t - a.t);
        return lerpPose(a.pose, b.pose, EASE[b.ease](u));
      }
    }
    return copy(ks[ks.length - 1].pose);
  }

  // ---------------------------------------------------------------- LOOKS
  var LOOKS = {
    player:   { skin: '#e0a27c', shade: '#b97a58', trunk: '#c8283a', trim: '#f2f2f2', glove: '#d92f43', gloveDk: '#8f1c2b', cuff: '#f2f2f2', shoe: '#17171b', hair: '#2a1a12', band: '#c8283a', scale: 1.0 },
    rookie:   { skin: '#f0c9a8', shade: '#c9a07e', trunk: '#2f9e8f', trim: '#e7f6f3', glove: '#35b8a7', gloveDk: '#1f7a6e', cuff: '#e7f6f3', shoe: '#17171b', hair: '#d9b25a', scale: 0.98 },
    amateur:  { skin: '#c98f6b', shade: '#a06c4d', trunk: '#3b76c6', trim: '#dcebff', glove: '#4b8fe0', gloveDk: '#2b5a96', cuff: '#dcebff', shoe: '#17171b', hair: '#17110e', scale: 1.0 },
    pro:      { skin: '#8d5a3b', shade: '#6b4129', trunk: '#2a4aa0', trim: '#e6c35a', glove: '#3566c9', gloveDk: '#1f3f88', cuff: '#e6c35a', shoe: '#101014', hair: null, scale: 1.03 },
    champion: { skin: '#dba983', shade: '#b4825f', trunk: '#1b3a8a', trim: '#e6b93a', glove: '#2352c0', gloveDk: '#173682', cuff: '#e6b93a', shoe: '#101014', hair: '#3a2a1c', beard: true, belt: true, scale: 1.05 },
    master:   { skin: '#cdd5dc', shade: '#9aa6b0', trunk: '#5546bd', trim: '#d9dde6', glove: '#6c59e0', gloveDk: '#3f3299', cuff: '#d9dde6', shoe: '#101014', hair: '#e6e9ef', mohawk: true, belt: true, scale: 1.08 },
    finalboss:{ skin: '#3b3b48', shade: '#26262f', trunk: '#0c0c10', trim: '#ff7a1f', glove: '#1a1a22', gloveDk: '#08080b', cuff: '#ff7a1f', shoe: '#050507', hair: null, hood: true, belt: true, scale: 1.16 }
  };

  // ---------------------------------------------------------------- FIGHTER
  function Fighter(lookName, facing) {
    this.look = LOOKS[lookName] || LOOKS.player;
    this.lookName = lookName;
    this.facing = facing;           // +1 faces right, -1 faces left
    this.x = 0; this.groundY = 0;
    this.scale = this.look.scale;
    this.t = Math.random() * 10;
    this.mood = { tired: false, hurt: false };
    this.walk = null;               // {from, to, t, dur}
    this.reset();
  }

  Fighter.prototype.reset = function () {
    this.clip = null; this.clipName = null; this.clipT = 0; this.fired = false;
    this.pending = null; this.locked = false; this.cb = null;
    this.pose = copy(BASE); this.blendFrom = copy(BASE); this.blendT = 1; this.blendDur = 1;
    this.rearFront = false; this.walk = null;
    this.mood.tired = false; this.mood.hurt = false;
    this.sk = null;
  };

  Fighter.prototype.remaining = function () { return this.clip ? this.clip.dur - this.clipT : 0; };
  Fighter.prototype.isLocked = function () { return this.locked; };

  /** Start a clip. Higher-priority clips are never cut by lower ones (the lower one is queued if short). */
  Fighter.prototype.play = function (name, cb) {
    var c = CLIPS[name]; if (!c || this.locked) return false;
    if (this.clip && !this.clip.hold && this.clip.pri > c.pri) {
      if (this.remaining() > 140 || this.clip.pri - c.pri > 1) return false;   // drop: stale by the time it would play
      this.pending = { name: name, cb: cb }; return true;
    }
    this._start(name, cb); return true;
  };

  Fighter.prototype._start = function (name, cb) {
    var c = CLIPS[name];
    this.blendFrom = copy(this.pose); this.blendT = 0; this.blendDur = c.pri >= 5 ? 28 : 60;
    this.clip = c; this.clipName = name; this.clipT = 0; this.fired = false; this.cb = cb || null; this.pending = null;
    this.rearFront = !!c.rearFront;
    if (c.hold) this.locked = true;
  };

  Fighter.prototype.walkTo = function (fromX, toX, dur) { this.walk = { from: fromX, to: toX, t: 0, dur: dur }; this.x = fromX; };

  Fighter.prototype.idlePose = function () {
    var t = this.t, p = copy(BASE), tired = this.mood.tired, hurt = this.mood.hurt;
    var rate = tired ? 4.4 : (hurt ? 3.4 : 2.3), amp = tired ? 1.9 : 1;
    var br = Math.sin(t * rate);
    p.crouch += br * 1.3 * amp + (tired ? 6 : 0) + (hurt ? 3 : 0);
    p.lean += br * 0.012 * amp + (tired ? 0.10 : 0) + (hurt ? 0.05 : 0);
    p.x += Math.sin(t * 1.25) * 4.5;                                   // weight shift
    p.y -= Math.abs(Math.sin(t * 3.1)) * (tired ? 0.8 : 2);           // bounce
    p.lLift = Math.max(0, Math.sin(t * 3.1 + 1.2)) * (tired ? 1 : 3);   // footwork
    p.rLift = Math.max(0, Math.sin(t * 3.1 + 1.2 + Math.PI)) * (tired ? 1 : 2.5);
    p.lFoot += Math.sin(t * 1.25) * 3;
    p.lUa += Math.sin(t * 2.0 + 0.5) * 3 + (tired || hurt ? 12 : 0);
    p.lFa += Math.sin(t * 2.0) * 3;
    p.rUa += Math.sin(t * 2.1) * 2 + (tired ? 8 : 0);
    p.headY += br * 0.8;
    if (this.walk && this.walk.t < this.walk.dur) {                     // ring walk-in
      var s = Math.sin(this.walk.t * 0.018);
      p.lLift = Math.max(0, s) * 9; p.rLift = Math.max(0, -s) * 9; p.lean = 0.02; p.lUa = 30 + s * 20; p.rUa = 30 - s * 20; p.lFa = 40; p.rFa = 40;
    }
    return p;
  };

  Fighter.prototype.update = function (dt) {
    this.t += dt / 1000;
    if (this.walk) {
      this.walk.t += dt;
      var u = Math.min(1, this.walk.t / this.walk.dur);
      this.x = this.walk.from + (this.walk.to - this.walk.from) * EASE.io(u);
      if (u >= 1) this.walk = null;
    }
    var target;
    if (this.clip) {
      this.clipT += dt;
      if (!this.fired && this.clip.impact != null && this.clipT >= this.clip.impact) {
        this.fired = true;
        var cb = this.cb; this.cb = null;
        if (cb) cb();
      }
      if (!this.clip) return;                       // cb may have reset us
      if (this.clipT >= this.clip.dur && !this.clip.hold) {
        this.clip = null; this.clipName = null; this.rearFront = false;
        this.blendFrom = copy(this.pose); this.blendT = 0; this.blendDur = 190;
        if (this.pending) { var pd = this.pending; this.pending = null; this._start(pd.name, pd.cb); }
      }
    }
    if (this.clip) {
      var ct = Math.min(this.clipT, this.clip.dur);
      target = evalClip(this.clip, ct);
      if (this.clip.after && this.clipT > this.clip.dur) this.clip.after(target, this.clipT - this.clip.dur);
    } else target = this.idlePose();

    this.blendT += dt;
    var b = Math.min(1, this.blendT / this.blendDur);
    this.pose = b >= 1 ? target : lerpPose(this.blendFrom, target, EASE.io(b));
    this.sk = this.skeleton(this.pose);
  };

  // ----- two-bone IK (knee points toward +x)
  function ik(h, f, a, b) {
    var dx = f.x - h.x, dy = f.y - h.y, d = Math.sqrt(dx * dx + dy * dy);
    d = Math.min(d, a + b - 0.5); d = Math.max(d, Math.abs(a - b) + 0.5);
    var A = Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))));
    var phi = Math.atan2(dy, dx), k = phi - A;
    return { x: h.x + Math.cos(k) * a, y: h.y + Math.sin(k) * a };
  }

  Fighter.prototype.skeleton = function (p) {
    var hipY = -(97 - p.crouch) + p.y;
    var hip = { x: p.x, y: hipY };
    var th = p.lean, S = { x: hip.x + Math.sin(th) * L.torso, y: hip.y - Math.cos(th) * L.torso };
    var head = { x: S.x + Math.sin(th) * 24 + p.headX, y: S.y - Math.cos(th) * 24 + p.headY };
    var lSh = { x: S.x + 5 - 6 * p.tw, y: S.y + 4 }, rSh = { x: S.x - 5 + 9 * p.tw, y: S.y + 4 };
    function arm(sh, ua, fa) {
      var e = { x: sh.x + Math.cos(ua * D2R) * L.upper, y: sh.y + Math.sin(ua * D2R) * L.upper };
      var w = { x: e.x + Math.cos(fa * D2R) * L.fore, y: e.y + Math.sin(fa * D2R) * L.fore };
      var g = { x: w.x + Math.cos(fa * D2R) * 8, y: w.y + Math.sin(fa * D2R) * 8 };
      return { s: sh, e: e, w: w, g: g };
    }
    var lHip = { x: hip.x + 4, y: hip.y }, rHip = { x: hip.x - 4, y: hip.y };
    var lFt = { x: p.lFoot, y: -p.lLift + p.y * 0 }, rFt = { x: p.rFoot, y: -p.rLift };
    return {
      hip: hip, S: S, head: head,
      lArm: arm(lSh, p.lUa, p.lFa), rArm: arm(rSh, p.rUa, p.rFa),
      lHip: lHip, rHip: rHip, lKnee: ik(lHip, lFt, L.thigh, L.shin), rKnee: ik(rHip, rFt, L.thigh, L.shin),
      lFt: lFt, rFt: rFt, th: th
    };
  };

  /** Screen-space anchor on the body (for particles). kind: head | body | glove-l | glove-r */
  Fighter.prototype.anchor = function (kind) {
    var sk = this.sk; if (!sk) return { x: this.x, y: this.groundY - 120 };
    var q = kind === 'head' ? sk.head : kind === 'glove-l' ? sk.lArm.g : kind === 'glove-r' ? sk.rArm.g :
      { x: (sk.hip.x + sk.S.x) / 2, y: (sk.hip.y + sk.S.y) / 2 };
    return { x: this.x + this.facing * this.scale * q.x, y: this.groundY + this.scale * q.y };
  };

  // ----------------------------------------------------------------- DRAWING
  function limb(ctx, a, b, w, col, outline) {
    ctx.lineCap = 'round';
    if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = w + 3; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  function hilite(ctx, a, b, w) {
    ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = Math.max(2, w * 0.28); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a.x - w * 0.2, a.y - w * 0.22); ctx.lineTo(b.x - w * 0.2, b.y - w * 0.22); ctx.stroke();
  }

  Fighter.prototype.drawLeg = function (ctx, hip, knee, foot, lead) {
    var lk = this.look, ol = lk.hood ? 'rgba(255,140,60,0.45)' : 'rgba(0,0,0,0.5)';
    var skin = lead ? lk.skin : lk.shade;
    limb(ctx, hip, knee, 23, skin, ol); limb(ctx, knee, foot, 18, skin, ol); hilite(ctx, hip, knee, 23);
    // shoe
    ctx.fillStyle = lk.shoe; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(foot.x + 7, foot.y - 4, 17, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = lk.trim; ctx.fillRect(foot.x - 6, foot.y - 2, 24, 2.5);
  };

  Fighter.prototype.drawArm = function (ctx, arm, lead) {
    var lk = this.look, ol = lk.hood ? 'rgba(255,140,60,0.45)' : 'rgba(0,0,0,0.5)', skin = lead ? lk.skin : lk.shade;
    // deltoid
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(arm.s.x, arm.s.y, lk.hood ? 13 : 11, 0, Math.PI * 2); ctx.fill();
    limb(ctx, arm.s, arm.e, 15, skin, ol); limb(ctx, arm.e, arm.w, 13.5, skin, ol); hilite(ctx, arm.s, arm.e, 15);
    // glove: body + thumb + cuff
    var ang = Math.atan2(arm.g.y - arm.w.y, arm.g.x - arm.w.x);
    ctx.save(); ctx.translate(arm.g.x, arm.g.y); ctx.rotate(ang);
    ctx.fillStyle = lead ? lk.glove : lk.gloveDk; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(2, 0, 15, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.beginPath(); ctx.ellipse(4, -5, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(2, 3, 8, 0.2, 2.2); ctx.stroke();   // thumb crease
    ctx.fillStyle = lk.cuff; ctx.fillRect(-15, -9, 7, 18);
    ctx.restore();
  };

  Fighter.prototype.drawTorso = function (ctx, sk) {
    var lk = this.look, ol = lk.hood ? 'rgba(255,140,60,0.45)' : 'rgba(0,0,0,0.5)', hip = sk.hip, S = sk.S;
    var dx = S.x - hip.x, dy = S.y - hip.y;
    // chest capsule
    limb(ctx, { x: hip.x + dx * 0.2, y: hip.y + dy * 0.2 }, { x: S.x - dx * 0.06, y: S.y - dy * 0.06 }, lk.hood ? 42 : 37, lk.skin, ol);
    hilite(ctx, hip, S, 37);
    // abs + pec shading in torso frame
    ctx.save(); ctx.translate(hip.x, hip.y); ctx.rotate(sk.th);
    ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(3, -22); ctx.lineTo(3, -46); ctx.stroke();
    for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-3, -24 - i * 8); ctx.lineTo(9, -24 - i * 8); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(8, -54, 10, 0.3, 2.6); ctx.stroke();
    if (lk.hood) { ctx.strokeStyle = lk.trim; ctx.globalAlpha = 0.55; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-8, -58); ctx.lineTo(4, -40); ctx.lineTo(-4, -22); ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.restore();
    // trunks + waistband (+belt)
    var tp = { x: hip.x + dx * 0.34, y: hip.y + dy * 0.34 }, tb = { x: hip.x - dx * 0.12, y: hip.y - dy * 0.12 + 14 };
    limb(ctx, { x: hip.x, y: hip.y + 6 }, tp, 42, lk.trunk, ol);
    ctx.save(); ctx.translate(tp.x, tp.y); ctx.rotate(sk.th);
    ctx.fillStyle = lk.belt ? lk.trim : lk.trim; ctx.fillRect(-21, -3, 42, lk.belt ? 8 : 5);
    if (lk.belt) { ctx.fillStyle = '#fff4c8'; ctx.fillRect(-5, -3, 10, 8); }
    ctx.restore();
    ctx.strokeStyle = lk.trim; ctx.lineWidth = 3; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(tb.x + 16, tb.y - 8); ctx.lineTo(tb.x + 14, tb.y + 14); ctx.stroke();
  };

  Fighter.prototype.drawHead = function (ctx, sk, p) {
    var lk = this.look, h = sk.head, r = L.head;
    ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(sk.th * 0.5 + p.headX * 0.01);
    // neck
    ctx.fillStyle = lk.shade; ctx.fillRect(-6, 8, 12, 14);
    // ear (behind), head
    ctx.fillStyle = lk.shade; ctx.beginPath(); ctx.arc(-6, 2, 4.5, 0, Math.PI * 2); ctx.fill();
    var g = ctx.createRadialGradient(-4, -6, 2, 0, 0, r + 2);
    g.addColorStop(0, lk.skin); g.addColorStop(1, lk.shade);
    ctx.fillStyle = lk.hood ? '#17171d' : g; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, lk.hood ? r + 3 : r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // hair
    if (lk.hair && !lk.mohawk) { ctx.fillStyle = lk.hair; ctx.beginPath(); ctx.arc(0, -1, r + 0.5, Math.PI * 0.95, Math.PI * 1.95); ctx.lineTo(-2, -6); ctx.closePath(); ctx.fill(); }
    if (lk.mohawk) { ctx.fillStyle = lk.hair; ctx.beginPath(); ctx.moveTo(-10, -12); ctx.quadraticCurveTo(0, -30, 12, -10); ctx.lineTo(4, -6); ctx.lineTo(-6, -6); ctx.closePath(); ctx.fill(); }
    if (lk.beard) { ctx.fillStyle = lk.hair; ctx.beginPath(); ctx.arc(2, 3, r - 1, 0.15, Math.PI * 0.75); ctx.lineTo(6, 3); ctx.closePath(); ctx.fill(); }
    if (lk.band) { ctx.fillStyle = lk.band; ctx.fillRect(-r, -9, r * 2, 5); }
    if (lk.hood) {
      // cowl: dark hood, crown spikes, glowing eye slits
      ctx.fillStyle = '#0c0c11';
      ctx.beginPath(); ctx.arc(0, -2, r + 5, Math.PI * 0.9, Math.PI * 2.05); ctx.lineTo(8, 4); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = lk.trim;
      [[-9, -18, -12, -30], [0, -20, 0, -34], [9, -18, 12, -30]].forEach(function (s) { ctx.beginPath(); ctx.moveTo(s[0] - 3, s[1]); ctx.lineTo(s[2], s[3]); ctx.lineTo(s[0] + 3, s[1]); ctx.fill(); });
      ctx.fillStyle = '#ff8a2a'; ctx.shadowColor = '#ff7a1f'; ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.moveTo(3, -4); ctx.lineTo(13, -6); ctx.lineTo(11, -1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,122,31,.22)'; ctx.beginPath(); ctx.arc(9, -4, 10, 0, Math.PI * 2); ctx.fill();
    } else {
      // face: brow, eye, nose, mouthguard
      var hit = this.clipName && this.clipName.indexOf('hit') === 0;
      ctx.strokeStyle = '#1b1210'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(3, hit ? -7 : -6); ctx.lineTo(11, hit ? -5 : -8); ctx.stroke();
      ctx.fillStyle = '#16100d';
      if (hit || (this.clipName === 'ko' || this.clipName === 'koBoss')) { ctx.beginPath(); ctx.moveTo(5, -3); ctx.lineTo(11, -3); ctx.stroke(); }
      else { ctx.beginPath(); ctx.ellipse(8, -3, 2.1, 2.6, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = lk.shade; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(15, -1); ctx.lineTo(18, 3); ctx.lineTo(15, 4); ctx.stroke();
      ctx.fillStyle = '#f4f4f4'; ctx.strokeStyle = '#2a1c18'; ctx.lineWidth = 1.2;
      var open = hit ? 3.4 : 2.2;
      ctx.beginPath(); ctx.rect(6, 8 - open / 2, 9, open + 1.5); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  };

  Fighter.prototype.draw = function (ctx) {
    var sk = this.sk, p = this.pose; if (!sk) return;
    var s = this.scale, lk = this.look;
    // ground shadow (stays on the floor even when the body jumps / falls)
    var lift = Math.max(0, -p.y);
    ctx.save();
    ctx.translate(this.x, this.groundY);
    ctx.fillStyle = 'rgba(0,0,0,' + (0.38 - Math.min(0.2, lift * 0.01)) + ')';
    var sw = Math.abs(p.rot) > 40 ? 130 : 78;
    ctx.beginPath(); ctx.ellipse(this.facing * s * (Math.abs(p.rot) > 40 ? p.x * 0.5 : p.x * 0.25), 3, sw * s * (1 - lift * 0.01), 12 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.scale(this.facing * s, s);
    var pvx = p.x + p.rFoot;
    ctx.translate(pvx, 0); ctx.rotate(p.rot * D2R); ctx.translate(-pvx, Math.abs(p.rot) > 20 ? -12 * (Math.abs(p.rot) / 90) : 0);
    ctx.translate(0, 0);

    this.drawLeg(ctx, sk.rHip, sk.rKnee, sk.rFt, false);
    if (!this.rearFront) this.drawArm(ctx, sk.rArm, false);
    // trunks sit under the torso; legs emerge from them
    this.drawLeg(ctx, sk.lHip, sk.lKnee, sk.lFt, true);
    this.drawTorso(ctx, sk);
    this.drawHead(ctx, sk, p);
    if (this.rearFront) this.drawArm(ctx, sk.rArm, false);
    this.drawArm(ctx, sk.lArm, true);
    ctx.restore();
  };

  return { Fighter: Fighter, CLIPS: CLIPS, LOOKS: LOOKS, BASE: BASE, evalClip: evalClip, D2R: D2R };
});
