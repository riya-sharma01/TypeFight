// Shared Playwright helpers (Playwright is an optional dev tool; not needed to play the game).
const path = require('path');
let chromium;
try { chromium = require('playwright').chromium; } catch (e) { chromium = require('/opt/npm-tools/node_modules/playwright').chromium; }
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
async function open(opts = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1100, height: 900 } }, opts));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(URL);
  return { browser, ctx, page, errors };
}
/** Type like a bot inside the page using real keydown events. Resolves with the final phase. */
function botSource() {
  return `window.__bot = function(wpm, acc, maxMs){ return new Promise(function(res){
    var t0 = performance.now(), dt = 60000/(wpm*5), n = 0;
    (function step(){
      var s = TF.Game.session;
      if (!s || s.phase === 'ending' || s.phase === 'result' || performance.now()-t0 > maxMs) return res(s && s.phase);
      if (s.phase === 'fight') {
        var ch = s.text[s.pos];
        if (Math.random() > acc) ch = (ch === 'q') ? 'z' : 'q';
        document.dispatchEvent(new KeyboardEvent('keydown', {key: ch, bubbles: true}));
      }
      setTimeout(step, dt);
    })();
  });};`;
}
async function waitPhase(page, phase, timeout = 8000) {
  await page.waitForFunction(p => TF.Game.session && TF.Game.session.phase === p, phase, { timeout });
}
module.exports = { open, botSource, waitPhase, URL };
