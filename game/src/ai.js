// The Frost skip: plans each delivery by simulating candidate calls —
// draws, guards, freezes, hit-and-rolls and peels — and scoring the house
// each one leaves behind. Difficulty widens the execution error.
import { SHEET, WEIGHT } from './config.js';
import { simulateShot, scoreEnd, distanceToButton, inHouse, inFreeGuardZone } from './physics.js';

// How good a resting position is for `team`: points held, shot stone,
// guards in front of counters, minus the same for the opponent.
export function evaluatePosition(stones, team) {
  const result = scoreEnd(stones);
  let value = 0;
  if (result.team === team) value += 3 + result.points * 2.2;
  else if (result.team === 1 - team) value -= 3 + result.points * 2.2;
  for (const s of stones) {
    if (s.removed) continue;
    const d = distanceToButton(s);
    const mine = s.team === team ? 1 : -1;
    if (inHouse(s)) value += mine * Math.max(0, 1.6 - d * 0.55);
    if (inFreeGuardZone(s) && Math.abs(s.y) < 1.1) value += mine * 0.35;
  }
  return value;
}

function candidateCalls(stones, team, stonesLeft, hammerTeam) {
  const calls = [];
  const opp = stones.filter((s) => !s.removed && s.team !== team);
  const mine = stones.filter((s) => !s.removed && s.team === team);
  const shot = opp.filter(inHouse).sort((a, b) => distanceToButton(a) - distanceToButton(b))[0];
  const myBest = mine.filter(inHouse).sort((a, b) => distanceToButton(a) - distanceToButton(b))[0];
  const lastStone = stonesLeft === 1;

  // Draws: to the button, and to either side of it behind cover.
  for (const turn of [1, -1]) {
    calls.push({ kind: 'Draw', aimY: -turn * 0.85, weight: WEIGHT.draw, turn });
    calls.push({ kind: 'Draw', aimY: -turn * 1.5, weight: WEIGHT.draw + 1.5, turn });
    calls.push({ kind: 'Corner guard', aimY: -turn * 2.3, weight: WEIGHT.guard + 3, turn });
    calls.push({ kind: 'Centre guard', aimY: -turn * 0.8, weight: WEIGHT.guard, turn });
  }
  if (shot) {
    // Take the shot stone out; peel it when it sits behind a guard.
    for (const turn of [1, -1]) {
      calls.push({ kind: 'Take-out', aimY: shot.y - turn * 0.55, weight: WEIGHT.hit + 4, turn, target: shot });
      calls.push({ kind: 'Peel', aimY: shot.y - turn * 0.45, weight: WEIGHT.peel, turn, target: shot });
      calls.push({ kind: 'Freeze', aimY: shot.y - turn * 0.7, weight: WEIGHT.draw - 2.5, turn, target: shot });
    }
  }
  if (myBest && hammerTeam !== team) {
    // Without hammer, bury another counter behind the one already there.
    calls.push({ kind: 'Draw behind', aimY: myBest.y - 0.8, weight: WEIGHT.draw + 1, turn: 1 });
    calls.push({ kind: 'Draw behind', aimY: myBest.y + 0.8, weight: WEIGHT.draw + 1, turn: -1 });
  }
  if (lastStone && shot) {
    calls.push({ kind: 'Hit and roll', aimY: shot.y - 0.75, weight: WEIGHT.hit - 3, turn: 1, target: shot });
    calls.push({ kind: 'Hit and roll', aimY: shot.y + 0.75, weight: WEIGHT.hit - 3, turn: -1, target: shot });
  }
  return calls;
}

// Pick a call by simulation, then blur it by the difficulty's error.
// Returns {kind, aimY, weight, turn} ready for launchStone.
export function planAiShot(state, difficulty, rng) {
  const team = 1;
  const stonesLeft = state.stonesLeft[team];
  const calls = candidateCalls(state.stones, team, stonesLeft, state.hammer);
  const budget = Math.min(calls.length, difficulty.planDepth);
  let best = null;
  for (let i = 0; i < budget; i++) {
    const call = calls[i];
    // Fine-tune each call over a small weight ladder; ice is unforgiving.
    for (const dw of [-2.2, 0, 2.2]) {
      const sim = simulateShot(state.stones, team, call.aimY, call.weight + dw, call.turn, null);
      let value = evaluatePosition(sim.stones, team);
      if (sim.delivered.removed) value -= 1.4;
      value += rng() * 0.12; // break ties like a human skip would
      if (!best || value > best.value) best = { ...call, weight: call.weight + dw, value };
    }
  }
  const err = () => (rng() + rng() - 1); // centred, soft-edged
  return {
    kind: best.kind,
    aimY: best.aimY + err() * difficulty.aimError,
    weight: Math.max(8, Math.min(100, best.weight + err() * difficulty.weightError)),
    turn: best.turn,
  };
}

// A one-line callout the banner shows while Frost delivers.
export function calloutFor(kind, end, stonesLeft) {
  if (stonesLeft === 1) return `Frost, last stone: ${kind.toLowerCase()} for the end`;
  if (kind === 'Centre guard') return 'Frost puts up a centre guard';
  if (kind === 'Corner guard') return 'Frost guards the corner';
  if (kind === 'Take-out') return 'Frost calls the take-out';
  if (kind === 'Peel') return 'Frost peels it clean';
  if (kind === 'Freeze') return 'Frost freezes to shot stone';
  return `End ${end}: Frost draws toward the button`;
}
