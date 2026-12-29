// Stone physics: sliding friction, the curl that grows as a stone slows,
// sweeping that stretches the slide and holds the line, and stone collisions.
import { SHEET, ICE, weightToSpeed } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team, x, y,
    vx: 0, vy: 0,
    turn: 1,          // +1 curls toward +y (down-screen), -1 the other way
    spin: 0,          // visual rotation of the handle
    moving: false,
    thrown: false,
    removed: false,
    trail: [],        // recent positions, for the brush / slide trail
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s, trail: [] }));
}

export function launchStone(stone, aimY, weight, turn) {
  const speed = weightToSpeed(weight);
  const dx = SHEET.teeX - stone.x;
  const dy = aimY - stone.y;
  const len = Math.hypot(dx, dy) || 1;
  stone.vx = (dx / len) * speed;
  stone.vy = (dy / len) * speed;
  stone.turn = turn;
  stone.moving = true;
  stone.thrown = true;
  stone.trail = [{ x: stone.x, y: stone.y, swept: false }];
  return stone;
}

export function anyMoving(stones) {
  return stones.some((s) => !s.removed && s.moving);
}

export function stoneSpeed(s) { return Math.hypot(s.vx, s.vy); }

// One physics step. `sweeping` is true while the player's brush is down on
// the delivered stone; it only helps a stone that is still travelling.
export function stepStones(stones, dt, sweeping, deliveredId) {
  const events = [];
  for (const s of stones) {
    if (s.removed || !s.moving) continue;
    const speed = stoneSpeed(s);
    if (speed < ICE.stopSpeed) { s.moving = false; s.vx = 0; s.vy = 0; continue; }

    const isDelivered = s.id === deliveredId;
    const swept = sweeping && isDelivered && speed > 0.4;
    const friction = ICE.friction * (swept ? ICE.sweepFrictionScale : 1);

    // Curl: lateral acceleration in the turn direction, strongest late in
    // the slide when the stone is slow — the classic curling bend.
    const late = Math.max(0, 1 - speed / 7.5);
    const curl = ICE.curlAccel * (0.25 + 0.75 * late) * (swept ? ICE.sweepCurlScale : 1);
    const px = -s.vy / speed, py = s.vx / speed; // left-hand perpendicular
    s.vx += px * s.turn * curl * dt;
    s.vy += py * s.turn * curl * dt;

    // Friction opposes travel.
    const ns = Math.max(0, speed - friction * dt);
    const scale = speed > 0 ? ns / speed : 0;
    s.vx *= scale; s.vy *= scale;

    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.spin += s.turn * dt * (0.6 + speed * 0.22);

    if (isDelivered) {
      const last = s.trail[s.trail.length - 1];
      if (!last || Math.hypot(s.x - last.x, s.y - last.y) > 0.22) {
        s.trail.push({ x: s.x, y: s.y, swept });
        if (s.trail.length > 240) s.trail.shift();
      } else if (swept) last.swept = true;
    }

    // Out of play: past the back line, off the side, or stopped short of
    // the far hog line without touching another stone (checked by caller
    // via hoggedOut once everything rests).
    if (s.x > SHEET.backX + SHEET.stoneRadius || Math.abs(s.y) > SHEET.halfWidth + 0.05 || s.x < -0.4) {
      s.removed = true; s.moving = false; s.vx = 0; s.vy = 0;
      events.push({ type: 'out', stone: s });
    }
  }

  collide(stones, events);
  return events;
}

function collide(stones, events) {
  const r = SHEET.stoneRadius;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.removed) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.removed) continue;
      if (!a.moving && !b.moving) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = r * 2;
      if (dist === 0 || dist >= min) continue;
      const nx = dx / dist, ny = dy / dist;
      // Separate the overlap evenly.
      const push = (min - dist) / 2 + 0.001;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      // Equal-mass elastic exchange along the normal, slightly lossy.
      const avn = a.vx * nx + a.vy * ny;
      const bvn = b.vx * nx + b.vy * ny;
      const impulse = (bvn - avn) * (1 + ICE.restitution) / 2;
      if (impulse < 0) {
        a.vx += impulse * nx; a.vy += impulse * ny;
        b.vx -= impulse * nx; b.vy -= impulse * ny;
        // A whisper of spin transfer keeps handles turning after contact.
        a.turn = a.turn || 1; b.turn = b.turn || 1;
        b.spin += (a.vx - b.vx) * 0.15;
        if (stoneSpeed(a) > ICE.stopSpeed) a.moving = true;
        if (stoneSpeed(b) > ICE.stopSpeed) b.moving = true;
        events.push({ type: 'hit', a, b, power: Math.abs(impulse) });
      }
    }
  }
}

// A delivered stone that stops short of the far hog line (and touched
// nothing) is hogged out and removed.
export function hoggedOut(stone, touchedAny) {
  return stone.thrown && !stone.removed && !touchedAny &&
    stone.x + SHEET.stoneRadius < SHEET.hogFarX;
}

export function distanceToButton(s) {
  return Math.hypot(s.x - SHEET.teeX, s.y);
}

export function inHouse(s) {
  return !s.removed && distanceToButton(s) <= SHEET.houseRadius + SHEET.stoneRadius;
}

export function inFreeGuardZone(s) {
  return !s.removed && s.x > SHEET.hogFarX && s.x < SHEET.teeX - SHEET.houseRadius &&
    Math.abs(s.y) < SHEET.halfWidth;
}

// Score an end: the team holding shot stone counts every stone closer to
// the button than the opponent's best. Returns {team, points} or a blank.
export function scoreEnd(stones) {
  const live = stones.filter((s) => inHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  if (!live.length) return { team: -1, points: 0, counting: [] };
  const team = live[0].team;
  const counting = [];
  for (const s of live) {
    if (s.team !== team) break;
    counting.push(s);
  }
  return { team, points: counting.length, counting };
}

// Simulate a whole delivery on a clone — used for the aim preview and by
// the AI planner. Returns the resting stones and the delivered stone.
export function simulateShot(stones, team, aimY, weight, turn, sweepPlan) {
  const sim = cloneStones(stones.filter((s) => !s.removed));
  const stone = makeStone(team, SHEET.hackX, 0);
  sim.push(stone);
  launchStone(stone, aimY, weight, turn);
  let touched = false;
  for (let t = 0; t < 16; t += 1 / 120) {
    const sweeping = sweepPlan ? sweepPlan(stone, t) : false;
    const events = stepStones(sim, 1 / 120, sweeping, stone.id);
    if (events.some((e) => e.type === 'hit')) touched = true;
    if (!anyMoving(sim)) break;
  }
  if (hoggedOut(stone, touched)) stone.removed = true;
  return { stones: sim, delivered: stone, touched };
}

// The dotted line the player sees while aiming: the delivered stone's path
// with no sweeping, sampled every few steps.
export function previewPath(stones, team, aimY, weight, turn) {
  const sim = cloneStones(stones.filter((s) => !s.removed));
  const stone = makeStone(team, SHEET.hackX, 0);
  sim.push(stone);
  launchStone(stone, aimY, weight, turn);
  const points = [{ x: stone.x, y: stone.y }];
  let touched = false;
  for (let t = 0; t < 16; t += 1 / 120) {
    const events = stepStones(sim, 1 / 120, false, stone.id);
    if (events.some((e) => e.type === 'hit')) touched = true;
    if (points.length === 0 || Math.hypot(stone.x - points[points.length - 1].x, stone.y - points[points.length - 1].y) > 0.85) {
      points.push({ x: stone.x, y: stone.y });
    }
    if (!anyMoving(sim) || stone.removed) break;
  }
  return { points, rest: { x: stone.x, y: stone.y, removed: stone.removed }, touched };
}
