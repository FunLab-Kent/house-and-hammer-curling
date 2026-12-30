// Stone physics: sliding friction, rotation curl, elastic collisions and
// sweeping. Pure functions over plain stone objects so the same code drives
// the live game, the aim preview, the AI search and the Node sanity tests.
import { SHEET, PHYSICS } from './config.js';

let nextId = 1;
export function makeStone(team, x, y) {
  return {
    id: nextId++, team, x, y, vx: 0, vy: 0,
    spin: 0, angle: Math.random() * Math.PI * 2,
    moving: false, out: false, delivered: false, hitSomething: false,
  };
}
export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}
export function speed(s) { return Math.hypot(s.vx, s.vy); }

// Advance every stone by dt seconds. opts.sweep is 0..1 (brush effort on the
// delivered stone), opts.onCollide(a, b, impact) reports stone hits.
export function stepPhysics(stones, dt, opts = {}) {
  const events = [];
  for (const s of stones) {
    if (s.out || !s.moving) continue;
    const v = speed(s);
    if (v <= PHYSICS.stopSpeed) { s.vx = 0; s.vy = 0; s.moving = false; continue; }
    const swept = opts.sweepStoneId === s.id ? (opts.sweep || 0) : 0;
    // Curl grows as the stone slows: the classic late break.
    const lateBreak = 1 + Math.max(0, 1.2 - v) * 0.8;
    const curlAcc = s.spin * PHYSICS.curl * lateBreak * (1 - swept * (1 - PHYSICS.sweepCurl));
    // Lateral direction is perpendicular to travel.
    const px = s.vy / v, py = -s.vx / v; // spin > 0 curls right
    s.vx += px * curlAcc * dt;
    s.vy += py * curlAcc * dt;
    const decel = PHYSICS.friction * (1 - swept * (1 - PHYSICS.sweepFriction));
    const nv = Math.max(0, speed(s) - decel * dt);
    const scale = speed(s) > 0 ? nv / speed(s) : 0;
    s.vx *= scale; s.vy *= scale;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * dt * 0.9;
    if (nv <= PHYSICS.stopSpeed) { s.vx = 0; s.vy = 0; s.moving = false; }
  }
  // Stone-stone collisions: equal masses, near-elastic, with a whisper of
  // spin transfer so take-outs feel alive.
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (a.out || b.out) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const min = SHEET.stoneR * 2;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      const overlap = (min - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rvn >= 0) continue;
      const impulse = -(1 + PHYSICS.restitution) * rvn / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      const spinKick = impulse * 0.22;
      b.spin = clamp(b.spin + spinKick * Math.sign((a.vx * ny - a.vy * nx) || 1), -1.4, 1.4);
      a.spin *= 0.55;
      a.moving = speed(a) > PHYSICS.stopSpeed;
      b.moving = speed(b) > PHYSICS.stopSpeed;
      a.hitSomething = true; b.hitSomething = true;
      events.push({ a: a.id, b: b.id, impact: Math.abs(rvn), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      if (opts.onCollide) opts.onCollide(a, b, Math.abs(rvn));
    }
  }
  // Out of play: sides and the back line.
  for (const s of stones) {
    if (s.out) continue;
    if (Math.abs(s.x) > SHEET.halfWidth + SHEET.stoneR * 0.4 || s.y - SHEET.stoneR > SHEET.backY || s.y < 0.2) {
      s.out = true; s.moving = false; s.vx = 0; s.vy = 0;
    }
  }
  return events;
}

export function anyMoving(stones) { return stones.some((s) => s.moving && !s.out); }

// Simulate a delivery on clones until everything stops. Returns final stones
// plus the delivered stone's path (for the aim preview).
export function simulate(stones, shot, opts = {}) {
  const sim = cloneStones(stones);
  const stone = makeStone(shot.team, 0, SHEET.hackY);
  stone.id = -1;
  stone.vx = Math.sin(shot.angle) * shot.speed;
  stone.vy = Math.cos(shot.angle) * shot.speed;
  stone.spin = shot.spin;
  stone.moving = true; stone.delivered = true;
  sim.push(stone);
  const path = [{ x: stone.x, y: stone.y }];
  const dt = 1 / 120;
  let t = 0, firstHit = null;
  while (anyMoving(sim) && t < 30) {
    const ev = stepPhysics(sim, dt, opts.sweep ? { sweep: opts.sweep, sweepStoneId: -1 } : {});
    if (!firstHit && ev.length) firstHit = { x: ev[0].x, y: ev[0].y };
    t += dt;
    if (path.length === 0 || Math.hypot(stone.x - path[path.length - 1].x, stone.y - path[path.length - 1].y) > 0.35) {
      path.push({ x: stone.x, y: stone.y });
    }
  }
  return { stones: sim, delivered: stone, path, firstHit, time: t };
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
