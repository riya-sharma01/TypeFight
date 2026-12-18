const test = require('node:test'); const assert = require('node:assert/strict');
const { createGenerator } = require('../js/sentences.js'); const { lcg } = require('./sim.js');
test('plain sentences are lowercase words only', () => {
  const g = createGenerator(lcg(1)); for (let i = 0; i < 200; i++) assert.match(g({}), /^[a-z ]+$/);
});
test('numbers mode injects digits; punctuation ends sentences; mixed case capitalises', () => {
  const g = createGenerator(lcg(2)); let digits = 0, caps = 0;
  for (let i = 0; i < 200; i++) { const s = g({ numbers: true }); if (/\d/.test(s)) digits++; }
  for (let i = 0; i < 200; i++) { const s = g({ punctuation: true }); assert.match(s, /[.!?]$/); }
  for (let i = 0; i < 200; i++) { if (/[A-Z]/.test(g({ mixedCase: true }))) caps++; }
  assert.ok(digits > 100); assert.ok(caps > 100);
});
test('all modes combine and never produce double spaces or empty text', () => {
  const g = createGenerator(lcg(3)); for (let i = 0; i < 300; i++) { const s = g({ numbers: true, punctuation: true, mixedCase: true }); assert.ok(s.length > 5); assert.ok(!/  /.test(s)); }
});
test('recent sentences do not repeat back to back', () => {
  const g = createGenerator(lcg(4)); let prev = ''; for (let i = 0; i < 300; i++) { const s = g({}); assert.notEqual(s, prev); prev = s; }
});
