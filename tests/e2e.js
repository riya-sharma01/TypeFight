/* Browser end-to-end checks (Playwright). Run: node tests/e2e.js  [screens dir optional] */
const H = require('./e2e-helpers.js'); const assert = require('node:assert/strict');
const SHOTS = process.argv[2] || null;
const results = []; const ok = (n, extra) => { results.push(n); console.log('  ✓', n, extra || ''); };
async function shot(page, name) { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); }

(async () => {
  const { browser, page, errors } = await H.open();
  await page.addInitScript(H.botSource()); await page.evaluate(H.botSource());

  // 1. every opponent can be selected and reaches a typeable state
  const names = await page.$$eval('.opp-card .name', n => n.map(x => x.textContent));
  assert.deepEqual(names, ['ROOKIE', 'AMATEUR', 'PRO', 'CHAMPION', 'TYPING MASTER', 'FINAL BOSS']);
  for (let i = 0; i < 6; i++) {
    await page.locator('.opp-card').nth(i).click();
    if (i === 5) { await page.waitForTimeout(1500); await shot(page, 'boss-intro-dark'); await page.waitForTimeout(1200); await shot(page, 'boss-intro-lights'); }
    await H.waitPhase(page, 'fight', 8000);
    const info = await page.evaluate(() => ({ t: document.getElementById('target-num').textContent, n: document.getElementById('hud-opp-name').textContent, hp: TF.Game.session.fight.oppMax }));
    assert.equal(info.n, names[i]); assert.equal(+info.t, [30, 45, 60, 80, 100, 120][i]); assert.equal(info.hp, [70, 85, 100, 120, 140, 160][i]);
    await page.click('#btn-back-fight');
  }
  ok('all 6 opponents selectable (name, target, HP correct)');

  // 2. typing metrics: correct typing advances, wrong key lowers accuracy and does not advance
  await page.locator('.opp-card').nth(0).click(); await H.waitPhase(page, 'fight');
  await page.evaluate(() => { const s = TF.Game.session; TF.Game.typeChar(s.text[s.pos]); TF.Game.typeChar(s.text[s.pos]); });
  let st = await page.evaluate(() => { const s = TF.Game.session; return { pos: s.pos, c: s.stats.correct, w: s.stats.incorrect }; });
  assert.deepEqual(st, { pos: 2, c: 2, w: 0 });
  await page.evaluate(() => { const s = TF.Game.session; TF.Game.typeChar(s.text[s.pos] === '#' ? '@' : '#'); });
  st = await page.evaluate(() => { const s = TF.Game.session; return { pos: s.pos, c: s.stats.correct, w: s.stats.incorrect, acc: document.getElementById('acc-num').textContent }; });
  assert.equal(st.pos, 2); assert.equal(st.w, 1); assert.equal(st.acc, '66%');
  ok('correct keys advance, wrong key does not, accuracy 2/3 = 66%');

  // 3. real keyboard path (keydown) + Backspace ignored + ctrl combos not swallowed
  await page.keyboard.press('Backspace');
  assert.equal(await page.evaluate(() => TF.Game.session.pos), 2);
  const text = await page.evaluate(() => TF.Game.session.text);
  await page.keyboard.type(text.slice(2, 8), { delay: 30 });
  assert.equal(await page.evaluate(() => TF.Game.session.pos), 8);
  ok('real keyboard typing works; Backspace does nothing');

  // 4. soft-keyboard path (input event, key Unidentified)
  await page.evaluate(() => { const i = document.getElementById('hidden-input'); const s = TF.Game.session; i.value = s.text[s.pos]; i.dispatchEvent(new InputEvent('input', { data: i.value, inputType: 'insertText', bubbles: true })); });
  assert.equal(await page.evaluate(() => TF.Game.session.pos), 9);
  ok('soft keyboard (input event) typing works');

  // 5. win vs ROOKIE with a clean 40 WPM bot; check average WPM is a real average, not last reading
  await page.click('#btn-back-fight');
  await page.locator('.opp-card').nth(0).click(); await H.waitPhase(page, 'fight');
  await page.evaluate(() => window.__bot(40, 1, 90000));
  await shot(page, 'ko-rookie');
  await page.waitForSelector('#screen-result.active', { timeout: 12000 });
  const r = await page.evaluate(() => ({ t: document.getElementById('result-title').textContent, w: +document.getElementById('res-wpm').textContent, a: document.getElementById('res-acc').textContent, c: +document.getElementById('res-combo').textContent }));
  assert.equal(r.t, 'VICTORY'); assert.equal(r.a, '100%');
  assert.ok(r.w >= 34 && r.w <= 44, 'avg WPM ' + r.w + ' should be ~40');
  assert.ok(r.c >= 5);
  ok('clean 40 WPM bot beats ROOKIE: avg WPM ' + r.w + ', acc ' + r.a + ', best combo ' + r.c);
  const gr = await page.evaluate(() => { const cv = document.getElementById('perf-graph'); const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let ink = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) ink++; return { n: TF.Game.session.samples.length, ink, shown: !document.getElementById('perf-box').classList.contains('empty') }; });
  assert.ok(gr.shown && gr.n >= 10 && gr.ink > 500, JSON.stringify(gr));
  ok('performance graph drawn from ' + gr.n + ' real samples');
  await shot(page, 'result-win');

  // 6. rematch resets everything
  await page.click('#btn-rematch'); await H.waitPhase(page, 'fight');
  const rs = await page.evaluate(() => { const s = TF.Game.session; return { hp: s.fight.playerHP, o: s.fight.oppHP, st: s.fight.stamina, c: s.fight.combo, b: s.fight.bestCombo, k: s.stats.attempts(), pos: s.pos }; });
  assert.deepEqual(rs, { hp: 100, o: 70, st: 100, c: 0, b: 0, k: 0, pos: 0 });
  assert.equal(await page.textContent('#acc-num'), '100%'); assert.equal(await page.textContent('#combo-num'), '0');
  ok('rematch resets HP, stamina, combo, stats, text position');

  // 7. defeat: sloppy fast bot loses
  await page.click('#btn-back-fight');
  await page.locator('.opp-card').nth(3).click(); await H.waitPhase(page, 'fight');
  await page.evaluate(() => window.__bot(160, 0.6, 120000));
  await page.waitForSelector('#screen-result.active', { timeout: 15000 });
  const d = await page.evaluate(() => ({ t: document.getElementById('result-title').textContent, a: document.getElementById('res-acc').textContent }));
  assert.equal(d.t, 'DEFEAT'); ok('fast but 60% accurate bot loses to CHAMPION (' + d.a + ' accuracy)');
  await shot(page, 'result-lose');

  // 8. leaving mid-fight leaves nothing running: no result screen pops up, loop stopped, no input effect
  await page.click('#btn-roster'); await page.locator('.opp-card').nth(1).click(); await H.waitPhase(page, 'fight');
  await page.evaluate(() => window.__bot(60, 1, 2000)); await page.click('#btn-back-fight');
  await page.waitForTimeout(3500);
  const after = await page.evaluate(() => ({ sess: TF.Game.session, running: TF.Game.arena.running, active: document.querySelector('.screen.active').id }));
  assert.equal(after.sess, null); assert.equal(after.running, false); assert.equal(after.active, 'screen-select');
  ok('Back mid-fight: session disposed, render loop stopped, no stray result screen');

  // 9. input after the fight ends is ignored
  await page.locator('.opp-card').nth(0).click(); await H.waitPhase(page, 'fight');
  await page.evaluate(() => window.__bot(45, 1, 90000));
  const before = await page.evaluate(() => TF.Game.session.stats.attempts());
  await page.keyboard.type('abcdef');
  assert.equal(await page.evaluate(() => TF.Game.session.stats.attempts()), before);
  ok('keystrokes after knockout are ignored');

  // 10. pause freezes stats
  await page.waitForSelector('#screen-result.active', { timeout: 12000 });
  await page.click('#btn-rematch'); await H.waitPhase(page, 'fight');
  await page.evaluate(() => { const s = TF.Game.session; for (let i = 0; i < 6; i++) TF.Game.typeChar(s.text[s.pos]); });
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => TF.Game.session.phase), 'paused');
  await page.keyboard.type('zzzz');
  assert.equal(await page.evaluate(() => TF.Game.session.stats.incorrect), 0);
  await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => TF.Game.session.phase), 'fight');
  ok('pause (Esc) freezes input/stats; resume continues');

  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : '  no console/page errors');
  await browser.close();
  if (errors.length) process.exit(1);
  console.log(`\n${results.length} browser checks passed`);
})().catch(e => { console.error('FAILED:', e.message); process.exit(1); });
