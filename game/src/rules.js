// Curling rules: house scoring, hog line, free guard zone, hammer.
import { SHEET, FGZ_STONES } from './config.js';

export function distToTee(s) { return Math.hypot(s.x, s.y - SHEET.teeY); }
export function inHouse(s) { return !s.out && distToTee(s) <= SHEET.houseR + SHEET.stoneR; }
export function isGuard(s) {
  return !s.out && !inHouse(s) && s.y > SHEET.farHogY && s.y < SHEET.teeY - SHEET.houseR &&
    Math.abs(s.x) < SHEET.halfWidth;
}

// Only the team with the closest stone scores, one point per stone that is
// closer than the opponent's best.
export function scoreEnd(stones) {
  const live = stones.filter(inHouse).sort((a, b) => distToTee(a) - distToTee(b));
  if (!live.length) return { team: -1, points: 0, counting: [] };
  const team = live[0].team;
  const counting = [];
  for (const s of live) {
    if (s.team !== team) break;
    counting.push(s.id);
  }
  return { team, points: counting.length, counting };
}

// Current shot rock picture: who is lying shot, and by how much.
export function lyingShot(stones) {
  const live = stones.filter(inHouse).sort((a, b) => distToTee(a) - distToTee(b));
  if (!live.length) return null;
  return { team: live[0].team, stone: live[0], count: scoreEnd(stones).points };
}

// Hog rule: a delivered stone that never fully crosses the far hog line and
// touches nothing is removed.
export function hogViolation(delivered) {
  return !delivered.out && !delivered.hitSomething &&
    delivered.y - SHEET.stoneR <= SHEET.farHogY;
}

// Five-rock rule: before FGZ_STONES stones are thrown, an opponent guard in
// the free guard zone may not be removed from play. Returns the guard that
// was illegally removed, or null.
export function fgzViolation(before, after, throwingTeam, stonesThrown) {
  if (stonesThrown >= FGZ_STONES) return null;
  const afterById = new Map(after.map((s) => [s.id, s]));
  for (const s of before) {
    if (s.team === throwingTeam || !isGuard(s)) continue;
    const now = afterById.get(s.id);
    if (!now || now.out) return s;
  }
  return null;
}

// Hammer passes to the team that did not score; a blank end keeps it.
export function nextHammer(scorer, hammer) {
  if (scorer === -1) return hammer;
  return 1 - scorer;
}
