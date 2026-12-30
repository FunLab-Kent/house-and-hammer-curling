// Canvas rendering: ice sheet, house, stones, brush trail, HUD panel with a
// house camera, and menu overlays. Deep teal/navy ice hall, amber accents.
import { SHEET, TEAMS, STONES_PER_END } from './config.js';
import { scoreEnd, lyingShot } from './rules.js';

export const PALETTE = {
  bg: '#0a1622', panel: '#0d2033', panelEdge: '#1d3d57',
  iceTop: '#eef6fa', iceBottom: '#c9e0ec', line: '#7fa8bf',
  teal: '#0f6f7a', navy: '#14456e', coral: '#d9534f', amber: '#f5a623',
  ink: '#e8f2f8', dim: '#93b4c9', faint: '#5d7f96',
};
const FONT = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';

let pebble = null;
function makePebble(doc) {
  const c = doc.createElement('canvas'); c.width = c.height = 140;
  const g = c.getContext('2d');
  let seed = 1234567;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 1000; i++) {
    g.fillStyle = rnd() > 0.45 ? 'rgba(255,255,255,0.55)' : 'rgba(110,155,185,0.30)';
    g.beginPath(); g.arc(rnd() * 140, rnd() * 140, 0.5 + rnd() * 1.2, 0, 7); g.fill();
  }
  return c;
}

export function layout(w, h) {
  const panelW = Math.max(310, Math.min(440, w * 0.37));
  const sheetAreaW = w - panelW;
  const scale = Math.min((h - 16) / 33.6, sheetAreaW / 6.2);
  return { w, h, panelW, panelX: w - panelW, scale, cx: sheetAreaW / 2 };
}
// World (metres, hack low y) -> screen (house at top). cam zooms to a focus.
export function makeView(L, cam) {
  const zoom = cam ? cam.zoom : 1;
  const s = L.scale * zoom;
  const fx = cam ? cam.x : 0;
  const fy = cam ? cam.y : 17.3;
  return { s, x: (wx) => L.cx + (wx - fx) * s, y: (wy) => L.h / 2 - (wy - fy) * s };
}
export function screenToWorld(L, cam, px, py) {
  const v = makeView(L, cam);
  const fx = cam ? cam.x : 0, fy = cam ? cam.y : 17.3;
  return { x: fx + (px - L.cx) / v.s, y: fy - (py - L.h / 2) / v.s };
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function text(g, str, x, y, size, color, weight = 600, align = 'left') {
  g.fillStyle = color;
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align; g.textBaseline = 'middle';
  g.fillText(str, x, y);
}

export function drawSheet(g, L, view, state) {
  const { s } = view;
  // Hall backdrop + boards.
  g.fillStyle = PALETTE.bg; g.fillRect(0, 0, L.panelX, L.h);
  const hall = g.createRadialGradient(L.cx, L.h * 0.32, 60, L.cx, L.h * 0.5, L.h * 0.85);
  hall.addColorStop(0, 'rgba(38,92,124,0.55)'); hall.addColorStop(1, 'rgba(10,22,34,0)');
  g.fillStyle = hall; g.fillRect(0, 0, L.panelX, L.h);
  // Boards with club signage down both sides of the sheet.
  g.save();
  g.font = `800 17px ${FONT}`; g.fillStyle = 'rgba(147,180,201,0.34)';
  for (const side of [-1, 1]) {
    g.save();
    g.translate(L.cx + side * (SHEET.halfWidth + 1.55) * s, L.h / 2);
    g.rotate(-Math.PI / 2);
    g.textAlign = 'center';
    g.fillText('HOUSE & HAMMER  ·  CURLING CLUB  ·  EST. 2026  ·  HOUSE & HAMMER', 0, 0);
    g.restore();
  }
  g.restore();
  const x0 = view.x(-SHEET.halfWidth - 0.55), x1 = view.x(SHEET.halfWidth + 0.55);
  const yTop = view.y(34.6), yBot = view.y(-0.6);
  g.fillStyle = '#12314a'; rr(g, x0 - 8, yTop - 8, x1 - x0 + 16, yBot - yTop + 16, 14); g.fill();
  g.strokeStyle = '#2a5a7d'; g.lineWidth = 2; g.stroke();
  // Ice.
  const grad = g.createLinearGradient(0, yTop, 0, yBot);
  grad.addColorStop(0, PALETTE.iceTop); grad.addColorStop(1, PALETTE.iceBottom);
  g.fillStyle = grad;
  g.fillRect(view.x(-SHEET.halfWidth), yTop, SHEET.halfWidth * 2 * s, yBot - yTop);
  if (!pebble) pebble = makePebble(g.canvas.ownerDocument);
  g.save();
  g.beginPath(); g.rect(view.x(-SHEET.halfWidth), yTop, SHEET.halfWidth * 2 * s, yBot - yTop); g.clip();
  g.globalAlpha = 0.5;
  g.fillStyle = g.createPattern(pebble, 'repeat');
  g.fillRect(view.x(-SHEET.halfWidth), yTop, SHEET.halfWidth * 2 * s, yBot - yTop);
  g.globalAlpha = 1;
  // Swept trail: polished streaks where the brush has worked.
  for (const t of state.trail) {
    g.fillStyle = `rgba(255,255,255,${0.20 * t.a})`;
    g.beginPath();
    g.ellipse(view.x(t.x), view.y(t.y), 0.30 * s, 0.55 * s, 0, 0, 7);
    g.fill();
  }
  g.restore();
  // Lines.
  const line = (y, color, width, dash = []) => {
    g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash);
    g.beginPath(); g.moveTo(view.x(-SHEET.halfWidth), view.y(y));
    g.lineTo(view.x(SHEET.halfWidth), view.y(y)); g.stroke(); g.setLineDash([]);
  };
  line(SHEET.teeY, PALETTE.line, 1.5);
  line(SHEET.farHogY, PALETTE.coral, 3);
  line(SHEET.nearHogY, PALETTE.coral, 3);
  line(SHEET.backY, PALETTE.navy, 2.5);
  g.strokeStyle = 'rgba(20,69,110,0.35)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(view.x(0), yTop); g.lineTo(view.x(0), yBot); g.stroke();
  // House rings: teal, white, coral, amber button.
  const hx = view.x(0), hy = view.y(SHEET.teeY);
  const rings = [
    [SHEET.houseR, PALETTE.teal], [1.22, '#f4fafc'], [0.61, PALETTE.coral], [0.30, '#f4fafc'],
  ];
  for (const [r, c] of rings) {
    g.fillStyle = c; g.beginPath(); g.arc(hx, hy, r * s, 0, 7); g.fill();
    g.strokeStyle = 'rgba(20,69,110,0.25)'; g.lineWidth = 1; g.stroke();
  }
  g.fillStyle = PALETTE.amber;
  g.beginPath(); g.arc(hx, hy, 0.09 * s, 0, 7); g.fill();
  // Hack.
  g.fillStyle = '#33475c';
  rr(g, view.x(-0.28), view.y(SHEET.hackY) - 3, 0.56 * s, 7, 3); g.fill();
  // Side labels.
  if (s > 14) {
    text(g, 'HOG', view.x(SHEET.halfWidth) + 6, view.y(SHEET.farHogY), 10, PALETTE.faint, 700);
    text(g, 'TEE', view.x(SHEET.halfWidth) + 6, view.y(SHEET.teeY), 10, PALETTE.faint, 700);
    text(g, 'BACK', view.x(SHEET.halfWidth) + 6, view.y(SHEET.backY), 10, PALETTE.faint, 700);
  }
}

export function drawStone(g, view, stone, opts = {}) {
  const { s } = view;
  const x = view.x(stone.x), y = view.y(stone.y), r = SHEET.stoneR * s * (opts.scale || 1);
  const team = TEAMS[stone.team];
  // Shadow.
  g.fillStyle = 'rgba(18,48,72,0.30)';
  g.beginPath(); g.ellipse(x + r * 0.22, y + r * 0.34, r * 1.02, r * 0.82, 0, 0, 7); g.fill();
  // Granite body.
  const grad = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r * 1.05);
  grad.addColorStop(0, '#f2f5f7'); grad.addColorStop(0.55, '#c3ced6'); grad.addColorStop(1, '#8d9aa6');
  g.fillStyle = grad;
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.strokeStyle = 'rgba(40,60,80,0.55)'; g.lineWidth = Math.max(1, r * 0.07); g.stroke();
  // Running band speckle.
  g.fillStyle = 'rgba(70,90,110,0.35)';
  for (let i = 0; i < 7; i++) {
    const a = stone.angle + i * 0.9;
    g.beginPath();
    g.arc(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78, r * 0.07, 0, 7);
    g.fill();
  }
  // Coloured top + handle, rotating with the stone.
  g.fillStyle = team.color;
  g.beginPath(); g.arc(x, y, r * 0.62, 0, 7); g.fill();
  g.strokeStyle = team.dark; g.lineWidth = Math.max(1, r * 0.08); g.stroke();
  g.save();
  g.translate(x, y); g.rotate(stone.angle);
  g.fillStyle = team.dark;
  rr(g, -r * 0.52, -r * 0.16, r * 1.04, r * 0.32, r * 0.16); g.fill();
  g.fillStyle = team.light;
  rr(g, -r * 0.52, -r * 0.16, r * 1.04, r * 0.13, r * 0.07); g.fill();
  g.restore();
  if (opts.counting) {
    g.strokeStyle = PALETTE.amber; g.lineWidth = 2.5;
    g.setLineDash([5, 4]);
    g.beginPath(); g.arc(x, y, r + 5, 0, 7); g.stroke(); g.setLineDash([]);
  }
  if (opts.shot) {
    g.fillStyle = PALETTE.amber;
    g.beginPath();
    g.moveTo(x, y - r - 13); g.lineTo(x - 6, y - r - 23); g.lineTo(x + 6, y - r - 23);
    g.closePath(); g.fill();
  }
}

export function drawBrush(g, view, brush, active) {
  if (!brush) return;
  const { s } = view;
  const x = view.x(brush.x), y = view.y(brush.y);
  const wob = active ? Math.sin(brush.t * 34) * 0.10 * s : 0;
  g.save();
  g.translate(x + wob, y);
  g.rotate(0.5);
  // Shaft.
  g.strokeStyle = '#5b4326'; g.lineWidth = Math.max(2, 0.035 * s); g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0.55 * s, 1.15 * s); g.stroke();
  // Head.
  g.fillStyle = active ? PALETTE.amber : '#8a6a35';
  rr(g, -0.42 * s, -0.14 * s, 0.84 * s, 0.28 * s, 0.10 * s); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = -2; i <= 2; i++) g.fillRect(i * 0.11 * s - 1, 0.08 * s, 2, 0.10 * s);
  g.restore();
}

export function drawAim(g, view, state) {
  const p = state.preview;
  if (!p) return;
  const { s } = view;
  // Delivery stone waiting in the hack.
  drawStone(g, view, { x: 0, y: SHEET.hackY, team: state.turnTeam, angle: state.spin > 0 ? 0.4 : -0.4 }, { scale: 1.35 });
  // Trajectory dots along the simulated curl.
  p.path.forEach((pt, i) => {
    if (i % 2) return;
    const fade = 1 - i / Math.max(1, p.path.length);
    g.fillStyle = `rgba(245,166,35,${0.25 + fade * 0.65})`;
    g.beginPath(); g.arc(view.x(pt.x), view.y(pt.y), Math.max(2, 0.045 * s), 0, 7); g.fill();
  });
  // Ghost at first contact or rest.
  const end = p.firstHit || p.path[p.path.length - 1];
  if (end) {
    g.strokeStyle = 'rgba(245,166,35,0.9)'; g.lineWidth = 2; g.setLineDash([4, 4]);
    g.beginPath(); g.arc(view.x(end.x), view.y(end.y), SHEET.stoneR * s, 0, 7); g.stroke();
    g.setLineDash([]);
  }
  // Broom target where the skip wants the line.
  const tx = view.x(Math.sin(state.aimAngle) * 26), ty = view.y(SHEET.hackY + Math.cos(state.aimAngle) * 26);
  g.strokeStyle = 'rgba(15,111,122,0.85)'; g.lineWidth = 3; g.lineCap = 'round';
  g.beginPath(); g.moveTo(tx - 9, ty); g.lineTo(tx + 9, ty);
  g.moveTo(tx, ty - 9); g.lineTo(tx, ty + 9); g.stroke();
}

function pips(g, x, y, thrown, color) {
  for (let i = 0; i < STONES_PER_END; i++) {
    g.fillStyle = i < thrown ? 'rgba(255,255,255,0.16)' : color;
    g.beginPath(); g.arc(x + i * 17, y, 6, 0, 7); g.fill();
    if (i >= thrown) { g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.stroke(); }
  }
}

export function drawPanel(g, L, state) {
  const x = L.panelX, w = L.panelW;
  g.fillStyle = PALETTE.panel; g.fillRect(x, 0, w, L.h);
  g.fillStyle = PALETTE.panelEdge; g.fillRect(x, 0, 2, L.h);
  const pad = 22, ix = x + pad, iw = w - pad * 2;
  let y = 34;
  text(g, 'HOUSE & HAMMER', ix, y, 25, PALETTE.ink, 800);
  text(g, 'curling club', ix + iw, y + 1, 14, PALETTE.amber, 700, 'right');
  y += 30;
  text(g, `End ${state.end} of ${state.endsTotal}  ·  ${state.difficultyLabel} AI`, ix, y, 14, PALETTE.dim, 600);
  y += 26;
  // Score cards.
  for (let t = 0; t < 2; t++) {
    const team = TEAMS[t];
    const cardH = 74;
    g.fillStyle = state.turnTeam === t && state.screen === 'play' ? '#16334d' : '#10273c';
    rr(g, ix, y, iw, cardH, 12); g.fill();
    g.strokeStyle = state.turnTeam === t && state.screen === 'play' ? team.color : PALETTE.panelEdge;
    g.lineWidth = 2; g.stroke();
    g.fillStyle = team.color;
    g.beginPath(); g.arc(ix + 26, y + 26, 13, 0, 7); g.fill();
    g.fillStyle = team.dark;
    rr(g, ix + 17, y + 22, 18, 7, 3); g.fill();
    text(g, team.name + (t === 0 ? '  (you)' : '  (AI)'), ix + 48, y + 20, 17, PALETTE.ink, 700);
    if (state.hammer === t) text(g, '🔨 hammer', ix + 48, y + 42, 12.5, PALETTE.amber, 700);
    text(g, String(state.scores[t]), ix + iw - 18, y + 30, 40, PALETTE.ink, 800, 'right');
    pips(g, ix + 48, y + 60, state.thrownBy[t], team.color);
    y += cardH + 12;
  }
  // Lying shot.
  const lying = lyingShot(state.stones);
  const score = scoreEnd(state.stones);
  g.fillStyle = '#0a1c2c'; rr(g, ix, y, iw, 40, 10); g.fill();
  if (lying) {
    text(g, `${TEAMS[lying.team].name} lying ${score.points}`, ix + 14, y + 20, 15, TEAMS[lying.team].light, 700);
  } else {
    text(g, 'House is empty', ix + 14, y + 20, 15, PALETTE.dim, 600);
  }
  if (state.lastShotKind) text(g, state.lastShotKind, ix + iw - 14, y + 20, 13, PALETTE.faint, 600, 'right');
  y += 54;
  // House camera.
  text(g, 'HOUSE CAM', ix, y, 12, PALETTE.faint, 800);
  y += 10;
  const camH = Math.min(238, L.h - y - 250);
  if (camH > 110) {
    g.save();
    rr(g, ix, y, iw, camH, 12); g.clip();
    const camView = {
      s: iw / 5.4,
      x: (wx) => ix + iw / 2 + wx * (iw / 5.4),
      y: (wy) => y + camH / 2 - (wy - (SHEET.teeY - 0.35)) * (iw / 5.4),
    };
    const grad = g.createLinearGradient(0, y, 0, y + camH);
    grad.addColorStop(0, PALETTE.iceTop); grad.addColorStop(1, PALETTE.iceBottom);
    g.fillStyle = grad; g.fillRect(ix, y, iw, camH);
    if (pebble) {
      g.globalAlpha = 0.45; g.fillStyle = g.createPattern(pebble, 'repeat');
      g.fillRect(ix, y, iw, camH); g.globalAlpha = 1;
    }
    const hx = camView.x(0), hy = camView.y(SHEET.teeY);
    for (const [r, c] of [[SHEET.houseR, PALETTE.teal], [1.22, '#f4fafc'], [0.61, PALETTE.coral], [0.30, '#f4fafc']]) {
      g.fillStyle = c; g.beginPath(); g.arc(hx, hy, r * camView.s, 0, 7); g.fill();
    }
    g.fillStyle = PALETTE.amber; g.beginPath(); g.arc(hx, hy, 0.09 * camView.s, 0, 7); g.fill();
    g.strokeStyle = PALETTE.coral; g.lineWidth = 3;
    g.beginPath(); g.moveTo(ix, camView.y(SHEET.farHogY)); g.lineTo(ix + iw, camView.y(SHEET.farHogY)); g.stroke();
    for (const st of state.stones) if (!st.out) drawStone(g, camView, st, { counting: score.counting.includes(st.id) });
    g.restore();
    g.strokeStyle = PALETTE.panelEdge; g.lineWidth = 2; rr(g, ix, y, iw, camH, 12); g.stroke();
    y += camH + 16;
  }
  drawControls(g, ix, y, iw, state);
}

function drawControls(g, ix, y, iw, state) {
  // Power meter.
  text(g, 'POWER', ix, y, 12, PALETTE.faint, 800);
  const labels = ['guard', 'draw', 'hit', 'peel'];
  labels.forEach((lab, i) => text(g, lab, ix + 78 + i * (iw - 96) / 3, y, 11, PALETTE.faint, 600, 'center'));
  y += 14;
  g.fillStyle = '#0a1c2c'; rr(g, ix, y, iw, 20, 8); g.fill();
  const pw = iw * state.power;
  const grad = g.createLinearGradient(ix, 0, ix + iw, 0);
  grad.addColorStop(0, PALETTE.teal); grad.addColorStop(0.62, PALETTE.amber); grad.addColorStop(1, PALETTE.coral);
  g.fillStyle = grad; rr(g, ix, y, Math.max(14, pw), 20, 8); g.fill();
  // Draw-weight tick.
  const drawFrac = (3.86 - 2.6) / (7.6 - 2.6);
  g.fillStyle = '#fff'; g.fillRect(ix + iw * drawFrac - 1, y - 3, 2, 26);
  y += 36;
  // Spin + sweep stamina.
  text(g, `SPIN ${state.spin > 0 ? 'curl right ⟳' : state.spin < 0 ? '⟲ curl left' : 'straight'}`, ix, y, 13.5, PALETTE.ink, 700);
  text(g, 'Q / E', ix + iw, y, 12, PALETTE.faint, 600, 'right');
  y += 22;
  text(g, 'SWEEP', ix, y, 12, PALETTE.faint, 800);
  g.fillStyle = '#0a1c2c'; rr(g, ix + 62, y - 7, iw - 62, 14, 6); g.fill();
  g.fillStyle = state.sweeping ? PALETTE.amber : PALETTE.teal;
  rr(g, ix + 62, y - 7, Math.max(10, (iw - 62) * state.stamina), 14, 6); g.fill();
  y += 30;
  const help = [
    'Mouse aim · hold & release: throw',
    'Hold mouse / Space while sliding: sweep',
    '←→ fine aim · ↑↓ power · Z zoom · F fast',
    'H help · P pause · M mute · R restart',
  ];
  for (const line of help) { text(g, line, ix, y, 12.5, PALETTE.dim, 500); y += 19; }
}

export function drawBanner(g, L, state) {
  if (!state.message) return;
  const w = Math.min(430, L.panelX - 60);
  const x = 24, y = 24;
  g.fillStyle = 'rgba(10,28,44,0.88)'; rr(g, x, y, w, 52, 14); g.fill();
  g.strokeStyle = PALETTE.amber; g.lineWidth = 2; g.stroke();
  text(g, state.message, x + w / 2, y + 26, 19, PALETTE.ink, 700, 'center');
}

function overlayBox(g, L, w, h) {
  g.fillStyle = 'rgba(6,16,26,0.72)'; g.fillRect(0, 0, L.panelX, L.h);
  const x = (L.panelX - w) / 2, y = (L.h - h) / 2;
  g.fillStyle = '#0d2236'; rr(g, x, y, w, h, 18); g.fill();
  g.strokeStyle = PALETTE.panelEdge; g.lineWidth = 2; g.stroke();
  return { x, y, w, h };
}
export function button(g, x, y, w, h, label, active, hover) {
  g.fillStyle = active ? PALETTE.amber : hover ? '#1a3a56' : '#122c44';
  rr(g, x, y, w, h, 11); g.fill();
  g.strokeStyle = active ? '#ffd27a' : PALETTE.panelEdge; g.lineWidth = 1.5; g.stroke();
  text(g, label, x + w / 2, y + h / 2, 16, active ? '#231600' : PALETTE.ink, 700, 'center');
  return { x, y, w, h };
}

export function drawTitle(g, L, state, buttons) {
  const { x, y, w } = overlayBox(g, L, 520, 505);
  const cx = x + w / 2;
  // Mini house emblem.
  const rings = [[64, PALETTE.teal], [44, '#f4fafc'], [24, PALETTE.coral], [11, PALETTE.amber]];
  for (const [r, c] of rings) { g.fillStyle = c; g.beginPath(); g.arc(cx, y + 86, r, 0, 7); g.fill(); }
  drawStone(g, { s: 150, x: () => cx + 30, y: () => y + 66 }, { x: 0, y: 0, team: 0, angle: 0.6 });
  text(g, 'HOUSE & HAMMER', cx, y + 186, 38, PALETTE.ink, 800, 'center');
  text(g, 'A curling duel against the AI skip', cx, y + 218, 16, PALETTE.dim, 500, 'center');
  text(g, 'AI LEVEL', x + 60, y + 262, 12, PALETTE.faint, 800);
  ['club', 'pro', 'champion'].forEach((d, i) => {
    buttons.push({ id: 'diff:' + d, ...button(g, x + 60 + i * 140, y + 282, 128, 42, d[0].toUpperCase() + d.slice(1), state.difficulty === d, state.hover === 'diff:' + d) });
  });
  text(g, 'ENDS', x + 60, y + 348, 12, PALETTE.faint, 800);
  [2, 4, 6, 8].forEach((n, i) => {
    buttons.push({ id: 'ends:' + n, ...button(g, x + 60 + i * 104, y + 368, 92, 42, String(n), state.endsTotal === n, state.hover === 'ends:' + n) });
  });
}

export function drawTitleStart(g, L, state, buttons) {
  const w = 520, h = 505;
  const x = (L.panelX - w) / 2, y = (L.h - h) / 2;
  buttons.push({ id: 'start', ...button(g, x + 60, y + h - 58, w - 120, 46, '▶  Take the ice', true, state.hover === 'start') });
}

export function drawEndSummary(g, L, state, buttons) {
  const { x, y, w, h } = overlayBox(g, L, 500, 400);
  const cx = x + w / 2;
  const s = state.endResult;
  text(g, `END ${state.end} COMPLETE`, cx, y + 48, 15, PALETTE.faint, 800, 'center');
  const headline = s.team === -1 ? 'Blank end' : `${TEAMS[s.team].name} scores ${s.points}`;
  text(g, headline, cx, y + 92, 34, s.team === -1 ? PALETTE.ink : TEAMS[s.team].light, 800, 'center');
  // End-by-end grid.
  const gx = x + 60, gy = y + 140, cell = Math.min(44, (w - 170) / state.endsTotal);
  text(g, '', gx, gy, 12, PALETTE.dim);
  for (let e = 0; e < state.endsTotal; e++) {
    text(g, String(e + 1), gx + 64 + e * cell + cell / 2, gy, 13, PALETTE.faint, 700, 'center');
  }
  for (let t = 0; t < 2; t++) {
    text(g, TEAMS[t].short, gx + 26, gy + 34 + t * 36, 14, TEAMS[t].light, 800, 'center');
    for (let e = 0; e < state.endsTotal; e++) {
      const v = state.endScores[t][e];
      g.fillStyle = e === state.end - 1 ? '#1a3a56' : '#0a1c2c';
      rr(g, gx + 64 + e * cell + 2, gy + 18 + t * 36, cell - 4, 32, 7); g.fill();
      text(g, v === null || v === undefined ? '·' : String(v), gx + 64 + e * cell + cell / 2, gy + 34 + t * 36, 16, PALETTE.ink, 700, 'center');
    }
    text(g, String(state.scores[t]), gx + 76 + state.endsTotal * cell, gy + 34 + t * 36, 20, PALETTE.ink, 800, 'left');
  }
  text(g, state.end >= state.endsTotal ? 'Final result next' :
    `${TEAMS[state.hammer].name} has hammer in end ${state.end + 1}`,
    cx, y + 258, 15, PALETTE.dim, 600, 'center');
  buttons.push({ id: 'nextEnd', ...button(g, x + 90, y + h - 72, w - 180, 46,
    state.end >= state.endsTotal ? 'See final result' : 'Next end →', true, state.hover === 'nextEnd') });
}

export function drawMatchOver(g, L, state, buttons) {
  const { x, y, w, h } = overlayBox(g, L, 500, 380);
  const cx = x + w / 2;
  const [a, b] = state.scores;
  const headline = a === b ? 'Honours even' : a > b ? '🏆 Amber wins the match' : 'Crimson wins the match';
  text(g, headline, cx, y + 84, 32, a >= b ? PALETTE.amber : TEAMS[1].light, 800, 'center');
  text(g, `${a} — ${b}`, cx, y + 142, 54, PALETTE.ink, 800, 'center');
  text(g, `${state.endsTotal} ends · ${state.difficultyLabel} AI`, cx, y + 190, 15, PALETTE.dim, 600, 'center');
  buttons.push({ id: 'again', ...button(g, x + 90, y + h - 140, w - 180, 46, 'Play again', true, state.hover === 'again') });
  buttons.push({ id: 'menu', ...button(g, x + 90, y + h - 80, w - 180, 46, 'Change level / ends', false, state.hover === 'menu') });
}

export function drawHelp(g, L, state) {
  const { x, y, w } = overlayBox(g, L, 560, 520);
  let cy = y + 44;
  text(g, 'HOW TO PLAY', x + 40, cy, 22, PALETTE.ink, 800); cy += 40;
  const lines = [
    ['Aim', 'Move the mouse. The amber dots simulate the curl.'],
    ['Throw', 'Hold mouse (or Space) to charge power, release to deliver.'],
    ['Spin', 'Q curls left, E curls right. More break as it slows.'],
    ['Sweep', 'While it slides, hold mouse / Space. Sweeping makes'],
    ['', 'the stone run farther and straighter — watch stamina.'],
    ['Fine tune', 'Arrow keys nudge aim and power before you throw.'],
    ['Scoring', 'Only the closest team scores, per stone inside'],
    ['', 'the opponent\u2019s best. Hammer throws last each end.'],
    ['Rules', 'Five-rock free guard zone, hog line and back line'],
    ['', 'are enforced. Blank ends keep the hammer.'],
    ['Keys', 'Z house zoom · F fast-forward · P pause · M mute'],
  ];
  for (const [k, v] of lines) {
    if (k) text(g, k, x + 40, cy, 15, PALETTE.amber, 700);
    text(g, v, x + 150, cy, 15, PALETTE.ink, 500);
    cy += 30;
  }
  text(g, 'Press H or click to close', x + w / 2, cy + 14, 14, PALETTE.dim, 600, 'center');
}
