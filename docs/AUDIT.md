# Phase 1 audit of TypeFight v4 (before the upgrade)

Loaded by `index.html`: `style.css` and `script.js` only. `TypeFight.jsx` is **not loaded** by anything. It is an
alternate React port of the same logic (same formulas, same bugs). It is kept, unchanged, in `legacy/`.

## Defects found in `script.js`

| # | Area | Problem |
|---|------|---------|
| 1 | WPM | The "average WPM" on the results screen was `currentWPM()`, i.e. the last 4-second rolling reading, not an average. |
| 2 | WPM | The rolling window had a 1s floor, so 5 quick characters at the start read ~60 WPM and a short burst read far above real speed. |
| 3 | WPM | The clock started on *any* keydown (Shift, arrows, Ctrl...). No handling of pauses, idle time or focus loss. |
| 4 | Accuracy | Rounded, so 1 mistake in 300 keys displayed 100%. |
| 5 | Combat | Accuracy had no influence on damage at all. Flat 5 HP per mistake regardless of how fast they were pressed: key-mashing stacked damage. |
| 6 | Combat | Damage per *word* ignored word length (a 1-letter word punched as hard as a 12-letter one). |
| 7 | Combat | Combo bonus only ever triggered via ratio tiers, stamina only toggled a 50% penalty below 15%. Nothing between. |
| 8 | Combat | Slow start punished immediately: the first word was judged on a near-empty rolling window. |
| 9 | Input | `e.key.length !== 1` filter meant **Android soft keyboards (key = "Unidentified") could not type at all**. |
| 10 | Input | `Ctrl+R`, `Ctrl+C`... with a single-character key were `preventDefault`ed (browser shortcuts swallowed). Held keys auto-repeated punches. |
| 11 | Timers | Raw `setTimeout`s (hit animation, result screen) were never cancelled. Pressing Back inside the 900 ms KO delay still popped the result screen. A global `setInterval` ran forever. |
| 12 | State | A fight ending left the input live; late keystrokes still touched state. |
| 13 | Visual | One CSS rectangle "ring", divs for fighters, animation state tracked with class toggles + timeouts that could overlap and strand a fighter in a pose. |
| 14 | Sound | Master gain x2.2 with a hard compressor (harsh). No mute, no ambience, identical samples each hit. |

## Not changed on purpose
Opponent names, ranks, targets and HP; the procedural sentence generator and the three combinable practice modes;
rematch; keyboard-only play; no accounts, rankings or online features.
