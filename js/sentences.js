/* TypeFight – procedural sentence generator (same word banks / templates as v4). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.TF = root.TF || {}; root.TF.Sentences = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var SUBJECTS = ["the boxer","the champion","every fighter","the trainer","the crowd","your opponent","the rookie","the underdog","the veteran","the coach","the announcer","the challenger","the referee","your rival","the gym","a true champion"];
  var VERBS = ["respects","trusts","chases","tests","rewards","remembers","ignores","doubts","celebrates","challenges","studies","counts","forgives","fears","admires","outlasts","punishes","measures","values","protects"];
  var OBJECTS = ["speed","focus","discipline","every mistake","clean technique","raw power","quiet confidence","steady breathing","a calm mind","sharp timing","real effort","fast hands","smart footwork","the final round","every clean punch","a strong jab","perfect balance","total silence","pure instinct","hard work","fresh legs","a sharp mind","true grit","a steady pace"];
  var ADJECTIVES = ["quick","calm","steady","fearless","patient","relentless","focused","confident","disciplined","sharp","tireless","fluid","precise","stubborn","humble"];

  /** Create a generator. `rng` is injectable (defaults to Math.random) for tests. */
  function createGenerator(rng) {
    rng = rng || Math.random;
    var recent = [];
    function pick(a) { return a[Math.floor(rng() * a.length)]; }
    function two(a) {
      var x = pick(a), y = pick(a), t = 0;
      while (y === x && t++ < 10) y = pick(a);
      return [x, y];
    }
    var T = [
      function () { return pick(SUBJECTS) + ' ' + pick(VERBS) + ' ' + pick(OBJECTS); },
      function () { return pick(SUBJECTS) + ' never ' + pick(VERBS) + ' ' + pick(OBJECTS); },
      function () { var o = two(OBJECTS), a = two(ADJECTIVES); return 'only ' + a[0] + ' ' + o[0] + ' beats ' + a[1] + ' ' + o[1]; },
      function () { return pick(SUBJECTS) + ' ' + pick(VERBS) + ' ' + pick(ADJECTIVES) + ' ' + pick(OBJECTS); },
      function () { var o = two(OBJECTS); return 'champions know that ' + o[0] + ' beats ' + o[1]; },
      function () { var o = two(OBJECTS), a = two(ADJECTIVES); return a[0] + ' ' + o[0] + ' wins more than ' + a[1] + ' ' + o[1]; },
      function () { return pick(SUBJECTS) + ' always ' + pick(VERBS) + ' ' + pick(OBJECTS) + ' before the bell rings'; },
      function () { var o = two(OBJECTS); return 'keep ' + o[0] + ' and let ' + o[1] + ' follow'; },
      function () { return 'in this ring ' + pick(SUBJECTS) + ' only ' + pick(VERBS) + ' ' + pick(OBJECTS); },
      function () { return pick(ADJECTIVES) + ' hands and a ' + pick(ADJECTIVES) + ' mind win rounds'; }
    ];

    function injectNumbers(words) {
      var out = [];
      for (var i = 0; i < words.length; i++) {
        out.push(words[i]);
        if (i < words.length - 1 && rng() < 0.22) out.push(String(Math.floor(rng() * 900) + 10));
      }
      return out;
    }
    function injectPunctuation(words) {
      var out = words.map(function (w, i) {
        return (i > 0 && i < words.length - 1 && rng() < 0.18) ? w + ',' : w;
      });
      var enders = ['.', '.', '.', '!', '?'];
      out[out.length - 1] += enders[Math.floor(rng() * enders.length)];
      return out;
    }
    function injectMixedCase(words) {
      return words.map(function (w) { return rng() < 0.35 ? w.charAt(0).toUpperCase() + w.slice(1) : w; });
    }

    /** mode = {mixedCase, numbers, punctuation} */
    return function generate(mode) {
      mode = mode || {};
      var s, tries = 0;
      do { s = pick(T)(); tries++; } while (recent.indexOf(s) !== -1 && tries < 25);
      recent.push(s); if (recent.length > 20) recent.shift();
      var w = s.split(' ');
      if (mode.numbers) w = injectNumbers(w);
      if (mode.punctuation) w = injectPunctuation(w);
      if (mode.mixedCase) w = injectMixedCase(w);
      return w.join(' ');
    };
  }
  return { createGenerator: createGenerator };
});
