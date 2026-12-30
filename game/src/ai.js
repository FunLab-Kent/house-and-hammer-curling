// AI skip: generates candidate shots (draw, guard, take-out, freeze, raise),
// simulates each with the real physics, and scores the resulting house.
// Difficulty controls search width and execution error, not cheating physics.
import { SHEET } from './config.js';
import { simulate, clamp } from './physics.js';
import { scoreEnd, distToTee, inHouse, isGuard } from './rules.js';

export const LEVELS = {
  club: { label: 'Club', error: 0.055, candidates: 26 },
  pro: { label: 'Pro', error: 0.028, candidates: 60 },
  champion: { label: 'Champion', error: 0.013, candidates: 110 },
};

// How good is this house for `team`? Points dominate; shot rock, guards and
// buried stones add shape value.
export function evaluate(stones, team, hammerTeam) {
  const score = scoreEnd(stones);
  let value = 0;
  if (score.team === team) value += score.points * 10;
  else if (score.team === 1 - team) value -= score.points * 10;
  for (const s of stones) {
    if (s.out) continue;
    const d = distToTee(s);
    const mine = s.team === team ? 1 : -1;
    if (inHouse(s)) value += mine * Math.max(0, 2.2 - d) * 1.6;
    else if (isGuard(s)) value += mine * (Math.abs(s.x) < 0.8 ? 1.15 : 0.55);
  }
  // Last stone advantage is worth about a point of shape.
  if (hammerTeam === team) value += 1.2;
  return value;
}

function aimAt(tx, ty, spin) {
  // Compensate for curl: aim off-line opposite the break.
  const dy = ty - SHEET.hackY;
  return Math.atan2(tx, dy) - spin * 0.021;
}
function speedFor(ty, extra = 0) {
  // v = sqrt(2 a d) with the sheet friction, plus intent.
  return Math.sqrt(2 * 0.26 * Math.max(4, ty - SHEET.hackY)) + extra;
}

function candidates(stones, team, ctx) {
  const list = [];
  const opp = stones.filter((s) => !s.out && s.team !== team);
  const mine = stones.filter((s) => !s.out && s.team === team);
  const shot = scoreEnd(stones);
  const add = (kind, angle, speed, spin) => list.push({ kind, team, angle, speed, spin });
  for (const spin of [1, -1]) {
    // Draws: button, four-foot, behind cover, back of house.
    add('draw', aimAt(0, SHEET.teeY, spin), speedFor(SHEET.teeY), spin);
    add('draw', aimAt(spin * 0.35, SHEET.teeY + 0.5, spin), speedFor(SHEET.teeY + 0.5), spin);
    add('draw', aimAt(-spin * 0.55, SHEET.teeY - 0.7, spin), speedFor(SHEET.teeY - 0.7), spin);
    // Guards: centre and corner.
    add('guard', aimAt(0, SHEET.teeY - 3.4, spin), speedFor(SHEET.teeY - 3.4), spin);
    add('guard', aimAt(spin * 1.05, SHEET.teeY - 2.6, spin), speedFor(SHEET.teeY - 2.6), spin);
  }
  // Take-outs and freezes on the stones that matter.
  const targets = opp.filter((s) => inHouse(s) || isGuard(s))
    .sort((a, b) => distToTee(a) - distToTee(b)).slice(0, 4);
  for (const t of targets) {
    for (const spin of [0.6, -0.6]) {
      add('takeout', aimAt(t.x, t.y, spin), speedFor(t.y, 1.9), spin);
      add('peel', aimAt(t.x, t.y, spin), speedFor(t.y, 2.6), spin);
      add('freeze', aimAt(t.x, t.y - 0.32, spin), speedFor(t.y - 0.32, 0.06), spin);
    }
  }
  // Raise one of ours into the house.
  for (const t of mine.filter(isGuard).slice(0, 2)) {
    add('raise', aimAt(t.x, t.y, 0.5), speedFor(t.y, 1.1), 0.5);
  }
  // Situation flavour: without hammer late, guards gain value; the search
  // sees it through evaluate(), this just widens the menu.
  if (ctx.stonesLeft <= 2 && shot.team !== team) {
    add('draw', aimAt(0.2, SHEET.teeY - 0.3, 1), speedFor(SHEET.teeY - 0.3), 1);
    add('draw', aimAt(-0.2, SHEET.teeY - 0.3, -1), speedFor(SHEET.teeY - 0.3), -1);
  }
  return list;
}

export function chooseShot(stones, team, ctx, rng = Math.random) {
  const level = LEVELS[ctx.difficulty] || LEVELS.pro;
  const menu = candidates(stones, team, ctx);
  let best = null;
  const tries = Math.min(menu.length * 3, level.candidates);
  for (let i = 0; i < tries; i++) {
    const base = menu[i % menu.length];
    const jitter = i < menu.length ? 0 : 1;
    const shot = {
      ...base,
      angle: base.angle + (rng() - 0.5) * 0.012 * jitter,
      speed: base.speed + (rng() - 0.5) * 0.14 * jitter,
    };
    const result = simulate(stones, shot);
    let value = evaluate(result.stones, team, ctx.hammer);
    if (result.delivered.out) value -= 2.5;
    if (!best || value > best.value) best = { shot, value };
  }
  // Execution error: the skip calls it, the thrower is human.
  const err = level.error;
  const final = {
    ...best.shot,
    angle: best.shot.angle + gauss(rng) * err * 0.16,
    speed: best.shot.speed * (1 + gauss(rng) * err * 0.55),
  };
  final.speed = clamp(final.speed, 2.6, 7.6);
  return { ...final, kind: best.shot.kind };
}

function gauss(rng) {
  let u = 0, v = 0;
  while (!u) u = rng();
  while (!v) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
