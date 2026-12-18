/* Deterministic bot used by balance tests and for tuning. Types in virtual time. */
const { TypingStats } = require('../js/typing.js');
const Combat = require('../js/combat.js');
const { OPPONENTS } = require('../js/data.js');
const WORD = 'sharp'; // avg word, 5 chars + space = 6

function lcg(seed){ let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

/** Simulate a bot: `wpm` typing pace, `acc` keystroke accuracy (0..1). Returns outcome. */
function simulate(opp, wpm, acc, { seed = 1, maxSec = 600, wordLen = 6 } = {}) {
  const rng = lcg(seed), stats = new TypingStats(), f = Combat.createFight(opp);
  const dt = 60000 / (wpm * 5);              // ms per keystroke
  let t = 0, charInWord = 0, wordChars = 0, started = false;
  while (t < maxSec * 1000 && !f.over) {
    t += dt;
    const ok = rng() < acc;
    stats.record(ok, t); started = true;
    Combat.keystroke(f, ok, t);
    if (f.over) break;
    if (ok) {
      wordChars++;
      if (wordChars === wordLen) {
        Combat.completeWord(f, wordChars, stats.rollingWPM(t), t - stats.firstKeyAt);
        wordChars = 0;
      }
    }
  }
  return { winner: f.winner, seconds: t / 1000, f, stats };
}
module.exports = { simulate, lcg };
if (require.main === module) {
  const rows = [];
  for (const opp of OPPONENTS) {
    for (const [label, mult, acc] of [['perfect 1.15x',1.15,1],['perfect 1.0x',1.0,1],['95% @1.2x',1.2,.95],['90% @1.2x',1.2,.90],['sloppy 70% @2x',2,.70],['perfect 0.8x',.8,1],['perfect 0.6x',.6,1],['perfect 1.4x',1.4,1]]) {
      const r = simulate(opp, opp.target*mult, acc);
      rows.push(`${opp.name.padEnd(14)} ${label.padEnd(15)} -> ${String(r.winner).padEnd(6)} ${r.seconds.toFixed(0).padStart(4)}s  HP p${r.f.playerHP.toFixed(0)} o${r.f.oppHP.toFixed(0)} best${r.f.bestCombo}`);
    }
  }
  console.log(rows.join('\n'));
}
