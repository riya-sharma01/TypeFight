# TYPEFIGHT

**Your keyboard is a pair of gloves.**

TypeFight is a browser-based typing boxing game where your typing speed and accuracy determine the outcome of every fight. Challenge opponents, build combos, manage stamina, and turn every completed word into a boxing exchange.

No accounts. No backend. No external runtime dependencies.

## Play the Game

**[Play TypeFight](https://riya-sharma01.github.io/TypeFight/)**

Run locally:

```bash
npm install
npm start
```

Open `http://localhost:8080`, choose an opponent, and start typing.

### Screenshots

#### Fight in real time

![TypeFight gameplay showing a strong hit](screenshots/gameplay-strong-hit.jpg)

#### Build combos

![TypeFight gameplay showing a combo](screenshots/gameplay-combo.jpg)

#### Accuracy matters

![TypeFight gameplay showing a sloppy hit](screenshots/gameplay-sloppy-hit.jpg)

#### Victory screen

![TypeFight victory results screen](screenshots/victory-screen.jpg)

## Controls

| Input | Action |
|---|---|
| Type highlighted text | Fight |
| `Esc` | Pause or resume |
| `Enter` | Skip intro or knockout scene |
| Backspace | Not available |

## How the Combat System Works

Every completed word represents one exchange between you and your opponent.

Your performance is measured using a ratio:

**Performance Ratio (r) = Your Live WPM / Opponent's Target WPM**

This ratio determines the outcome of each exchange:

| Performance Ratio | Combat Outcome |
|---|---|
| `r >= 1.30` | Strong punch with a clean word |
| `1.00 <= r < 1.30` | Jab or cross |
| `0.90 <= r < 1.00` | Guarded exchange; neither fighter lands a hit |
| `r < 0.90` | Opponent lands a hit; lower typing speed means harder hits |

A higher performance ratio means you are typing faster relative to your opponent's target speed, giving you a better chance of landing stronger attacks.

### Damage Calculation

Damage depends on several factors:

- **Word length:** Longer words contribute more damage.
- **Typing speed:** Speed power ranges from 0.6x at target speed to 1.4x at 1.5x target speed.
- **Accuracy:** Based on the most recent 30 keystrokes. Accuracy of 70% or lower reduces the damage factor to 25%; 100% accuracy gives full damage.
- **Stamina:** Damage multiplier ranges from 50% to 100%.
- **Combos:** Every consecutive clean word adds 5%, up to a maximum of 60%.

A word containing a mistake is considered sloppy: it deals 40% damage and does not increase the combo.

Mistakes also break combos, drain stamina, and trigger a small opponent counterattack (2–5 HP multiplied by opponent power, subject to rate limiting).

If you stop typing for 3.5 seconds, your opponent presses you. The first 4 seconds of a fight are a warm-up period with no penalties.

The pace indicator below the combat stats shows your current performance zone.

Combat rules and balancing constants are maintained in `js/combat.js`.

## Typing Measurement

Implemented in `js/typing.js`.

| Metric | Calculation |
|---|---|
| WPM | Correct characters / 5 / elapsed minutes |
| Live WPM | Rolling 5-second window, never shorter than 2.5 seconds |
| Average WPM | Based on active typing time |
| Accuracy | Correct keystrokes / attempted keystrokes |

Additional rules:

- Idle gaps longer than 2 seconds are excluded from average WPM.
- Losing browser focus pauses the typing clock.
- Accuracy is floored so a typing mistake cannot result in 100% accuracy.
- Results use the same measurements as the in-game HUD.

## Project Architecture

```text
TYPEFIGHT/
│
├── index.html
├── style.css
│
├── js/
│   ├── data.js          # Opponent roster
│   ├── typing.js        # WPM and accuracy engine
│   ├── combat.js        # Combat and damage calculations
│   ├── sentences.js     # Procedural sentences and practice modes
│   ├── fighter.js       # 2D boxer rig, animations and appearances
│   ├── arena.js         # Canvas arena, crowd and visual effects
│   ├── audio.js         # Web Audio effects, ambience and mute
│   └── game.js          # Game flow, input, HUD and animations
│
├── tests/               # Unit, balance and browser tests
├── docs/
│   └── AUDIT.md         # V4 architecture and implementation audit
├── legacy/
│   └── TypeFight.jsx    # Previous unused React implementation
│
└── screenshots/         # README gameplay screenshots
```

### Architecture Highlights

- **Modular design:** Typing, combat, fighters, arena, audio, and game flow are separated into modules.
- **Shared namespace:** Browser scripts communicate through `window.TF`.
- **Node.js compatibility:** Core modules can be loaded using `require()` for automated tests.
- **No framework runtime:** Built using plain JavaScript.
- **Canvas rendering:** Fighters, arena, and combat effects use HTML5 Canvas.
- **Procedural audio:** Sound effects and ambience use the Web Audio API.

The architecture supports running directly from `file://` without requiring a backend server.

## Testing and Simulation

```bash
# Unit and balance tests
npm test

# Simulate fights against every opponent
npm run sim

# Browser-based end-to-end tests
npm run test:e2e
```

- `npm test` runs 114 unit and balance tests (Node.js 18+).
- `npm run sim` simulates bot players against every opponent and prints win/loss results.
- `npm run test:e2e` runs browser checks using Playwright.

For browser tests:

```bash
npm install
npx playwright install chromium
npm run test:e2e
```

## Deployment

TypeFight is a static browser application and does not require backend infrastructure.

It can be deployed using GitHub Pages, Netlify, or Amazon S3 static website hosting.

Required deployment files:

```text
index.html
style.css
js/
```

## Built With

- HTML5
- CSS3
- Vanilla JavaScript
- HTML5 Canvas
- Web Audio API
- Node.js
- Playwright

---

**TypeFight — Don't just type. Fight.**
