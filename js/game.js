/* TypeFight – game controller: screens, input, HUD, and wiring of the pure
 * logic (typing.js, combat.js) to the renderer (arena.js) and sound (audio.js).
 *
 * Lifecycle safety:
 *  - Every fight is a SESSION. All delayed work goes through session.after(),
 *    which is cancelled by disposeSession() (back / rematch / new fight) and is
 *    ignored if the session is no longer current.
 *  - Global listeners are registered exactly once; they are gated by session phase.
 *  - The only animation loop is the arena's rAF, stopped when a fight ends/leaves.
 */
(function () {
  'use strict';
  var TF = window.TF, Data = TF.Data, Combat = TF.Combat, Audio = TF.Audio;
  var $ = function (id) { return document.getElementById(id); };
  var now = function () { return performance.now(); };

  var screens = { select: $('screen-select'), fight: $('screen-fight'), result: $('screen-result') };
  var el = {
    roster: $('roster'), stage: $('stage'), typeBox: $('type-box'), typeNext: $('type-next'), input: $('hidden-input'), hint: $('hint'),
    pHp: $('player-hp-bar'), pGhost: $('player-hp-ghost'), pVal: $('player-hp-val'), oHp: $('opp-hp-bar'), oGhost: $('opp-hp-ghost'), oVal: $('opp-hp-val'),
    sta: $('stamina-bar'), staLbl: $('stamina-label'), oppName: $('hud-opp-name'), oppRank: $('hud-opp-rank'),
    comboMeter: $('combo-meter'), comboN: $('combo-n'), callout: $('callout'), banner: $('banner'), crit: $('crit-vignette'),
    intro: $('intro-card'), icRank: $('ic-rank'), icName: $('ic-name'), icSub: $('ic-sub'), pause: $('pause-card'), btnPause: $('btn-pause'),
    wpm: $('wpm-num'), avg: $('avg-wpm'), target: $('target-num'), acc: $('acc-num'), combo: $('combo-num'), needle: $('pace-needle'),
    statWpm: $('stat-wpm'), statAcc: $('stat-acc'), statCombo: $('stat-combo'), live: $('sr-live'),
    rTitle: $('result-title'), rSub: $('result-sub'), rWpm: $('res-wpm'), rAcc: $('res-acc'), rCombo: $('res-combo'), rDetail: $('result-detail'), mute: $('btn-mute')
  };

  var practiceMode = { mixedCase: false, numbers: false, punctuation: false };
  var generate = TF.Sentences.createGenerator();
  var arena = new TF.Arena.Arena($('arena-canvas'));
  var session = null, lastOpp = null;

  // ------------------------------------------------------------ setup UI
  Data.OPPONENTS.forEach(function (opp) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'opp-card' + (opp.boss ? ' boss' : '') + (opp.look === 'finalboss' ? ' final' : '');
    b.setAttribute('aria-label', opp.name + ', target ' + opp.target + ' words per minute');
    b.innerHTML = '<div class="rank">' + opp.rank + '</div><div class="name">' + opp.name + '</div><div class="target">' + opp.target +
      ' WPM</div><div class="meta">HP ' + opp.hp + '</div><div class="bar"><span style="width:' + Math.min(100, opp.target / 120 * 100) + '%"></span></div>';
    b.addEventListener('click', function () { startFight(opp); });
    el.roster.appendChild(b);
  });
  document.querySelectorAll('.chip[data-mode]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var m = chip.getAttribute('data-mode');
      practiceMode[m] = !practiceMode[m];
      chip.classList.toggle('active', practiceMode[m]); chip.setAttribute('aria-pressed', String(practiceMode[m]));
      Audio.play('ui');
    });
  });
  function syncMute() {
    var m = Audio.isMuted();
    el.mute.setAttribute('aria-pressed', String(m)); el.mute.setAttribute('aria-label', m ? 'Sound off' : 'Sound on');
    el.mute.querySelector('.ico').textContent = m ? '🔇' : '🔊';
  }
  el.mute.addEventListener('click', function () { Audio.unlock(); Audio.setMuted(!Audio.isMuted()); syncMute(); Audio.play('ui'); });
  syncMute();

  $('btn-rematch').addEventListener('click', function () { if (lastOpp) startFight(lastOpp); });
  $('btn-roster').addEventListener('click', function () { leave(); });
  $('btn-back-fight').addEventListener('click', function () { leave(); });
  el.btnPause.addEventListener('click', function () { pause(); });
  $('btn-resume').addEventListener('click', function () { resume(); });
  el.typeBox.addEventListener('click', focusInput);
  el.stage.addEventListener('click', function () { if (session && session.phase === 'ending') showResult(); else focusInput(); });
  el.input.addEventListener('focus', function () { el.typeBox.classList.add('focused'); });
  el.input.addEventListener('blur', function () {
    el.typeBox.classList.remove('focused');
    if (session && session.phase === 'fight') el.hint.textContent = 'click the text to keep typing';
  });

  function focusInput() { if (session && session.phase !== 'paused') { try { el.input.focus({ preventScroll: true }); } catch (e) { el.input.focus(); } } }
  function showScreen(name) {
    Object.keys(screens).forEach(function (k) { screens[k].classList.toggle('active', k === name); });
    document.body.classList.toggle('in-fight', name === 'fight');
    document.body.classList.toggle('in-result', name === 'result');
    if (name !== 'result' && typeof stopCelebration === 'function') stopCelebration();
  }

  // ------------------------------------------------------------ session
  function newSession(opp) {
    var s = {
      opp: opp, boss: opp.look === 'finalboss', fight: Combat.createFight(opp), stats: new TF.Typing.TypingStats(),
      text: '', next: '', pos: 0, spans: [], wordChars: 0, wrong: false,
      phase: 'intro', dead: false, timers: [], introTimers: [], lastActivity: 0, started: false,
      shown: { p: Data.PLAYER_HP, o: opp.hp }, koDone: false, peakWpm: 0, lastHud: 0, calloutPri: 0, calloutAt: 0, introSkipped: false,
      startedAt: now(), samples: [], mistakes: [], lastSample: 0
    };
    s.after = function (ms, fn, intro) {
      var id = setTimeout(function () { if (s.dead || session !== s) return; fn(); }, ms);
      (intro ? s.introTimers : s.timers).push(id); return id;
    };
    return s;
  }

  function disposeSession() {
    if (!session) return;
    var s = session; s.dead = true;
    s.timers.concat(s.introTimers).forEach(clearTimeout); s.timers.length = 0; s.introTimers.length = 0;
    arena.onFrame = null; arena.stop();
    Audio.stopAmbience();
    session = null;
  }

  function leave() {
    disposeSession(); el.input.blur(); el.pause.hidden = true;
    showScreen('select'); Audio.play('ui');
  }

  // ------------------------------------------------------------ fight start
  function startFight(opp) {
    disposeSession();
    Audio.unlock(); Audio.play('ui');
    lastOpp = opp;
    var s = session = newSession(opp);
    showScreen('fight');
    el.pause.hidden = true; el.input.value = '';
    arena.setOpponent(opp.look, s.boss);
    arena.resize();
    arena.onFrame = onFrame;
    arena.start();

    el.oppName.textContent = opp.name; el.oppRank.textContent = opp.rank; el.target.textContent = opp.target;
    s.text = generate(practiceMode); s.next = generate(practiceMode);
    renderText(); resetHud();
    el.hint.textContent = ''; el.btnPause.disabled = true;
    runIntro(s);
  }

  function runIntro(s) {
    var opp = s.opp, reduced = arena.reduced, ids = [];
    var T = function (ms, fn) { s.after(ms, fn, true); };
    el.intro.className = 'intro-card'; void el.intro.offsetWidth;
    el.icRank.textContent = opp.rank; el.icName.textContent = opp.name; el.icSub.textContent = opp.target + ' WPM · ' + opp.hp + ' HP';
    var total;
    if (s.boss) {
      el.icSub.textContent = 'NO MERCY · ' + opp.target + ' WPM';
      total = reduced ? 900 : 3800;
      if (!reduced) {
        arena.setDim(0.96); arena.setSpot(true); arena.setLights(0.15); arena.setZoom(1.1);
        arena.player.walkTo(-70, arena.pos('player'), 1500);
        T(400, function () { arena.opp.play('entrance'); Audio.play('boo'); });
        T(900, function () { el.intro.className = 'intro-card final show'; Audio.play('winded'); });
        T(3000, function () { arena.setDim(0); arena.setSpot(false); arena.setLights(1); arena.setZoom(1); arena.flash(0.8); arena.shake(12, 500); Audio.play('bell', { rings: 2 }); Audio.swell(0.1); });
      } else el.intro.className = 'intro-card final show';
    } else if (opp.look === 'master') {
      total = reduced ? 800 : 2600;
      if (!reduced) {
        arena.setDim(0.7); arena.setSpot(true); arena.setLights(0.5);
        arena.player.walkTo(-70, arena.pos('player'), 1200); arena.opp.walkTo(arena.pos('opp') + 90, arena.pos('opp'), 1200);
        T(1500, function () { arena.setDim(0); arena.setSpot(false); arena.setLights(1); arena.flash(0.5); });
      }
      el.intro.className = 'intro-card show';
    } else {
      total = reduced ? 700 : 1700;
      if (!reduced) { arena.player.walkTo(-70, arena.pos('player'), 900); arena.opp.walkTo(1030, arena.pos('opp'), 900); }
      el.intro.className = 'intro-card show';
    }
    Audio.startAmbience(s.boss);
    s.introTotal = total;
    T(total, function () { ready(s); });
  }

  function ready(s) {
    if (s.phase !== 'intro') return;
    s.introTimers.forEach(clearTimeout); s.introTimers.length = 0;
    s.phase = 'fight';
    arena.setDim(0); arena.setSpot(false); arena.setLights(1); arena.setZoom(1);
    arena.player.walk = null; arena.opp.walk = null;
    arena.player.x = arena.pos('player'); arena.opp.x = arena.pos('opp');
    el.intro.className = 'intro-card';
    showBanner('FIGHT!'); Audio.play('bell');
    el.btnPause.disabled = false;
    el.hint.textContent = 'type to fight';
    focusInput();
    s.lastActivity = now();
  }
  function skipIntro(s) { if (s.phase === 'intro') { s.introSkipped = true; ready(s); } }

  // ------------------------------------------------------------ text rendering
  function renderText() {
    var s = session, frag = document.createDocumentFragment();
    s.spans = [];
    for (var i = 0; i < s.text.length; i++) {
      var c = s.text[i], sp = document.createElement('span');
      sp.className = 'ch' + (c === ' ' ? ' space' : ''); sp.textContent = c === ' ' ? '\u00A0' : c;
      frag.appendChild(sp); s.spans.push(sp);
      if (c === ' ') frag.appendChild(document.createElement('wbr'));
    }
    el.typeBox.textContent = ''; el.typeBox.appendChild(frag);
    el.typeNext.textContent = s.next;
    if (s.spans[s.pos]) s.spans[s.pos].classList.add('current');
    el.typeBox.setAttribute('aria-label', 'Typing area. Current line: ' + s.text);
  }

  // ------------------------------------------------------------ input
  function typeChar(ch) {
    var s = session; if (!s || s.phase !== 'fight') return;
    var t = now(), f = s.fight, expected = s.text[s.pos], ok = (ch === expected);
    s.started = true; s.lastActivity = t;
    s.stats.record(ok, t);
    var evs = Combat.keystroke(f, ok, t);

    if (ok) {
      s.spans[s.pos].className = 'ch correct' + (expected === ' ' ? ' space' : '');
      s.pos++; s.wordChars++; s.wrong = false;
      if (s.spans[s.pos]) { s.spans[s.pos].classList.add('current'); }
      if (el.hint.textContent) el.hint.textContent = '';
      if (expected === ' ' || s.pos === s.text.length) {
        var w = s.wordChars; s.wordChars = 0;
        var rolling = s.stats.rollingWPM(t);
        if (rolling > s.peakWpm) s.peakWpm = rolling;
        evs = evs.concat(Combat.completeWord(f, w, rolling, t - s.stats.firstKeyAt));
      }
      if (s.pos === s.text.length && !f.over) {
        s.text = s.next; s.next = generate(practiceMode); s.pos = 0; renderText();
      }
    } else {
      s.wrong = true;
      if (s.stats.firstKeyAt !== null) s.mistakes.push((now() - s.stats.firstKeyAt) / 1000);
      var cur = s.spans[s.pos]; if (cur) cur.classList.add('wrong');
      el.typeBox.classList.remove('flash-error'); void el.typeBox.offsetWidth;
      if (!arena.reduced) el.typeBox.classList.add('flash-error');
      Audio.play('mistake');
    }
    handleEvents(evs);
    updateHud(t, true);
  }

  document.addEventListener('keydown', function (e) {
    var s = session; if (!s || !screens.fight.classList.contains('active')) return;
    if (e.key === 'Escape') { e.preventDefault(); if (s.phase === 'fight') pause(); else if (s.phase === 'paused') resume(); return; }
    if (s.phase === 'intro') { if (e.key === 'Enter') { e.preventDefault(); skipIntro(s); } return; }
    if (s.phase === 'ending') { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showResult(); } return; }
    if (s.phase !== 'fight') return;
    if (e.target && e.target.tagName === 'BUTTON') e.target.blur();   // Space/Enter must not click a focused button mid-fight
    if (e.key === 'Backspace') { e.preventDefault(); return; }          // mistakes are punished, not undone
    if (e.key.length !== 1) return;                                      // Shift, arrows, 'Unidentified' (mobile -> input event)
    if ((e.ctrlKey || e.metaKey) && !(e.getModifierState && e.getModifierState('AltGraph'))) return;  // browser shortcuts
    e.preventDefault();
    if (e.repeat) return;                                               // held keys do not auto-fire punches
    typeChar(e.key);
  });

  // soft keyboards (Android reports key 'Unidentified'): read the inserted text instead
  var composing = false;
  el.input.addEventListener('compositionstart', function () { composing = true; });
  el.input.addEventListener('compositionend', function (e) { composing = false; feedText(e.data); el.input.value = ''; });
  el.input.addEventListener('input', function (e) {
    if (composing || e.isComposing) return;
    var data = e.data != null ? e.data : el.input.value;
    el.input.value = ''; feedText(data);
  });
  function feedText(str) { if (!str) return; for (var i = 0; i < str.length; i++) typeChar(str[i]); }

  // ------------------------------------------------------------ pause
  function pause() {
    var s = session; if (!s || s.phase !== 'fight') return;
    s.phase = 'paused'; s.stats.pause(now());
    el.pause.hidden = false; arena.stop(); el.input.blur();
    $('btn-resume').focus();
  }
  function resume() {
    var s = session; if (!s || s.phase !== 'paused') return;
    var t = now(); s.stats.resume(t); s.lastActivity = t;
    s.phase = 'fight'; el.pause.hidden = true; arena.start(); focusInput();
  }
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });

  // ------------------------------------------------------------ frame tick (from the arena loop)
  function onFrame(dt, t) {
    var s = session; if (!s) return;
    t = now();
    if (s.phase === 'fight') {
      if (s.started) handleEvents(Combat.tick(s.fight, t, t - s.lastActivity, true));
      if (t - s.lastHud > 100) updateHud(t, false);
      if (s.started && s.stats.firstKeyAt !== null && t - s.lastSample >= 1000) {
        s.lastSample = t;
        s.samples.push({ t: (t - s.stats.firstKeyAt) / 1000, wpm: s.stats.rollingWPM(t) });
      }
    }
  }


  // ------------------------------------------------------------ performance graph (real samples only)
  var graphState = null;
  function drawGraph(s) {
    var cv = $('perf-graph'), box = $('perf-box'); if (!cv) return;
    graphState = s;
    var pts = s.samples.filter(function (p) { return p.t >= 3; });   // the live reading needs ~3s to settle
    var st = s.stats;
    var empty = pts.length < 2;
    box.classList.toggle('empty', empty);
    $('perf-note').textContent = empty ? 'Fight too short for a graph.' : '';
    cv.setAttribute('aria-label', empty ? 'No performance data' : 'Live WPM over the fight; average ' + Math.round(st.averageWPM()) + ', target ' + s.opp.target);
    if (empty) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1), cssW = cv.clientWidth || 420, cssH = cv.clientHeight || 150;
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cssW, cssH);
    var padL = 34, padR = 8, padT = 10, padB = 20, w = cssW - padL - padR, h = cssH - padT - padB;
    var tmax = Math.max(pts[pts.length - 1].t, 5), target = s.opp.target, avg = st.averageWPM();
    var peak = 0; pts.forEach(function (p) { if (p.wpm > peak) peak = p.wpm; });
    var ymax = Math.max(target * 1.3, peak * 1.1, avg * 1.1, 20);
    var step = ymax > 160 ? 50 : ymax > 80 ? 20 : 10; ymax = Math.ceil(ymax / step) * step;
    function X(t) { return padL + (t / tmax) * w; } function Y(v) { return padT + h - (Math.min(v, ymax) / ymax) * h; }
    g.font = '10px JetBrains Mono, monospace'; g.textBaseline = 'middle';
    g.strokeStyle = 'rgba(255,255,255,0.07)'; g.fillStyle = '#9aa6cc'; g.lineWidth = 1; g.textAlign = 'right';
    for (var v = 0; v <= ymax; v += step) { g.beginPath(); g.moveTo(padL, Y(v)); g.lineTo(padL + w, Y(v)); g.stroke(); g.fillText(String(v), padL - 5, Y(v)); }
    g.textAlign = 'center'; g.textBaseline = 'top';
    var xs = tmax > 90 ? 30 : tmax > 40 ? 10 : 5;
    for (var x = 0; x <= tmax; x += xs) g.fillText(x + 's', X(x), padT + h + 5);
    // area under the line
    g.beginPath(); g.moveTo(X(pts[0].t), Y(0));
    pts.forEach(function (p) { g.lineTo(X(p.t), Y(p.wpm)); });
    g.lineTo(X(pts[pts.length - 1].t), Y(0)); g.closePath(); g.fillStyle = 'rgba(80,140,255,0.10)'; g.fill();
    // target + average reference lines
    g.setLineDash([5, 4]); g.lineWidth = 1.5;
    g.strokeStyle = '#f0b429'; g.beginPath(); g.moveTo(padL, Y(target)); g.lineTo(padL + w, Y(target)); g.stroke();
    g.strokeStyle = '#9fb4ff'; g.beginPath(); g.moveTo(padL, Y(avg)); g.lineTo(padL + w, Y(avg)); g.stroke();
    g.setLineDash([]);
    // WPM line: green while at/above target (you are punching), red when under 0.9x (you are being hit), amber in between
    g.lineWidth = 2.2; g.lineJoin = 'round'; g.lineCap = 'round';
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], r = ((a.wpm + b.wpm) / 2) / target;
      g.strokeStyle = r >= 1 ? '#3ccf7a' : r >= 0.9 ? '#f0b429' : '#f0707a';
      g.beginPath(); g.moveTo(X(a.t), Y(a.wpm)); g.lineTo(X(b.t), Y(b.wpm)); g.stroke();
    }
    // mistakes
    g.strokeStyle = 'rgba(229,72,77,0.85)'; g.lineWidth = 1.5;
    s.mistakes.forEach(function (t) { if (t <= tmax) { g.beginPath(); g.moveTo(X(t), padT + h); g.lineTo(X(t), padT + h - 7); g.stroke(); } });
    // labels
    g.textAlign = 'right'; g.textBaseline = 'bottom'; g.font = '9px JetBrains Mono, monospace';
    g.fillStyle = '#f0b429'; g.fillText('target ' + target, padL + w, Y(target) - 2);
    g.fillStyle = '#9fb4ff'; g.fillText('avg ' + Math.round(avg), padL + w, Y(avg) - 2 + (Math.abs(Y(avg) - Y(target)) < 11 ? 22 : 0));
  }
  window.addEventListener('resize', function () { if (graphState && screens.result.classList.contains('active')) drawGraph(graphState); });

  // ------------------------------------------------------------ victory celebration (confetti + fireworks, canvas overlay)
  var celeb = { raf: 0, parts: [], t: 0, last: 0, bursts: 0, boss: false };
  function stopCelebration() {
    if (celeb.raf) cancelAnimationFrame(celeb.raf);
    celeb.raf = 0; celeb.parts.length = 0;
    var cv = $('celebrate'); if (cv) { cv.style.display = 'none'; var c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); }
  }
  function startCelebration(boss) {
    stopCelebration();
    if (arena.reduced) return;                       // prefers-reduced-motion: no particle show
    var cv = $('celebrate'), c = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
    var W = window.innerWidth, H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.display = 'block';
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    var colors = boss ? ['#ff7a1f', '#ffb347', '#ffd98a', '#ffffff', '#e5484d'] : ['#f0b429', '#e5484d', '#3b82e6', '#3ccf7a', '#ffffff'];
    celeb.t = 0; celeb.last = 0; celeb.bursts = 0; celeb.boss = boss; celeb.parts = [];
    function confetti(n, fromTop) {
      for (var i = 0; i < n; i++) celeb.parts.push({ k: 'c', x: Math.random() * W, y: fromTop ? -20 - Math.random() * H * 0.4 : H * 0.35, vx: (Math.random() - 0.5) * 160, vy: fromTop ? 40 + Math.random() * 120 : -300 - Math.random() * 300,
        g: 260, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, w: 6 + Math.random() * 6, h: 3 + Math.random() * 4, col: colors[(Math.random() * colors.length) | 0], life: 5 + Math.random() * 2, flip: Math.random() * 6 });
    }
    function firework(x, y) {
      var col = colors[(Math.random() * colors.length) | 0], n = boss ? 56 : 40;
      for (var i = 0; i < n; i++) { var a = i / n * 6.2832 + Math.random() * 0.2, sp = 120 + Math.random() * 190;
        celeb.parts.push({ k: 's', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 170, life: 1.1 + Math.random() * 0.5, max: 1.6, col: col, r: 2 }); }
    }
    confetti(boss ? 150 : 100, true); confetti(50, false);
    firework(W * 0.25, H * 0.3); firework(W * 0.75, H * 0.26);
    function frame(now) {
      var dt = celeb.last ? Math.min(0.04, (now - celeb.last) / 1000) : 0.016; celeb.last = now; celeb.t += dt;
      if (celeb.t > 0.7 && celeb.bursts < (boss ? 7 : 4) && Math.random() < dt * 2.5) { celeb.bursts++; firework(W * (0.15 + Math.random() * 0.7), H * (0.15 + Math.random() * 0.3)); }
      if (celeb.t < 2.5 && Math.random() < dt * 14) confetti(2, true);
      c.clearRect(0, 0, W, H);
      for (var i = celeb.parts.length - 1; i >= 0; i--) {
        var p = celeb.parts[i]; p.life -= dt;
        if (p.life <= 0 || p.y > H + 30) { celeb.parts.splice(i, 1); continue; }
        p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.k === 'c') {
          p.vx *= 0.995; p.vy = Math.min(p.vy, 220); p.rot += p.vr * dt; p.flip += 8 * dt;
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.cos(p.flip)); c.fillStyle = p.col; c.globalAlpha = Math.min(1, p.life); c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore();
        } else {
          c.globalAlpha = Math.max(0, p.life / p.max); c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.2832); c.fill();
        }
      }
      c.globalAlpha = 1;
      if (celeb.parts.length === 0 && celeb.t > 3) { stopCelebration(); return; }
      celeb.raf = requestAnimationFrame(frame);
    }
    celeb.raf = requestAnimationFrame(frame);
  }
  window.addEventListener('resize', function () { if (celeb.raf) stopCelebration(); });

  // ------------------------------------------------------------ HUD
  function pct(v, max) { return Math.max(0, Math.min(100, v / max * 100)); }
  function resetHud() {
    var s = session, f = s.fight;
    setHp('player', f.playerHP); setHp('opp', f.oppHP);
    el.comboMeter.classList.remove('on', 'hot'); el.crit.classList.remove('on');
    el.sta.style.width = '100%'; el.sta.parentNode.classList.remove('gassed'); el.staLbl.classList.remove('gassed'); el.staLbl.textContent = 'STAMINA';
    el.wpm.textContent = '0'; el.avg.textContent = 'avg 0'; el.acc.textContent = '100%'; el.combo.textContent = '0';
    el.statWpm.className = 'stat'; el.statAcc.className = 'stat'; el.statCombo.className = 'stat';
    el.needle.style.left = '0%'; el.callout.className = 'callout'; el.banner.className = 'banner';
    el.typeBox.classList.remove('flash-error');
  }
  function setHp(side, hp) {
    var s = session, max = side === 'player' ? s.fight.playerMax : s.fight.oppMax, p = pct(hp, max) + '%';
    var fill = side === 'player' ? el.pHp : el.oHp, ghost = side === 'player' ? el.pGhost : el.oGhost, val = side === 'player' ? el.pVal : el.oVal;
    fill.style.width = p; ghost.style.width = p; val.textContent = Math.ceil(hp);
    fill.parentNode.classList.toggle('low', hp / max <= Combat.C.CRITICAL_FRAC);
    s.shown[side === 'player' ? 'p' : 'o'] = hp;
  }
  function updateHud(t, force) {
    var s = session; if (!s) return; s.lastHud = t;
    var f = s.fight, st = s.stats, target = s.opp.target;
    var wpm = st.rollingWPM(t), ratio = wpm / target;
    el.wpm.textContent = Math.round(wpm);
    el.avg.textContent = 'avg ' + Math.round(st.averageWPM());
    el.acc.textContent = st.accuracyDisplay() + '%';
    el.combo.textContent = f.combo;
    el.needle.style.left = (Math.min(ratio, 1.5) / 1.5 * 100) + '%';
    var warm = !st.firstKeyAt || (t - st.firstKeyAt) < Combat.C.WARMUP_MS;
    el.statWpm.className = 'stat ' + (warm ? '' : ratio >= 1 ? 'fast' : ratio >= Combat.C.GUARD_LOW ? 'guard' : 'slow');
    var a = st.accuracy(); el.statAcc.className = 'stat ' + (st.attempts() < 8 ? '' : a < 80 ? 'bad' : a < 93 ? 'ok' : '');
    el.statCombo.className = 'stat' + (f.combo >= 3 ? ' hot' : '');
    el.sta.style.width = f.stamina + '%';
    el.sta.parentNode.classList.toggle('gassed', f.exhausted); el.staLbl.classList.toggle('gassed', f.exhausted);
    el.staLbl.textContent = f.exhausted ? 'GASSED' : 'STAMINA';
    el.comboMeter.classList.toggle('on', f.combo >= 2); el.comboMeter.classList.toggle('hot', f.combo >= 8);
    el.comboN.textContent = f.combo;
    arena.player.mood.tired = f.exhausted; arena.player.mood.hurt = f.playerHP <= f.playerMax * Combat.C.CRITICAL_FRAC;
    arena.opp.mood.hurt = f.oppHP <= f.oppMax * Combat.C.CRITICAL_FRAC;
    el.crit.classList.toggle('on', arena.player.mood.hurt && !f.over);
  }

  function callout(text, cls, pri) {
    var s = session, t = now();
    if (pri < s.calloutPri && t - s.calloutAt < 450) return;
    s.calloutPri = pri; s.calloutAt = t;
    el.callout.textContent = text; el.callout.className = 'callout ' + cls; void el.callout.offsetWidth; el.callout.className = 'callout ' + cls + ' show';
  }
  function showBanner(text, hold) {
    el.banner.textContent = text; el.banner.className = 'banner'; void el.banner.offsetWidth; el.banner.className = 'banner ' + (hold ? 'hold' : 'show');
  }
  function say(msg) { el.live.textContent = msg; }

  // ------------------------------------------------------------ combat events -> animation
  function handleEvents(evs) {
    var s = session; if (!s || !evs.length) return;
    var ko = null, i;
    for (i = 0; i < evs.length; i++) if (evs[i].type === 'ko') ko = evs[i];
    if (ko) { s.phase = 'ending'; el.btnPause.disabled = true; el.input.blur(); s.after(1800, function () { koSequence(ko.winner); }); }
    for (i = 0; i < evs.length; i++) {
      var e = evs[i];
      switch (e.type) {
        case 'playerPunch': playerAttack(e, ko && ko.winner === 'player'); break;
        case 'oppPunch': oppAttack(e, ko && ko.winner === 'opp'); break;
        case 'guard':
          arena.player.play('block'); Audio.play('block'); callout('GUARDED', 'meh', 1); break;
        case 'combo':
          if (e.count >= 3) { callout('COMBO ×' + e.count, 'good', 3); Audio.play('combo', { n: e.count }); el.comboMeter.classList.remove('bump'); void el.comboMeter.offsetWidth; el.comboMeter.classList.add('bump'); }
          if (e.count % 5 === 0) arena.cheer(0.4);
          break;
        case 'comboBreak': if (e.count >= 3) callout('COMBO BROKEN', 'bad', 2); break;
        case 'mistake': break;
        case 'staminaEmpty': callout('GASSED!', 'warn', 4); Audio.play('winded'); say('Stamina depleted'); break;
        case 'staminaBack': break;
        case 'critical':
          if (e.who === 'player') { callout('CRITICAL!', 'bad', 5); Audio.play('critical'); say('Critical health'); }
          else { callout('HE IS HURT!', 'good', 4); arena.cheer(0.6); }
          break;
      }
    }
  }

  function reactionClip(target, e, heavy) {
    var boss = target === 'opp' && session.boss;
    if (heavy) return boss ? 'hitStrongBoss' : 'hitStrong';
    if (e.kind === 'cross') return 'hitBody';
    return boss ? 'hitBoss' : 'hit';
  }

  function playerAttack(e, lethal) {
    var s = session, kind = e.kind, strong = e.strong;
    Audio.play('whoosh', { side: -1, strong: strong });
    var fired = false;
    function impact() {
      if (fired || session !== s) return; fired = true;
      setHp('opp', e.hpAfter);
      var o = arena.opp, a = o.anchor(kind === 'cross' ? 'body' : 'head');
      arena.impact(a.x, a.y, { strong: strong || e.damage > s.opp.hp * 0.1, dir: 1, boss: s.boss });
      if (!e.sloppy) arena.freeze(strong ? 70 : 35);
      arena.shake(strong ? 9 : 4, strong ? 260 : 150);
      Audio.play('impact', { side: 1, strong: strong, victim: 'opp' }); Audio.play('grunt', { side: 1, deep: s.boss, victim: 'opp' });
      if (lethal) { s.after(0, function () { koSequence('player'); }); return; }
      var hurt = e.hpAfter <= s.fight.oppMax * Combat.C.CRITICAL_FRAC;
      o.play(strong && hurt ? 'stagger' : reactionClip('opp', e, strong));
      callout(e.sloppy ? 'SLOPPY HIT' : strong ? 'STRONG HIT!' : 'CLEAN HIT', e.sloppy ? 'meh' : strong ? 'good' : 'good', e.sloppy ? 1 : strong ? 3 : 2);
    }
    if (!arena.player.play(kind, impact)) impact();
  }

  function oppAttack(e, lethal) {
    var s = session, look = s.opp.look, big = look === 'finalboss' || look === 'master';
    var clip = (e.cause === 'mistake' || e.cause === 'idle') ? 'jab' : e.heavy ? (big ? 'slam' : 'strong') : (e.n % 2 ? 'cross' : 'jab');
    var strong = e.heavy;
    Audio.play('whoosh', { side: 1, strong: strong });
    var fired = false;
    function impact() {
      if (fired || session !== s) return; fired = true;
      setHp('player', e.hpAfter);
      var p = arena.player, a = p.anchor(clip === 'cross' ? 'body' : 'head');
      arena.impact(a.x, a.y, { strong: strong, dir: -1, boss: s.boss });
      arena.freeze(strong ? 80 : 40); arena.shake(strong ? (s.boss ? 13 : 10) : 5, strong ? 300 : 170);
      Audio.play('impact', { side: -1, strong: strong, victim: 'player' }); Audio.play('grunt', { side: -1, victim: 'player' });
      if (lethal) { s.after(0, function () { koSequence('opp'); }); return; }
      p.play(strong ? (e.hpAfter <= s.fight.playerMax * Combat.C.CRITICAL_FRAC ? 'stagger' : 'hitStrong') : reactionClip('player', e, false));
    }
    var label = e.cause === 'mistake' ? 'COUNTER!' : e.cause === 'idle' ? 'KEEP TYPING!' : strong ? 'HEAVY BLOW!' : 'YOU GOT HIT';
    callout(label, 'bad', strong ? 4 : 2);
    if (!arena.opp.play(clip, impact)) impact();
  }

  // ------------------------------------------------------------ knockout & result
  function koSequence(winner) {
    var s = session; if (!s || s.koDone) return; s.koDone = true; s.phase = 'ending';
    el.btnPause.disabled = true; el.crit.classList.remove('on');
    var loserSide = winner === 'player' ? 'opp' : 'player', winnerSide = winner,
      loser = arena.fighter(loserSide), win = arena.fighter(winnerSide), bossDown = s.boss && winner === 'player';
    loser.play(bossDown ? 'koBoss' : 'ko');
    Audio.play('ko'); arena.flash(0.55); arena.shake(bossDown ? 18 : 12, 600); arena.freeze(bossDown ? 170 : 110);
    showBanner('K.O.', true); callout('', 'good', 9); el.callout.className = 'callout';
    arena.cheer(1.6); Audio.swell(0.12);
    say(winner === 'player' ? 'Knockout. You win.' : 'Knockout. You lose.');
    s.after(bossDown ? 2300 : 700, function () { arena.dust(loser.x - 60, true); arena.shake(8, 300); Audio.play('impact', { side: loserSide === 'player' ? -1 : 1, strong: true, victim: loserSide }); });
    if (bossDown) {
      arena.slowmo(0.35, 1000); arena.setZoom(1.08); arena.setLights(0.12);
      s.after(2600, function () { arena.setLights(1); arena.setZoom(1); arena.flash(0.5); });
    } else if (winner === 'opp' && s.boss) { arena.setLights(1); arena.setDim(0.25); }
    s.after(bossDown ? 3000 : 1100, function () {
      win.play(winner === 'player' ? 'victory' : 'roar');
      Audio.play(winner === 'player' ? 'cheer' : 'boo'); Audio.play('bell', { rings: 3 });
    });
    s.after(bossDown ? 5200 : (s.boss ? 3800 : 3000), function () { showResult(); });
  }

  function showResult() {
    var s = session; if (!s || s.phase === 'result') return;
    if (!s.fight.over) return;
    s.phase = 'result';
    s.timers.concat(s.introTimers).forEach(clearTimeout); s.timers.length = 0;
    arena.onFrame = null; arena.stop(); Audio.stopAmbience(); el.input.blur();
    var f = s.fight, st = s.stats, won = f.winner === 'player';
    el.rTitle.textContent = won ? 'VICTORY' : 'DEFEAT'; el.rTitle.className = 'result-title ' + (won ? 'win' : 'lose');
    el.rSub.textContent = won ? (s.boss ? 'The ' + s.opp.name.toLowerCase() + ' is down. Legendary.' : 'You knocked out ' + s.opp.name + '.') : s.opp.name + ' got the better of you this time.';
    el.rWpm.textContent = Math.round(st.averageWPM());
    el.rAcc.textContent = st.accuracyDisplay() + '%';
    el.rCombo.textContent = f.bestCombo;
    var secs = st.activeMs / 1000;
    var items = [['Target', s.opp.target + ' WPM'], ['Peak live', Math.round(s.peakWpm) + ' WPM'], ['Typing time', secs.toFixed(0) + 's'],
      ['Punches landed', f.tally.landed], ['Hits taken', f.tally.taken], ['Keystrokes', st.correct + ' / ' + st.attempts()]];
    el.rDetail.innerHTML = items.map(function (it) { return '<div><b>' + it[1] + '</b><span>' + it[0] + '</span></div>'; }).join('');
    showScreen('result');
    drawGraph(s);
    if (won) startCelebration(s.boss);
    $('btn-rematch').focus({ preventScroll: true });
  }

  // test / debug hook (read-only view of live state)
  TF.Game = { get session() { return session; }, typeChar: typeChar, arena: arena, startFight: startFight, practice: practiceMode };
})();
