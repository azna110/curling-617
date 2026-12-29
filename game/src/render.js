// Rendering: an outdoor night sheet under the aurora, seen from above.
// The camera follows the delivered stone; a minimap always shows the whole
// sheet, and the scoreboard carries end, hammer and score.
import { VIEW, SHEET, TEAMS, MATCH, WEIGHT, clamp, makeRng } from './config.js';
import { distanceToButton, inHouse, scoreEnd } from './physics.js';

export const SCALE = 62;               // pixels per metre, uniform both axes
export const SHEET_CY = 428;           // screen y of the centre line

export function worldToScreen(x, y, camX) {
  return { x: VIEW.width / 2 + (x - camX) * SCALE, y: SHEET_CY + y * SCALE };
}
export function screenToWorldY(py) { return (py - SHEET_CY) / SCALE; }
export function screenToWorldX(px, camX) { return camX + (px - VIEW.width / 2) / SCALE; }

export const CALL_BUTTONS = [
  { id: 'guard', label: '1  GUARD', x: 356, y: 648, w: 150, h: 44 },
  { id: 'draw', label: '2  DRAW', x: 522, y: 648, w: 150, h: 44 },
  { id: 'hit', label: '3  TAKE-OUT', x: 688, y: 648, w: 170, h: 44 },
];
export const TURN_BUTTONS = [
  { id: -1, label: 'Q  IN-TURN', x: 884, y: 648, w: 150, h: 44 },
  { id: 1, label: 'E  OUT-TURN', x: 1050, y: 648, w: 160, h: 44 },
];

const pebbles = (() => {
  const rng = makeRng(20261229);
  return Array.from({ length: 900 }, () => ({ x: rng() * 44 - 1, y: (rng() * 2 - 1) * SHEET.halfWidth, r: 0.6 + rng() * 1.5, a: 0.05 + rng() * 0.12 }));
})();
const stars = (() => {
  const rng = makeRng(777);
  return Array.from({ length: 160 }, () => ({ x: rng() * VIEW.width, y: rng() * 250, r: rng() * 1.6 + 0.4, a: 0.25 + rng() * 0.7 }));
})();

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawScene(ctx, state, time) {
  drawNight(ctx, time);
  drawSheet(ctx, state);
  drawTrails(ctx, state);
  if (state.phase === 'aim' && state.preview) drawAimPreview(ctx, state, time);
  drawStones(ctx, state, time);
  if (state.phase === 'sliding') drawSweepers(ctx, state, time);
  drawScoreboard(ctx, state);
  drawBanner(ctx, state);
  drawControls(ctx, state, time);
  if (state.phase === 'title') drawTitle(ctx, state, time);
  if (state.phase === 'endSummary') drawEndSummary(ctx, state);
  if (state.phase === 'matchEnd') drawMatchEnd(ctx, state);
  if (state.paused) drawPause(ctx);
}

function drawNight(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#071426');
  sky.addColorStop(0.45, '#0d2b47');
  sky.addColorStop(1, '#123a52');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  for (const s of stars) {
    ctx.globalAlpha = s.a * (0.7 + 0.3 * Math.sin(time * 1.7 + s.x));
    ctx.fillStyle = '#dff3ff';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Aurora ribbons drifting over the far boards.
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = -40; x <= VIEW.width + 40; x += 32) {
      const y = 118 + band * 34 + Math.sin(x / 210 + time * 0.35 + band * 1.7) * 26;
      if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ['rgba(64,255,190,.20)', 'rgba(80,200,255,.16)', 'rgba(190,120,255,.13)'][band];
    ctx.lineWidth = 30 - band * 7;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  drawPines(ctx, 252, 1);
  drawPines(ctx, 612, -1);
}

function drawPines(ctx, baseY, dir) {
  ctx.fillStyle = 'rgba(6,26,34,.92)';
  const rng = makeRng(dir > 0 ? 41 : 97);
  for (let x = -20; x < VIEW.width + 30; x += 34 + rng() * 30) {
    const h = (34 + rng() * 42) * dir;
    const w = 15 + rng() * 10;
    ctx.beginPath();
    ctx.moveTo(x - w, baseY);
    ctx.lineTo(x, baseY - h);
    ctx.lineTo(x + w, baseY);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(x - 2, baseY - (dir > 0 ? 4 : -4), 4, 6 * dir);
  }
}

function drawSheet(ctx, state) {
  const camX = state.camX;
  const top = worldToScreen(0, -SHEET.halfWidth, camX).y;
  const bottom = worldToScreen(0, SHEET.halfWidth, camX).y;
  const left = worldToScreen(-1.2, 0, camX).x;
  const right = worldToScreen(SHEET.length + 0.6, 0, camX).x;

  // Snow banks and boards.
  ctx.fillStyle = '#dceef7';
  rr(ctx, left - 14, top - 26, right - left + 28, bottom - top + 52, 18); ctx.fill();
  ctx.fillStyle = '#8a5a34';
  rr(ctx, left - 8, top - 14, right - left + 16, bottom - top + 28, 12); ctx.fill();

  // Ice.
  const ice = ctx.createLinearGradient(0, top, 0, bottom);
  ice.addColorStop(0, '#cfe9f6');
  ice.addColorStop(0.5, '#eef8fd');
  ice.addColorStop(1, '#c4e2f2');
  ctx.fillStyle = ice;
  ctx.fillRect(left, top, right - left, bottom - top);

  // Pebbled texture.
  for (const p of pebbles) {
    const s = worldToScreen(p.x, p.y, camX);
    if (s.x < -4 || s.x > VIEW.width + 4) continue;
    ctx.globalAlpha = p.a;
    ctx.fillStyle = '#7fb6d4';
    ctx.beginPath(); ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawHouse(ctx, state);
  drawSheetLines(ctx, state);

  // Rink name painted along the far board.
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  const labelX = worldToScreen(21, 0, camX).x;
  if (labelX > -200 && labelX < VIEW.width + 200) {
    ctx.fillText('A U R O R A   S H E E T   ·   N I G H T   C U R L I N G   C L U B', labelX, top - 3);
  }
  ctx.restore();
}

function drawHouse(ctx, state) {
  const c = worldToScreen(SHEET.teeX, 0, state.camX);
  if (c.x < -260 || c.x > VIEW.width + 260) return;
  const rings = [
    [SHEET.houseRadius, '#2b6cb0'],
    [1.22, '#f4fafe'],
    [0.61, '#d63a2a'],
    [0.20, '#f4fafe'],
  ];
  for (const [r, colour] of rings) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * SCALE, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,50,80,.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(c.x, c.y, 0.075 * SCALE, 0, Math.PI * 2);
  ctx.fillStyle = '#123a5c';
  ctx.fill();
}

function drawSheetLines(ctx, state) {
  const camX = state.camX;
  const top = worldToScreen(0, -SHEET.halfWidth, camX).y;
  const bottom = worldToScreen(0, SHEET.halfWidth, camX).y;
  const line = (wx, colour, width, dash) => {
    const x = worldToScreen(wx, 0, camX).x;
    if (x < -20 || x > VIEW.width + 20) return;
    ctx.save();
    ctx.strokeStyle = colour; ctx.lineWidth = width;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
    ctx.restore();
  };
  // Centre line the whole length.
  ctx.save();
  ctx.strokeStyle = 'rgba(30,90,140,.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, SHEET_CY); ctx.lineTo(VIEW.width, SHEET_CY); ctx.stroke();
  ctx.restore();
  line(SHEET.hogNearX, '#d63a2a', 7);
  line(SHEET.hogFarX, '#d63a2a', 7);
  line(SHEET.teeX, 'rgba(30,90,140,.55)', 3);
  line(SHEET.backX, 'rgba(30,90,140,.55)', 3);
  // Hack: two footholds at the delivery end.
  const hack = worldToScreen(SHEET.hackX, 0, camX);
  if (hack.x > -60 && hack.x < VIEW.width + 60) {
    ctx.fillStyle = '#33475c';
    rr(ctx, hack.x - 26, hack.y - 26, 30, 13, 5); ctx.fill();
    rr(ctx, hack.x - 26, hack.y + 13, 30, 13, 5); ctx.fill();
  }
  // Hog-line labels.
  ctx.fillStyle = 'rgba(160,40,28,.8)';
  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const wx of [SHEET.hogNearX, SHEET.hogFarX]) {
    const x = worldToScreen(wx, 0, camX).x;
    if (x > 0 && x < VIEW.width) ctx.fillText('HOG', x, top + 18);
  }
}

function drawTrails(ctx, state) {
  for (const s of state.stones) {
    if (!s.trail || s.trail.length < 2 || s.removed) continue;
    // The slide trail; swept stretches shine brighter — the brush trail.
    for (let i = 1; i < s.trail.length; i++) {
      const a = worldToScreen(s.trail[i - 1].x, s.trail[i - 1].y, state.camX);
      const b = worldToScreen(s.trail[i].x, s.trail[i].y, state.camX);
      const swept = s.trail[i].swept;
      ctx.strokeStyle = swept ? 'rgba(255,255,255,.95)' : 'rgba(150,200,230,.45)';
      ctx.lineWidth = swept ? 17 : 10;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      if (swept) {
        ctx.strokeStyle = 'rgba(90,200,255,.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - 7); ctx.lineTo(b.x, b.y + 7);
        ctx.moveTo(a.x, a.y + 7); ctx.lineTo(b.x, b.y - 7);
        ctx.stroke();
      }
    }
  }
}

function drawAimPreview(ctx, state, time) {
  const { points, rest } = state.preview;
  points.forEach((p, i) => {
    const s = worldToScreen(p.x, p.y, state.camX);
    if (s.x < -10 || s.x > VIEW.width + 10) return;
    const pulse = 0.55 + 0.45 * Math.sin(time * 5 - i * 0.55);
    ctx.globalAlpha = 0.25 + 0.65 * pulse;
    ctx.fillStyle = TEAMS[0].handle;
    ctx.beginPath(); ctx.arc(s.x, s.y, 4.6, 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1;
  // Broom target where the skip stands, and the predicted rest ring.
  const broom = worldToScreen(SHEET.teeX, state.aimY, state.camX);
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(broom.x - 12, broom.y - 26); ctx.lineTo(broom.x + 4, broom.y + 8);
  ctx.stroke();
  ctx.fillStyle = '#ffb347';
  rr(ctx, broom.x - 4, broom.y + 4, 22, 9, 4); ctx.fill();
  if (!rest.removed) {
    const r = worldToScreen(rest.x, rest.y, state.camX);
    ctx.strokeStyle = 'rgba(232,73,47,.9)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(r.x, r.y, SHEET.stoneRadius * SCALE + 5, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawStones(ctx, state, time) {
  const counting = new Set(scoreEnd(state.stones).counting.map((s) => s.id));
  const sorted = [...state.stones].filter((s) => !s.removed).sort((a, b) => a.y - b.y);
  for (const s of sorted) {
    const p = worldToScreen(s.x, s.y, state.camX);
    if (p.x < -50 || p.x > VIEW.width + 50) continue;
    const r = SHEET.stoneRadius * SCALE;
    const team = TEAMS[s.team];
    // Shadow and granite body.
    ctx.fillStyle = 'rgba(20,50,80,.28)';
    ctx.beginPath(); ctx.ellipse(p.x + 4, p.y + 7, r * 1.02, r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    const body = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
    body.addColorStop(0, '#9fb2c1');
    body.addColorStop(0.55, '#5d7183');
    body.addColorStop(1, '#33475c');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,25,40,.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    // Running band shine.
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.82, Math.PI * 1.05, Math.PI * 1.65); ctx.stroke();
    // Handle, turning with the stone's spin.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(s.spin || 0);
    ctx.fillStyle = team.handleDark;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = team.handle;
    rr(ctx, -r * 0.52, -r * 0.20, r * 1.04, r * 0.40, r * 0.2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    rr(ctx, -r * 0.52, -r * 0.20, r * 1.04, r * 0.14, r * 0.07); ctx.fill();
    ctx.restore();
    // Counting stones wear a gold ring; shot stone pulses.
    if (counting.has(s.id)) {
      ctx.strokeStyle = 'rgba(255,190,60,.95)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, r + 4.5 + Math.sin(time * 4) * 1.2, 0, Math.PI * 2); ctx.stroke();
    }
    if (state.deliveredId === s.id && s.moving) {
      ctx.strokeStyle = team.glow;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(p.x, p.y, r + 8, 0, Math.PI * 2); ctx.stroke();
    }
  }
}

function drawSweepers(ctx, state, time) {
  const stone = state.stones.find((s) => s.id === state.deliveredId);
  if (!stone || stone.removed || !stone.moving) return;
  const p = worldToScreen(stone.x, stone.y, state.camX);
  const team = TEAMS[stone.team];
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 0.25) return;
  // Two sweepers flank the stone, brushes working just ahead of it.
  for (const side of [-1, 1]) {
    const bob = Math.sin(time * (state.sweeping ? 17 : 7) + side * 2) * (state.sweeping ? 5 : 2);
    const fx = p.x - 30 + bob * 0.4;
    const fy = p.y + side * 52;
    // Legs in stride.
    ctx.strokeStyle = '#1d2f45'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fx, fy + 8); ctx.lineTo(fx - 13 + bob, fy + 26);
    ctx.moveTo(fx, fy + 8); ctx.lineTo(fx + 12 - bob, fy + 26);
    ctx.stroke();
    // Jacket in team colours, head, cap.
    ctx.fillStyle = team.handle;
    rr(ctx, fx - 14, fy - 20, 28, 34, 9); ctx.fill();
    ctx.fillStyle = '#f2c9a4';
    ctx.beginPath(); ctx.arc(fx + 2, fy - 29, 10.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = team.handleDark;
    ctx.beginPath(); ctx.arc(fx + 2, fy - 32, 10.5, Math.PI, Math.PI * 2); ctx.fill();
    // Broom angled down to the ice ahead of the stone.
    const brushX = p.x + 26 + bob * 1.6;
    const brushY = p.y + side * 9;
    ctx.strokeStyle = '#8a5a34'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(fx + 8, fy - 6); ctx.lineTo(brushX, brushY); ctx.stroke();
    ctx.fillStyle = state.sweeping ? '#ffd166' : '#c9a86a';
    rr(ctx, brushX - 4, brushY - 6, 24, 11, 4); ctx.fill();
    if (state.sweeping) {
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(brushX - 14 - i * 9, brushY - 8 + i * 7);
        ctx.lineTo(brushX - 4 - i * 9, brushY - 8 + i * 7);
        ctx.stroke();
      }
    }
  }
  if (state.sweeping) {
    ctx.fillStyle = 'rgba(255,209,102,.95)';
    ctx.font = '800 17px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(5,18,34,.75)';
    rr(ctx, p.x - 205, p.y - 108, 410, 30, 15); ctx.fill();
    ctx.fillStyle = 'rgba(255,209,102,.98)';
    ctx.fillText('SWEEPING — line held, slide stretched', p.x, p.y - 87);
  }
}

function drawScoreboard(ctx, state) {
  ctx.fillStyle = 'rgba(5,18,34,.88)';
  rr(ctx, 18, 14, VIEW.width - 36, 92, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,.35)'; ctx.lineWidth = 1.5; ctx.stroke();

  ctx.textAlign = 'left';
  TEAMS.forEach((team, i) => {
    const y = 48 + i * 40;
    ctx.fillStyle = team.handle;
    ctx.beginPath(); ctx.arc(48, y - 7, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    rr(ctx, 38, y - 11, 20, 8, 4); ctx.fill();
    ctx.fillStyle = '#eaf6ff';
    ctx.font = '800 21px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(team.name.toUpperCase(), 72, y);
    ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(state.score[i]), 196, y + 2);
    // Stones still to throw this end.
    for (let k = 0; k < MATCH.stonesPerEnd; k++) {
      const x = 248 + k * 21;
      ctx.globalAlpha = k < state.stonesLeft[i] ? 1 : 0.18;
      ctx.fillStyle = team.handle;
      ctx.beginPath(); ctx.arc(x, y - 7, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      rr(ctx, x - 6, y - 10, 12, 5, 2.5); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (state.hammer === i) {
      ctx.fillStyle = '#ffd166';
      rr(ctx, 428, y - 24, 104, 26, 13); ctx.fill();
      ctx.fillStyle = '#3a2a05';
      ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HAMMER', 480, y - 6);
      ctx.textAlign = 'left';
    }
  });

  // End indicator, centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(state.end > MATCH.ends ? 'EXTRA END' : `END ${Math.min(state.end, MATCH.ends)} OF ${MATCH.ends}`, 640, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 27px "Segoe UI", system-ui, sans-serif';
  const turnTeam = TEAMS[state.turnTeam];
  ctx.fillText(state.phase === 'title' ? 'AURORA SHEET' : `${turnTeam.name} to throw`, 640, 76);
  for (let e = 1; e <= MATCH.ends; e++) {
    const x = 640 + (e - (MATCH.ends + 1) / 2) * 26;
    ctx.fillStyle = e < state.end ? '#ffd166' : e === state.end ? '#ffffff' : 'rgba(255,255,255,.25)';
    ctx.beginPath(); ctx.arc(x, 94, 5, 0, Math.PI * 2); ctx.fill();
  }

  drawMinimap(ctx, state);
  ctx.textAlign = 'left';
}

function drawMinimap(ctx, state) {
  const x0 = 852, y0 = 30, w = 386, h = 58;
  ctx.fillStyle = '#dceef7';
  rr(ctx, x0, y0, w, h, 8); ctx.fill();
  const mx = (wx) => x0 + (wx / (SHEET.length + 1)) * w;
  const my = (wy) => y0 + h / 2 + (wy / (SHEET.halfWidth * 2)) * (h - 8);
  // House on the minimap.
  const hx = mx(SHEET.teeX), hy = my(0);
  for (const [r, colour] of [[1.83, '#2b6cb0'], [1.22, '#fff'], [0.61, '#d63a2a'], [0.2, '#fff']]) {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(hx, hy, r * 9.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(214,58,42,.8)'; ctx.lineWidth = 2;
  for (const wx of [SHEET.hogNearX, SHEET.hogFarX]) {
    ctx.beginPath(); ctx.moveTo(mx(wx), y0 + 4); ctx.lineTo(mx(wx), y0 + h - 4); ctx.stroke();
  }
  // Camera viewport.
  const viewHalf = (VIEW.width / 2) / SCALE;
  ctx.strokeStyle = 'rgba(255,170,40,.95)'; ctx.lineWidth = 2;
  const vx0 = Math.max(x0 + 2, mx(state.camX - viewHalf));
  const vx1 = Math.min(x0 + w - 2, mx(state.camX + viewHalf));
  rr(ctx, vx0, y0 + 2, vx1 - vx0, h - 4, 6);
  ctx.stroke();
  for (const s of state.stones) {
    if (s.removed) continue;
    ctx.fillStyle = TEAMS[s.team].handle;
    ctx.beginPath(); ctx.arc(mx(s.x), my(s.y), 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.fillStyle = 'rgba(10,40,70,.75)';
  ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WHOLE SHEET', x0 + 8, y0 + 14);
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  ctx.font = '700 19px "Segoe UI", system-ui, sans-serif';
  const w = ctx.measureText(state.banner).width + 44;
  ctx.fillStyle = 'rgba(5,18,34,.82)';
  rr(ctx, (VIEW.width - w) / 2, 118, w, 38, 19); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#ffe9b0';
  ctx.textAlign = 'center';
  ctx.fillText(state.banner, VIEW.width / 2, 143);
  ctx.textAlign = 'left';
}

function drawControls(ctx, state, time) {
  // Weight meter, bottom left.
  const x = 36, y = 640, w = 290, h = 58;
  ctx.fillStyle = 'rgba(5,18,34,.88)';
  rr(ctx, x - 12, y - 30, w + 24, h + 52, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,.35)'; ctx.stroke();
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '800 14px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(state.phase === 'charging' ? 'WEIGHT — RELEASE TO THROW' : 'WEIGHT', x, y - 10);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#3ec6e0'); grad.addColorStop(0.55, '#ffd166'); grad.addColorStop(1, '#e8492f');
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  rr(ctx, x, y, w, 20, 10); ctx.fill();
  const shown = state.phase === 'charging' ? state.charge : state.weight;
  ctx.fillStyle = grad;
  if (shown > 0.5) { rr(ctx, x, y, w * clamp(shown, 0, 100) / 100, 20, 10); ctx.fill(); }
  // Call markers on the meter.
  ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const [label, weight] of [['GUARD', WEIGHT.guard], ['DRAW', WEIGHT.draw], ['HIT', WEIGHT.hit], ['PEEL', WEIGHT.peel]]) {
    const mx = x + w * weight / 100;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(mx, y - 3); ctx.lineTo(mx, y + 23); ctx.stroke();
    ctx.fillStyle = '#eaf6ff';
    ctx.fillText(label, mx, y + 40);
  }
  ctx.fillStyle = '#fff';
  ctx.font = '800 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(String(Math.round(shown)), x + w - 16, y - 10);

  // Call and turn buttons.
  const drawButton = (b, active) => {
    ctx.fillStyle = active ? '#ffd166' : 'rgba(5,18,34,.88)';
    rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
    ctx.strokeStyle = active ? '#fff2cf' : 'rgba(140,220,255,.4)';
    ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = active ? '#3a2a05' : '#eaf6ff';
    ctx.font = '800 16px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 29);
  };
  for (const b of CALL_BUTTONS) drawButton(b, state.call === b.id);
  for (const b of TURN_BUTTONS) drawButton(b, state.turn === b.id);
  ctx.textAlign = 'left';

  // Hint line.
  ctx.fillStyle = 'rgba(234,246,255,.85)';
  ctx.font = '600 14.5px "Segoe UI", system-ui, sans-serif';
  const hint = state.phase === 'aim'
    ? 'Mouse aims the broom · hold mouse / Space to charge · Q/E turn · sweep by holding while it slides'
    : state.phase === 'sliding'
      ? (state.turnTeam === 0 ? 'Hold mouse / Space to SWEEP — straighter and farther · F fast-forward' : 'Frost is delivering… F fast-forward')
      : 'M mute · P pause · F fast-forward';
  ctx.fillText(hint, 356, 626);
  void time;
}

function overlayPanel(ctx, w, h) {
  const x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2;
  ctx.fillStyle = 'rgba(4,14,28,.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = 'rgba(8,28,50,.96)';
  rr(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,.55)'; ctx.lineWidth = 2; ctx.stroke();
  return { x, y };
}

function drawTitle(ctx, state, time) {
  const { x, y } = overlayPanel(ctx, 780, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7fe7c4';
  ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('N I G H T   C U R L I N G   U N D E R   T H E   A U R O R A', VIEW.width / 2, y + 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 74px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('AURORA SHEET', VIEW.width / 2, y + 132);
  ctx.fillStyle = '#cfe9ff';
  ctx.font = '600 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Ember vs Frost · 6 ends · 8 stones each · hammer to the last stone', VIEW.width / 2, y + 172);
  ctx.font = '600 17.5px "Segoe UI", system-ui, sans-serif';
  const lines = [
    'Aim the broom with the mouse. Hold to charge the weight, release to throw.',
    'Q / E sets the turn — the stone curls late, as it slows.',
    'Hold while it slides to sweep: the brush trail holds the line and stretches the slide.',
    'Guards, draws, freezes and take-outs all win ends. Closest stone counts.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, y + 216 + i * 28));
  // Difficulty choices double as the start buttons.
  state.difficultyButtons.forEach((b, i) => {
    const active = state.difficultyIndex === i;
    ctx.fillStyle = active ? '#ffd166' : 'rgba(255,255,255,.10)';
    rr(ctx, b.x, b.y, b.w, b.h, 14); ctx.fill();
    ctx.strokeStyle = active ? '#fff2cf' : 'rgba(140,220,255,.5)';
    ctx.stroke();
    ctx.fillStyle = active ? '#3a2a05' : '#eaf6ff';
    ctx.font = '800 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 34);
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(b.sub, b.x + b.w / 2, b.y + 56);
  });
  ctx.fillStyle = `rgba(255,233,176,${0.65 + 0.35 * Math.sin(time * 3)})`;
  ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Click a level — or press Enter — to take the ice', VIEW.width / 2, y + 448);
  ctx.textAlign = 'left';
  void x;
}

function drawScoreTable(ctx, state, cx, top) {
  const colW = 52, rowH = 34;
  const ends = Math.max(MATCH.ends, state.endScores.length);
  const x0 = cx - ((ends + 2) * colW) / 2;
  ctx.font = '800 16px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fd8ff';
  ctx.fillText('', x0 + colW / 2, top);
  for (let e = 0; e < ends; e++) ctx.fillText(e < MATCH.ends ? String(e + 1) : 'X', x0 + colW * (e + 1.5), top);
  ctx.fillText('TOTAL', x0 + colW * (ends + 1.5), top);
  TEAMS.forEach((team, i) => {
    const y = top + 14 + i * rowH;
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    rr(ctx, x0, y - 22, colW * (ends + 2), rowH, 8); ctx.fill();
    ctx.fillStyle = team.handle;
    ctx.beginPath(); ctx.arc(x0 + 20, y - 5, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eaf6ff';
    ctx.font = '800 16px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(team.short, x0 + 36, y);
    ctx.textAlign = 'center';
    for (let e = 0; e < ends; e++) {
      const rec = state.endScores[e];
      ctx.fillStyle = rec && rec.team === i ? '#ffd166' : 'rgba(234,246,255,.55)';
      ctx.fillText(rec ? String(rec.team === i ? rec.points : 0) : '·', x0 + colW * (e + 1.5), y);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 21px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(state.score[i]), x0 + colW * (ends + 1.5), y);
  });
  ctx.textAlign = 'left';
}

function drawEndSummary(ctx, state) {
  const { y } = overlayPanel(ctx, 760, 380);
  const rec = state.endScores[state.endScores.length - 1];
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`END ${Math.min(state.end, MATCH.ends)} COMPLETE`, VIEW.width / 2, y + 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 46px "Segoe UI", system-ui, sans-serif';
  const headline = !rec || rec.team < 0
    ? 'Blank end — hammer stays'
    : `${TEAMS[rec.team].name} scores ${rec.points}`;
  ctx.fillText(headline, VIEW.width / 2, y + 112);
  ctx.fillStyle = '#cfe9ff';
  ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`Hammer next end: ${TEAMS[state.hammer].name} (last stone)`, VIEW.width / 2, y + 146);
  drawScoreTable(ctx, state, VIEW.width / 2, y + 196);
  ctx.fillStyle = '#ffe9b0';
  ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Click or press Enter for the next end', VIEW.width / 2, y + 348);
  ctx.textAlign = 'left';
}

function drawMatchEnd(ctx, state) {
  const { y } = overlayPanel(ctx, 800, 430);
  const winner = state.score[0] === state.score[1] ? -1 : state.score[0] > state.score[1] ? 0 : 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7fe7c4';
  ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('F I N A L   S C O R E', VIEW.width / 2, y + 60);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 56px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(winner < 0 ? 'Honours even' : `${TEAMS[winner].name} takes the sheet`, VIEW.width / 2, y + 124);
  ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].handle;
  ctx.fillText(String(state.score[0]), VIEW.width / 2 - 90, y + 186);
  ctx.fillStyle = '#9fd8ff';
  ctx.fillText('—', VIEW.width / 2, y + 186);
  ctx.fillStyle = TEAMS[1].handle;
  ctx.fillText(String(state.score[1]), VIEW.width / 2 + 90, y + 186);
  drawScoreTable(ctx, state, VIEW.width / 2, y + 238);
  ctx.fillStyle = '#ffe9b0';
  ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Click or press Enter to play again', VIEW.width / 2, y + 398);
  ctx.textAlign = 'left';
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(4,14,28,.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
  ctx.font = '600 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('P or Esc to resume', VIEW.width / 2, VIEW.height / 2 + 42);
  ctx.textAlign = 'left';
}

export { inHouse, distanceToButton };
