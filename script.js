(function(){
  "use strict";

  // ---------- DATA ----------
  var OPPONENTS = [
    {rank:"Warm Up",   name:"ROOKIE",   target:30,  hp:70,  boss:false},
    {rank:"Contender", name:"AMATEUR",  target:45,  hp:85,  boss:false},
    {rank:"Contender", name:"PRO",      target:60,  hp:100, boss:false},
    {rank:"Title Bout",name:"CHAMPION", target:80,  hp:120, boss:false},
    {rank:"Legendary", name:"TYPING MASTER", target:100, hp:140, boss:true},
    {rank:"???",       name:"FINAL BOSS", target:120, hp:160, boss:true}
  ];

  // ---------- PROCEDURAL SENTENCE GENERATOR ----------
  // No fixed pool - lines are assembled on the fly from word banks + templates,
  // so the combinatorial space is huge and practically never repeats.
  var SUBJECTS = ["the boxer","the champion","every fighter","the trainer","the crowd","your opponent","the rookie","the underdog","the veteran","the coach","the announcer","the challenger","the referee","your rival","the gym","a true champion"];
  var VERBS    = ["respects","trusts","chases","tests","rewards","remembers","ignores","doubts","celebrates","challenges","studies","counts","forgives","fears","admires","outlasts","punishes","measures","values","protects"];
  var OBJECTS  = ["speed","focus","discipline","every mistake","clean technique","raw power","quiet confidence","steady breathing","a calm mind","sharp timing","real effort","fast hands","smart footwork","the final round","every clean punch","a strong jab","perfect balance","total silence","pure instinct","hard work","fresh legs","a sharp mind","true grit","a steady pace"];
  var ADJECTIVES = ["quick","calm","steady","fearless","patient","relentless","focused","confident","disciplined","sharp","tireless","fluid","precise","stubborn","humble"];

  function pick(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
  function pickTwoDifferent(arr){
    var a = pick(arr), b = pick(arr);
    var tries = 0;
    while (b === a && tries < 10){ b = pick(arr); tries++; }
    return [a,b];
  }

  var TEMPLATES = [
    function(){ return pick(SUBJECTS)+" "+pick(VERBS)+" "+pick(OBJECTS); },
    function(){ return pick(SUBJECTS)+" never "+pick(VERBS)+" "+pick(OBJECTS); },
    function(){ var o=pickTwoDifferent(OBJECTS); var a=pickTwoDifferent(ADJECTIVES); return "only "+a[0]+" "+o[0]+" beats "+a[1]+" "+o[1]; },
    function(){ return pick(SUBJECTS)+" "+pick(VERBS)+" "+pick(ADJECTIVES)+" "+pick(OBJECTS); },
    function(){ var o=pickTwoDifferent(OBJECTS); return "champions know that "+o[0]+" beats "+o[1]; },
    function(){ var o=pickTwoDifferent(OBJECTS); var a=pickTwoDifferent(ADJECTIVES); return a[0]+" "+o[0]+" wins more than "+a[1]+" "+o[1]; },
    function(){ return pick(SUBJECTS)+" always "+pick(VERBS)+" "+pick(OBJECTS)+" before the bell rings"; },
    function(){ var o=pickTwoDifferent(OBJECTS); return "keep "+o[0]+" and let "+o[1]+" follow"; },
    function(){ return "in this ring "+pick(SUBJECTS)+" only "+pick(VERBS)+" "+pick(OBJECTS); },
    function(){ return pick(ADJECTIVES)+" hands and a "+pick(ADJECTIVES)+" mind win rounds"; }
  ];

  var recentSentences = [];
  function generateSentence(){
    var sentence, tries = 0;
    do {
      sentence = pick(TEMPLATES)();
      tries++;
    } while (recentSentences.indexOf(sentence) !== -1 && tries < 25);
    recentSentences.push(sentence);
    if (recentSentences.length > 20) recentSentences.shift();
    return decorateSentence(sentence);
  }

  // ---------- PRACTICE MODE (mixed case / numbers / punctuation - freely combinable) ----------
  var practiceMode = { mixedCase:false, numbers:false, punctuation:false };

  function injectNumbers(words){
    var out = [];
    for (var i=0;i<words.length;i++){
      out.push(words[i]);
      if (i < words.length-1 && Math.random() < 0.22){
        out.push(String(Math.floor(Math.random()*900)+10));
      }
    }
    return out;
  }
  function injectPunctuation(words){
    var out = [];
    for (var i=0;i<words.length;i++){
      var w = words[i];
      if (i>0 && i<words.length-1 && Math.random() < 0.18){
        w = w + ",";
      }
      out.push(w);
    }
    var enders = ['.','.','.','!','?'];
    out[out.length-1] = out[out.length-1] + enders[Math.floor(Math.random()*enders.length)];
    return out;
  }
  function injectMixedCase(words){
    return words.map(function(w){
      if (Math.random() < 0.35) return w.charAt(0).toUpperCase() + w.slice(1);
      return w;
    });
  }

  function decorateSentence(sentence){
    var words = sentence.split(" ");
    if (practiceMode.numbers) words = injectNumbers(words);
    if (practiceMode.punctuation) words = injectPunctuation(words);
    if (practiceMode.mixedCase) words = injectMixedCase(words);
    return words.join(" ");
  }

  // ---------- STATE ----------
  var state = null;

  function freshState(opponent){
    return {
      opponent: opponent,
      playerHP: 100,
      playerMaxHP: 100,
      oppHP: opponent.hp,
      oppMaxHP: opponent.hp,
      stamina: 100,
      combo: 0,
      bestCombo: 0,
      text: "",
      typedCorrectCount: 0,
      typedTotalKeystrokes: 0,
      totalErrors: 0,
      pos: 0, // index into current sentence
      charTimestamps: [], // {t, ok}
      startTime: null,
      finished: false,
      tired: false
    };
  }

  // ---------- DOM ----------
  var screenSelect = document.getElementById('screen-select');
  var screenFight = document.getElementById('screen-fight');
  var screenResult = document.getElementById('screen-result');
  var roster = document.getElementById('roster');
  var arena = document.getElementById('arena');
  var typeBox = document.getElementById('type-box');
  var hiddenInput = document.getElementById('hidden-input');
  var hint = document.getElementById('hint');

  var playerHPBar = document.getElementById('player-hp-bar');
  var oppHPBar = document.getElementById('opp-hp-bar');
  var staminaBar = document.getElementById('stamina-bar');
  var hudOppName = document.getElementById('hud-opp-name');
  var targetNum = document.getElementById('target-num');

  var statWpm = document.querySelector('#stat-wpm .num');
  var statAcc = document.querySelector('#stat-acc .num');
  var statCombo = document.querySelector('#stat-combo .num');

  var fighterPlayer = document.getElementById('fighter-player');
  var fighterOpp = document.getElementById('fighter-opp');
  var impactPlayer = document.getElementById('impact-player');
  var impactOpp = document.getElementById('impact-opp');
  var comboPop = document.getElementById('combo-pop');

  var resultTitle = document.getElementById('result-title');
  var resultSub = document.getElementById('result-sub');
  var resWpm = document.getElementById('res-wpm');
  var resAcc = document.getElementById('res-acc');
  var resCombo = document.getElementById('res-combo');

  // ---------- BUILD ROSTER ----------
  OPPONENTS.forEach(function(opp, idx){
    var card = document.createElement('div');
    card.className = 'opp-card' + (opp.boss ? ' boss' : '');
    var pct = Math.min(100, (opp.target/120)*100);
    card.innerHTML =
      '<div class="rank">' + opp.rank + '</div>' +
      '<div class="name">' + opp.name + '</div>' +
      '<div class="target">' + opp.target + ' WPM</div>' +
      '<div class="bar"><span style="width:' + pct + '%"></span></div>';
    card.addEventListener('click', function(){ startFight(opp); });
    roster.appendChild(card);
  });

  document.getElementById('btn-rematch').addEventListener('click', function(){
    startFight(state.opponent);
  });
  document.getElementById('btn-roster').addEventListener('click', function(){
    showScreen(screenSelect);
  });
  document.getElementById('btn-back-fight').addEventListener('click', function(){
    if (state) state.finished = true; // stop any in-flight damage/timeouts from acting after we leave
    showScreen(screenSelect);
  });

  document.querySelectorAll('.chip[data-mode]').forEach(function(chip){
    chip.addEventListener('click', function(){
      var mode = chip.getAttribute('data-mode');
      practiceMode[mode] = !practiceMode[mode];
      chip.classList.toggle('active', practiceMode[mode]);
    });
  });

  typeBox.addEventListener('click', function(){ hiddenInput.focus(); });
  arena.addEventListener('click', function(){ hiddenInput.focus(); });

  // ---------- SCREEN CONTROL ----------
  function showScreen(scr){
    [screenSelect, screenFight, screenResult].forEach(function(s){ s.classList.remove('active'); });
    scr.classList.add('active');
  }

  // ---------- FIGHT SETUP ----------
  function startFight(opp){
    state = freshState(opp);
    state.text = generateSentence();
    hudOppName.textContent = opp.name;
    targetNum.textContent = opp.target;
    hint.textContent = "tap the text to start · type to fight";
    fighterPlayer.className = 'fighter';
    fighterOpp.className = 'fighter';
    hiddenInput.value = "";
    renderText();
    updateBars();
    updateStatsDisplay(0, 100);
    showScreen(screenFight);
    setTimeout(function(){ hiddenInput.focus(); }, 50);
  }

  // ---------- RENDER TYPED TEXT ----------
  function renderText(){
    var html = "";
    for (var i=0;i<state.text.length;i++){
      var cls = "ch";
      if (i < state.pos) cls += " correct";
      else if (i === state.pos) cls += " current";
      html += '<span class="' + cls + '">' + escapeHtml(state.text[i]) + '</span>';
    }
    typeBox.innerHTML = html;
  }
  function escapeHtml(c){
    if (c === ' ') return '&nbsp;';
    if (c === '<') return '&lt;';
    if (c === '>') return '&gt;';
    return c;
  }

  // ---------- INPUT HANDLING ----------
  hiddenInput.addEventListener('keydown', function(e){
    if (!state || state.finished) return;
    if (state.startTime === null) state.startTime = Date.now();

    if (e.key === 'Backspace'){ e.preventDefault(); return; } // no backspacing, mistakes are punished not undone
    if (e.key.length !== 1) return; // ignore control keys
    e.preventDefault();

    var expected = state.text[state.pos];
    var typedChar = e.key;

    state.typedTotalKeystrokes++;

    if (typedChar === expected){
      state.pos++;
      state.typedCorrectCount++;
      state.charTimestamps.push({t: Date.now(), ok:true});
      renderText();
      hint.textContent = "";

      if (typedChar === ' ' || state.pos === state.text.length){
        handleWordBoundary();
      }
      if (state.pos === state.text.length){
        nextSentence();
      }
    } else {
      // mistake
      state.totalErrors++;
      state.combo = 0;
      typeBox.classList.remove('flash-error'); void typeBox.offsetWidth; typeBox.classList.add('flash-error');
      onOpponentCounter();
    }
    updateStatsDisplay(currentWPM(), currentAccuracy());
  });

  function nextSentence(){
    state.text = generateSentence();
    state.pos = 0;
    renderText();
  }

  // ---------- WPM / ACCURACY ----------
  function currentWPM(){
    if (!state.startTime) return 0;
    var now = Date.now();
    var windowMs = 4000;
    var elapsedSinceStart = now - state.startTime;
    // grow the window from 0 up to 4s as the fight progresses, but never let it
    // shrink below 1s - that floor is what stops a quick opening burst from
    // dividing by a near-zero time span and spiking the WPM reading.
    var effectiveWindow = Math.min(elapsedSinceStart, windowMs);
    if (effectiveWindow < 1000) effectiveWindow = 1000;
    var cutoff = now - effectiveWindow;
    var recentCount = 0;
    for (var i=state.charTimestamps.length-1; i>=0; i--){
      if (state.charTimestamps[i].t >= cutoff) recentCount++;
      else break;
    }
    var wpm = (recentCount/5) / (effectiveWindow/1000/60);
    return Math.max(0, Math.round(wpm));
  }

  function currentAccuracy(){
    var total = state.typedTotalKeystrokes;
    if (total === 0) return 100;
    var acc = (state.typedCorrectCount/total)*100;
    return Math.max(0, Math.round(acc));
  }

  // ---------- FIGHT LOGIC ----------
  function handleWordBoundary(){
    var wpm = currentWPM();
    var target = state.opponent.target;
    var ratio = target > 0 ? wpm/target : 1;

    // stamina no longer drains from typing "too fast" - only mistakes cost stamina now.
    // a clean completed word lets it recover a little.
    state.stamina = Math.min(100, state.stamina + 3);
    state.tired = state.stamina <= 15;
    updateStaminaBar();

    var dmgMultiplier = state.tired ? 0.5 : 1;

    if (ratio >= 1.3){
      state.combo++;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      var comboBonus = 1 + Math.min(state.combo * 0.12, 1.2);
      var dmg = Math.round(10 * dmgMultiplier * comboBonus);
      dealDamageToOpp(dmg, true);
      if (state.combo >= 2) showCombo(state.combo);
    } else if (ratio >= 1.05){
      state.combo++;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      var dmg2 = Math.round(6 * dmgMultiplier);
      dealDamageToOpp(dmg2, false);
      if (state.combo >= 2) showCombo(state.combo);
    } else if (ratio >= 0.95){
      state.combo = 0;
      playerBlocks();
    } else if (ratio >= 0.7){
      state.combo = 0;
      dealDamageToPlayer(6);
    } else {
      state.combo = 0;
      dealDamageToPlayer(11);
    }
  }

  function onOpponentCounter(){
    state.stamina = Math.max(0, state.stamina - 12);
    state.tired = state.stamina <= 15;
    updateStaminaBar();
    dealDamageToPlayer(5);
  }

  // ---------- SOUND (synthesized, no audio files needed) ----------
  var audioCtx = null;
  function ensureAudio(){
    if (!audioCtx){
      try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch(e){ audioCtx = null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  // shared master chain: boosts overall loudness, compressor keeps it from
  // clipping/distorting when multiple layered sounds stack up
  var masterChain = null;
  function getMasterChain(ctx){
    if (!masterChain){
      var compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 16;
      compressor.ratio.value = 8;
      compressor.attack.value = 0.002;
      compressor.release.value = 0.15;
      var masterGain = ctx.createGain();
      masterGain.gain.value = 2.2; // overall loudness boost
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);
      masterChain = masterGain;
    }
    return masterChain;
  }

  // routes a sound to a stereo position - player punches come from the left
  // (where they stand), opponent punches from the right. Falls back to plain
  // destination on browsers without StereoPannerNode.
  function panOut(ctx, pan){
    var master = getMasterChain(ctx);
    if (ctx.createStereoPanner){
      var p = ctx.createStereoPanner();
      p.pan.value = pan;
      p.connect(master);
      return p;
    }
    return master;
  }

  function distortionCurve(amount){
    var k = amount, n = 44100, curve = new Float32Array(n), deg = Math.PI/180;
    for (var i=0;i<n;i++){ var x = i*2/n - 1; curve[i] = (3+k)*x*20*deg/(Math.PI+k*Math.abs(x)); }
    return curve;
  }

  // a short pitched transient - the "click" of a punch
  function click(ctx, t, out, type, freqStart, freqEnd, duration, peakGain){
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    gain.gain.setValueAtTime(peakGain, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain); gain.connect(out);
    osc.start(t); osc.stop(t + duration + 0.03);
  }

  // filtered noise whose cutoff sweeps down over the sound - gives a "whoosh"
  // shape instead of a flat static burst
  function sweepNoise(ctx, t, out, duration, peakGain, filterType, freqStart, freqEnd, q){
    var size = Math.max(1, Math.floor(ctx.sampleRate * duration));
    var buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i=0;i<size;i++){ data[i] = (Math.random()*2-1) * (1 - i/size); }
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), t + duration);
    if (q) filter.Q.value = q;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter); filter.connect(gain); gain.connect(out);
    src.start(t);
  }

  // a gritty, overdriven tone - used for the opponent's hits so they read as
  // heavier/more painful rather than just "lower pitched"
  function crack(ctx, t, out, freqStart, freqEnd, duration, peakGain, drive){
    var osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    var shaper = ctx.createWaveShaper();
    shaper.curve = distortionCurve(drive);
    shaper.oversample = '2x';
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1200;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(shaper); shaper.connect(filter); filter.connect(gain); gain.connect(out);
    osc.start(t); osc.stop(t + duration + 0.03);
  }

  // PLAYER punches: bright, tight, panned left - a fast clean glove pop
  function playPlayerSwing(strong){
    var ctx = ensureAudio(); if (!ctx) return;
    var t = ctx.currentTime;
    var out = panOut(ctx, -0.35);
    click(ctx, t, out, 'triangle', strong?360:290, strong?130:150, strong?0.09:0.07, strong?0.42:0.32);
    sweepNoise(ctx, t, out, 0.05, strong?0.32:0.22, 'bandpass', 4200, 1800, 1.4);
  }
  function playPlayerImpact(strong){
    var ctx = ensureAudio(); if (!ctx) return;
    var t = ctx.currentTime;
    var out = panOut(ctx, -0.35);
    click(ctx, t, out, 'square', strong?680:520, strong?220:190, 0.07, strong?0.42:0.32);
    sweepNoise(ctx, t, out, 0.05, strong?0.4:0.28, 'bandpass', 5200, 2200, 1.6);
  }

  // OPPONENT punches: heavy, dull, panned right - a whooshing body blow with grit
  function playOpponentSwing(strong){
    var ctx = ensureAudio(); if (!ctx) return;
    var t = ctx.currentTime;
    var out = panOut(ctx, 0.35);
    sweepNoise(ctx, t, out, strong?0.18:0.15, strong?0.38:0.28, 'lowpass', 2400, 500, 0.7);
    click(ctx, t, out, 'sine', strong?170:140, strong?50:60, strong?0.24:0.2, strong?0.55:0.44);
    click(ctx, t, out, 'sine', strong?85:70, strong?28:34, strong?0.3:0.26, strong?0.4:0.32);
  }
  function playOpponentImpact(strong){
    var ctx = ensureAudio(); if (!ctx) return;
    var t = ctx.currentTime;
    var out = panOut(ctx, 0.35);
    crack(ctx, t, out, strong?270:210, strong?70:88, strong?0.22:0.18, strong?0.46:0.36, strong?55:38);
    sweepNoise(ctx, t, out, 0.16, strong?0.4:0.28, 'lowpass', 1500, 400, 0.6);
    click(ctx, t, out, 'sine', strong?60:52, strong?26:30, 0.22, strong?0.34:0.26);
  }

  function dealDamageToOpp(dmg, strong){
    if (state.finished) return;
    state.oppHP = Math.max(0, state.oppHP - dmg);
    updateBars();
    animatePunch(fighterPlayer, strong);
    playPlayerSwing(strong);
    setTimeout(function(){
      animateHit(fighterOpp);
      showImpact(impactOpp);
      playPlayerImpact(strong);
      if (strong) shakeArena();
    }, 130);
    if (state.oppHP <= 0){ endFight(true); }
  }

  function dealDamageToPlayer(dmg){
    if (state.finished) return;
    var strong = dmg > 8;
    state.playerHP = Math.max(0, state.playerHP - dmg);
    updateBars();
    animatePunch(fighterOpp, strong);
    playOpponentSwing(strong);
    setTimeout(function(){
      animateHit(fighterPlayer);
      showImpact(impactPlayer);
      playOpponentImpact(strong);
    }, 130);
    shakeArena();
    if (state.playerHP <= 0){ endFight(false); }
  }

  function playerBlocks(){
    fighterPlayer.classList.remove('block');
    void fighterPlayer.offsetWidth;
    fighterPlayer.classList.add('block');
    setTimeout(function(){ fighterPlayer.classList.remove('block'); }, 380);
  }

  // ---------- ANIMATION HELPERS ----------
  function animatePunch(el, strong){
    el.classList.remove('punch','strong');
    void el.offsetWidth;
    el.classList.add('punch');
    if (strong) el.classList.add('strong');
    setTimeout(function(){ el.classList.remove('punch','strong'); }, 340);
  }
  function animateHit(el){
    el.classList.remove('hit');
    void el.offsetWidth;
    el.classList.add('hit');
    setTimeout(function(){ el.classList.remove('hit'); }, 320);
  }
  function showImpact(el){
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    setTimeout(function(){ el.classList.remove('show'); }, 420);
  }
  function shakeArena(){
    arena.classList.remove('shake');
    void arena.offsetWidth;
    arena.classList.add('shake');
    setTimeout(function(){ arena.classList.remove('shake'); }, 300);
  }
  function showCombo(n){
    comboPop.textContent = "COMBO ×" + n;
    comboPop.classList.remove('show');
    void comboPop.offsetWidth;
    comboPop.classList.add('show');
  }

  // ---------- BARS ----------
  function updateBars(){
    var pPct = (state.playerHP/state.playerMaxHP)*100;
    var oPct = (state.oppHP/state.oppMaxHP)*100;
    playerHPBar.style.width = pPct + "%";
    oppHPBar.style.width = oPct + "%";
    playerHPBar.classList.toggle('low', pPct <= 30);
    oppHPBar.classList.toggle('low', oPct <= 30);
  }
  function updateStaminaBar(){
    staminaBar.style.width = state.stamina + "%";
    staminaBar.classList.toggle('tired', state.stamina <= 15);
  }
  function updateStatsDisplay(wpm, acc){
    statWpm.textContent = wpm;
    statAcc.textContent = acc + "%";
    statCombo.textContent = state.combo;
  }

  // live WPM ticker while typing (in case player pauses mid-word)
  setInterval(function(){
    if (!state || state.finished || !state.startTime) return;
    updateStatsDisplay(currentWPM(), currentAccuracy());
  }, 500);

  // ---------- END FIGHT ----------
  function endFight(won){
    state.finished = true;
    if (won){
      fighterOpp.classList.add('ko');
      fighterPlayer.classList.add('victory');
      resultTitle.textContent = "VICTORY";
      resultTitle.className = "result-title win";
      resultSub.textContent = "You knocked out " + state.opponent.name + ".";
    } else {
      fighterPlayer.classList.add('ko');
      resultTitle.textContent = "DEFEAT";
      resultTitle.className = "result-title lose";
      resultSub.textContent = state.opponent.name + " got the better of you this time.";
    }
    var avgWpm = currentWPM();
    resWpm.textContent = avgWpm;
    resAcc.textContent = currentAccuracy() + "%";
    resCombo.textContent = state.bestCombo;
    setTimeout(function(){ showScreen(screenResult); }, 900);
  }

})();
