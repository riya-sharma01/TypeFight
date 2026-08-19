import { useState, useRef, useEffect } from "react";

const OPPONENTS = [
  { rank: "Warm Up",    name: "ROOKIE",         target: 30,  hp: 70,  boss: false },
  { rank: "Contender",  name: "AMATEUR",        target: 45,  hp: 85,  boss: false },
  { rank: "Contender",  name: "PRO",            target: 60,  hp: 100, boss: false },
  { rank: "Title Bout", name: "CHAMPION",       target: 80,  hp: 120, boss: false },
  { rank: "Legendary",  name: "TYPING MASTER",  target: 100, hp: 140, boss: true },
  { rank: "???",        name: "FINAL BOSS",     target: 120, hp: 160, boss: true }
];

const SENTENCES = [
  "the quick brown fox jumps over the lazy dog",
  "practice does not make perfect it makes permanent",
  "speed without accuracy is just fast mistakes",
  "every champion was once a beginner who refused to quit",
  "keep your eyes on the screen and your fingers on the keys",
  "a steady rhythm beats a nervous burst every single time",
  "the ring rewards focus more than it rewards force",
  "breathe in between rounds and reset your hands",
  "small consistent gains turn into a knockout streak",
  "the bell rings and the only sound left is typing",
  "count your combo not your excuses",
  "champions are built one clean keystroke at a time",
  "fingers loose shoulders relaxed eyes forward",
  "a clean word lands harder than a rushed sentence",
  "pressure reveals whoever skipped their practice",
  "stay light on your feet and heavy on your hands",
  "the best fighters make speed look calm",
  "one bad habit can undo a hundred good reps",
  "confidence is built one accurate line at a time",
  "tired hands still have to find the right keys",
  "control the pace and the fight controls itself",
  "nobody remembers the punch that almost landed"
];

const STYLES = `
:root{
  --ink:#0a0a10;
  --canvas:#121218;
  --mat:#1b1b24;
  --rope:#e8b923;
  --amber:#ffb703;
  --red:#e83f4f;
  --red-dim:#7a2530;
  --blue:#3aa0ff;
  --blue-dim:#1f4a72;
  --hp:#3ddc84;
  --hp-low:#e83f4f;
  --stamina:#ffd23f;
  --paper:#e9e6df;
  --dim:#8a8a97;
  --display: 'Anton', sans-serif;
  --mono: 'JetBrains Mono', monospace;
  --ui: 'Inter', sans-serif;
}
*{box-sizing:border-box;}
html,body{margin:0;padding:0;height:100%;}
body{
  background:var(--ink);
  color:var(--paper);
  font-family:var(--ui);
  min-height:100vh;
  display:flex;
  align-items:center;
  justify-content:center;
  overflow-x:hidden;
}
.app{
  width:100%;
  max-width:920px;
  padding:28px 18px 60px;
}

/* ===== TITLE ===== */
.title-row{
  display:flex;
  align-items:baseline;
  justify-content:center;
  gap:14px;
  margin-bottom:4px;
}
.title{
  font-family:var(--display);
  font-size:clamp(40px,8vw,72px);
  letter-spacing:2px;
  color:var(--paper);
  text-shadow: 3px 3px 0 var(--red), 6px 6px 0 rgba(0,0,0,.5);
  margin:0;
  line-height:1;
}
.title .accent{color:var(--amber); text-shadow:3px 3px 0 var(--blue-dim), 6px 6px 0 rgba(0,0,0,.5);}
.subtitle{
  text-align:center;
  color:var(--dim);
  font-family:var(--mono);
  font-size:13px;
  letter-spacing:3px;
  text-transform:uppercase;
  margin-bottom:28px;
}

/* ===== SCREENS ===== */
.screen{display:none;}
.screen.active{display:block;}

/* ===== DIFFICULTY SELECT ===== */
.roster{
  display:grid;
  grid-template-columns:repeat(auto-fit,minmax(130px,1fr));
  gap:12px;
  margin-top:18px;
}
.opp-card{
  background:linear-gradient(180deg,#1c1c26,#141419);
  border:1px solid #2a2a35;
  border-radius:10px;
  padding:16px 10px;
  text-align:center;
  cursor:pointer;
  transition:transform .15s ease, border-color .15s ease, box-shadow .15s ease;
  position:relative;
}
.opp-card:hover{
  transform:translateY(-4px);
  border-color:var(--amber);
  box-shadow:0 8px 24px rgba(255,183,3,.15);
}
.opp-card .rank{
  font-family:var(--mono);
  font-size:10px;
  letter-spacing:2px;
  color:var(--dim);
  text-transform:uppercase;
}
.opp-card .name{
  font-family:var(--display);
  font-size:22px;
  letter-spacing:1px;
  margin:6px 0 4px;
}
.opp-card .target{
  font-family:var(--mono);
  font-size:13px;
  color:var(--amber);
  font-weight:600;
}
.opp-card .bar{height:4px;background:#2a2a35;border-radius:2px;margin-top:10px;overflow:hidden;}
.opp-card .bar span{display:block;height:100%;background:var(--red);}
.opp-card.boss{border-color:var(--red-dim);}
.opp-card.boss .name{color:var(--red);}

/* ===== ARENA ===== */
.arena{
  position:relative;
  background:
    radial-gradient(ellipse 60% 50% at 50% 20%, rgba(255,183,3,.10), transparent 70%),
    linear-gradient(180deg,#181820 0%, #101014 60%, #0c0c10 100%);
  border-radius:14px;
  border:1px solid #26262f;
  padding:18px 18px 22px;
  overflow:hidden;
}
.arena.shake{ animation:shakeit .28s ease; }
@keyframes shakeit{
  0%,100%{transform:translate(0,0);}
  20%{transform:translate(-6px,2px);}
  40%{transform:translate(5px,-3px);}
  60%{transform:translate(-4px,3px);}
  80%{transform:translate(3px,-2px);}
}

.topbar{
  display:flex;
  justify-content:space-between;
  align-items:center;
  font-family:var(--mono);
  font-size:11px;
  letter-spacing:2px;
  color:var(--dim);
  text-transform:uppercase;
  margin-bottom:10px;
}
.topbar .opp-name{color:var(--amber);}

/* fighters row */
.ring{
  position:relative;
  height:220px;
  margin:6px 0 10px;
  border-bottom:4px solid var(--rope);
  background:
    repeating-linear-gradient(180deg, transparent 0 43px, rgba(232,185,35,.18) 43px 45px);
  display:flex;
  align-items:flex-end;
  justify-content:center;
  gap:14px;
  padding-bottom:6px;
}
.ring::before, .ring::after{
  content:"";
  position:absolute;
  top:0; bottom:0;
  width:10px;
  background:linear-gradient(180deg,#3a3a2a,#1a1a12);
  border-radius:3px;
}
.ring::before{left:2px;}
.ring::after{right:2px;}

.combo-pop{
  position:absolute;
  top:6px;
  left:50%;
  transform:translateX(-50%);
  font-family:var(--display);
  font-size:22px;
  color:var(--amber);
  text-shadow:2px 2px 0 rgba(0,0,0,.6);
  opacity:0;
  pointer-events:none;
  z-index:5;
}
.combo-pop.show{ animation:comboPop .7s ease; }
@keyframes comboPop{
  0%{opacity:0; transform:translateX(-50%) translateY(10px) scale(.7);}
  25%{opacity:1; transform:translateX(-50%) translateY(-6px) scale(1.1);}
  70%{opacity:1; transform:translateX(-50%) translateY(-10px) scale(1);}
  100%{opacity:0; transform:translateX(-50%) translateY(-18px) scale(.9);}
}

.fighter-slot{
  position:relative;
  flex:0 0 auto;
  width:150px;
  height:190px;
}
.fighter-slot.opp{ transform:scaleX(-1); }

.fighter{
  position:relative;
  width:100%;
  height:100%;
  transform-origin:bottom center;
  animation:breathe 2.2s ease-in-out infinite;
}
@keyframes breathe{
  0%,100%{transform:translateY(0);}
  50%{transform:translateY(-3px);}
}
.player .fighter{ filter: drop-shadow(0 8px 6px rgba(0,0,0,.5)); }
.opp .fighter{ filter: drop-shadow(0 8px 6px rgba(0,0,0,.5)); }

.part{position:absolute;}

/* ground shadow */
.shadow{
  width:64px; height:14px;
  left:43px; bottom:-4px;
  background:radial-gradient(ellipse at center, rgba(0,0,0,.5), transparent 72%);
  border-radius:50%;
}

/* head */
.head{
  width:30px; height:30px;
  left:60px; top:2px;
  border-radius:50%;
  z-index:5;
}
.player .head{background:radial-gradient(circle at 34% 30%, #f0c3a4, #c98763 75%); border:2px solid #8a5138;}
.opp .head{background:radial-gradient(circle at 34% 30%, #dfe8ee, #a9b7c2 75%); border:2px solid #5c6b74;}
.headband{position:absolute; left:-2px; top:4px; width:34px; height:7px; border-radius:3px;}
.player .headband{background:var(--red);}
.opp .headband{background:var(--blue);}
.face-mark{position:absolute; width:3px; height:3px; border-radius:50%; background:#2a1c14; top:15px;}
.face-mark.l{left:8px;} .face-mark.r{left:18px;}
.opp .face-mark{background:#28323a;}

/* neck + torso */
.neck{width:10px; height:8px; left:70px; top:30px; background:#c98763; border-radius:2px; z-index:4;}
.opp .neck{background:#a9b7c2;}
.torso{
  width:42px; height:58px;
  left:54px; top:36px;
  border-radius:11px 11px 8px 8px;
  z-index:2;
  border:2px solid rgba(0,0,0,.35);
}
.player .torso{background:linear-gradient(115deg,#ff7a86 0%, var(--red) 38%, var(--red-dim) 100%);}
.opp .torso{background:linear-gradient(115deg,#8fc7ff 0%, var(--blue) 38%, var(--blue-dim) 100%);}
.abs{
  position:absolute; left:60px; top:64px; width:30px; height:22px;
  background:
    repeating-linear-gradient(90deg, rgba(0,0,0,.16) 0 2px, transparent 2px 15px),
    repeating-linear-gradient(0deg, rgba(0,0,0,.14) 0 2px, transparent 2px 9px);
  opacity:.55; border-radius:4px;
}
.shorts{
  width:44px; height:20px;
  left:53px; top:92px;
  border-radius:6px 6px 3px 3px;
  z-index:2;
  border:2px solid rgba(0,0,0,.35);
}
.player .shorts{background:linear-gradient(180deg,#2a2a34,#17171c); border-top:3px solid var(--red);}
.opp .shorts{background:linear-gradient(180deg,#2a2a34,#17171c); border-top:3px solid var(--blue);}

/* legs */
.leg{width:15px; height:44px; top:108px; background:linear-gradient(180deg,#3a3a45,#212127); border-radius:6px; border:2px solid #17171c; z-index:1;}
.leg.l{left:59px;}
.leg.r{left:76px;}
.shoe{width:19px; height:10px; top:148px; background:#111114; border-radius:4px 8px 4px 4px; border:2px solid #000;}
.shoe.l{left:57px;}
.shoe.r{left:74px;}
.player .shoe{border-bottom:2px solid var(--red);}
.opp .shoe{border-bottom:2px solid var(--blue);}

/* ---- jointed arm: shoulder -> upper-arm -> elbow -> forearm -> glove ---- */
.shoulder{position:absolute; top:38px; width:0; height:0; z-index:3;}
.shoulder.back{left:56px;}
.shoulder.front{left:94px;}

.upper-arm{
  position:absolute;
  width:12px; height:26px;
  left:-6px; top:0;
  border-radius:6px;
  transform-origin:6px 2px;
  border:2px solid rgba(0,0,0,.35);
}
.player .upper-arm{background:linear-gradient(180deg,#ff7a86,var(--red) 55%,#8a1f2c);}
.opp .upper-arm{background:linear-gradient(180deg,#8fc7ff,var(--blue) 55%,#154066);}
.shoulder.back .upper-arm{transform:rotate(-22deg);}
.shoulder.front .upper-arm{transform:rotate(-38deg);}

.elbow{position:absolute; left:0; top:23px; width:0; height:0;}

.forearm{
  position:absolute;
  width:11px; height:25px;
  left:-5.5px; top:0;
  border-radius:6px;
  transform-origin:5.5px 2px;
  border:2px solid rgba(0,0,0,.35);
  z-index:1;
}
.player .forearm{background:linear-gradient(180deg,#f0c3a4,#c98763);}
.opp .forearm{background:linear-gradient(180deg,#dfe8ee,#a9b7c2);}
.shoulder.back .forearm{transform:rotate(-135deg);}
.shoulder.front .forearm{transform:rotate(-108deg);}

.glove{
  position:absolute;
  width:21px; height:21px;
  left:-5px; top:20px;
  border-radius:50%;
  border:2px solid rgba(0,0,0,.4);
  z-index:4;
}
.player .glove{background:radial-gradient(circle at 32% 28%, #ff9aa2, var(--red) 65%, #7a1c27);}
.opp .glove{background:radial-gradient(circle at 32% 28%, #a7d3ff, var(--blue) 65%, #123047);}

/* ---- state animations ---- */
/* whole-body lunge: the fighter steps forward into the punch, closing the gap */
.fighter.punch{ animation:lunge .3s ease; }
.fighter.punch.strong{ animation:lungeStrong .32s ease; }
@keyframes lunge{
  0%{transform:translateX(0);}
  40%{transform:translateX(30px) rotate(4deg);}
  100%{transform:translateX(0);}
}
@keyframes lungeStrong{
  0%{transform:translateX(0);}
  40%{transform:translateX(46px) rotate(6deg);}
  100%{transform:translateX(0);}
}

/* front arm extends: shoulder swings, elbow straightens out, just like a real jab/cross */
.fighter.punch .shoulder.front .upper-arm{ animation:upperPunch .3s ease; }
.fighter.punch .shoulder.front .forearm{ animation:forearmPunch .3s ease; }
.fighter.punch.strong .shoulder.front .upper-arm{ animation:upperPunchStrong .32s ease; }
.fighter.punch.strong .shoulder.front .forearm{ animation:forearmPunchStrong .32s ease; }
@keyframes upperPunch{
  0%{transform:rotate(-38deg);}
  40%{transform:rotate(-98deg);}
  100%{transform:rotate(-38deg);}
}
@keyframes forearmPunch{
  0%{transform:rotate(-108deg);}
  40%{transform:rotate(10deg);}
  100%{transform:rotate(-108deg);}
}
@keyframes upperPunchStrong{
  0%{transform:rotate(-38deg);}
  40%{transform:rotate(-112deg);}
  100%{transform:rotate(-38deg);}
}
@keyframes forearmPunchStrong{
  0%{transform:rotate(-108deg);}
  40%{transform:rotate(18deg);}
  100%{transform:rotate(-108deg);}
}

.fighter.hit{ animation:hitReact .3s ease; }
@keyframes hitReact{
  0%{transform:translateX(0) rotate(0);}
  30%{transform:translateX(-16px) rotate(-6deg); filter:brightness(1.6) drop-shadow(0 0 8px var(--red));}
  100%{transform:translateX(0) rotate(0);}
}
.fighter.hit .torso, .fighter.hit .head{ animation:flashTint .3s ease; }
@keyframes flashTint{
  0%,100%{filter:none;}
  40%{filter:brightness(1.8) saturate(0.6);}
}

.fighter.block .shoulder.front .upper-arm,
.fighter.block .shoulder.back .upper-arm{ animation:blockUpperUp .35s ease forwards; }
.fighter.block .shoulder.front .forearm,
.fighter.block .shoulder.back .forearm{ animation:blockForearmUp .35s ease forwards; }
@keyframes blockUpperUp{ to{transform:rotate(-70deg);} }
@keyframes blockForearmUp{ to{transform:rotate(-150deg);} }

.fighter.ko{ animation:koFall .8s ease forwards; }
@keyframes koFall{
  0%{transform:rotate(0deg) translateY(0);}
  100%{transform:rotate(78deg) translateY(30px); opacity:.75;}
}
.fighter.victory{ animation:victoryHop .6s ease infinite; }
@keyframes victoryHop{
  0%,100%{transform:translateY(0) rotate(0);}
  50%{transform:translateY(-14px) rotate(-4deg);}
}

.impact{
  position:absolute;
  width:34px; height:34px;
  top:66px;
  font-family:var(--display);
  color:var(--amber);
  font-size:26px;
  opacity:0;
  z-index:6;
  pointer-events:none;
}
.impact.show{animation:impactPop .4s ease;}
@keyframes impactPop{
  0%{opacity:0; transform:scale(.3) rotate(-10deg);}
  30%{opacity:1; transform:scale(1.5) rotate(6deg);}
  100%{opacity:0; transform:scale(1.1) rotate(0);}
}
/* sits right where the fists meet, near center of the ring */
.impact.player{left:calc(50% - 46px);}
.impact.opp{left:calc(50% + 14px);}

/* ===== HUD ===== */
.hud{
  display:flex;
  justify-content:space-between;
  gap:20px;
  margin-bottom:8px;
}
.hud-side{flex:1;}
.hud-side.right{text-align:right;}
.hp-label{
  font-family:var(--mono);
  font-size:10px;
  letter-spacing:2px;
  color:var(--dim);
  text-transform:uppercase;
  margin-bottom:4px;
}
.hp-bar-outer{
  height:14px;
  background:#0e0e12;
  border:2px solid #2c2c36;
  border-radius:4px;
  overflow:hidden;
  position:relative;
}
.hud-side.right .hp-bar-outer{transform:scaleX(-1);}
.hp-bar-inner{
  height:100%;
  background:linear-gradient(90deg,#2fbf6e,var(--hp));
  width:100%;
  transition:width .25s ease, background .25s ease;
}
.hp-bar-inner.low{background:linear-gradient(90deg,#b32032,var(--hp-low));}

.stamina-wrap{margin-top:14px;}
.stamina-bar-outer{
  height:8px;
  background:#0e0e12;
  border:2px solid #2c2c36;
  border-radius:4px;
  overflow:hidden;
}
.stamina-bar-inner{
  height:100%;
  background:linear-gradient(90deg,#c9992a,var(--stamina));
  width:100%;
  transition:width .2s ease;
}
.stamina-bar-inner.tired{background:#6b5a1f;}

/* stats row */
.stats-row{
  display:flex;
  justify-content:center;
  gap:34px;
  margin:14px 0 10px;
  font-family:var(--mono);
}
.stat{text-align:center;}
.stat .num{
  font-size:26px;
  font-weight:800;
  color:var(--paper);
}
.stat.good .num{color:var(--hp);}
.stat.bad .num{color:var(--red);}
.stat .lbl{
  font-size:10px;
  letter-spacing:2px;
  color:var(--dim);
  text-transform:uppercase;
}

/* typing field */
.type-box{
  background:#0c0c10;
  border:2px solid #26262f;
  border-radius:8px;
  padding:16px 18px;
  font-family:var(--mono);
  font-size:19px;
  line-height:1.6;
  letter-spacing:.5px;
  min-height:34px;
}
.type-box.flash-error{ animation:errFlash .25s ease; }
@keyframes errFlash{
  0%,100%{border-color:#26262f;}
  40%{border-color:var(--red); box-shadow:0 0 0 3px rgba(232,63,79,.25);}
}
.ch{color:#565660;}
.ch.correct{color:var(--hp);}
.ch.current{
  color:var(--paper);
  background:var(--amber);
  color:#141419;
  border-radius:2px;
}
.hidden-input{
  position:absolute;
  opacity:0;
  pointer-events:none;
}
.hint{
  text-align:center;
  color:var(--dim);
  font-family:var(--ui);
  font-size:12px;
  margin-top:10px;
}

/* buttons */
.btn{
  font-family:var(--ui);
  font-weight:800;
  font-size:14px;
  letter-spacing:1px;
  text-transform:uppercase;
  background:var(--amber);
  color:#161616;
  border:none;
  border-radius:8px;
  padding:14px 26px;
  cursor:pointer;
  transition:transform .12s ease, box-shadow .12s ease;
}
.btn:hover{transform:translateY(-2px); box-shadow:0 6px 18px rgba(255,183,3,.25);}
.btn.secondary{background:transparent; border:2px solid #3a3a45; color:var(--paper);}
.center{text-align:center;}

/* results */
.result-title{
  font-family:var(--display);
  font-size:52px;
  text-align:center;
  letter-spacing:2px;
  margin:10px 0 4px;
}
.result-title.win{color:var(--hp); text-shadow:3px 3px 0 #0f5a34;}
.result-title.lose{color:var(--red); text-shadow:3px 3px 0 #5e131c;}
.result-stats{
  display:flex;
  justify-content:center;
  gap:30px;
  margin:22px 0 30px;
  flex-wrap:wrap;
}

@media (max-width:520px){
  .fighter-slot{width:110px; height:150px;}
  .fighter-slot.player{transform:scale(.85);}
  .fighter-slot.opp{transform:scale(.85) scaleX(-1);}
  .ring{height:190px; gap:2px;}
  .stats-row{gap:18px;}
  .type-box{font-size:16px;}
}
`;

export default function TypeFight(){
  const [screen, setScreen] = useState("select"); // select | fight | result
  const [opponent, setOpponent] = useState(OPPONENTS[0]);

  const [playerHP, setPlayerHP] = useState(100);
  const [playerMaxHP, setPlayerMaxHP] = useState(100);
  const [oppHP, setOppHP] = useState(100);
  const [oppMaxHP, setOppMaxHP] = useState(100);
  const [stamina, setStamina] = useState(100);
  const [tired, setTired] = useState(false);

  const [wpm, setWpm] = useState(0);
  const [acc, setAcc] = useState(100);
  const [combo, setCombo] = useState(0);
  const [comboPopText, setComboPopText] = useState("");
  const [comboPopKey, setComboPopKey] = useState(0);

  const [text, setText] = useState(SENTENCES[0]);
  const [pos, setPos] = useState(0);
  const [hint, setHint] = useState("tap the text to start · type to fight");
  const [flashError, setFlashError] = useState(0);

  const [playerAnim, setPlayerAnim] = useState(""); // "" | "punch" | "punch strong" | "hit" | "block" | "ko" | "victory"
  const [oppAnim, setOppAnim] = useState("");
  const [impactPlayerKey, setImpactPlayerKey] = useState(0);
  const [impactOppKey, setImpactOppKey] = useState(0);
  const [shake, setShake] = useState(false);

  const [result, setResult] = useState({ won: true, title: "VICTORY", sub: "", avgWpm: 0, acc: 100, bestCombo: 0 });

  // mutable game state that doesn't need to trigger renders on every write
  const game = useRef({
    finished: false,
    startTime: null,
    sentenceIndex: 0,
    typedCorrectCount: 0,
    typedTotalKeystrokes: 0,
    combo: 0,
    bestCombo: 0,
    stamina: 100,
    charTimestamps: [],
    playerHP: 100,
    oppHP: 100
  });

  const hiddenInputRef = useRef(null);
  const typeBoxRef = useRef(null);

  useEffect(() => {
    if (screen === "fight") {
      const t = setTimeout(() => hiddenInputRef.current && hiddenInputRef.current.focus(), 50);
      return () => clearTimeout(t);
    }
  }, [screen]);

  // live WPM ticker so the number keeps moving even mid-word
  useEffect(() => {
    const id = setInterval(() => {
      const g = game.current;
      if (screen !== "fight" || g.finished || !g.startTime) return;
      setWpm(currentWPM());
      setAcc(currentAccuracy());
    }, 500);
    return () => clearInterval(id);
  }, [screen]);

  function currentWPM(){
    const g = game.current;
    if (!g.startTime) return 0;
    const now = Date.now();
    const windowMs = 4000;
    const cutoff = now - windowMs;
    let recentCount = 0;
    for (let i = g.charTimestamps.length - 1; i >= 0; i--){
      if (g.charTimestamps[i] >= cutoff) recentCount++;
      else break;
    }
    const elapsedSec = (now - g.startTime) / 1000;
    if (elapsedSec < 4){
      const overallWpm = (g.typedCorrectCount / 5) / (elapsedSec / 60 || 1/60);
      return Math.max(0, Math.round(overallWpm));
    }
    const w = (recentCount / 5) / (windowMs / 1000 / 60);
    return Math.max(0, Math.round(w));
  }

  function currentAccuracy(){
    const g = game.current;
    if (g.typedTotalKeystrokes === 0) return 100;
    return Math.max(0, Math.round((g.typedCorrectCount / g.typedTotalKeystrokes) * 100));
  }

  function startFight(opp){
    const startIdx = Math.floor(Math.random() * SENTENCES.length);
    game.current = {
      finished: false,
      startTime: null,
      sentenceIndex: startIdx,
      typedCorrectCount: 0,
      typedTotalKeystrokes: 0,
      combo: 0,
      bestCombo: 0,
      stamina: 100,
      charTimestamps: [],
      playerHP: 100,
      oppHP: opp.hp
    };
    setOpponent(opp);
    setPlayerHP(100); setPlayerMaxHP(100);
    setOppHP(opp.hp); setOppMaxHP(opp.hp);
    setStamina(100); setTired(false);
    setWpm(0); setAcc(100); setCombo(0);
    setText(SENTENCES[startIdx]); setPos(0);
    setHint("tap the text to start · type to fight");
    setPlayerAnim(""); setOppAnim("");
    setScreen("fight");
  }

  function pickRandomSentenceIndex(excludeIndex){
    if (SENTENCES.length <= 1) return 0;
    let idx;
    do { idx = Math.floor(Math.random() * SENTENCES.length); }
    while (idx === excludeIndex);
    return idx;
  }

  function nextSentence(){
    const g = game.current;
    g.sentenceIndex = pickRandomSentenceIndex(g.sentenceIndex);
    setText(SENTENCES[g.sentenceIndex]);
    setPos(0);
  }

  function pulseAnim(setter, cls, duration){
    setter("");
    // rAF ensures the class actually gets removed & re-added so the CSS animation restarts
    requestAnimationFrame(() => {
      setter(cls);
      setTimeout(() => setter(""), duration);
    });
  }

  function showCombo(n){
    setComboPopText("COMBO ×" + n);
    setComboPopKey(k => k + 1);
  }

  function dealDamageToOpp(dmg, strong){
    const g = game.current;
    if (g.finished) return;
    g.oppHP = Math.max(0, g.oppHP - dmg);
    setOppHP(g.oppHP);
    pulseAnim(setPlayerAnim, strong ? "punch strong" : "punch", 340);
    setTimeout(() => {
      pulseAnim(setOppAnim, "hit", 320);
      setImpactOppKey(k => k + 1);
      if (strong) triggerShake();
    }, 130);
    if (g.oppHP <= 0) endFight(true);
  }

  function dealDamageToPlayer(dmg){
    const g = game.current;
    if (g.finished) return;
    g.playerHP = Math.max(0, g.playerHP - dmg);
    setPlayerHP(g.playerHP);
    pulseAnim(setOppAnim, dmg > 8 ? "punch strong" : "punch", 340);
    setTimeout(() => {
      pulseAnim(setPlayerAnim, "hit", 320);
      setImpactPlayerKey(k => k + 1);
    }, 130);
    triggerShake();
    if (g.playerHP <= 0) endFight(false);
  }

  function triggerShake(){
    setShake(false);
    requestAnimationFrame(() => {
      setShake(true);
      setTimeout(() => setShake(false), 300);
    });
  }

  function playerBlocks(){
    pulseAnim(setPlayerAnim, "block", 380);
  }

  function handleWordBoundary(){
    const g = game.current;
    const wpmNow = currentWPM();
    const target = opponent.target;
    const ratio = target > 0 ? wpmNow / target : 1;

    if (ratio > 1.5) g.stamina = Math.max(0, g.stamina - 9);
    else if (ratio < 1.1) g.stamina = Math.min(100, g.stamina + 6);
    const isTired = g.stamina <= 15;
    setStamina(g.stamina);
    setTired(isTired);

    const dmgMultiplier = isTired ? 0.5 : 1;

    if (ratio >= 1.3){
      g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo);
      setCombo(g.combo);
      const comboBonus = 1 + Math.min(g.combo * 0.12, 1.2);
      const dmg = Math.round(10 * dmgMultiplier * comboBonus);
      dealDamageToOpp(dmg, true);
      if (g.combo >= 2) showCombo(g.combo);
    } else if (ratio >= 1.05){
      g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo);
      setCombo(g.combo);
      const dmg2 = Math.round(6 * dmgMultiplier);
      dealDamageToOpp(dmg2, false);
      if (g.combo >= 2) showCombo(g.combo);
    } else if (ratio >= 0.95){
      g.combo = 0; setCombo(0);
      playerBlocks();
    } else if (ratio >= 0.7){
      g.combo = 0; setCombo(0);
      dealDamageToPlayer(6);
    } else {
      g.combo = 0; setCombo(0);
      dealDamageToPlayer(11);
    }
  }

  function endFight(won){
    const g = game.current;
    g.finished = true;
    const avgWpm = currentWPM();
    const finalAcc = currentAccuracy();
    setResult({
      won,
      title: won ? "VICTORY" : "DEFEAT",
      sub: won ? ("You knocked out " + opponent.name + ".") : (opponent.name + " got the better of you this time."),
      avgWpm, acc: finalAcc, bestCombo: g.bestCombo
    });
    if (won){ setOppAnim("ko"); setPlayerAnim("victory"); }
    else { setPlayerAnim("ko"); }
    setTimeout(() => setScreen("result"), 900);
  }

  function handleKeyDown(e){
    const g = game.current;
    if (screen !== "fight" || g.finished) return;
    if (g.startTime === null) g.startTime = Date.now();

    if (e.key === "Backspace"){ e.preventDefault(); return; }
    if (e.key.length !== 1) return;
    e.preventDefault();

    const expected = text[pos];
    const typedChar = e.key;
    g.typedTotalKeystrokes++;

    if (typedChar === expected){
      const newPos = pos + 1;
      g.typedCorrectCount++;
      g.charTimestamps.push(Date.now());
      setPos(newPos);
      setHint("");

      if (typedChar === " " || newPos === text.length) handleWordBoundary();
      if (newPos === text.length) nextSentence();
    } else {
      g.combo = 0; setCombo(0);
      setFlashError(k => k + 1);
      dealDamageToPlayer(5);
    }
    setWpm(currentWPM());
    setAcc(currentAccuracy());
  }

  const pPct = (playerHP / playerMaxHP) * 100;
  const oPct = (oppHP / oppMaxHP) * 100;

  return (
    <>
      <style>{STYLES}</style>
      <div className="app">
        <div className="title-row">
          <h1 className="title">TYPE<span className="accent">FIGHT</span></h1>
        </div>
        <div className="subtitle">your keyboard is a pair of gloves</div>

        <div className={"screen" + (screen === "select" ? " active" : "")}>
          <div className="center" style={{color:"var(--dim)", fontFamily:"var(--mono)", fontSize:"13px", letterSpacing:"1px"}}>
            choose your opponent — hit their target WPM to land punches
          </div>
          <div className="roster">
            {OPPONENTS.map((opp) => {
              const pct = Math.min(100, (opp.target/120)*100);
              return (
                <div key={opp.name} className={"opp-card" + (opp.boss ? " boss" : "")} onClick={() => startFight(opp)}>
                  <div className="rank">{opp.rank}</div>
                  <div className="name">{opp.name}</div>
                  <div className="target">{opp.target} WPM</div>
                  <div className="bar"><span style={{width: pct + "%"}}/></div>
                </div>
              );
            })}
          </div>
        </div>

        <div className={"screen" + (screen === "fight" ? " active" : "")}>
          <div className={"arena" + (shake ? " shake" : "")}>
            <div className="topbar">
              <span>YOU</span>
              <span className="opp-name">{opponent.name}</span>
            </div>

            <div className="hud">
              <div className="hud-side left">
                <div className="hp-label">Player HP</div>
                <div className="hp-bar-outer"><div className={"hp-bar-inner" + (pPct <= 30 ? " low" : "")} style={{width: pPct + "%"}}/></div>
              </div>
              <div className="hud-side right">
                <div className="hp-label">Opponent HP</div>
                <div className="hp-bar-outer"><div className={"hp-bar-inner" + (oPct <= 30 ? " low" : "")} style={{width: oPct + "%"}}/></div>
              </div>
            </div>

            <div className="ring">
              <div key={comboPopKey} className={"combo-pop" + (comboPopKey ? " show" : "")}>{comboPopText}</div>
              <div key={"ip"+impactPlayerKey} className={"impact player" + (impactPlayerKey ? " show" : "")}>💥</div>
              <div key={"io"+impactOppKey} className={"impact opp" + (impactOppKey ? " show" : "")}>💥</div>

              <div className="fighter-slot player">
                <Fighter anim={playerAnim} />
              </div>
              <div className="fighter-slot opp">
                <Fighter anim={oppAnim} />
              </div>
            </div>

            <div className="stamina-wrap">
              <div className="hp-label">Stamina</div>
              <div className="stamina-bar-outer"><div className={"stamina-bar-inner" + (tired ? " tired" : "")} style={{width: stamina + "%"}}/></div>
            </div>

            <div className="stats-row">
              <div className="stat"><div className="num">{wpm}</div><div className="lbl">WPM</div></div>
              <div className="stat"><div className="num">{opponent.target}</div><div className="lbl">Target</div></div>
              <div className="stat"><div className="num">{acc}%</div><div className="lbl">Accuracy</div></div>
              <div className="stat"><div className="num">{combo}</div><div className="lbl">Combo</div></div>
            </div>

            <div
              key={flashError}
              ref={typeBoxRef}
              className={"type-box" + (flashError ? " flash-error" : "")}
              onClick={() => hiddenInputRef.current && hiddenInputRef.current.focus()}
            >
              {text.split("").map((c, i) => {
                let cls = "ch";
                if (i < pos) cls += " correct";
                else if (i === pos) cls += " current";
                return <span key={i} className={cls}>{c === " " ? "\u00A0" : c}</span>;
              })}
            </div>
            <input
              ref={hiddenInputRef}
              className="hidden-input"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck="false"
              onKeyDown={handleKeyDown}
              onChange={() => {}}
            />
            <div className="hint">{hint}</div>
          </div>
        </div>

        <div className={"screen" + (screen === "result" ? " active" : "")}>
          <div className="arena">
            <div className={"result-title " + (result.won ? "win" : "lose")}>{result.title}</div>
            <div className="center" style={{color:"var(--dim)", fontFamily:"var(--mono)"}}>{result.sub}</div>
            <div className="result-stats">
              <div className="stat"><div className="num">{result.avgWpm}</div><div className="lbl">Avg WPM</div></div>
              <div className="stat"><div className="num">{result.acc}%</div><div className="lbl">Accuracy</div></div>
              <div className="stat"><div className="num">{result.bestCombo}</div><div className="lbl">Best Combo</div></div>
            </div>
            <div className="center" style={{display:"flex", gap:"12px", justifyContent:"center", flexWrap:"wrap"}}>
              <button className="btn" onClick={() => startFight(opponent)}>Rematch</button>
              <button className="btn secondary" onClick={() => setScreen("select")}>Choose Opponent</button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function Fighter({ anim }){
  return (
    <div className={"fighter" + (anim ? " " + anim : "")}>
      <div className="part shadow"></div>
      <div className="part leg l"></div>
      <div className="part leg r"></div>
      <div className="part shoe l"></div>
      <div className="part shoe r"></div>
      <div className="part shorts"></div>
      <div className="part torso"></div>
      <div className="part abs"></div>
      <div className="part neck"></div>
      <div className="part head">
        <div className="headband"></div>
        <div className="face-mark l"></div>
        <div className="face-mark r"></div>
      </div>
      <div className="shoulder back">
        <div className="upper-arm">
          <div className="elbow">
            <div className="forearm">
              <div className="glove"></div>
            </div>
          </div>
        </div>
      </div>
      <div className="shoulder front">
        <div className="upper-arm">
          <div className="elbow">
            <div className="forearm">
              <div className="glove"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
