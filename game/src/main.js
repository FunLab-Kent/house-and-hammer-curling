// House & Hammer — a complete curling duel: alternating stones, hammer,
// five-rock free guard zone, hog line, sweeping, and an AI skip that
// searches real simulated shots. This file owns the state machine; physics,
// rules, AI, rendering, input and audio live in their own modules.
import { SHEET, TEAMS, POWER, STONES_PER_END } from './config.js';
import { makeStone, stepPhysics, simulate, anyMoving, speed, clamp, cloneStones } from './physics.js';
import { scoreEnd, hogViolation, fgzViolation, nextHammer } from './rules.js';
import { chooseShot, LEVELS } from './ai.js';
import * as R from './render.js';
import { input, attachInput, endFrame, held, tapped } from './input.js';
import * as audio from './audio.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const statusEl = document.getElementById('status');
attachInput(canvas);

const params = new URLSearchParams(location.search);
const state = {
  screen: 'title', paused: false, help: false, frozen: false,
  stones: [], end: 1, endsTotal: 4, scores: [0, 0],
  endScores: [Array(8).fill(null), Array(8).fill(null)],
  hammer: 0, turnTeam: 1, thrownBy: [0, 0], phase: 'aim',
  aimAngle: 0, aimOffset: 0, power: 0.26, powerBase: 0.26, spin: 1,
  chargeDir: 1, deliveredId: null, snapshot: null, thrownBefore: 0,
  sweeping: false, stamina: 1, brush: null, trail: [],
  message: '', messageT: 0, difficulty: 'pro', difficultyLabel: 'Pro',
  speedMul: 1.55, zoom: false, hover: null, lastShotKind: '',
  endResult: null, aiTimer: 0, betweenTimer: 0, preview: null, previewKey: '',
  time: 0,
};
let buttons = [];
let W = 1280, H = 800, L = R.layout(W, H);

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  L = R.layout(W, H);
}
window.addEventListener('resize', resize);
resize();

function say(msg, secs = 3.2) {
  state.message = msg; state.messageT = secs;
  if (statusEl) statusEl.textContent = msg;
}
function firstTeam() { return 1 - state.hammer; }
function totalThrown() { return state.thrownBy[0] + state.thrownBy[1]; }

function startMatch() {
  state.scores = [0, 0];
  state.endScores = [Array(8).fill(null), Array(8).fill(null)];
  state.end = 1;
  state.hammer = 0; // player takes hammer in the first end
  state.screen = 'play';
  startEnd();
  say('End 1 — Crimson throws first, you hold hammer');
}
function startEnd() {
  state.stones = [];
  state.thrownBy = [0, 0];
  state.trail = [];
  state.stamina = 1;
  state.lastShotKind = '';
  beginTurn();
}
function beginTurn() {
  state.turnTeam = totalThrown() % 2 === 0 ? firstTeam() : state.hammer;
  state.power = state.powerBase = 0.26;
  state.aimOffset = 0;
  state.previewKey = '';
  if (state.turnTeam === 1) {
    state.phase = 'aiWait';
    state.aiTimer = 1.0;
  } else {
    state.phase = 'aim';
  }
}

function deliver(shot, kindLabel) {
  state.snapshot = cloneStones(state.stones);
  state.thrownBefore = totalThrown();
  const stone = makeStone(shot.team, 0, SHEET.hackY);
  stone.vx = Math.sin(shot.angle) * shot.speed;
  stone.vy = Math.cos(shot.angle) * shot.speed;
  stone.spin = shot.spin;
  stone.moving = true;
  stone.delivered = true;
  state.stones.push(stone);
  state.deliveredId = stone.id;
  state.phase = 'slide';
  state.lastShotKind = kindLabel || '';
  state.brush = { x: 0.3, y: SHEET.hackY + 1, t: 0 };
  audio.initAudio(); audio.release();
}

function resolveShot() {
  const delivered = state.stones.find((s) => s.id === state.deliveredId);
  state.sweeping = false;
  audio.setSlide(0, false);
  if (delivered && hogViolation(delivered)) {
    delivered.out = true;
    say('Hogged! Stone never crossed the far hog line — removed.');
  } else {
    const guard = fgzViolation(state.snapshot || [], state.stones, state.turnTeam, state.thrownBefore);
    if (guard) {
      // Restore the guard, remove the thrown stone (five-rock rule).
      const now = state.stones.find((s) => s.id === guard.id);
      if (now) { now.x = guard.x; now.y = guard.y; now.out = false; now.vx = 0; now.vy = 0; now.moving = false; }
      if (delivered) delivered.out = true;
      say('Free guard zone: guard restored, thrown stone removed.');
    }
  }
  state.thrownBy[state.turnTeam]++;
  state.deliveredId = null;
  state.brush = null;
  if (totalThrown() >= STONES_PER_END * 2) return finishEnd();
  state.phase = 'between';
  state.betweenTimer = 0.85;
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.endResult = result;
  state.endScores[0][state.end - 1] = result.team === 0 ? result.points : 0;
  state.endScores[1][state.end - 1] = result.team === 1 ? result.points : 0;
  if (result.team >= 0) state.scores[result.team] += result.points;
  state.hammer = nextHammer(result.team, state.hammer);
  state.screen = 'endSummary';
  audio.chime(result.team === 0);
  say(result.team === -1 ? 'Blank end' : `${TEAMS[result.team].name} scores ${result.points}`, 4);
}

function nextEnd() {
  if (state.end >= state.endsTotal) {
    state.screen = 'matchOver';
    audio.chime(state.scores[0] >= state.scores[1]);
    return;
  }
  state.end++;
  state.screen = 'play';
  startEnd();
  say(`End ${state.end} — ${TEAMS[state.hammer].name} has hammer`);
}

function currentShot() {
  return {
    team: 0,
    angle: state.aimAngle + state.aimOffset,
    speed: POWER.min + state.power * (POWER.max - POWER.min),
    spin: state.spin,
  };
}
function refreshPreview() {
  const shot = currentShot();
  const key = [shot.angle.toFixed(4), shot.speed.toFixed(3), shot.spin, state.stones.length].join('|');
  if (key === state.previewKey) return;
  state.previewKey = key;
  state.preview = simulate(state.stones, shot);
}

function updateAim(dt) {
  const cam = currentCam();
  const mw = R.screenToWorld(L, cam, input.mouseX, input.mouseY);
  if (input.mouseX < L.panelX && mw.y > SHEET.hackY + 2) {
    state.aimAngle = clamp(Math.atan2(mw.x, mw.y - SHEET.hackY), -0.10, 0.10);
  }
  if (held('arrowleft')) state.aimOffset -= dt * 0.012;
  if (held('arrowright')) state.aimOffset += dt * 0.012;
  state.aimOffset = clamp(state.aimOffset, -0.03, 0.03);
  if (held('arrowup')) state.powerBase = clamp(state.powerBase + dt * 0.35, 0, 1);
  if (held('arrowdown')) state.powerBase = clamp(state.powerBase - dt * 0.35, 0, 1);
  if (tapped('q')) { state.spin = -1; audio.uiTick(); }
  if (tapped('e')) { state.spin = 1; audio.uiTick(); }
  if (state.phase === 'aim') {
    state.power = state.powerBase;
    if (input.mousePressed && input.mouseX < L.panelX || tapped(' ')) {
      state.phase = 'charge';
      state.chargeDir = 1;
      audio.initAudio();
    }
  } else if (state.phase === 'charge') {
    state.power += state.chargeDir * dt * 0.62;
    if (state.power >= 1) { state.power = 1; state.chargeDir = -1; }
    if (state.power <= 0.02 && state.chargeDir < 0) { state.power = 0.02; state.chargeDir = 1; }
    if (input.mouseReleased || (!held(' ') && !input.mouseDown)) {
      const shot = currentShot();
      const kind = shot.speed < 3.4 ? 'guard weight' : shot.speed < 4.4 ? 'draw weight' :
        shot.speed < 5.6 ? 'hit weight' : 'peel weight';
      deliver(shot, kind);
    }
  }
  refreshPreview();
}

function updateSlide(dt) {
  const delivered = state.stones.find((s) => s.id === state.deliveredId);
  const simDt = dt * state.speedMul;
  // Sweeping: player holds mouse/space; AI sweeps its draws when they fade.
  let sweep = 0;
  if (delivered && delivered.moving) {
    if (state.turnTeam === 0 && (input.mouseDown || held(' ')) && state.stamina > 0.02) {
      sweep = 1;
      state.stamina = Math.max(0, state.stamina - dt * 0.30);
    } else if (state.turnTeam === 1 && speed(delivered) < 1.7 && delivered.y > 18 && state.stamina > 0.1) {
      sweep = 0.85;
      state.stamina = Math.max(0, state.stamina - dt * 0.22);
    }
  }
  state.sweeping = sweep > 0;
  if (delivered && state.brush) {
    const mw = R.screenToWorld(L, currentCam(), input.mouseX, input.mouseY);
    const side = state.turnTeam === 0 ? clamp(mw.x - delivered.x, -0.55, 0.55) : 0.32;
    state.brush.x += ((delivered.x + side) - state.brush.x) * Math.min(1, dt * 10);
    state.brush.y = delivered.y + 0.55;
    state.brush.t += dt;
    if (state.sweeping) {
      state.trail.push({ x: delivered.x, y: delivered.y + 0.3, a: 1 });
      if (state.trail.length > 220) state.trail.shift();
    }
  }
  const steps = Math.max(1, Math.ceil(simDt / (1 / 240)));
  const h = simDt / steps;
  for (let i = 0; i < steps; i++) {
    stepPhysics(state.stones, h, {
      sweep, sweepStoneId: state.deliveredId,
      onCollide: (a, b, impact) => audio.click(impact),
    });
  }
  const fastest = Math.max(0, ...state.stones.filter((s) => !s.out).map(speed));
  audio.setSlide(fastest, state.sweeping);
  if (!anyMoving(state.stones)) resolveShot();
}

function updateAI(dt) {
  state.aiTimer -= dt;
  if (state.aiTimer > 0) return;
  const ctx = {
    difficulty: state.difficulty,
    hammer: state.hammer,
    stonesLeft: STONES_PER_END - state.thrownBy[1],
  };
  const shot = chooseShot(state.stones, 1, ctx);
  const labels = { draw: 'AI draw', guard: 'AI guard', takeout: 'AI take-out', peel: 'AI peel', freeze: 'AI freeze', raise: 'AI raise' };
  say(`${labels[shot.kind] || 'AI shot'}…`, 1.6);
  deliver(shot, labels[shot.kind] || '');
}

function currentCam() {
  if (!state.zoom) return null;
  const d = state.stones.find((s) => s.id === state.deliveredId);
  const focus = d && state.phase === 'slide' ? d : { x: 0, y: SHEET.teeY - 2 };
  return { zoom: 2.5, x: clamp(focus.x, -1.2, 1.2), y: clamp(focus.y, 8, 30) };
}

function handleButtons() {
  state.hover = null;
  for (const b of buttons) {
    if (input.mouseX >= b.x && input.mouseX <= b.x + b.w && input.mouseY >= b.y && input.mouseY <= b.y + b.h) {
      state.hover = b.id;
      if (input.mousePressed) {
        audio.initAudio(); audio.uiTick();
        const [kind, val] = b.id.split(':');
        if (kind === 'diff') { state.difficulty = val; state.difficultyLabel = LEVELS[val].label; }
        else if (kind === 'ends') state.endsTotal = Number(val);
        else if (b.id === 'start' || b.id === 'again') startMatch();
        else if (b.id === 'nextEnd') nextEnd();
        else if (b.id === 'menu') state.screen = 'title';
      }
    }
  }
}

function update(dt) {
  state.time += dt;
  if (state.messageT > 0) { state.messageT -= dt; if (state.messageT <= 0) state.message = ''; }
  for (const t of state.trail) t.a -= dt * 0.05;
  state.trail = state.trail.filter((t) => t.a > 0);
  if (tapped('m')) say(audio.toggleMute() ? 'Sound off' : 'Sound on', 1.4);
  if (tapped('h')) state.help = !state.help;
  if (state.help && input.mousePressed) state.help = false;
  if (tapped('p') && state.screen === 'play') state.paused = !state.paused;
  if (tapped('z')) state.zoom = !state.zoom;
  if (tapped('f')) { state.speedMul = state.speedMul > 2 ? 1.55 : 3.4; say(state.speedMul > 2 ? 'Fast-forward on' : 'Normal speed', 1.4); }
  if (tapped('r') && state.screen !== 'title') startMatch();
  handleButtons();
  if (state.paused || state.help || state.frozen) return;
  state.stamina = Math.min(1, state.stamina + dt * (state.phase === 'slide' ? 0.02 : 0.25));
  if (state.screen !== 'play') return;
  if (state.phase === 'aim' || state.phase === 'charge') updateAim(dt);
  else if (state.phase === 'slide') updateSlide(dt);
  else if (state.phase === 'aiWait') updateAI(dt);
  else if (state.phase === 'between') {
    state.betweenTimer -= dt;
    if (state.betweenTimer <= 0) beginTurn();
  }
}

function draw() {
  buttons = [];
  const cam = currentCam();
  const view = R.makeView(L, cam);
  g.save();
  g.beginPath(); g.rect(0, 0, L.panelX, L.h); g.clip();
  R.drawSheet(g, L, view, state);
  const counting = scoreEnd(state.stones).counting;
  const sorted = [...state.stones].filter((s) => !s.out).sort((a, b) => a.y - b.y);
  for (const s of sorted) {
    R.drawStone(g, view, s, { counting: counting.includes(s.id), shot: counting[0] === s.id, scale: 1.35 });
  }
  if (state.screen === 'play' && state.turnTeam === 0 && (state.phase === 'aim' || state.phase === 'charge')) {
    R.drawAim(g, view, state);
  }
  if (state.phase === 'slide' || state.frozen) R.drawBrush(g, view, state.brush, state.sweeping);
  g.restore();
  R.drawPanel(g, L, state);
  R.drawBanner(g, L, state);
  if (state.screen === 'title') { R.drawTitle(g, L, state, buttons); R.drawTitleStart(g, L, state, buttons); }
  else if (state.screen === 'endSummary') R.drawEndSummary(g, L, state, buttons);
  else if (state.screen === 'matchOver') R.drawMatchOver(g, L, state, buttons);
  if (state.help) R.drawHelp(g, L, state);
  if (state.paused) {
    g.fillStyle = 'rgba(6,16,26,0.55)'; g.fillRect(0, 0, L.panelX, L.h);
    g.fillStyle = R.PALETTE.ink;
    g.font = '800 34px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText('Paused — P to resume', L.panelX / 2, L.h / 2);
  }
}

// ---- staged states for screenshots (?shot=cover|aim|sweep|score) ----
// Real game states rendered by the same code; used for the entry screenshots.
function place(team, x, y, angle = 0.5) {
  const s = makeStone(team, x, y);
  s.angle = angle;
  state.stones.push(s);
  return s;
}
function stageHouse() {
  state.stones = [];
  place(1, 0.55, 26.1, 0.4);            // crimson guard
  place(0, -0.85, 26.9, 1.2);           // amber guard
  place(1, 0.98, 30.85, 2.1);           // crimson in the four-foot
  place(0, -0.18, 29.86, 0.8);          // amber shot rock
  place(0, 0.72, 29.35, 1.7);           // amber counting second
  place(1, -1.15, 30.9, 2.8);
  place(0, 1.35, 31.25, 0.2);
  place(1, -0.45, 28.55, 1.1);
  for (let i = 0; i < 26; i++) {
    state.trail.push({ x: -0.35 + i * 0.016, y: 24.6 + i * 0.17, a: 0.35 + i / 40 });
  }
}
function stageShot(name) {
  state.screen = 'play';
  state.end = 3; state.endsTotal = 4;
  state.scores = [4, 3];
  state.endScores = [[2, 0, null, null], [0, 3, null, null]];
  state.hammer = 0;
  state.thrownBy = [5, 5];
  state.turnTeam = 0;
  state.phase = 'aim';
  stageHouse();
  if (name === 'cover') {
    state.aimAngle = -0.012; state.spin = 1; state.power = state.powerBase = 0.26;
    say('End 3 — Amber lying 2, hammer in hand', 99);
  } else if (name === 'aim') {
    state.thrownBy = [6, 6];
    state.aimAngle = 0.014; state.spin = -1; state.power = state.powerBase = 0.58;
    state.phase = 'charge';
    say('Hit weight — take out the shot rock', 99);
  } else if (name === 'sweep') {
    state.thrownBy = [5, 6];
    const s = place(0, -0.42, 21.6, 0.9);
    s.moving = true; s.vy = 2.1; s.spin = 1;
    state.deliveredId = s.id;
    state.phase = 'slide';
    state.sweeping = true;
    state.stamina = 0.58;
    state.brush = { x: -0.05, y: 22.15, t: 0.4 };
    state.trail = [];
    for (let i = 0; i < 34; i++) {
      state.trail.push({ x: -0.85 + i * 0.013, y: 15.5 + i * 0.18, a: 0.25 + i / 45 });
    }
    state.frozen = true;
    say('Sweep! Hold to run it farther and straighter', 99);
  } else if (name === 'score') {
    state.endScores = [[2, 0, 2, null], [0, 3, 0, null]];
    state.scores = [4, 3];
    state.endResult = { team: 0, points: 2, counting: [] };
    state.screen = 'endSummary';
    state.message = '';
  }
  state.previewKey = '';
  if (state.phase === 'aim' || state.phase === 'charge') refreshPreview();
}

const shotParam = params.get('shot');
if (shotParam) stageShot(shotParam);
else {
  // Title backdrop: a lived-in house behind the menu.
  state.end = 1; state.thrownBy = [4, 4]; state.turnTeam = 0;
  stageHouse();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
