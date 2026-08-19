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

  var SENTENCES = [
    "the quick brown fox jumps over the lazy dog",
    "practice does not make perfect it makes permanent",
    "speed without accuracy is just fast mistakes",
    "every champion was once a beginner who refused to quit",
    "keep your eyes on the screen and your fingers on the keys",
    "a steady rhythm beats a nervous burst every single time",
    "the ring rewards focus more than it rewards force",
    "breathe in between rounds and reset your hands",
    "small consistent gains turn into a knockout streak",
    "the bell rings and the only sound left is typing",
    "count your combo not your excuses",
    "champions are built one clean keystroke at a time",
    "fingers loose shoulders relaxed eyes forward",
    "a clean word lands harder than a rushed sentence",
    "pressure reveals whoever skipped their practice",
    "stay light on your feet and heavy on your hands",
    "the best fighters make speed look calm",
    "one bad habit can undo a hundred good reps",
    "confidence is built one accurate line at a time",
    "tired hands still have to find the right keys",
    "control the pace and the fight controls itself",
    "nobody remembers the punch that almost landed"
  ];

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
      sentenceIndex: Math.floor(Math.random()*SENTENCES.length),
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
    state.text = SENTENCES[state.sentenceIndex];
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

  function pickRandomSentenceIndex(excludeIndex){
    if (SENTENCES.length <= 1) return 0;
    var idx;
    do { idx = Math.floor(Math.random() * SENTENCES.length); }
    while (idx === excludeIndex);
    return idx;
  }

  function nextSentence(){
    state.sentenceIndex = pickRandomSentenceIndex(state.sentenceIndex);
    state.text = SENTENCES[state.sentenceIndex];
    state.pos = 0;
    renderText();
  }

  // ---------- WPM / ACCURACY ----------
  function currentWPM(){
    if (!state.startTime) return 0;
    var now = Date.now();
    var windowMs = 4000;
    var cutoff = now - windowMs;
    var recentCount = 0;
    for (var i=state.charTimestamps.length-1; i>=0; i--){
      if (state.charTimestamps[i].t >= cutoff) recentCount++;
      else break;
    }
    // fall back to overall pace for the first few seconds
    var elapsedSec = (now - state.startTime)/1000;
    if (elapsedSec < 4){
      var overallWpm = (state.typedCorrectCount/5) / (elapsedSec/60 || 1/60);
      return Math.max(0, Math.round(overallWpm));
    }
    var wpm = (recentCount/5) / (windowMs/1000/60);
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

    // stamina drain / regen
    if (ratio > 1.5){
      state.stamina = Math.max(0, state.stamina - 9);
    } else if (ratio < 1.1){
      state.stamina = Math.min(100, state.stamina + 6);
    }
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
    dealDamageToPlayer(5);
  }

  function dealDamageToOpp(dmg, strong){
    if (state.finished) return;
    state.oppHP = Math.max(0, state.oppHP - dmg);
    updateBars();
    animatePunch(fighterPlayer, strong);
    setTimeout(function(){
      animateHit(fighterOpp);
      showImpact(impactOpp);
      if (strong) shakeArena();
    }, 130);
    if (state.oppHP <= 0){ endFight(true); }
  }

  function dealDamageToPlayer(dmg){
    if (state.finished) return;
    state.playerHP = Math.max(0, state.playerHP - dmg);
    updateBars();
    animatePunch(fighterOpp, dmg > 8);
    setTimeout(function(){
      animateHit(fighterPlayer);
      showImpact(impactPlayer);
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
