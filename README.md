# TYPEFIGHT

**Your keyboard is a pair of gloves.**

TypeFight is a browser-based typing boxing game where your typing speed and accuracy determine the outcome of every fight.

Choose an opponent, step into the ring, build combos, manage your stamina, and turn every completed word into a boxing exchange.

**[PLAY TYPEFIGHT](https://riya-sharma01.github.io/TypeFight/)**

---

## Screenshots

### Real-time combat
![TypeFight gameplay showing a strong hit](screenshots/gameplay-strong-hit.jpg)

### Build combos
![TypeFight gameplay showing a combo](screenshots/gameplay-combo.jpg)

### Accuracy matters
![TypeFight gameplay showing a sloppy hit](screenshots/gameplay-sloppy-hit.jpg)

### Fight results
![TypeFight victory results screen](screenshots/victory-screen.jpg)

---

## Features

- **Real-time combat:** Your typing speed determines your attacks.
- **Multiple opponents:** Challenge fighters with different difficulty levels.
- **Combo system:** Consecutive clean words build your damage bonus.
- **Accuracy-based combat:** Mistakes affect your attacks and combos.
- **Stamina management:** Maintain your pace throughout the fight.
- **Performance tracking:** View WPM, accuracy, combos and fight statistics after each match.

## How to Play

1. Choose an opponent.
2. Type the highlighted words to attack.
3. Maintain speed and accuracy to land stronger punches.
4. Manage your stamina and build combos.
5. Defeat your opponent before getting knocked out.

| Key | Action |
|---|---|
| `Esc` | Pause / Resume |
| `Enter` | Skip intro / knockout scene |

## Tech Stack

- HTML5, CSS3 and Vanilla JavaScript
- HTML5 Canvas
- Web Audio API
- Node.js for development and testing
- Playwright for end-to-end testing

## Run Locally

**Requirements:** Node.js 18+

```bash
git clone https://github.com/riya-sharma01/TypeFight.git
cd TypeFight
npm install
npm start
```

Open `http://localhost:8080` in your browser.

## Tests

```bash
npm test
npm run sim
npm run test:e2e
```

For browser tests, install Chromium first:

```bash
npx playwright install chromium
```

---

**Built with JavaScript, Canvas and a little fighting spirit.**

**TYPEFIGHT — Don't just type. Fight.**
