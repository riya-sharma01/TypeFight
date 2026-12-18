/* TypeFight – static game data (opponent roster). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.TF = root.TF || {}; root.TF.Data = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // name / rank / target / hp / boss are the original roster values (unchanged).
  // power  = how hard this opponent hits back
  // fightMin = minutes a *perfect* player at exactly target pace would need (see combat.js)
  var OPPONENTS = [
    { rank: 'Warm Up',    name: 'ROOKIE',        target: 30,  hp: 70,  boss: false, power: 0.70, fightMin: 1.00, look: 'rookie' },
    { rank: 'Contender',  name: 'AMATEUR',       target: 45,  hp: 85,  boss: false, power: 0.80, fightMin: 1.10, look: 'amateur' },
    { rank: 'Contender',  name: 'PRO',           target: 60,  hp: 100, boss: false, power: 0.90, fightMin: 1.20, look: 'pro' },
    { rank: 'Title Bout', name: 'CHAMPION',      target: 80,  hp: 120, boss: false, power: 1.00, fightMin: 1.30, look: 'champion' },
    { rank: 'Legendary',  name: 'TYPING MASTER', target: 100, hp: 140, boss: true,  power: 1.15, fightMin: 1.40, look: 'master' },
    { rank: '???',        name: 'FINAL BOSS',    target: 120, hp: 160, boss: true,  power: 1.30, fightMin: 1.50, look: 'finalboss' }
  ];
  return { OPPONENTS: OPPONENTS, PLAYER_HP: 100 };
});
