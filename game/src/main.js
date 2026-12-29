// Aurora Sheet — match flow: ends, hammer, alternating deliveries, the
// free-guard rule, hogged stones, scoring, and the Frost AI's turns.
import { VIEW, SHEET, TEAMS, MATCH, WEIGHT, DIFFICULTIES, clamp, makeRng } from './config.js';
import {
  makeStone, launchStone, stepStones, anyMoving, hoggedOut, scoreEnd,
  previewPath, inFreeGuardZone, stoneSpeed,
} from './physics.js';
import { planAiShot, calloutFor } from './ai.js';
import { RinkAudio } from './audio.js';
import { RinkInput } from './input.js';
import { drawScene, screenToWorldY, CALL_BUTTONS, TURN_BUTTONS } from './render.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const audio = new RinkAudio();
const params = new URLSearchParams(location.search);
const rng = makeRng(Number(params.get('seed')) || 20261229);

const state = {
  phase: 'title',
  stones: [],
  score: [0, 0],
  endScores: [],
  end: 1,
  hammer: 0,
  turnTeam: 0,
  stonesLeft: [MATCH.stonesPerEnd, MATCH.stonesPerEnd],
  throwIndex: 0,
  aimY: 0,
  weight: WEIGHT.draw,
  charge: 0,
  chargeDir: 1,
  call: 'draw',
  turn: 1,
  preview: null,
  deliveredId: null,
  deliveredTeam: 0,
  touchedAny: false,
  sweeping: false,
  aiSweeping: false,
  aiTimer: 0,
  aiPlan: null,
  banner: '',
  camX: 35,
  camTarget: 35,
  paused: false,
  fastForward: false,
  difficultyIndex: 1,
  difficultyButtons: DIFFICULTIES.map((d, i) => ({
    id: d.id, label: d.label.toUpperCase(),
    sub: ['a friendly club game', 'a skip who plans', 'near-perfect ice reading'][i],
    x: 330 + i * 220, y: 488, w: 190, h: 64,
  })),
  snapshot: [],
  frozenShot: false,
};

function throwOrder() {
  const first = 1 - state.hammer;
  return Array.from({ length: MATCH.stonesPerEnd * 2 }, (_, i) => (i % 2 === 0 ? first : state.hammer));
}

function startMatch() {
  state.score = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.hammer = rng() < 0.5 ? 0 : 1;
  startEnd();
  state.banner = `${TEAMS[state.hammer].name} has the hammer — last stone of the end`;
}

function startEnd() {
  state.stones = [];
  state.stonesLeft = [MATCH.stonesPerEnd, MATCH.stonesPerEnd];
  state.throwIndex = 0;
  state.deliveredId = null;
  beginTurn();
}

function beginTurn() {
  state.turnTeam = throwOrder()[state.throwIndex];
  state.touchedAny = false;
  state.sweeping = false;
  if (state.turnTeam === 0) {
    state.phase = 'aim';
    state.camTarget = 35;
    state.banner = state.stonesLeft[0] === 1 && state.hammer === 0
      ? 'Your hammer stone — make it count'
      : `Ember stone ${MATCH.stonesPerEnd - state.stonesLeft[0] + 1} of ${MATCH.stonesPerEnd}: call it, charge it, sweep it`;
  } else {
    state.phase = 'aiWait';
    state.aiTimer = 1.05;
    state.aiPlan = planAiShot(state, DIFFICULTIES[state.difficultyIndex], rng);
    state.banner = calloutFor(state.aiPlan.kind, state.end, state.stonesLeft[1]);
    state.camTarget = 35;
  }
}

function deliver(team, aimY, weight, turn) {
  state.snapshot = state.stones.map((s) => ({ id: s.id, x: s.x, y: s.y, removed: s.removed }));
  const stone = makeStone(team, SHEET.hackX, 0);
  state.stones.push(stone);
  launchStone(stone, aimY, weight, turn);
  state.deliveredId = stone.id;
  state.deliveredTeam = team;
  state.stonesLeft[team]--;
  state.phase = 'sliding';
  state.weight = weight;
  audio.release();
}

function settleDelivery() {
  const stone = state.stones.find((s) => s.id === state.deliveredId);
  audio.setSlide(0, false);
  if (stone && hoggedOut(stone, state.touchedAny)) {
    stone.removed = true;
    state.banner = 'Hogged out — short of the far hog line, stone removed';
  }
  applyFreeGuardRule(stone);
  state.deliveredId = null;
  state.throwIndex++;
  if (state.throwIndex >= MATCH.stonesPerEnd * 2) finishEnd();
  else beginTurn();
}

// In the first five stones, an opponent guard in the free-guard zone may
// not be removed: it is replaced and the delivered stone is taken out.
function applyFreeGuardRule(delivered) {
  if (!delivered || state.throwIndex >= MATCH.freeGuardStones) return;
  for (const before of state.snapshot) {
    const s = state.stones.find((x) => x.id === before.id);
    if (!s || s.team === delivered.team || before.removed) continue;
    const wasGuard = inFreeGuardZone({ ...s, x: before.x, y: before.y, removed: false });
    if (wasGuard && (s.removed || !inFreeGuardZone(s))) {
      s.x = before.x; s.y = before.y; s.removed = false; s.moving = false; s.vx = 0; s.vy = 0;
      delivered.removed = true;
      state.banner = 'Free-guard rule: the guard is replaced, delivered stone removed';
      return;
    }
  }
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.endScores.push({ team: result.team, points: result.points });
  if (result.team >= 0) {
    state.score[result.team] += result.points;
    state.hammer = 1 - result.team;
    audio.score(result.points);
  } else {
    audio.blank();
  }
  state.camTarget = 35;
  const tied = state.score[0] === state.score[1];
  if (state.end >= MATCH.ends && !tied) state.phase = 'matchEnd';
  else state.phase = 'endSummary';
}

function nextEnd() {
  state.end++;
  startEnd();
}

function update(dt) {
  if (state.paused || state.frozenShot) return;
  const step = dt * (state.fastForward ? 2.3 : 1);
  state.camX += (state.camTarget - state.camX) * Math.min(1, dt * 3.2);

  if (state.phase === 'aim' || state.phase === 'charging') {
    if (state.phase === 'charging') {
      state.charge += state.chargeDir * WEIGHT.chargePerSecond * dt;
      if (state.charge >= 100) { state.charge = 100; state.chargeDir = -1; }
      if (state.charge <= 4) { state.charge = 4; state.chargeDir = 1; }
    }
    const weight = state.phase === 'charging' ? state.charge : state.weight;
    state.preview = previewPath(state.stones, 0, state.aimY, weight, state.turn);
  }

  if (state.phase === 'aiWait') {
    state.aiTimer -= step;
    if (state.aiTimer <= 0 && state.aiPlan) {
      deliver(1, state.aiPlan.aimY, state.aiPlan.weight, state.aiPlan.turn);
      state.aiSweeping = state.aiPlan.kind.includes('Draw') || state.aiPlan.kind.includes('guard');
    }
  }

  if (state.phase === 'sliding') {
    const stone = state.stones.find((s) => s.id === state.deliveredId);
    state.sweeping = state.deliveredTeam === 0
      ? input.sweeping
      : state.aiSweeping && stone && stone.x < SHEET.hogFarX && stoneSpeed(stone) > 1.2;
    if (stone && !stone.removed) {
      state.camTarget = clamp(stone.x + 3.2, 11, 35.2);
      audio.setSlide(stoneSpeed(stone), state.sweeping);
    }
    const sub = Math.max(1, Math.round(step / (1 / 240)));
    for (let i = 0; i < sub; i++) {
      const events = stepStones(state.stones, (step * 1.32) / sub, state.sweeping, state.deliveredId);
      for (const e of events) {
        if (e.type === 'hit') { state.touchedAny = true; audio.clack(e.power); }
      }
    }
    if (!anyMoving(state.stones)) settleDelivery();
  }
}

function hitButton(buttons, x, y) {
  return buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
}

const input = new RinkInput(canvas, {
  onAim(x, y) {
    if (state.phase !== 'aim' && state.phase !== 'charging') return;
    if (y > 250 && y < 610) state.aimY = clamp(screenToWorldY(y), -2.25, 2.25);
    void x;
  },
  onPress(x, y) {
    audio.ensure();
    if (state.phase === 'title') {
      const b = hitButton(state.difficultyButtons, x, y);
      if (b) state.difficultyIndex = state.difficultyButtons.indexOf(b);
      startMatch();
      return;
    }
    if (state.phase === 'endSummary') { nextEnd(); return; }
    if (state.phase === 'matchEnd') { startMatch(); return; }
    if (state.phase === 'aim') {
      const call = hitButton(CALL_BUTTONS, x, y);
      if (call) { setCall(call.id); return; }
      const turn = hitButton(TURN_BUTTONS, x, y);
      if (turn) { state.turn = turn.id; return; }
      state.phase = 'charging';
      state.charge = Math.max(12, state.weight - 34);
      state.chargeDir = 1;
    }
  },
  onRelease() {
    if (state.phase === 'charging') {
      deliver(0, state.aimY, state.charge, state.turn);
      state.banner = 'Away it goes — hold to sweep, hold the line';
    }
  },
  onTurn(dir) { if (state.phase === 'aim' || state.phase === 'charging') state.turn = dir; },
  onCall(id) { if (state.phase === 'aim') setCall(id); },
  onNudgeAim(dir) { state.aimY = clamp(state.aimY + dir * 0.07, -2.25, 2.25); },
  onFastForward() {
    state.fastForward = !state.fastForward;
    state.banner = state.fastForward ? 'Fast-forward on' : 'Fast-forward off';
  },
  onMute() { state.banner = audio.toggleMute() ? 'Sound off' : 'Sound on'; },
  onPause() { state.paused = !state.paused; },
  onConfirm() {
    audio.ensure();
    if (state.phase === 'title' || state.phase === 'matchEnd') startMatch();
    else if (state.phase === 'endSummary') nextEnd();
  },
});

function setCall(id) {
  state.call = id;
  state.weight = id === 'guard' ? WEIGHT.guard : id === 'hit' ? WEIGHT.hit : WEIGHT.draw;
  state.banner = id === 'guard'
    ? 'Guard called — soft weight, park it in front of the house'
    : id === 'hit'
      ? 'Take-out called — firm weight, drive it out'
      : 'Draw called — weight to the button, mind the curl';
}

// ---- Deterministic screenshot scenes (?shot=cover|aim|sweep|summary) ----
// Real game states, frozen mid-action, so screenshots show the game itself.
function placedStone(team, x, y, spin) {
  const s = makeStone(team, x, y);
  s.thrown = true; s.spin = spin || 0;
  state.stones.push(s);
  return s;
}

function setupShotScene(name) {
  state.frozenShot = true;
  state.end = 3;
  state.score = [4, 3];
  state.endScores = [{ team: 0, points: 2 }, { team: 1, points: 3 }, { team: 0, points: 2 }];
  state.hammer = 0;
  state.stones = [];
  // A lived-in house: Ember counting two, Frost close, guards up front.
  placedStone(0, SHEET.teeX - 0.18, 0.22, 0.7);
  placedStone(0, SHEET.teeX + 0.55, -0.62, 2.1);
  placedStone(1, SHEET.teeX - 0.72, -0.35, 1.2);
  placedStone(1, SHEET.teeX + 1.05, 0.85, 2.8);
  placedStone(0, SHEET.teeX - 1.45, 1.15, 0.3);
  placedStone(1, SHEET.teeX - 2.6, -0.15, 1.9);   // centre guard
  placedStone(0, SHEET.teeX - 3.4, 0.95, 2.4);    // corner guard
  placedStone(1, SHEET.teeX - 4.6, -1.2, 0.9);
  state.stonesLeft = [3, 3];
  state.turnTeam = 0;

  if (name === 'aim') {
    state.phase = 'aim';
    state.aimY = -1.55;
    state.weight = WEIGHT.draw;
    state.call = 'draw';
    state.turn = 1;
    state.camX = state.camTarget = 35;
    state.preview = previewPath(state.stones, 0, state.aimY, state.weight, state.turn);
    state.banner = 'End 3: draw around the centre guard to the button';
  } else if (name === 'sweep' || name === 'cover') {
    const stone = placedStone(0, name === 'cover' ? 33.6 : 27.4, name === 'cover' ? 0.55 : -0.3, 1.4);
    stone.moving = true;
    stone.vx = 3.4; stone.vy = 0.12; stone.turn = 1;
    stone.trail = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      stone.trail.push({
        x: stone.x - (1 - t) * 7.5,
        y: stone.y - (1 - t) * 0.85 + Math.sin(t * 5) * 0.03,
        swept: t > 0.35,
      });
    }
    state.deliveredId = stone.id;
    state.deliveredTeam = 0;
    state.phase = 'sliding';
    state.sweeping = true;
    state.weight = WEIGHT.draw;
    state.camX = state.camTarget = name === 'cover' ? 35 : 30.6;
    state.banner = name === 'cover'
      ? 'End 3 · Ember sweeping the draw in — hammer in hand'
      : 'Sweeping holds the line and stretches the slide';
  } else if (name === 'summary') {
    state.phase = 'endSummary';
    state.end = 3;
    state.hammer = 1;
    state.camX = state.camTarget = 35;
    state.banner = '';
  } else {
    state.frozenShot = false;
    state.phase = 'title';
    state.camX = state.camTarget = 35;
  }
}

const shot = params.get('shot');
if (shot) setupShotScene(shot);
else {
  // Title backdrop: a quiet house behind the panel.
  placedStone(0, SHEET.teeX - 0.3, 0.3, 0.8);
  placedStone(1, SHEET.teeX + 0.7, -0.5, 2.0);
  placedStone(1, SHEET.teeX - 2.7, -0.1, 1.4);
  state.banner = '';
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  drawScene(ctx, state, state.frozenShot ? 2.4 : now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

export { state, startMatch, deliver, settleDelivery };
void VIEW;
