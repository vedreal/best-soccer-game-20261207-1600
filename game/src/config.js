// Harbor Derby: shared constants, geometry helpers and a seeded RNG.
// One job: the numbers every other module agrees on.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// Pitch rectangle (the playing surface inside the stands).
export const PITCH = { x: 70, y: 96, w: 1140, h: 528 };
export const GOAL_MOUTH = 150; // goal mouth height in px
export const GOAL_DEPTH = 30;
export const CROSSBAR_Z = 46; // ball height (z) under which a goal counts

export const PLAYER_R = 13;
export const BALL_R = 8;

// Match length: real seconds per half. The clock maps 90 real seconds to 45 match minutes.
export const HALF_SECONDS = 90;
export const GOAL_CELEBRATION_SECONDS = 3.2;
export const SET_PIECE_FREEZE_SECONDS = 1.1;

// Teams: invented clubs, invented names, no real clubs or players.
export const TEAMS = {
  home: {
    key: 'home',
    name: 'Crimson Comets',
    short: 'CRI',
    shirt: '#d92b2b',
    shirtDark: '#8f1414',
    shorts: '#ffffff',
    socks: '#d92b2b',
    gkShirt: '#f5c518',
    attacksRight: true,
  },
  away: {
    key: 'away',
    name: 'Navy Sharks',
    short: 'NAV',
    shirt: '#1f3a93',
    shirtDark: '#12275f',
    shorts: '#ffffff',
    socks: '#7fb3ff',
    gkShirt: '#27ae60',
    attacksRight: false,
  },
};

// Formation anchors, as fractions of the pitch (0..1 along each axis),
// from the team's own goal outward. 5-a-side: GK, 2 defenders, 1 mid, 1 forward.
export const FORMATION = [
  { role: 'GK', x: 0.03, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.28 },
  { role: 'DF', x: 0.24, y: 0.72 },
  { role: 'MF', x: 0.5, y: 0.5 },
  { role: 'FW', x: 0.76, y: 0.5 },
];

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export const angleTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);

// Deterministic RNG for screenshot setups (mulberry32).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pitch helpers shared by ball, players and match logic.
export const pitchLeft = () => PITCH.x;
export const pitchRight = () => PITCH.x + PITCH.w;
export const pitchTop = () => PITCH.y;
export const pitchBottom = () => PITCH.y + PITCH.h;
export const pitchCenterX = () => PITCH.x + PITCH.w / 2;
export const pitchCenterY = () => PITCH.y + PITCH.h / 2;
export const goalMouthTop = () => pitchCenterY() - GOAL_MOUTH / 2;
export const goalMouthBottom = () => pitchCenterY() + GOAL_MOUTH / 2;

// Anchor (x, y) of a formation slot for a team, mirrored when the team attacks left.
export function formationAnchor(team, slot) {
  const fx = team.attacksRight ? slot.x : 1 - slot.x;
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + slot.y * PITCH.h,
  };
}

// The goal a team attacks: its x line and mouth range.
export function attackGoal(team) {
  return team.attacksRight
    ? { x: pitchRight(), dir: 1 }
    : { x: pitchLeft(), dir: -1 };
}
