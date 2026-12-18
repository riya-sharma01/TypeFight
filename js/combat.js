/* TypeFight – combat model. Pure logic, no DOM, no timers, no randomness.
 * Same inputs always give the same damage.
 *
 * Every function returns an array of EVENTS; the renderer/HUD/audio react to
 * events only, so animation can never disagree with the numbers.
 *
 * One completed WORD = one exchange. Its size is wordUnits = chars / 5.
 *   r = rollingWPM / opponent.target       (speed ratio)
 *
 *   r >= 1.00  player attacks
 *     damage = units * unitDealt * power(r) * accuracyFactor * staminaFactor
 *              * comboMultiplier * (sloppy ? 0.4 : 1)
 *     power(r)        0.6 at target .. 1.4 at 1.5x target (linear, capped)
 *     accuracyFactor  recent-30-key accuracy: <=70% -> 0.25 ... 100% -> 1.0
 *     staminaFactor   0.5 (empty) .. 1.0 (full)
 *     comboMult       1 + 0.05 per combo step, max 12 steps (x1.6); none while gassed
 *     sloppy          the word contained a mistake: no combo gain, 40% damage
 *   0.90 <= r < 1.00  guarded exchange, nothing lands
 *   r < 0.90          opponent attacks
 *     damage = units * unitTaken * (0.35 + threat), threat = (0.9 - r)/0.9
 *   unitDealt = hp / (target * fightMin)   -> HP removed per unit at power 1
 *   unitTaken = 100 * opp.power / (target * 0.45)
 *
 * A mistake: combo reset, word marked sloppy, -8 stamina (-10 on a streak),
 * and a small counter chip of 2..5 HP * opp.power, rate-limited so key-mashing
 * cannot stack damage.
 */
(function (root, factory) {
  var api = factory(typeof require === 'function' ? require('./data.js') : root.TF.Data);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.TF = root.TF || {}; root.TF.Combat = api; }
})(typeof self !== 'undefined' ? self : this, function (Data) {
  'use strict';

  var C = {
    GUARD_LOW: 0.90, ATTACK_AT: 1.00,
    POWER_MIN: 0.6, POWER_SLOPE: 1.6, R_CAP: 1.5, STRONG_AT: 1.30,
    ACC_FLOOR: 0.70, ACC_MIN_FACTOR: 0.25, ACC_WINDOW: 30,
    COMBO_STEP: 0.05, COMBO_MAX_STEPS: 12,
    SLOPPY_MULT: 0.4,
    THREAT_BASE: 0.35, DEATH_MIN: 0.45,
    WARMUP_MS: 4000,
    ERR_STAMINA: 8, ERR_STAMINA_STREAK: 10, ERR_COUNTER_GAP_MS: 700,
    ERR_CHIP_BASE: 2, ERR_CHIP_MAX: 5,
    WORD_STAMINA: 3, WORD_STAMINA_FAST: 1, HIT_STAMINA: 3,
    EXHAUST_AT: 15, RECOVER_AT: 35,
    IDLE_AFTER_MS: 3500, IDLE_EVERY_MS: 2500, IDLE_DMG: 3,
    CRITICAL_FRAC: 0.25, HEAVY_DMG: 7
  };

  function round1(x) { return Math.round(x * 10) / 10; }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  function createFight(opp) {
    return {
      opp: opp,
      playerHP: Data.PLAYER_HP, playerMax: Data.PLAYER_HP,
      oppHP: opp.hp, oppMax: opp.hp,
      stamina: 100, exhausted: false,
      combo: 0, bestCombo: 0,
      wordSloppy: false, errorStreak: 0,
      recent: [],                 // last ACC_WINDOW keystroke results (true/false)
      lastCounterAt: -1e9, lastPressureAt: -1e9,
      punchCount: 0, oppPunchCount: 0,
      critPlayer: false, critOpp: false,
      over: false, winner: null,
      tally: { landed: 0, taken: 0, dealt: 0, received: 0, sloppy: 0, clean: 0 }
    };
  }

  function recentAccuracy(f) {
    if (!f.recent.length) return 1;
    var ok = 0;
    for (var i = 0; i < f.recent.length; i++) if (f.recent[i]) ok++;
    return ok / f.recent.length;
  }
  function accuracyFactor(acc) {
    var a = clamp((acc - C.ACC_FLOOR) / (1 - C.ACC_FLOOR), 0, 1);
    return C.ACC_MIN_FACTOR + (1 - C.ACC_MIN_FACTOR) * a;
  }
  function staminaFactor(stamina) { return 0.5 + 0.5 * clamp(stamina, 0, 100) / 100; }
  function comboMultiplier(f) {
    return f.exhausted ? 1 : 1 + C.COMBO_STEP * Math.min(f.combo, C.COMBO_MAX_STEPS);
  }
  function power(r) { return C.POWER_MIN + C.POWER_SLOPE * (Math.min(r, C.R_CAP) - 1); }
  function unitDealt(opp) { return opp.hp / (opp.target * opp.fightMin); }
  function unitTaken(opp) { return Data.PLAYER_HP * opp.power / (opp.target * C.DEATH_MIN); }

  function setStamina(f, v, ev) {
    f.stamina = clamp(v, 0, 100);
    if (!f.exhausted && f.stamina <= C.EXHAUST_AT) { f.exhausted = true; ev.push({ type: 'staminaEmpty' }); }
    else if (f.exhausted && f.stamina >= C.RECOVER_AT) { f.exhausted = false; ev.push({ type: 'staminaBack' }); }
  }

  function hurtPlayer(f, dmg, cause, ev) {
    dmg = round1(Math.min(dmg, f.playerHP));
    f.playerHP = round1(f.playerHP - dmg);
    f.tally.taken++; f.tally.received = round1(f.tally.received + dmg);
    f.oppPunchCount++;
    ev.push({ type: 'oppPunch', cause: cause, damage: dmg, hpAfter: f.playerHP, heavy: dmg >= C.HEAVY_DMG, n: f.oppPunchCount });
    setStamina(f, f.stamina - C.HIT_STAMINA, ev);
    if (!f.critPlayer && f.playerHP > 0 && f.playerHP <= f.playerMax * C.CRITICAL_FRAC) {
      f.critPlayer = true; ev.push({ type: 'critical', who: 'player' });
    }
    if (f.playerHP <= 0) { f.over = true; f.winner = 'opp'; ev.push({ type: 'ko', winner: 'opp' }); }
  }

  function hurtOpp(f, dmg, kind, meta, ev) {
    dmg = round1(Math.min(dmg, f.oppHP));
    f.oppHP = round1(f.oppHP - dmg);
    f.tally.landed++; f.tally.dealt = round1(f.tally.dealt + dmg);
    f.punchCount++;
    ev.push({ type: 'playerPunch', kind: kind, damage: dmg, hpAfter: f.oppHP, strong: kind === 'strong', sloppy: meta.sloppy, n: f.punchCount });
    if (!f.critOpp && f.oppHP > 0 && f.oppHP <= f.oppMax * C.CRITICAL_FRAC) {
      f.critOpp = true; ev.push({ type: 'critical', who: 'opp' });
    }
    if (f.oppHP <= 0) { f.over = true; f.winner = 'player'; ev.push({ type: 'ko', winner: 'player' }); }
  }

  /** One keystroke result. Correct keys only feed the accuracy window; mistakes have consequences. */
  function keystroke(f, ok, now) {
    var ev = [];
    if (f.over) return ev;
    f.recent.push(!!ok); if (f.recent.length > C.ACC_WINDOW) f.recent.shift();
    if (ok) { f.errorStreak = 0; return ev; }

    f.errorStreak++;
    f.wordSloppy = true;
    if (f.combo > 0) ev.push({ type: 'comboBreak', count: f.combo });
    f.combo = 0;
    setStamina(f, f.stamina - (f.errorStreak >= 3 ? C.ERR_STAMINA_STREAK : C.ERR_STAMINA), ev);
    ev.push({ type: 'mistake', streak: f.errorStreak });

    if (now - f.lastCounterAt >= C.ERR_COUNTER_GAP_MS) {
      f.lastCounterAt = now;
      var chip = Math.min(C.ERR_CHIP_BASE + (f.errorStreak - 1), C.ERR_CHIP_MAX) * f.opp.power;
      hurtPlayer(f, chip, 'mistake', ev);
    }
    return ev;
  }

  /**
   * A word was completed.
   * @param wordChars  characters in the word incl. trailing space
   * @param wpm        rolling WPM at this instant
   * @param activeMs   ms since the first keystroke (warm-up grace)
   */
  function completeWord(f, wordChars, wpm, activeMs) {
    var ev = [];
    if (f.over) return ev;
    var opp = f.opp, units = wordChars / 5;
    var r = opp.target > 0 ? wpm / opp.target : 1;
    var sloppy = f.wordSloppy;
    f.wordSloppy = false;

    if (r >= C.ATTACK_AT) {
      var kind;
      if (!sloppy && r >= C.STRONG_AT) kind = 'strong';
      else kind = (f.punchCount % 2 === 0) ? 'jab' : 'cross';

      if (sloppy) f.tally.sloppy++;
      else {
        f.tally.clean++;
        f.combo++;
        if (f.combo > f.bestCombo) f.bestCombo = f.combo;
        if (f.combo >= 2) ev.push({ type: 'combo', count: f.combo });
      }
      var dmg = units * unitDealt(opp) * power(r) * accuracyFactor(recentAccuracy(f)) *
                staminaFactor(f.stamina) * comboMultiplier(f) * (sloppy ? C.SLOPPY_MULT : 1);
      hurtOpp(f, dmg, kind, { sloppy: sloppy }, ev);
      if (!f.over) setStamina(f, f.stamina + C.WORD_STAMINA + (r >= 1.1 ? C.WORD_STAMINA_FAST : 0), ev);
    } else if (r >= C.GUARD_LOW || activeMs < C.WARMUP_MS) {
      ev.push({ type: 'guard' });            // trading, or still warming up: nothing lands
      if (!sloppy) setStamina(f, f.stamina + C.WORD_STAMINA, ev);
    } else {
      if (f.combo > 0) ev.push({ type: 'comboBreak', count: f.combo });
      f.combo = 0;
      var threat = clamp((C.GUARD_LOW - r) / C.GUARD_LOW, 0, 1);
      hurtPlayer(f, units * unitTaken(opp) * (C.THREAT_BASE + threat), 'slow', ev);
    }
    return ev;
  }

  /** Called from the game loop. The opponent presses a player who has stopped typing. */
  function tick(f, now, idleMs, started) {
    var ev = [];
    if (f.over || !started) return ev;
    if (idleMs >= C.IDLE_AFTER_MS && now - f.lastPressureAt >= C.IDLE_EVERY_MS) {
      f.lastPressureAt = now;
      if (f.combo > 0) ev.push({ type: 'comboBreak', count: f.combo });
      f.combo = 0;
      hurtPlayer(f, C.IDLE_DMG * f.opp.power, 'idle', ev);
    }
    return ev;
  }

  return {
    C: C, createFight: createFight, keystroke: keystroke, completeWord: completeWord, tick: tick,
    accuracyFactor: accuracyFactor, staminaFactor: staminaFactor, comboMultiplier: comboMultiplier,
    power: power, unitDealt: unitDealt, unitTaken: unitTaken, recentAccuracy: recentAccuracy
  };
});
