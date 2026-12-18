/* Balance guarantees, measured with a deterministic bot (see tests/sim.js). */
const test = require('node:test'); const assert = require('node:assert/strict');
const { simulate } = require('./sim.js'); const { OPPONENTS } = require('../js/data.js');

for (const opp of OPPONENTS) {
  test(`${opp.name}: clean typing 15% over target wins`, () => assert.equal(simulate(opp, opp.target * 1.15, 1).winner, 'player'));
  test(`${opp.name}: typing 40% over target wins faster than 15% over`, () => assert.ok(simulate(opp, opp.target * 1.4, 1).seconds < simulate(opp, opp.target * 1.15, 1).seconds));
  test(`${opp.name}: perfect typing well under target loses (0.6x)`, () => assert.equal(simulate(opp, opp.target * 0.6, 1).winner, 'opp'));
  test(`${opp.name}: sloppy speed does not win (2x target at 70% accuracy)`, () => assert.equal(simulate(opp, opp.target * 2, 0.7).winner, 'opp'));
  test(`${opp.name}: 90% accuracy at 1.2x target does not win`, () => assert.notEqual(simulate(opp, opp.target * 1.2, 0.9).winner, 'player'));
  test(`${opp.name}: results are repeatable`, () => { const a = simulate(opp, opp.target * 1.1, 0.96, { seed: 9 }), b = simulate(opp, opp.target * 1.1, 0.96, { seed: 9 }); assert.equal(a.f.oppHP, b.f.oppHP); assert.equal(a.f.playerHP, b.f.playerHP); });
}
test('difficulty climbs: 95% accuracy at 1.2x target wins early but not at the top', () => {
  const w = OPPONENTS.map(o => simulate(o, o.target * 1.2, 0.95).winner === 'player');
  assert.equal(w[0], true); assert.equal(w[5], false);
  // monotone: once a tier is lost, no harder tier is won
  const firstLoss = w.indexOf(false); assert.ok(w.slice(firstLoss).every(x => !x));
});
test('accuracy matters more than raw speed for the same effort', () => {
  const o = OPPONENTS[1];
  const clean = simulate(o, o.target * 1.1, 1), sloppy = simulate(o, o.target * 1.5, 0.8);
  assert.equal(clean.winner, 'player'); assert.notEqual(sloppy.winner, 'player');
});
test('fights last a sensible time for a clean 15%-over player (30-110s)', () => {
  for (const o of OPPONENTS) { const s = simulate(o, o.target * 1.15, 1).seconds; assert.ok(s >= 30 && s <= 110, o.name + ' ' + s); }
});
