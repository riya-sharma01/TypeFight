/* TypeFight – typing statistics engine.
 * Pure logic, no DOM. Every method takes an explicit timestamp (ms) so it is
 * deterministic and unit-testable.
 *
 * Definitions
 *   WPM       = (correct characters / 5) / minutes   (spaces & punctuation count)
 *   Accuracy  = correct keystrokes / attempted keystrokes * 100
 *   Rolling   = live reading over the last ROLLING_MS (used for combat pressure)
 *   Average   = whole-fight reading over ACTIVE typing time (idle gaps removed)
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.TF = root.TF || {}; root.TF.Typing = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ROLLING_MS = 5000;     // live window
  var MIN_WINDOW_MS = 2500;  // floor for the live window: stops an opening burst reading 200+ WPM
  var IDLE_GAP_MS = 2000;    // a gap longer than this between keystrokes is idle, not typing
  var MIN_AVG_MS = 1000;     // floor for the average denominator (avoids divide-by-~0)

  function TypingStats() {
    this.reset();
  }

  TypingStats.prototype.reset = function () {
    this.correct = 0;
    this.incorrect = 0;
    this.firstKeyAt = null;
    this.lastKeyAt = null;
    this.activeMs = 0;
    this.events = [];        // timestamps of correct keystrokes inside the rolling window
    this.pausedAt = null;
  };

  /** Record one attempted keystroke. Returns the running totals. */
  TypingStats.prototype.record = function (ok, now) {
    if (this.pausedAt !== null) this.resume(now);
    if (this.firstKeyAt === null) this.firstKeyAt = now;
    if (this.lastKeyAt !== null) {
      var gap = now - this.lastKeyAt;
      if (gap <= IDLE_GAP_MS) this.activeMs += gap;   // idle gaps are dropped, not capped
    }
    this.lastKeyAt = now;
    if (ok) {
      this.correct++;
      this.events.push(now);
    } else {
      this.incorrect++;
    }
    this._trim(now);
  };

  TypingStats.prototype._trim = function (now) {
    var cutoff = now - ROLLING_MS, i = 0;
    while (i < this.events.length && this.events[i] < cutoff) i++;
    if (i > 0) this.events.splice(0, i);
  };

  TypingStats.prototype.attempts = function () { return this.correct + this.incorrect; };

  /** Accuracy as an exact percentage 0..100 (100 before the first keystroke). */
  TypingStats.prototype.accuracy = function () {
    var n = this.attempts();
    return n === 0 ? 100 : (this.correct / n) * 100;
  };

  /** Display accuracy: floored so a single mistake can never show "100%". */
  TypingStats.prototype.accuracyDisplay = function () {
    var a = this.accuracy();
    if (this.incorrect > 0 && a >= 100) return 99;
    return Math.floor(a + 1e-9);
  };

  /** Live WPM over the last ROLLING_MS. Idle time inside the window lowers it (live pressure). */
  TypingStats.prototype.rollingWPM = function (now) {
    if (this.firstKeyAt === null) return 0;
    if (this.pausedAt !== null) now = this.pausedAt;   // frozen while paused
    this._trim(now);
    var sinceStart = now - this.firstKeyAt;
    var span = Math.min(ROLLING_MS, Math.max(sinceStart, MIN_WINDOW_MS));
    var cutoff = now - span, n = 0;
    for (var i = this.events.length - 1; i >= 0; i--) {
      if (this.events[i] >= cutoff) n++; else break;
    }
    return (n / 5) / (span / 60000);
  };

  /** Whole-fight average WPM over active typing time. */
  TypingStats.prototype.averageWPM = function () {
    if (this.correct === 0) return 0;
    var ms = Math.max(this.activeMs, MIN_AVG_MS);
    return (this.correct / 5) / (ms / 60000);
  };

  TypingStats.prototype.pause = function (now) {
    if (this.pausedAt === null && this.firstKeyAt !== null) this.pausedAt = now;
  };

  /** Resume after focus loss: shift all stored timestamps so the pause is invisible. */
  TypingStats.prototype.resume = function (now) {
    if (this.pausedAt === null) return;
    var d = Math.max(0, now - this.pausedAt);
    this.firstKeyAt += d;
    if (this.lastKeyAt !== null) this.lastKeyAt += d;
    for (var i = 0; i < this.events.length; i++) this.events[i] += d;
    this.pausedAt = null;
  };

  return {
    TypingStats: TypingStats,
    ROLLING_MS: ROLLING_MS, MIN_WINDOW_MS: MIN_WINDOW_MS,
    IDLE_GAP_MS: IDLE_GAP_MS, MIN_AVG_MS: MIN_AVG_MS
  };
});
