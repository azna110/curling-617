// Aurora Sheet — sheet geometry, teams, weights and tuning in one place.
// World units are metres along the sheet. The view stretches the width so
// stones stay readable from above on a 1280x720 canvas.

export const VIEW = { width: 1280, height: 720 };

export const SHEET = {
  length: 42,          // hack to back boards
  halfWidth: 2.375,    // 4.75 m sheet
  hackX: 2.2,
  hogNearX: 9.2,
  hogFarX: 31.6,
  teeX: 38.4,          // centre of the house (the button)
  backX: 40.25,
  houseRadius: 1.83,   // 12-foot ring
  stoneRadius: 0.27,   // a touch large, for legibility
};

export const TEAMS = [
  { id: 0, name: 'Ember', short: 'EMB', handle: '#e8492f', handleDark: '#9c2716', glow: 'rgba(255,110,70,.55)' },
  { id: 1, name: 'Frost', short: 'FRO', handle: '#1f9fd6', handleDark: '#0f5d84', glow: 'rgba(80,200,255,.55)' },
];

export const MATCH = {
  ends: 6,
  stonesPerEnd: 8,
  freeGuardStones: 5, // first five stones: guards in the free-guard zone are protected
};

// Weight is the player's 0..100 charge. Speed maps from a soft guard to a peel.
export const WEIGHT = {
  minSpeed: 3.6,
  maxSpeed: 13.4,
  guard: 46,
  draw: 63,
  hit: 79,
  peel: 92,
  chargePerSecond: 46,
};

export const ICE = {
  friction: 1.12,        // m/s^2 of plain sliding friction
  sweepFrictionScale: 0.68, // sweeping stretches the slide by metres
  sweepCurlScale: 0.42,     // ...and holds the line straighter
  curlAccel: 0.115,         // lateral m/s^2 at full turn, late in the slide
  restitution: 0.93,        // stone-on-stone bounce
  stopSpeed: 0.045,
  timeScale: 1.32,          // a draw takes about five seconds of wall time
};

export const DIFFICULTIES = [
  { id: 'club', label: 'Club', aimError: 0.30, weightError: 4.2, planDepth: 14 },
  { id: 'pro', label: 'Pro', aimError: 0.16, weightError: 2.4, planDepth: 26 },
  { id: 'aurora', label: 'Aurora', aimError: 0.08, weightError: 1.3, planDepth: 44 },
];

// Calibrated on the ice: guard weight parks in front of the house, draw
// weight stops on the button, hit weight drives through, peel clears out.
const WEIGHT_CURVE = [
  [0, 4.5], [30, 7.2], [WEIGHT.guard, 8.35], [WEIGHT.draw, 9.05],
  [WEIGHT.hit, 10.7], [WEIGHT.peel, 12.3], [100, 13.6],
];

export function weightToSpeed(weight) {
  const w = clamp(weight, 0, 100);
  for (let i = 1; i < WEIGHT_CURVE.length; i++) {
    const [w1, s1] = WEIGHT_CURVE[i];
    if (w <= w1) {
      const [w0, s0] = WEIGHT_CURVE[i - 1];
      return s0 + (s1 - s0) * ((w - w0) / (w1 - w0));
    }
  }
  return WEIGHT_CURVE[WEIGHT_CURVE.length - 1][1];
}

export function speedToWeight(speed) {
  for (let i = 1; i < WEIGHT_CURVE.length; i++) {
    const [w1, s1] = WEIGHT_CURVE[i];
    if (speed <= s1) {
      const [w0, s0] = WEIGHT_CURVE[i - 1];
      return w0 + (w1 - w0) * ((speed - s0) / (s1 - s0));
    }
  }
  return 100;
}

// Deterministic seeded rng so screenshot scenes and AI tie-breaks repeat.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
