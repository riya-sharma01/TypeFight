const test = require('node:test'); const assert = require('node:assert/strict');
const { Fighter } = require('../js/fighter.js'); const { PX, OX, GROUND } = require('../js/arena.js');
const { OPPONENTS } = require('../js/data.js');

// At the contact frame of every punch, the attacking glove must be on the defender's
// head or torso (so a punch visibly connects), for every opponent in both directions.
function atImpact(attacker, defender, clip) {
  attacker.reset(); defender.reset();
  attacker.play(clip);
  let hit = null;
  for (let t = 0; t < 900 && !hit; t += 8) {
    attacker.clipT >= 0; attacker.update(8); defender.update(8);
    if (attacker.fired) hit = true;
  }
  const g = attacker.anchor(attacker.rearFront ? 'glove-r' : 'glove-l');
  const head = defender.anchor('head'), body = defender.anchor('body');
  return Math.min(Math.hypot(g.x - head.x, g.y - head.y), Math.hypot(g.x - body.x, g.y - body.y));
}
for (const opp of OPPONENTS) {
  for (const clip of ['jab', 'cross', 'strong']) {
    test(`player ${clip} connects with ${opp.name}`, () => {
      const p = new Fighter('player', 1), o = new Fighter(opp.look, -1);
      p.x = PX; o.x = OX + Math.round((o.scale - 1) * 130); p.groundY = o.groundY = GROUND;
      const d = atImpact(p, o, clip);
      assert.ok(d < 40 * o.scale, `glove ${d.toFixed(1)}px from target`);
    });
  }
  for (const clip of ['jab', 'cross', 'strong', 'slam']) {
    test(`${opp.name} ${clip} connects with player`, () => {
      const p = new Fighter('player', 1), o = new Fighter(opp.look, -1);
      p.x = PX; o.x = OX + Math.round((o.scale - 1) * 130); p.groundY = o.groundY = GROUND;
      const d = atImpact(o, p, clip);
      assert.ok(d < 40 * o.scale, `glove ${d.toFixed(1)}px from target`);
    });
  }
}
