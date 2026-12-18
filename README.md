# TYPEFIGHT

**Your keyboard is a pair of gloves.** A typing-based boxing game that runs in the browser. No accounts, no network features, no dependencies.

## Play
Open `index.html` in a modern browser (or `npm start` and visit http://localhost:8080). Pick an opponent and type.
Controls: type the highlighted text · **Esc** pause · **Enter** skip an intro / knockout scene. There is no backspace.

## How a fight works
One completed word = one exchange. `r` = your live WPM / the opponent's target.

| r | result |
|---|--------|
| >= 1.00 | you punch (jab / cross; **strong** at >= 1.30 with a clean word) |
| 0.90 - 1.00 | guarded exchange, nothing lands |
| < 0.90 | the opponent hits you (harder the slower you are) |

Damage = word length x speed power (0.6x at target to 1.4x at 1.5x target) x **accuracy factor** (recent 30 keys: 70% or worse = 25%, 100% = full)
x **stamina factor** (50-100%) x **combo multiplier** (+5% per clean word, max +60%). A word containing a mistake is *sloppy*: 40% damage and no combo.
A mistake also breaks the combo, drains stamina, and gives the opponent a small counter (2-5 HP x their power, rate-limited).
Stop typing for 3.5 s and the opponent presses you. The first 4 s of a fight are a warm-up (no penalties).
The pace bar under the stats shows exactly which zone you are in. All constants live in `js/combat.js`.

Measurement (`js/typing.js`): WPM = correct chars / 5 / minutes. *Live* WPM uses a 5 s window (never shorter than 2.5 s). *Average* WPM
uses active typing time only (gaps > 2 s are idle and dropped; focus loss pauses the clock). Accuracy = correct / attempted, floored so one
mistake never shows 100%. Results use the same numbers as the HUD.

## Project layout
```
index.html  style.css
js/data.js        opponent roster
js/typing.js      WPM / accuracy engine (pure)
js/combat.js      damage model (pure, returns events)
js/sentences.js   procedural sentences + practice modes
js/fighter.js     jointed 2D boxer rig, clips, looks
js/arena.js       canvas arena: ring, ropes, crowd, lights, effects
js/audio.js       Web Audio sound + ambience + mute
js/game.js        screens, input, HUD, event -> animation wiring
tests/            node:test unit + balance tests, Playwright e2e
legacy/           the old, unused React port (not loaded)
docs/AUDIT.md     what was wrong with v4
```
Scripts are plain `<script>`s sharing a `window.TF` namespace (so it still works from `file://`) and are `require()`-able in Node for tests.

## Tests
```
npm test            # 114 unit + balance tests, no dependencies (Node 18+)
npm run sim         # prints a win/lose table for bot players vs every opponent
npm run test:e2e    # browser checks; needs Playwright (npm i -D playwright && npx playwright install chromium)
```

## Deploy
It is a static site: upload `index.html`, `style.css` and `js/` to any static host (GitHub Pages, Netlify, S3...). `tests/`, `docs/` and `legacy/` are not needed.
