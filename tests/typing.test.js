const test = require('node:test'); const assert = require('node:assert/strict');
const { TypingStats, ROLLING_MS, IDLE_GAP_MS } = require('../js/typing.js');
const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

// types n correct chars at a steady pace of `wpm`, starting at t0; returns last timestamp
function typeAt(s, n, wpm, t0 = 0, ok = true) {
  const dt = 60000 / (wpm * 5); let t = t0;
  for (let i = 0; i < n; i++) { s.record(ok, t); t += dt; }
  return t - dt;
}

test('standard WPM: correct chars / 5 / minutes (steady 60 WPM over 60s = 60)', () => {
  const s = new TypingStats(); const end = typeAt(s, 301, 60);   // 301 keys span 60s
  near(s.averageWPM(), (301 / 5) / (end / 60000), 0.001); near(s.averageWPM(), 60.2, 0.1);
});
test('final average is a real average, not the last rolling reading', () => {
  const s = new TypingStats(); let t = typeAt(s, 100, 30);            // slow start
  t = typeAt(s, 400, 120, t + 60000 / 600);                          // fast finish
  const avg = s.averageWPM(), live = s.rollingWPM(t);
  assert.ok(live > 110, 'live ~120, got ' + live); assert.ok(avg < live - 20, `avg ${avg} must sit well below live ${live}`);
  assert.ok(avg > 70 && avg < 80, "avg " + avg);
});
test('rolling WPM is not inflated by an opening burst', () => {
  const s = new TypingStats(); typeAt(s, 10, 200, 0);                  // 10 keys in ~0.3s at 200 WPM
  assert.ok(s.rollingWPM(300) < 60, 'burst read ' + s.rollingWPM(300));
});
test('rolling WPM tracks steady typing once the window is full', () => {
  const s = new TypingStats(); const end = typeAt(s, 250, 60); near(s.rollingWPM(end), 60, 3);
});
test('idle time is not counted in average WPM', () => {
  const a = new TypingStats(), b = new TypingStats();
  const t = typeAt(a, 100, 60); typeAt(b, 100, 60);
  typeAt(a, 100, 60, t + 30000);       // 30s idle gap, then 100 more
  typeAt(b, 100, 60, t + 200);         // same keys, no gap
  near(a.averageWPM(), b.averageWPM(), 1.5);
  assert.ok(a.activeMs < 40000);
});
test('a gap just under the idle limit still counts as typing', () => {
  const s = new TypingStats(); s.record(true, 0); s.record(true, IDLE_GAP_MS); assert.equal(s.activeMs, IDLE_GAP_MS);
  s.record(true, IDLE_GAP_MS * 2 + 1); assert.equal(s.activeMs, IDLE_GAP_MS);   // 2001ms gap dropped
});
test('incorrect keys never count as progress', () => {
  const s = new TypingStats(); typeAt(s, 50, 60, 0, false); assert.equal(s.correct, 0); assert.equal(s.averageWPM(), 0); assert.equal(s.rollingWPM(5000), 0);
});
test('accuracy = correct / attempted', () => {
  const s = new TypingStats(); assert.equal(s.accuracy(), 100);
  for (let i = 0; i < 9; i++) s.record(true, i * 100); s.record(false, 900); near(s.accuracy(), 90);
  assert.equal(s.attempts(), 10); assert.equal(s.accuracyDisplay(), 90);
});
test('a mistake can never display as 100%, and accuracy only rises by correct keys', () => {
  const s = new TypingStats(); for (let i = 0; i < 999; i++) s.record(true, i * 50); s.record(false, 50000);
  assert.equal(s.accuracyDisplay(), 99); const a = s.accuracy();
  s.record(false, 50100); assert.ok(s.accuracy() < a);
  s.record(true, 50200); assert.ok(s.accuracy() > 0 && s.accuracy() < 100);
});
test('rolling window forgets old keys', () => {
  const s = new TypingStats(); const end = typeAt(s, 100, 60); assert.equal(s.rollingWPM(end + ROLLING_MS + 1000), 0);
});
test('pause/resume hides the pause from stats', () => {
  const s = new TypingStats(); let t = typeAt(s, 50, 60); const before = s.rollingWPM(t);
  s.pause(t); s.resume(t + 60000); near(s.rollingWPM(t + 60000), before, 0.5);
  s.record(true, t + 60000 + 200); assert.ok(s.activeMs < 60000);
});
test('stats survive sentence transitions (no reset API is called between sentences)', () => {
  const s = new TypingStats(); typeAt(s, 40, 60); const c = s.correct; typeAt(s, 40, 60, 40 * 200); assert.equal(s.correct, c + 40);
});
test('reset clears everything', () => {
  const s = new TypingStats(); typeAt(s, 20, 60); s.record(false, 9999); s.reset();
  assert.deepEqual([s.correct, s.incorrect, s.activeMs, s.firstKeyAt], [0, 0, 0, null]);
});
