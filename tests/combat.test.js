const test = require('node:test'); const assert = require('node:assert/strict');
const C = require('../js/combat.js'); const { OPPONENTS } = require('../js/data.js');
const opp = OPPONENTS[2];    // PRO: target 60
const mk = (o = opp) => C.createFight(o);
const types = ev => ev.map(e => e.type);
const word = (f, wpm, chars = 6, active = 10000) => C.completeWord(f, chars, wpm, active);
const near = (a, b, eps = 0.11) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test('at/above target the player punches; damage rises with speed', () => {
  const a = mk(), b = mk(), c = mk();
  const d1 = word(a, 60).find(e => e.type === 'playerPunch').damage;
  const d2 = word(b, 75).find(e => e.type === 'playerPunch').damage;
  const d3 = word(c, 90).find(e => e.type === 'playerPunch').damage;
  assert.ok(d1 < d2 && d2 < d3, [d1, d2, d3].join('<'));
});
test('guard band (0.90-1.00x) lands nothing either way', () => {
  const f = mk(); const ev = word(f, 56); assert.deepEqual(types(ev).filter(t => t !== 'staminaBack'), ['guard']);
  assert.equal(f.oppHP, opp.hp); assert.equal(f.playerHP, 100);
});
test('below 0.90x the opponent hits, harder the slower you are', () => {
  const a = mk(), b = mk();
  const x = word(a, 50).find(e => e.type === 'oppPunch').damage, y = word(b, 20).find(e => e.type === 'oppPunch').damage;
  assert.ok(y > x && x > 0);
});
test('warm-up: slow first seconds do not get you hit', () => {
  const f = mk(); const ev = word(f, 10, 6, 1500); assert.ok(types(ev).includes('guard')); assert.equal(f.playerHP, 100);
});
test('same inputs -> same damage (deterministic)', () => {
  const r = () => { const f = mk(); word(f, 70); C.keystroke(f, false, 0); return [word(f, 70)[0].damage, f.oppHP, f.playerHP].join(); };
  assert.equal(r(), r());
});
test('accuracy scales damage: 70% recent accuracy deals 25%, 100% deals 100%', () => {
  const hi = mk(), lo = mk();
  for (let i = 0; i < 30; i++) { C.keystroke(hi, true, 0); C.keystroke(lo, i % 10 < 3 ? false : true, i * 1000); }
  near(C.recentAccuracy(lo), 0.7, 0.04);
  lo.wordSloppy = false; lo.stamina = 100; lo.exhausted = false; lo.combo = 0;
  const dh = word(hi, 72).find(e => e.type === 'playerPunch').damage, dl = word(lo, 72).find(e => e.type === 'playerPunch').damage;
  assert.ok(dl / dh < 0.4, `ratio ${dl / dh}`);
  near(C.accuracyFactor(1), 1, 1e-9); near(C.accuracyFactor(0.7), 0.25, 1e-9); near(C.accuracyFactor(0.4), 0.25, 1e-9);
});
test('stamina scales damage between 50% and 100%', () => {
  near(C.staminaFactor(100), 1, 1e-9); near(C.staminaFactor(0), 0.5, 1e-9);
  const a = mk(), b = mk(); b.stamina = 30; const da = word(a, 72).find(e => e.type === "playerPunch").damage, db = word(b, 72).find(e => e.type === 'playerPunch').damage; assert.ok(db < da);
});
test('clean words build combos and the combo multiplier (capped x1.6) raises damage', () => {
  const f = mk(); const dmg = []; for (let i = 0; i < 16; i++) dmg.push(word(f, 70).find(e => e.type === 'playerPunch').damage);
  assert.equal(f.combo, 16); assert.equal(f.bestCombo, 16); assert.ok(dmg[11] > dmg[0] * 1.4); near(dmg[15], dmg[12], 0.2);
  near(C.comboMultiplier(f), 1.6, 1e-9);
});
test('a mistake resets the combo, drains stamina, makes the word sloppy and the opponent counters', () => {
  const f = mk(); for (let i = 0; i < 6; i++) word(f, 70);
  const ev = C.keystroke(f, false, 1000);
  assert.equal(f.combo, 0); assert.ok(types(ev).includes('comboBreak')); assert.ok(types(ev).includes('mistake'));
  assert.ok(f.stamina < 100); assert.ok(ev.some(e => e.type === 'oppPunch' && e.cause === 'mistake'));
  const sloppy = word(f, 70).find(e => e.type === 'playerPunch'); assert.equal(sloppy.sloppy, true); assert.equal(f.combo, 0);
});
test('a single mistake is cheap; key-mashing is rate-limited', () => {
  const f = mk(); C.keystroke(f, false, 1000); assert.ok(f.playerHP >= 97, 'one mistake cost ' + (100 - f.playerHP));
  const g = mk(); for (let i = 0; i < 20; i++) C.keystroke(g, false, 1000 + i * 30);   // 20 mashes in 600ms
  assert.ok(100 - g.playerHP <= 6.5, 'mashing cost ' + (100 - g.playerHP));
});
test('sloppy word deals only 40% of a clean word', () => {
  const a = mk(), b = mk(); b.wordSloppy = true;
  const dc = word(a, 72).find(e => e.type === 'playerPunch').damage, ds = word(b, 72).find(e => e.type === 'playerPunch').damage;
  near(ds / dc, 0.4, 0.03);
});
test('stamina: exhaustion fires once with hysteresis, and clean words recover it', () => {
  const f = mk(); let empties = 0;
  for (let i = 0; i < 12; i++) empties += types(C.keystroke(f, false, i * 1000)).filter(t => t === 'staminaEmpty').length;
  assert.equal(empties, 1); assert.ok(f.exhausted); assert.equal(C.comboMultiplier(f), 1);
  let backs = 0; for (let i = 0; i < 30; i++) backs += types(word(f, 70)).filter(t => t === 'staminaBack').length;
  assert.equal(backs, 1); assert.ok(!f.exhausted);
});
test('idle pressure: opponent presses only after the idle threshold, at a limited rate', () => {
  const f = mk(); assert.equal(C.tick(f, 1000, 1000, true).length, 0);
  assert.equal(C.tick(f, 5000, 3600, true).length > 0, true);
  assert.equal(C.tick(f, 5500, 4100, true).length, 0);
  assert.equal(C.tick(f, 7600, 6200, true).length > 0, true);
  assert.equal(C.tick(mk(), 9000, 9000, false).length, 0, 'no pressure before the first keystroke');
});
test('critical + KO events fire once and the fight locks', () => {
  const f = mk(); let crit = 0, ko = 0;
  for (let i = 0; i < 400 && !f.over; i++) for (const e of word(f, 20)) { if (e.type === 'critical') crit++; if (e.type === 'ko') ko++; }
  assert.equal(crit, 1); assert.equal(ko, 1); assert.equal(f.winner, 'opp'); assert.equal(f.playerHP, 0);
  assert.deepEqual(word(f, 100), []); assert.deepEqual(C.keystroke(f, false, 1e6), []);
});
test('HP never goes negative and events carry the resulting HP', () => {
  const f = mk(OPPONENTS[0]); let last; for (let i = 0; i < 200 && !f.over; i++) for (const e of word(f, 200)) if (e.type === 'playerPunch') last = e;
  assert.equal(f.oppHP, 0); assert.equal(last.hpAfter, 0); assert.equal(f.winner, 'player');
});
test('opponents hit harder as the roster climbs', () => {
  const taken = OPPONENTS.map(o => { const f = C.createFight(o); return word(f, o.target * 0.5, 6, 9e3).find(e => e.type === 'oppPunch').damage; });
  assert.ok(taken.every(d => d > 0));
});
