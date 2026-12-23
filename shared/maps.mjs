// Online modes and maps, shared by the server and the game. Maps are plain lists
// of boxes: { x0,x1,y0,y1,z0,z1, c: color, pad?: launch speed, glass?: true }.
// Yaw 0 looks towards -z.

import { rampBox } from './physics.mjs';

export const MODES = {
  duel:    { name: 'Versus',        min: 1, pvp: true, teams: true, versus: true, limit: 5, time: 600, desc: '1v1 up to 4v4. Bots fill empty places, the rest watch.' },
  ffa:     { name: 'Free for All',  min: 2, pvp: true, limit: 20, time: 300, desc: 'Everyone for themselves. First to 20 kills.' },
  tdm:     { name: 'Team Fight',    min: 2, pvp: true, teams: true, limit: 30, time: 420, desc: 'Red against blue. First team to 30.' },
  gungame: { name: 'Gun Game',      min: 2, pvp: true, limit: 11, time: 480, desc: 'Every kill gives you the next gun. Finish all 11.' },
  sniper:  { name: 'Snipers Only',  min: 2, pvp: true, weapon: 'awp', limit: 15, time: 300, desc: 'AWP only. First to 15 kills.' },
  koth:    { name: 'Hold the Zone', min: 2, pvp: true, limit: 60, time: 420, desc: 'Stand alone in the zone to score. First to 60.' },
  coop:    { name: 'Team vs Bots',  min: 1, pvp: true, teams: true, coop: true, limit: 40, time: 420, desc: 'Everyone together against the bots. First to 40.' },
  zombies: { name: 'Zombies',       min: 1, pvp: true, teams: true, coop: true, waves: true, limit: 10, time: 3600, desc: 'Everyone together against the dead. Survive 10 waves.' },
  parkour: { name: 'Parkour Race',  min: 1, course: true, time: 1800, desc: 'Jump to the finish. Best time wins.' },
  freerun: { name: 'Parkour Practice', min: 1, course: true, time: 3600, desc: 'No hurry: run the course as often as you like.' },
  training: { name: 'Training Grounds', min: 1, time: 3600, desc: 'Train together: targets, moving bots and jumps.' },
  aimrace: { name: 'Aim Race',      min: 1, time: 60,  desc: 'Same targets for everyone. Hit them first.' }
};

// Room options, chosen like the mode and map. Sizes are red v blue.
export const SIZES = ['1v1', '1v2', '1v3', '1v4', '2v2', '2v3', '2v4', '3v3', '3v4', '4v4'];
// Zombies of a wave: how many in total, how much each of them takes, what a hit of theirs costs, how fast they are (1 = running)
export const WAVE = {
  size: (n, people) => 5 + 3 * n + 2 * (people - 1), hp: (n) => Math.min(200, 55 + 15 * n), hurt: (n, skill) => Math.round(Math.min(32, 12 + 2 * n) * { easy: 0.7, normal: 1, hard: 1.35 }[skill]),
  pace: (n, skill) => Math.min(0.9, 0.52 + 0.035 * n + { easy: -0.06, normal: 0, hard: 0.08 }[skill]), rest: 7000
};
export const BOTS = [0, 1, 2, 4, 6, 8];
export const SKILLS = { easy: 'Easy bots', normal: 'Normal bots', hard: 'Hard bots' };
export const teamSize = (size) => size.split('v').map(Number);

// Damage of a hit in the chest. Health is 100
export const DAMAGE = { ak47: 27, m4a1: 25, vandal: 28, deagle: 45, usps: 24, glock: 20, awp: 105, phantom: 23, mp9: 17, spectre: 18, sheriff: 49, knife: 40, stab: 65 };
// Where it hits decides how much: AK, Vandal, Deagle and AWP kill with one bullet in the head
export const PARTS = { head: 3.8, chest: 1, belly: 1.2, arm: 0.85, leg: 0.7, foot: 0.5 };
export const damageOf = (w, part) => Math.round(DAMAGE[w] * (Object.hasOwn(PARTS, part) ? PARTS[part] : 1));
export const FIRE_RPM = { ak47: 600, m4a1: 600, vandal: 585, deagle: 260, usps: 350, glock: 400, awp: 45, phantom: 660, mp9: 850, spectre: 800, sheriff: 240, knife: 140, stab: 60 };
// Knives: how far they reach from the eyes, how far apart two players may be for the server, and what a cut into the back does
export const KNIFE_REACH = 2.1, KNIFE_FAR = 3.4, BACK = { knife: 80, stab: 100 };
export const fromBehind = (p, v) => { const x = v[0] - p[0], z = v[2] - p[2], far = Math.hypot(x, z) || 1; return (-Math.sin(v[3]) * x - Math.cos(v[3]) * z) / far > 0.5; };
export const GUN_ORDER = ['mp9', 'spectre', 'phantom', 'ak47', 'vandal', 'm4a1', 'sheriff', 'deagle', 'usps', 'glock', 'awp'];

export const box = (x, y, z, w, h, d, c, extra) => ({
  x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, c, ...extra
});

// `stand`: height where the +z wall turns into the glass front of the viewing room
const room = (w, d, h, floor, wall, stand) => [
  box(0, -1, 0, w + 2, 1, d + 2, floor),
  box(0, 0, -d / 2 - 0.5, w + 2, h, 1, wall), box(0, 0, d / 2 + 0.5, w + 2, stand ? stand - 0.4 : h, 1, wall),
  box(-w / 2 - 0.5, 0, 0, 1, h, d, wall), box(w / 2 + 0.5, 0, 0, 1, h, d, wall),
  ...(stand ? viewing(w, d / 2 + 0.5, stand, Math.max(3.4, h - stand)) : [])
];

// The room behind glass where everyone who is not fighting walks around and watches
function viewing(w, z, y, h) {
  return [
    box(0, y, z, w + 2, h, 0.2, 0xbfe0ee, { glass: true }),
    box(0, y - 0.4, z + 3.85, w + 2, 0.4, 8.7, 0x4a4038), box(0, y, z + 5.6, w - 6, 0.45, 2, 0x6a4a38), // floor and a raised step
    box(0, y, z + 8.4, w + 2, h, 0.4, 0x2f333b), box(0, y + h, z + 4.2, w + 2, 0.3, 8.6, 0x24272d),
    box(-w / 2 - 0.8, y, z + 4.2, 0.4, h, 8, 0x3a3f49), box(w / 2 + 0.8, y, z + 4.2, 0.4, h, 8, 0x3a3f49)
  ];
}
const watchSpots = (z, y) => [1.6, 3.4].flatMap(k => [0, -2, 2, -4, 4, -6].map(x => [x, y, z + k, 0]));

// Point symmetry keeps both sides of a map equal
const mirror = (list) => [...list, ...list.map(b => ({ ...b, x0: -b.x1, x1: -b.x0, z0: -b.z1, z1: -b.z0 }))];
const mirrorSpawns = (list) => [...list, ...list.map(([x, y, z, yaw]) => [-x, y, -z, yaw + Math.PI])];

// Steps of 0.4 m, rising towards (dx, dz)
const stairs = (x, z, dx, dz, n, width, c, y = 0) => Array.from({ length: n }, (_, i) =>
  box(x + dx * i * 0.6, y, z + dz * i * 0.6, dx ? 0.6 : width, 0.4 * (i + 1), dz ? 0.6 : width, c));

// A hall of 11 x 10 metres you can walk through: four doors, a flat roof and a box inside
const hall = (x, z, wall, roof, crate) => [
  box(x - 5.2, 0, z, 0.5, 3.6, 9.2, wall), box(x + 5.2, 0, z - 2.9, 0.5, 3.6, 3.4, wall), box(x + 5.2, 0, z + 3, 0.5, 3.6, 3.2, wall),
  ...[-4.4, 4.4].flatMap(k => [box(x - 3.2, 0, z + k, 3.6, 3.6, 0.5, wall), box(x + 3.2, 0, z + k, 3.6, 3.6, 0.5, wall)]),
  box(x, 3.6, z, 11.2, 0.35, 9.6, roof), box(x, 0, z, 1.6, 1.3, 1.6, crate)
];

// ---------- parkour ----------
// A course is a list of jumps: { gap, dy, side, w, l, turn (-1 left / 1 right), cp, pad, hurdle }
const course = (id, name, desc, theme, steps) => ({ ...build({ id, name, desc, theme, steps }, 'normal'), src: { id, name, desc, theme, steps } });

export function build({ id, name, desc, theme, steps: written }, level, order = ORDER[id]) {
  const steps = longer(written, order), { size, gap: far } = LEVELS[level];
  const boxes = [], checkpoints = [], path = [], floors = [0]; // floors: lowest platform after each checkpoint
  let hx = 0, hz = -1;             // heading
  let ex = 0, ez = -3, y = 0;      // middle of the front edge of the last platform
  boxes.push(box(0, -0.5, 0, 8, 0.5, 6, theme.start));
  path.push({ box: boxes[0], gap: 0, dy: 0 });
  steps.forEach((s, i) => {
    const { dy = 0, turn = 0, pad, cp, hurdle } = s, side = (s.side || 0) * far;
    if (s.surf) { // a ramp: `surf` long, going down by `drop`, `bend`: a quarter turn; the next step is measured from the end of its ridge
      const w = (s.w ?? 13) * Math.min(1.1, Math.max(0.88, size)), h = w * (s.steep ?? 1), gap = s.gap ?? 0, rx = -hz, rz = hx, r = s.surf / (Math.PI / 2), t = s.bend;
      y += dy;
      const a = [ex + hx * gap + rx * side, y, ez + hz * gap + rz * side], end = t ? [(hx + rx * t) * r, (hz + rz * t) * r] : [hx * s.surf, hz * s.surf];
      const b = [a[0] + end[0], y -= s.drop || 0, a[2] + end[1]], c = t ? [a[0] + rx * t * r, a[2] + rz * t * r] : null;
      const o = rampBox({ a, b, c, w, h }, theme.plat[i % theme.plat.length]);
      floors[floors.length - 1] = Math.min(floors.at(-1), y - h);
      boxes.push(o); path.push({ box: o, gap, dy, side, surf: true });
      ex = b[0]; ez = b[2];
      if (t) [hx, hz] = t > 0 ? [-hz, hx] : [hz, -hx];
      return;
    }
    const gap = (s.gap ?? 2.5) * (dy > 0.5 ? Math.min(1, far) : far), w = Math.max(0.36, (s.w ?? 2.4) * (cp ? Math.max(1, size) : size)), l = Math.max(1, (s.l ?? 2.4) * (cp || hurdle ? Math.max(1, size) : size));
    y += dy;
    floors[floors.length - 1] = Math.min(floors.at(-1), y);
    const rx = -hz, rz = hx;       // right-hand direction
    const cx = ex + hx * (gap + l / 2) + rx * side;
    const cz = ez + hz * (gap + l / 2) + rz * side;
    const last = i === steps.length - 1;
    const color = last ? theme.finish : cp ? theme.cp : pad ? theme.pad : theme.plat[i % theme.plat.length];
    const b = box(cx, y - 0.5, cz, hx ? l : w, 0.5, hx ? w : l, color, pad ? { pad } : undefined);
    boxes.push(b);
    path.push({ box: b, gap, dy, side, pad, push: !!cp && !last && !pad });
    if (hurdle) boxes.push(box(cx, y, cz, hx ? 0.4 : w, hurdle, hx ? w : 0.4, theme.start));
    if (cp || last) { checkpoints.push({ x: cx, y, z: cz, yaw: Math.atan2(-hx, -hz), r: Math.max(6, w, l) }); floors.push(y); }
    if (turn) {
      [hx, hz] = turn > 0 ? [-hz, hx] : [hz, -hx];
      checkpoints.length && cp && (checkpoints.at(-1).yaw = Math.atan2(-hx, -hz));
      ex = cx + hx * w / 2; ez = cz + hz * w / 2;
    } else {
      ex = cx + hx * l / 2; ez = cz + hz * l / 2;
    }
  });
  const minY = Math.min(...boxes.map(b => b.y0));
  return {
    id, name, desc, modes: ['parkour', 'freerun'], surf: path.some(p => p.surf), sky: theme.sky, boxes, path, checkpoints, floors,
    killY: minY - 9,
    spawns: [[-2.4, 0, 1.5, 0], [0, 0, 1.5, 0], [2.4, 0, 1.5, 0], [-1.2, 0, 0, 0], [1.2, 0, 0, 0], [0, 0, 2.4, 0]]
  };
}
// Checkpoint platforms are pushing places: whoever stands on one can push a friend who is on it too.
// You only fall back to that same checkpoint. Positions are [x, y, z] of the feet
export const PUSH = { reach: 2.8, speed: 11, up: 4.5, every: 1200, safe: 1800 };
const onTop = (b, [x, y, z], side, high) => x > b.x0 - side && x < b.x1 + side && z > b.z0 - side && z < b.z1 + side && y > b.y1 - 0.3 && y < b.y1 + high;
export const pushSpot = (map, p) => map.path?.find(s => s.push && onTop(s.box, p, 0.4, 1.8))?.box;
export const canPush = (map, p, q) => { const b = pushSpot(map, p); return !!b && onTop(b, q, 0.6, 2.2) && Math.hypot(q[0] - p[0], q[2] - p[2]) < PUSH.reach; };
// Every course is played longer than it is written: its own sections come back in a new order
// (1 = start to first checkpoint, 2 = the next...). A minus sign mirrors a section, so it does
// not feel like the same one. The orders were searched so that no platform hangs over another.
const ORDER = {
  rookie: [1, 5, 6, -6, 5, -1, 4, -2, 2, -2, -6, 5, -3, -1, 5, 1, -4, 2, -2],
  frost: [9, 10, -8, 3, -9, -3, 9, 4, -8, -2, 10, 7, -10, -7, 5, 8, -5, 7, 6, -8, 3, -3, -7],
  slalom: [9, 7, -1, 6, -4, -9, -4, 6, -5, -4],
  hurdles: [5, -4, 2, -5, -2, 5, 2, -4, -1, 5, 4, -5, -4, 3, 4, -3, 4],
  stones: [-5, -6, 3, -1, 1, 4, 1, 2, 4, -2, 2],
  downhill: [1, -2, 5, 2, 5, -5, 3, -5, 6, 1, 6, 4, 6, -3, -6, -1],
  helix: [1, -3, 6, 3, 7, 6, -7, 3, 8],
  canyon: [-5, 2, -6, -2, 6, 3, -5, 6, 4, -6, -4, 3, 5, -3, 4, -5],
  skyline: [7, -6, 1, 3, -3, 6, -8, -9, 8, -8, 9, -8],
  launch: [1, -2, 5, 2, 5, -5, 3, -5, 6, 1, 6, 4, 6, -3, -6, -1, -3, 6, 5, -1, 4],
  cliffs: [1, -4, 9, 4, 10, 9, -10, 5, -9, 12, 2, 12, 8, 11, -5],
  gauntlet: [1, -2, 5, 2, 5, -5, 3, -5, 6, 1, -3, -6, -1, -3, 6, 5, -1, 4, -3, -6],
  tower: [1, -3, 7, 3, 7, -8, 4, -7, 9, 2, 9, 6, 9, -4],
  tightrope: [4, -2, 2, -6, 5, -3, 5, -3, -5, -6, 4, 5, 6, 3, 5, 2, 6, -4, 1, -1, 6],
  marathon: [1, -4, 10, 5, 12, 2, 13, 9, 12, -5, -11, -12, -5, 9, -7, -6, -5, 5, -8],
  ultra: [1, -9, 21, 10, 22, 20, -23, 26, -5, -2, 16, -12],
  harbor: [-3, -2, 4, -1, -5, -4, 3, 1, 5, -4, -1, -4, 1, 4, 1, 3, -2, 2, 1, 4, -3],
  express: [-2, -8, -6, 4, 2, 8, -7, -1, -5, -6, -8]
};
export function longer(steps, order = []) {
  const parts = [[]];
  for (const s of steps) { parts.at(-1).push(s); if (s.cp) parts.push([]); }
  if (!order.length) return steps;
  const flip = (s) => ({ ...s, side: -(s.side || 0), turn: -(s.turn || 0) });
  return [
    ...steps.slice(0, -1), { gap: 2.4, w: 3.4, l: 3.4, cp: true },
    ...order.flatMap(n => n < 0 ? parts[-n - 1].map(flip) : parts[n - 1]), steps.at(-1)
  ];
}
// Difficulty: platform size and the distance between platforms
export const LEVELS = { easy: { name: 'Easy', size: 1.35, gap: 0.8 }, normal: { name: 'Medium', size: 1, gap: 1 }, hard: { name: 'Hard', size: 0.74, gap: 1.07 } };
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i));

const rookie = course('rookie', 'Rookie Run', 'Wide platforms, short jumps. Start here.',
  { sky: 0x9fc4d8, start: 0x5d6b75, plat: [0xd9d2c0, 0xc8bfa8], cp: 0x4fb286, pad: 0xe8b04a, finish: 0xff6a3d }, [
    { gap: 1.8, w: 3.4, l: 3 }, { gap: 2, w: 3.2, l: 3 }, { gap: 2.2, dy: 0.5, w: 3 }, { gap: 2.2, dy: 0.5, side: 1, w: 3 },
    { gap: 2.4, w: 4, l: 4, cp: true, turn: 1 },
    { gap: 2.2, dy: 0.6, w: 3 }, { gap: 2.4, dy: 0.6, side: -1, w: 2.8 }, { gap: 1.5, l: 7, w: 1.4 }, { gap: 2.4, w: 3, dy: -0.8 },
    { gap: 2.2, w: 4, l: 4, cp: true, turn: -1 },
    { gap: 1.6, l: 8, w: 3, hurdle: 0.9 }, { gap: 2.4, dy: 0.6 }, { gap: 2.4, dy: 0.6 }, { gap: 2.6, side: 1 },
    { gap: 2.2, w: 3, l: 3, pad: 13 }, { gap: 2.4, dy: 2.6, w: 4.5, l: 4.5, cp: true },
    { gap: 2.6 }, { gap: 2.6, side: -1 }, { gap: 2.6, dy: -0.6 }, { gap: 2.4, w: 4, l: 4, cp: true, turn: 1 },
    { gap: 2, l: 6, w: 1.8 }, { gap: 2.4, dy: 0.5, w: 3 }, { gap: 2.4, dy: 0.5, w: 3, side: 1 }, { gap: 2.4, dy: 0.5, w: 3, side: -1 }, { gap: 1.6, l: 7, w: 3, hurdle: 0.9 },
    { gap: 2.4, w: 4, l: 4, cp: true, turn: -1 },
    { gap: 2.2, w: 3, l: 3, pad: 13 }, { gap: 2.4, dy: 2.6, w: 4, l: 4 }, { gap: 2.6, dy: -0.8, w: 3 }, { gap: 2.6, dy: -0.8, w: 3 }, { gap: 2.6, dy: -0.8, w: 3 },
    { gap: 2.4, w: 4, l: 4, cp: true, turn: 1 },
    { gap: 1.8, l: 6, w: 1.4 }, { gap: 2.4, side: 1.2, l: 5, w: 1.4 }, { gap: 2.4, side: -1.2, l: 5, w: 1.4 }, { gap: 2.6 }, { gap: 2.4, w: 6, l: 6 }
  ]);

const canyon = course('canyon', 'Canyon Hop', 'Longer gaps, beams and turns.',
  { sky: 0xe0b48c, start: 0x7a4f38, plat: [0xb9774f, 0xa3643f, 0xc98b5e], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d }, [
    { gap: 2.6 }, { gap: 2.9, side: 0.8, w: 2 }, { gap: 2.9, side: -0.8, w: 2 }, { gap: 2.4, dy: 0.9, w: 2 }, { gap: 2.4, dy: 0.9, w: 2 },
    { gap: 2.8, w: 3.4, l: 3.4, cp: true, turn: -1 },
    { gap: 1.8, l: 9, w: 0.7 }, { gap: 2.8, w: 1.8, l: 1.8 }, { gap: 3, w: 1.8, l: 1.8, side: 0.8 }, { gap: 3, w: 1.8, l: 1.8, side: -0.8 },
    { gap: 2.8, w: 3.4, l: 3.4, cp: true, turn: -1 },
    { gap: 2.4, pad: 14, w: 2.6, l: 2.6 }, { gap: 2.6, dy: 3.4, w: 3.6, l: 3.6 }, { gap: 3.4, dy: -1.2 }, { gap: 3.4, dy: -1.2 },
    { gap: 2.4, dy: 1, w: 2 }, { gap: 2.6, w: 3.4, l: 3.4, cp: true, turn: 1 },
    { gap: 2, l: 6, w: 2.4, hurdle: 1 }, { gap: 3, w: 1.6, l: 1.6 }, { gap: 3, w: 1.6, l: 1.6, dy: 0.4 }, { gap: 3, w: 1.6, l: 1.6, dy: 0.4 },
    { gap: 1.8, l: 7, w: 0.6 }, { gap: 2.8, w: 3.4, l: 3.4, cp: true, turn: 1 },
    { gap: 3, dy: -0.9, w: 2, l: 2 }, { gap: 3.2, dy: -0.9, w: 2, l: 2, side: 0.9 }, { gap: 3.2, dy: -0.9, w: 2, l: 2, side: -0.9 }, { gap: 2.4, pad: 13, w: 2.4, l: 2.4 }, { gap: 2.6, dy: 2.6, w: 3, l: 3 },
    { gap: 2.8, w: 3.4, l: 3.4, cp: true, turn: -1 },
    { gap: 2.6, dy: 0.9, w: 1.8, l: 1.8 }, { gap: 2.6, dy: 0.9, w: 1.8, l: 1.8 }, { gap: 2.6, dy: 0.9, w: 1.8, l: 1.8 }, { gap: 2, l: 9, w: 0.6 }, { gap: 3, w: 1.6, l: 1.6 },
    { gap: 2.8, w: 3.4, l: 3.4, cp: true, turn: 1 },
    { gap: 1.8, l: 6, w: 2.4, hurdle: 1 }, { gap: 2.4, l: 6, w: 2.4, hurdle: 1 }, { gap: 3, w: 1.6, l: 1.6, side: 1 }, { gap: 3, w: 1.6, l: 1.6, side: -1 }, { gap: 3, w: 6, l: 6 }
  ]);

const tower = course('tower', 'Sky Tower', 'A spiral climb. Falling hurts your time.',
  { sky: 0x1d2433, start: 0x39435a, plat: [0x7487b0, 0x5f7199, 0x8d9dc2], cp: 0x4fb286, pad: 0xe8b04a, finish: 0xff6a3d }, rep(9, k => [
    { gap: 2.5, dy: 0.7, w: 1.9, l: 1.9 }, { gap: 2.6, dy: 0.7, w: 1.8, l: 1.8 }, { gap: 2.6, dy: 0.7, w: 2.4, l: 2.4, turn: 1 },
    { gap: 2.6, dy: 0.7, w: 1.8, l: 1.8 }, { gap: 2.7, dy: 0.6, w: 1.7, l: 1.7 }, { gap: 2.4, dy: 0.6, w: 3, l: 3, turn: 1, cp: true }
  ]).flat().concat([{ gap: 2.6, dy: 0.6, w: 5, l: 5 }]));

const gauntlet = course('gauntlet', 'Neon Gauntlet', 'Tiny platforms and the longest jumps. For experts.',
  { sky: 0x131018, start: 0x2d2836, plat: [0xc7568a, 0x8b5bc4], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d }, [
    { gap: 3.3, w: 1.6, l: 1.6 }, { gap: 3.4, w: 1.4, l: 1.4, side: 0.7 }, { gap: 3.4, w: 1.4, l: 1.4, side: -0.7 }, { gap: 2.8, dy: 0.9, w: 1.3, l: 1.3 },
    { gap: 2.8, dy: 0.9, w: 3, l: 3, cp: true, turn: 1 },
    { gap: 1.6, l: 10, w: 0.45 }, { gap: 3.4, w: 1.2, l: 1.2 }, { gap: 3.5, w: 1.2, l: 1.2 }, { gap: 3.6, dy: -0.8, w: 1.2, l: 1.2 },
    { gap: 3, w: 3, l: 3, cp: true, turn: 1 },
    { gap: 2.6, pad: 15, w: 1.8, l: 1.8 }, { gap: 3.4, dy: 4, w: 1.8, l: 1.8, pad: 13 }, { gap: 3.4, dy: 2.6, w: 3, l: 3, cp: true, turn: -1 },
    { gap: 3.8, dy: -1, w: 1.4, l: 1.4 }, { gap: 3.8, dy: -1, w: 1.4, l: 1.4 }, { gap: 2, l: 5, w: 1, hurdle: 1 }, { gap: 3.4, w: 1.2, l: 1.2, side: 0.8 },
    { gap: 3.4, w: 1.2, l: 1.2, side: -0.8 }, { gap: 3, w: 3, l: 3, cp: true, turn: 1 },
    { gap: 3.4, w: 1.1, l: 1.1 }, { gap: 3, dy: 0.8, w: 1.1, l: 1.1 }, { gap: 3, dy: 0.8, w: 1.1, l: 1.1 }, { gap: 1.8, l: 8, w: 0.4 }, { gap: 3.4, w: 1.2, l: 1.2 },
    { gap: 3, w: 3, l: 3, cp: true, turn: -1 },
    { gap: 4.2, dy: -1.8, w: 1.6, l: 1.6 }, { gap: 4.2, dy: -1.8, w: 1.6, l: 1.6 }, { gap: 2.6, pad: 15, w: 1.6, l: 1.6 }, { gap: 3.2, dy: 3.8, w: 1.6, l: 1.6 }, { gap: 3.6, w: 1.2, l: 1.2 },
    { gap: 3, w: 3, l: 3, cp: true, turn: 1 },
    { gap: 1.8, l: 5, w: 1, hurdle: 1 }, { gap: 3, l: 5, w: 1, hurdle: 1 }, { gap: 3.5, w: 1.1, l: 1.1, side: 0.6 }, { gap: 3.5, w: 1.1, l: 1.1, side: -0.6 }, { gap: 3.2, w: 5, l: 5 }
  ]);

const harbor = course('harbor', 'Harbor Run', 'Piers, crates and long beams over the water.',
  { sky: 0x8fb9c4, start: 0x4d5a5f, plat: [0xb08a5c, 0x9c7748, 0xc49d6d], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d }, [
    { gap: 2.2, w: 3, l: 5 }, { gap: 2.4, w: 1.2, l: 6 }, { gap: 2.4, dy: 0.8, w: 2.2, l: 2.2 }, { gap: 2.4, dy: 0.8, w: 2.2, l: 2.2, side: 0.8 },
    { gap: 2.6, dy: -1, w: 3.6, l: 3.6, cp: true, turn: -1 },
    { gap: 1.8, l: 8, w: 2.6, hurdle: 1 }, { gap: 2.6, w: 1, l: 5 }, { gap: 2.7, side: 0.9, w: 2, l: 2 }, { gap: 2.7, side: -0.9, w: 2, l: 2 },
    { gap: 2.4, w: 3.6, l: 3.6, cp: true, turn: 1 },
    { gap: 2.2, pad: 13, w: 2.8, l: 2.8 }, { gap: 2.4, dy: 2.6, w: 4, l: 4 }, { gap: 2.8, dy: -0.8 }, { gap: 1.8, l: 9, w: 0.8 },
    { gap: 2.4, w: 3.6, l: 3.6, cp: true, turn: 1 }, { gap: 2.6, dy: 0.7, w: 2, l: 2 }, { gap: 2.6, dy: 0.7, w: 2, l: 2 }, { gap: 2, w: 1, l: 7 }, { gap: 2.6, w: 2.2, l: 2.2, side: 1 },
    { gap: 2.6, w: 3.6, l: 3.6, cp: true, turn: -1 },
    { gap: 2, l: 6, w: 2.6, hurdle: 1 }, { gap: 2.4, l: 6, w: 2.6, hurdle: 1 }, { gap: 2.8, dy: -0.8, w: 2, l: 2 }, { gap: 2.8, dy: -0.8, w: 2, l: 2 }, { gap: 2.4, pad: 13, w: 2.6, l: 2.6 },
    { gap: 2.6, dy: 2.6, w: 3.6, l: 3.6, cp: true, turn: 1 },
    { gap: 2, w: 0.9, l: 8 }, { gap: 2.6, w: 0.9, l: 6, side: 0.8 }, { gap: 2.6, w: 0.9, l: 6, side: -0.8 }, { gap: 2.6, dy: 0.8, w: 2, l: 2 }, { gap: 2.8, w: 6, l: 6 }
  ]);

const frost = course('frost', 'Frost Ridge', 'A quick zigzag of small turns.',
  { sky: 0xc9dce8, start: 0x71838f, plat: [0xe6eef3, 0xcfdde6], cp: 0x3f9fc4, pad: 0xf0c24a, finish: 0xff6a3d }, [1, -1, 1, -1, 1, -1, 1, -1, 1, -1].map((turn, k) => [
    { gap: 2.6, dy: 0.5, w: 2, l: 2 }, { gap: 2.7, side: 0.9 * turn, w: 1.9, l: 1.9 }, { gap: 2.8, dy: k % 2 ? 0.8 : -0.6, w: 1.8, l: 1.8 }, { gap: 2.6, w: 3, l: 3, turn, cp: true }
  ]).flat().concat([{ gap: 1.8, l: 8, w: 0.6 }, { gap: 2.8, w: 5, l: 5 }]));

const launch = course('launch', 'Launch Pads', 'Pad after pad, high above the ground.',
  { sky: 0x2b2440, start: 0x3d3558, plat: [0x7d6bb8, 0x9582cf], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d }, [1, 1, -1, 1, -1, 1].map((turn) => [
    { gap: 2.4, pad: 13, w: 3, l: 3 }, { gap: 2.6, dy: 2.6, w: 3, l: 3 }, { gap: 3, w: 2, l: 2 }, { gap: 2.4, pad: 15, w: 2.6, l: 2.6 }, { gap: 3, dy: 3.8, w: 3.6, l: 3.6, cp: true, turn }
  ]).flat().concat([{ gap: 3, dy: -0.8, w: 2, l: 2 }, { gap: 3, dy: -0.8, w: 2, l: 2 }, { gap: 2.8, w: 6, l: 6 }]));

const tightrope = course('tightrope', 'Tightrope', 'Beams as thin as your boots. Keep walking.',
  { sky: 0x35495c, start: 0x4a5a6b, plat: [0xc9a25c, 0xb58d47], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d }, [1, -1, 1, -1, 1, -1].map((turn, k) => [
    { gap: 1.6, l: 9, w: 0.7 - k * 0.05 }, { gap: 2.2, l: 6, w: 0.6, side: 0.7 * turn }, { gap: 2.2, l: 6, w: 0.6, side: -0.7 * turn }, { gap: 2.4, l: 5, w: 0.55, dy: k % 2 ? -0.7 : 0.7 }, { gap: 2.4, w: 3, l: 3, cp: true, turn }
  ]).flat().concat([{ gap: 1.6, l: 14, w: 0.4 }, { gap: 2.4, w: 5, l: 5 }]));

const hurdles = course('hurdles', 'Hurdle Road', 'Run, jump the wall, run again.',
  { sky: 0xd8b7a0, start: 0x8a4a3c, plat: [0xe0d3c0, 0xcdbca4], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d }, [1, -1, 1, -1, 1].map((turn, k) => [
    { gap: 1.8, l: 7, w: 3, hurdle: 0.9 }, { gap: 2.4, l: 6, w: 2.6, hurdle: 1 }, { gap: 2.8, w: 2, l: 2 }, { gap: 2.2, l: 5, w: 2.2, hurdle: 1, dy: 0.5 }, { gap: 2.2, l: 5, w: 2.2, hurdle: 1, dy: k % 2 ? -0.5 : 0.5 }, { gap: 2.6, w: 3.4, l: 3.4, cp: true, turn }
  ]).flat().concat([{ gap: 1.8, l: 10, w: 2.4, hurdle: 1.1 }, { gap: 2.6, w: 6, l: 6 }]));

const downhill = course('downhill', 'Free Fall', 'All the way down, with leaps twice as long.',
  { sky: 0x86b3a1, start: 0x3f5f52, plat: [0xd6cf9a, 0xbdb67f], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d }, [1, -1, 1, -1, 1, -1].map((turn, k) => [
    { gap: 4.2, dy: -1.8, w: 2.6, l: 2.6 }, { gap: 4.6, dy: -2.4, w: 2.4, l: 2.4, side: 0.8 * turn }, { gap: 4.6, dy: -2.4, w: 2.4, l: 2.4 }, { gap: 1.8, l: 7, w: 1 }, { gap: 5, dy: -3, w: 2.8, l: 2.8 }, { gap: 4, dy: -1.6, w: 3.6, l: 3.6, cp: true, turn }
  ]).flat().concat([{ gap: 5.2, dy: -3.4, w: 3, l: 3 }, { gap: 4.6, dy: -2.4, w: 6, l: 6 }]));

const stones = course('stones', 'Stepping Stones', 'Many small stones, left, right, left.',
  { sky: 0xa8c8b4, start: 0x55685c, plat: [0x8f9c94, 0x7a877f, 0xa3b0a8], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d }, [1, -1, 1, -1, 1, -1].map((turn, k) => [
    ...rep(7, i => ({ gap: 2.2 + (i % 3) * 0.3, w: 1.5, l: 1.5, side: (i % 2 ? 1 : -1) * (i ? 1.4 : 0.7), dy: [0, 0.4, 0, -0.4][(i + k) % 4] })), { gap: 2.4, w: 3, l: 3, cp: true, turn }
  ]).flat().concat([{ gap: 2.6, w: 1.4, l: 1.4 }, { gap: 2.6, w: 5, l: 5 }]));

const marathon = course('marathon', 'Marathon', 'A long one with a bit of everything.',
  { sky: 0x26303f, start: 0x35445a, plat: [0x5fa3a8, 0x4b8a90, 0x79b8bc], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d }, [1, -1, 1, -1, 1, -1, 1, -1, 1, -1, 1, -1, 1].map((turn, k) => [
    ...[
      [{ gap: 2.6 }, { gap: 2.8, side: 1, w: 2, l: 2 }, { gap: 2.8, side: -1, w: 2, l: 2 }, { gap: 2.6, dy: 0.8, w: 2, l: 2 }, { gap: 2.6, dy: 0.8, w: 2, l: 2 }],
      [{ gap: 1.8, l: 8, w: 0.8 }, { gap: 2.4, l: 6, w: 0.7, side: 0.8 }, { gap: 2.6, w: 2, l: 2 }, { gap: 2, l: 6, w: 2.4, hurdle: 1 }, { gap: 2.8, w: 2, l: 2 }],
      [{ gap: 2.4, pad: 13, w: 2.6, l: 2.6 }, { gap: 2.6, dy: 2.6, w: 3, l: 3 }, { gap: 3, w: 1.8, l: 1.8 }, { gap: 3, w: 1.6, l: 1.6 }, { gap: 1.8, l: 6, w: 0.7 }],
      [{ gap: 4, dy: -1.8, w: 2.4, l: 2.4 }, { gap: 4.4, dy: -2.2, w: 2.4, l: 2.4 }, { gap: 1.8, l: 5, w: 2.2, hurdle: 1 }, { gap: 3, w: 1.6, l: 1.6, side: 0.9 }, { gap: 3, w: 1.6, l: 1.6, side: -0.9 }]
    ][k % 4], { gap: 2.6, w: 3.4, l: 3.4, cp: true, turn }
  ]).flat().concat([{ gap: 3, w: 1.6, l: 1.6 }, { gap: 2.8, w: 7, l: 7 }]));

const cliffs = course('cliffs', 'Cliff Steps', 'Straight up the rock face, one ledge at a time.',
  { sky: 0xb9a78f, start: 0x5e4c3f, plat: [0x9c8570, 0x87705c, 0xb09a84], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d },
  rep(12, k => [
    { gap: 2.2, dy: 1, w: 2, l: 2 }, { gap: 2.1, dy: 1, w: 1.8, l: 1.8, side: k % 2 ? 0.8 : -0.8 }, { gap: 2.2, dy: 0.9, w: 2.6, l: 1.6 }, { gap: 1.6, l: 5, w: 0.8 }, { gap: 2.2, dy: 1, w: 3, l: 3, cp: true, turn: k % 4 < 2 ? 1 : -1 }
  ]).flat().concat([{ gap: 2.2, dy: 0.9, w: 5, l: 5 }]));

const skyline = course('skyline', 'Rooftop Run', 'Big roofs, low walls and long leaps between buildings.',
  { sky: 0xe3a27c, start: 0x4a4350, plat: [0x6d6472, 0x7d7280, 0x5c5563], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d },
  rep(9, k => [
    { gap: 2.8, l: 8, w: 6, hurdle: 1 }, { gap: 3.4, l: 6, w: 5, dy: -0.8 }, { gap: 3, l: 5, w: 4, dy: 0.7, hurdle: 0.9 }, { gap: 1.8, l: 7, w: 0.8 },
    ...(k % 3 === 1 ? [{ gap: 2, l: 3, w: 3, pad: 14 }, { gap: 2.8, l: 6, w: 5, dy: 3.2 }] : [{ gap: 3.2, l: 5, w: 5 }]),
    { gap: 3, l: 5, w: 5, cp: true, turn: [1, -1, -1, 1][k % 4] }
  ]).flat().concat([{ gap: 3.4, dy: -1, w: 8, l: 8 }]));

const helix = course('helix', 'Downward Spiral', 'Round and round, always lower.',
  { sky: 0x24323a, start: 0x35505a, plat: [0x4e8f9c, 0x3f7b88, 0x63a5b2], cp: 0xe0b354, pad: 0xf0d060, finish: 0xff6a3d },
  rep(16, k => [
    { gap: 3.2, dy: -0.9, w: 2, l: 2 }, { gap: 3.2, dy: -0.9, w: 1.8, l: 1.8, side: k % 2 ? 0.6 : -0.6 }, k % 3 ? { gap: 3.4, dy: -1.1, w: 1.8, l: 1.8 } : { gap: 2, dy: -0.9, l: 4, w: 0.8 }, { gap: 3, dy: -0.8, w: 3, l: 3, turn: 1, cp: k % 2 === 1 }
  ]).flat().concat([{ gap: 3.4, dy: -1.2, w: 6, l: 6 }]));

const slalom = course('slalom', 'Slalom', 'Swing left and right without losing speed.',
  { sky: 0xb7d3dd, start: 0x4c6470, plat: [0xf0ece2, 0xd86a55], cp: 0x3f9fc4, pad: 0xf0c24a, finish: 0xff6a3d },
  [1, -1, 1, -1, 1, -1, 1, -1, 1].map((turn, k) => [
    ...rep(6, i => ({ gap: 1.9 + (k % 3) * 0.1, w: 1.5, l: 2, side: (i % 2 ? 2 : -2) * (i ? 1 : 0.5) })), { gap: 2.2, w: 3.2, l: 3.2, cp: true, turn }
  ]).flat().concat([{ gap: 2.4, w: 1.4, l: 1.4 }, { gap: 2.6, w: 6, l: 6 }]));

const express = course('express', 'Pad Express', 'Pads that throw you onto the next pad.',
  { sky: 0x322638, start: 0x4a3854, plat: [0xb06fa8, 0x965a90], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d },
  [1, -1, -1, 1, 1, -1, -1, 1].map((turn, k) => [
    { gap: 2.2, pad: 13, w: 2.8, l: 2.8 }, { gap: 2.8, dy: 2.4, pad: 13, w: 2.8, l: 2.8 }, { gap: 2.8, dy: 2.4, w: 3, l: 3 }, { gap: 4.4, dy: -2.2, w: 2.6, l: 2.6 }, k % 2 ? { gap: 1.8, l: 7, w: 0.7 } : { gap: 1.8, l: 6, w: 2.4, hurdle: 1 },
    { gap: 4.4, dy: -2, w: 2.4, l: 2.4 }, { gap: 2.8, w: 3.4, l: 3.4, cp: true, turn }
  ]).flat().concat([{ gap: 2.2, pad: 15, w: 2.8, l: 2.8 }, { gap: 3, dy: 3.8, w: 3.4, l: 3.4 }, { gap: 2.8, w: 6, l: 6 }]));

const ultra = course('ultra', 'Ultra Marathon', 'More than 240 jumps. Bring patience.',
  { sky: 0x3a2c2c, start: 0x54403c, plat: [0xc98f62, 0xb27a4f, 0xdba678], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d },
  rep(28, k => [
    ...[
      [{ gap: 2.8, w: 2, l: 2, side: 0.8 }, { gap: 2.8, w: 2, l: 2, side: -0.8 }, { gap: 2.4, dy: 0.9, w: 2, l: 2 }, { gap: 2.4, dy: 0.9, w: 2, l: 2 }, { gap: 3, w: 1.8, l: 1.8 }],
      [{ gap: 1.8, l: 6, w: 2.4, hurdle: 1 }, { gap: 2.4, l: 6, w: 2.4, hurdle: 1 }, { gap: 1.8, l: 8, w: 0.7 }, { gap: 2.8, w: 1.8, l: 1.8 }, { gap: 3, w: 1.8, l: 1.8 }],
      [{ gap: 2.4, pad: 13, w: 2.6, l: 2.6 }, { gap: 2.6, dy: 2.6, w: 3, l: 3 }, { gap: 3, w: 1.7, l: 1.7, side: 0.8 }, { gap: 3, w: 1.7, l: 1.7, side: -0.8 }, { gap: 1.8, l: 6, w: 0.6 }],
      [{ gap: 4.2, dy: -2, w: 2.4, l: 2.4 }, { gap: 4.4, dy: -2.2, w: 2.4, l: 2.4 }, { gap: 2.2, w: 1.5, l: 1.5, side: 1.4 }, { gap: 2.2, w: 1.5, l: 1.5, side: -1.4 }, { gap: 2.4, w: 1.5, l: 1.5, side: 1.2 }]
    ][(k * 3) % 4], { gap: 2.6, w: 3.4, l: 3.4, cp: true, turn: k % 2 ? -1 : 1 }
  ]).flat().concat([{ gap: 3, w: 1.6, l: 1.6 }, { gap: 2.8, w: 8, l: 8 }]));

// ---------- surf and bunny hop courses, like the ones of Counter-Strike ----------
// A stage: from the platform you drop onto the side of the first ramp, follow the bend on its inside and
// glide over the next platform with all your speed. `t` is where it bends, 1 = right: the ridge is then on your left
const wave = course('wave', 'Blue Wave Surf', 'Big ramps and wide bends. Hold A or D towards the ramp and look along it.',
  { sky: 0x8fcbe6, start: 0x3f6f8c, plat: [0x3f9fd0, 0x5cc0e4, 0x3a86c0], cp: 0x4fb286, pad: 0xf0d060, finish: 0xff6a3d },
  [1, -1, 1, -1, 1, -1].map((t, k) => [
    { surf: 46, gap: 0.8, dy: 1, side: -t * 2.5, drop: 9 }, { surf: 60, bend: t, drop: 7 }, { surf: 30 + k * 3, drop: 3.5 },
    ...(k ? [{ surf: 44 + k * 3, gap: 8 + k * 0.5, dy: -4.3, drop: 6.5 }] : []),
    { gap: 3, dy: -12.5, side: t * 3.4, w: 22, l: 34, cp: true }
  ]).flat().concat([{ surf: 60, gap: 0.8, dy: 1, side: -2.5, drop: 13 }, { surf: 70, gap: 9, dy: -4.6, drop: 14 }, { gap: 3, dy: -12.5, side: 3.4, w: 26, l: 46 }]));

const canyonsurf = course('riptide', 'Riptide Surf', 'From one side to the other: change the ramp in the air. Fast and long.',
  { sky: 0x2a2146, start: 0x4a3a78, plat: [0x9a5fd0, 0xd0569a, 0x6a6fe0], cp: 0x35d0ba, pad: 0xf0d060, finish: 0xff6a3d },
  [1, -1, 1, -1, 1, -1].map((t, k) => [
    { surf: 50, gap: 0.8, dy: 1, side: -t * 2.5, drop: 10 }, { surf: 52, bend: t, drop: 5 },
    { surf: 44, gap: 6, dy: -5.4, side: t * 6.4, drop: 4 }, { surf: 52, bend: -t, drop: 5 }, // the other side, and back again
    ...(k > 1 ? [{ surf: 50, gap: 6, dy: -5.4, side: -t * 6.4, drop: 4 }, { surf: 54, bend: t, drop: 5 }] : []),
    { gap: 3, dy: -12.5, side: (k > 1 ? t : -t) * 3.4, w: 22, l: 34, cp: true }
  ]).flat().concat([{ surf: 70, gap: 0.8, dy: 1, side: -2.5, drop: 18 }, { surf: 60, gap: 7, dy: -5.6, side: 6.4, drop: 12 }, { gap: 3, dy: -12.5, side: -3.4, w: 26, l: 46 }]));

const hops = course('hops', 'Hop Highway', 'Made for bunny hopping: the gaps get wider the faster you get.',
  { sky: 0xf0b48a, start: 0x5d4a52, plat: [0xf4e3cf, 0xf08a5a, 0xe9cfae], cp: 0x4fb286, pad: 0xe8b04a, finish: 0xff6a3d },
  [1, -1, 1, 1, -1, -1, 1, -1].map((turn, k) => [
    ...Array.from({ length: 16 }, (_, i) => ({ gap: 2 + Math.min(1.5, i * 0.12), w: 3.6 - (k > 4 ? 0.6 : 0), l: 3 + Math.min(0.7, i * 0.05), side: [0, 1, 1.2, 0, -1, -1.2][(i + k) % 6] * (k > 1 ? 1 : 0.4) })), { gap: 2.6, w: 6, l: 6, cp: true, turn }
  ]).flat().concat([{ gap: 2.6, w: 8, l: 8 }]));

// ---------- arenas ----------
const PVP = ['duel', 'ffa', 'tdm', 'coop', 'gungame', 'sniper', 'koth', 'zombies'];
const SMALL = ['duel', 'ffa', 'coop', 'gungame', 'sniper', 'zombies'];

const depot = {
  id: 'depot', name: 'Depot', desc: 'Containers, crates and a raised middle.', modes: PVP, sky: 0xb7c3c9,
  boxes: [
    ...room(46, 34, 6, 0x6d7378, 0x8f979c, 3),
    box(0, 0, 0, 10, 2, 6, 0x4f6f86),
    ...stairs(-7.4, 0, 1, 0, 4, 3, 0x9aa4aa), ...stairs(7.4, 0, -1, 0, 4, 3, 0x9aa4aa),
    ...mirror([
      box(-12, 0, -9, 3, 3, 9, 0xb0563f), box(-6, 0, -11, 1.6, 1.6, 1.6, 0xb59664), box(-4.3, 0, -11, 1.6, 1.6, 1.6, 0xa88a5a),
      box(-5.2, 1.6, -11, 1.4, 1.4, 1.4, 0xc0a06c), box(4, 0, -9, 7, 1.2, 1, 0x9aa4aa), box(-15, 0, 4, 1, 3, 8, 0x8f979c),
      box(-18, 0, -3, 1.8, 1.8, 1.8, 0xb59664), box(14, 0, -12, 1.8, 1.8, 1.8, 0xb59664), box(-9, 0, 7.5, 5, 1.2, 1, 0x9aa4aa)
    ])
  ],
  watch: watchSpots(17.5, 3),
  spawns: mirrorSpawns([[-21, 0, -14, -Math.PI / 2], [-21, 0, 0, -Math.PI / 2], [-21, 0, 13, -Math.PI / 2], [-18, 0, 9, -Math.PI / 2], [-9, 0, -15, Math.PI], [2, 0, -15, Math.PI]]),
  zone: { x: 0, y: 2, z: 0, r: 3.2 }
};

const courtyard = {
  id: 'courtyard', name: 'Courtyard', desc: 'Open middle with pillars and two balconies.', modes: PVP, sky: 0xa9cbe0,
  boxes: [
    ...room(40, 40, 7, 0xb8a888, 0xcdbb96, 4),
    box(0, 0, 0, 3, 1, 3, 0x7f9aa3),
    ...mirror([
      box(-6, 0, -6, 1.6, 5, 1.6, 0xd9c9a4), box(6, 0, -6, 1.6, 5, 1.6, 0xd9c9a4),
      box(0, 0, -17.5, 16, 2.4, 5, 0xa89470), ...stairs(-11.6, -17.5, 1, 0, 6, 4, 0xbfae88), ...stairs(11.6, -17.5, -1, 0, 6, 4, 0xbfae88),
      box(-3, 2.4, -15.3, 4, 0.9, 0.5, 0x8d7a58), box(4, 2.4, -15.3, 4, 0.9, 0.5, 0x8d7a58),
      box(-14, 0, -5, 6, 1.2, 1, 0x9c8a66), box(-12, 0, 3, 1, 3, 7, 0xc2b08a), box(13, 0, -9, 2, 1.6, 2, 0x9c7a50)
    ])
  ],
  watch: watchSpots(20.5, 4),
  spawns: mirrorSpawns([[-17, 0, -11, Math.PI], [17, 0, -11, Math.PI], [0, 2.4, -18.5, Math.PI], [-6, 2.4, -18.5, Math.PI], [6, 2.4, -18.5, Math.PI], [-18, 0, -2, -Math.PI / 2]]),
  zone: { x: 0, y: 0, z: 0, r: 4.5 }
};

const rooftops = {
  id: 'rooftops', name: 'Rooftops', desc: 'Jump between roofs. Do not look down.', modes: PVP, sky: 0x6f86a8, killY: -9,
  boxes: [
    box(0, -3, 0, 12, 3, 12, 0x7d8894), box(0, 0, 0, 2, 1.2, 2, 0x4f5a66),
    ...viewing(30, 22, 3, 3.6),
    ...mirror([
      box(-14, -3, 0, 10, 3, 14, 0x9a6f5c), box(-7.5, -0.4, 0, 3.4, 0.4, 2, 0xb8bfc6),
      box(-2, -3, -14, 14, 3.8, 9, 0x6c7f72), box(2, -0.4, -7.8, 2, 0.4, 4, 0xb8bfc6),
      box(-13, 0, -5, 2, 1.6, 2, 0x5d6771), box(-17, 0, 3, 3, 1.2, 1, 0x5d6771), box(-11, 0, 4, 1, 2.6, 3, 0x5d6771),
      box(-5, 0.8, -14, 1.4, 2.4, 3, 0x4f5a66), box(1.5, 0.8, -15.5, 3, 1.2, 1, 0x4f5a66),
      box(-11.5, -0.6, -9.2, 2.4, 0.6, 2.4, 0xe8b04a, { pad: 11 }), box(3.5, 0, 4.5, 3, 1.1, 1, 0x4f5a66)
    ])
  ],
  watch: watchSpots(22, 3),
  spawns: mirrorSpawns([[-17, 0, -5, -Math.PI / 2], [-17, 0, 6, -Math.PI / 2], [-14, 0, 1.2, -Math.PI / 2], [-7.5, 0.8, -16, Math.PI], [3.5, 0.8, -17, Math.PI], [-1.5, 0.8, -12, Math.PI]]),
  zone: { x: 0, y: 0, z: 0, r: 4.5 }
};

// The big one: a square between houses, two halls you can walk through and two terraces
const oldtown = {
  id: 'oldtown', name: 'Old Town', desc: 'Streets between houses, two halls to walk through and terraces above them.', modes: PVP, sky: 0x9fc3dc,
  boxes: [
    ...room(66, 50, 8, 0xa39a8b, 0xc4b294, 4.4),
    box(0, 0, 0, 4.4, 0.9, 4.4, 0x8d98a0), box(0, 0.9, 0, 1.2, 2.4, 1.2, 0x6f7f8a), // fountain
    ...mirror([
      box(-14, 0, -9, 9, 5.4, 8, 0xc98d63), box(6.4, 0, -8.6, 7, 4.8, 5.6, 0xb8a888), // houses
      // hall with four doors and a flat roof
      ...hall(-22.5, 8, 0x9c8468, 0x7d5a48, 0xb59664),
      // terrace with stairs at both ends
      box(8, 0, -20, 14, 2, 5, 0x9a8d78), ...stairs(-1.7, -20, 1, 0, 5, 3.4, 0xb5a88f), ...stairs(17.7, -20, -1, 0, 5, 3.4, 0xb5a88f),
      box(4.4, 2, -17.7, 4, 0.95, 0.4, 0x7f735f), box(11.6, 2, -17.7, 4, 0.95, 0.4, 0x7f735f),
      // cover in the streets
      box(-8, 0, -20, 1.8, 1.8, 1.8, 0xb59664), box(-9.9, 0, -20.2, 1.6, 1.2, 1.6, 0xa88a5a), box(-11.6, 0, 1.4, 3.4, 1.2, 1, 0xa65a48), box(-21, 0, -16, 1, 1.3, 4, 0x9a8d78), box(-24.5, 0, -5, 3.6, 1.2, 1, 0x9a8d78),
      box(-4.5, 0, -4.2, 1, 1.25, 2.6, 0xa65a48), box(18.6, 0, -1.6, 1.8, 1.8, 1.8, 0xb59664), box(-2, 0, -13.4, 1.7, 1.7, 1.7, 0xc0a06c)
    ])
  ],
  watch: watchSpots(25.5, 4.4),
  spawns: mirrorSpawns([[-31, 0, -18, -Math.PI / 2], [-31, 0, -9, -Math.PI / 2], [-31, 0, 0, -Math.PI / 2], [-31, 0, 15, -Math.PI / 2], [-25, 0, -21.5, -Math.PI / 2], [-25, 0, 17.5, -Math.PI / 2]]),
  zone: { x: 0, y: 0, z: 0, r: 5.2 }
};

// Containers in rows, a crane over the middle, two warehouses and a quay with stairs
const port = {
  id: 'port', name: 'Container Port', desc: 'Rows of containers, a crane over the middle, two warehouses and the quay.', modes: PVP, sky: 0xa9c0cf,
  boxes: [
    ...room(66, 48, 8, 0x838b90, 0x7f94a2, 4.4),
    box(0, 3.5, 0, 6.4, 2.5, 2.5, 0xb5483a), box(0, 6, 0, 0.3, 1.3, 0.3, 0x2f343b), // hangs from the crane
    box(0, 7.3, 0, 1.6, 0.7, 30, 0xe0a52e),
    ...mirror([
      box(-3.6, 0, -8, 0.9, 7.3, 0.9, 0xe0a52e), box(3.6, 0, -8, 0.9, 7.3, 0.9, 0xe0a52e), box(0, 6.5, -8, 8.1, 0.8, 0.9, 0xc98f22), // legs of the crane
      box(-9.5, 0, -5.5, 2.5, 2.6, 7, 0xb5483a), box(-9.5, 2.6, -5.5, 2.5, 2.6, 7, 0x2f6f9c), box(-12.1, 0, -6.5, 2.5, 2.6, 7, 0x3f8f78),
      box(-7, 0, 6.6, 7, 2.6, 2.5, 0xc9762e), box(-14.6, 0, 7.6, 2.5, 2.6, 7, 0x2f6f9c), box(-14.6, 2.6, 7.6, 2.5, 2.6, 7, 0xb5483a),
      box(1.5, 0, -14, 7, 2.6, 2.5, 0x3f8f78), box(1.5, 2.6, -14, 7, 2.6, 2.5, 0xd8d3c4),
      ...hall(-23.5, -8.5, 0x6d8291, 0x3f5a6c, 0xb59664),
      box(12, 0, -20.6, 15, 1.6, 5.8, 0x9aa2a6), ...stairs(2.7, -20.6, 1, 0, 4, 4.2, 0xb8bfc3), ...stairs(21.3, -20.6, -1, 0, 4, 4.2, 0xb8bfc3), // quay
      box(8.6, 1.6, -18.2, 3.4, 1, 0.5, 0xe0a52e), box(15.4, 1.6, -18.2, 3.4, 1, 0.5, 0xe0a52e), box(12, 1.6, -21.6, 1.6, 1.6, 1.6, 0xb59664),
      box(-2.6, 0, 2.6, 1.7, 1.2, 1.7, 0xb59664), box(-17.4, 0, 0.6, 1, 1.25, 3.4, 0xe0a52e), box(-21.5, 0, 15.4, 3.6, 1.2, 1, 0xe0a52e), box(-26.5, 0, 6.5, 1.8, 1.8, 1.8, 0xb59664), box(-26.7, 0, 8.4, 1.6, 1.2, 1.6, 0xa88a5a),
      box(-9, 0, 15, 1.8, 1.8, 1.8, 0xb59664), box(-8, 0, 19.8, 1, 1.3, 3.6, 0x9aa2a6), box(-5, 0, -19.4, 1.7, 1.7, 1.7, 0xc0a06c), box(-13.5, 0, -18, 3.6, 1.2, 1, 0xe0a52e)
    ])
  ],
  watch: watchSpots(24.5, 4.4),
  spawns: mirrorSpawns([[-31, 0, -17, -Math.PI / 2], [-31, 0, -8, -Math.PI / 2], [-31, 0, 1, -Math.PI / 2], [-31, 0, 11, -Math.PI / 2], [-25, 0, -20.5, -Math.PI / 2], [-25, 0, 19.5, -Math.PI / 2]]),
  zone: { x: 0, y: 0, z: 0, r: 5 }
};

// Snow: spruces, cabins, two hangars and a radio mast
const spruce = (x, z, k = 1) => [box(x, 0, z, 0.5 * k, 1.1 * k, 0.5 * k, 0x6a4a34), ...[[2.6, 1.1, 0.8], [2, 1.9, 0.8], [1.4, 2.7, 0.8], [0.7, 3.5, 0.7]].flatMap(([w, y, h], i) => [box(x, y * k, z, w * k, h * k * 0.7, w * k, i % 2 ? 0x3d6a58 : 0x34604f), box(x, (y + h * 0.7) * k, z, w * k * 0.96, h * k * 0.3, w * k * 0.96, 0xeaf1f6)])];
const station = {
  id: 'station', name: 'Snow Station', desc: 'A station in the snow: cabins, spruces, two hangars and a hill to look down from.', modes: PVP, sky: 0xc9d9e6,
  boxes: [
    ...room(64, 48, 8, 0xdfe7ee, 0x9db0c0, 4.4),
    box(0, 0, 0, 6, 0.4, 6, 0xb9c6d1), box(0, 0.4, 0, 3.4, 1.2, 3.4, 0x7f93a5), box(0, 1.6, 0, 0.8, 7.4, 0.8, 0xc65a42), box(0, 6.2, 0, 3.4, 0.25, 0.3, 0xe9eef2), box(0, 7.6, 0, 0.3, 0.25, 2.6, 0xe9eef2), // mast
    ...mirror([
      box(-13, 0, -8.5, 9, 4.9, 6.4, 0xb5543f), box(-13, 4.9, -8.5, 9.6, 0.4, 7, 0xeef4f8), // cabin with snow on the roof
      box(6.8, 0, -9.4, 6.4, 4.6, 5.4, 0x54788f), box(6.8, 4.6, -9.4, 7, 0.4, 6, 0xeef4f8),
      ...hall(-22.5, 9, 0x7f93a5, 0xe4ecf2, 0x8fc3dc),
      // the hill: steps of snow
      box(15.5, 0, -19.6, 15, 0.45, 7.6, 0xe9f0f5), box(15.5, 0.45, -20, 12.6, 0.45, 6.6, 0xe3ebf2), box(15.5, 0.9, -20.4, 10.2, 0.45, 5.6, 0xe9f0f5), box(15.5, 1.35, -20.8, 7.8, 0.45, 4.6, 0xe3ebf2), box(15.5, 1.8, -19.2, 4, 0.9, 0.7, 0x9fd0e8),
      ...spruce(-3.4, -17.5, 1.25), ...spruce(-9.5, -20, 1), ...spruce(-20.5, -17.5, 1.3), ...spruce(-27.5, -4.5, 1.1), ...spruce(-7.6, 14.6, 1.15), ...spruce(9.8, -2.6, 0.95),
      box(-6.6, 0, -1.8, 1, 1.25, 3.4, 0x9fd0e8), box(-12.4, 0, 1.6, 3.4, 1.2, 1, 0x9fd0e8), box(-20.5, 0, -3.6, 1.8, 1.8, 1.8, 0xb59664), box(-22.4, 0, -3.4, 1.6, 1.2, 1.6, 0xa88a5a), box(-2.4, 0, -7.4, 1.7, 1.7, 1.7, 0xb59664),
      box(-27.4, 0, -12, 1, 1.3, 4, 0x7f93a5), box(1.6, 0, -14.4, 3.6, 1.2, 1, 0x7f93a5), box(-12.4, 0, 19.5, 1, 1.3, 4, 0x9fd0e8)
    ])
  ],
  watch: watchSpots(24.5, 4.4),
  spawns: mirrorSpawns([[-30, 0, -19, -Math.PI / 2], [-30, 0, -9, -Math.PI / 2], [-30, 0, 0, -Math.PI / 2], [-30, 0, 16, -Math.PI / 2], [-25, 0, -20.5, -Math.PI / 2], [-25, 0, 18.5, -Math.PI / 2]]),
  zone: { x: 0, y: 0, z: 0, r: 5.2 }
};

// A palace: a raised square with water, colonnades, gardens with palms and two balconies
const palm = (x, z, h = 4.4) => [box(x, 0, z, 0.45, h, 0.45, 0x8a6a48), box(x, h, z, 3.4, 0.16, 0.7, 0x4f8a4a), box(x, h + 0.16, z, 0.7, 0.16, 3.4, 0x5b9a54), box(x, h + 0.32, z, 1.5, 0.2, 1.5, 0x4f8a4a)];
const palace = {
  id: 'palace', name: 'Sun Palace', desc: 'A raised square with a fountain, colonnades, gardens and two balconies.', modes: PVP, sky: 0x93c4e4,
  boxes: [
    ...room(66, 50, 8, 0xd3c09a, 0xcfae7e, 4.4),
    box(0, 0, 0, 12, 0.8, 12, 0xe2d3b2), box(0, 0.8, 0, 4.2, 0.55, 4.2, 0xb99a6a), box(0, 1.35, 0, 3.6, 0.03, 3.6, 0x4fb3cf), box(0, 1.35, 0, 0.9, 2.3, 0.9, 0xe9dcc0), box(0, 3.65, 0, 1.9, 0.25, 1.9, 0xb99a6a),
    ...mirror([
      ...stairs(-6.9, 0, 1, 0, 2, 5, 0xefe2c6), ...stairs(0, -6.9, 0, 1, 2, 5, 0xefe2c6),
      box(-5.2, 0.8, -5.2, 1, 3.8, 1, 0xefe2c6), box(-5.2, 0.8, 5.2, 1, 3.8, 1, 0xefe2c6),
      // colonnade: a roof on pillars
      ...[-20, -16, -12, -8].flatMap(x => [box(x, 0, -10.6, 0.9, 4.2, 0.9, 0xefe2c6), box(x, 0, -15.4, 0.9, 4.2, 0.9, 0xefe2c6)]), box(-14, 4.2, -13, 14.4, 0.45, 6.6, 0xb8653f), box(-14, 0, -13, 3.4, 1.2, 1, 0xc0905a),
      // balcony with stairs at both ends
      box(10.5, 0, -20.8, 15, 2.4, 6.4, 0xc79a68), ...stairs(-0.6, -21, 1, 0, 6, 4, 0xe2d3b2), ...stairs(21.6, -21, -1, 0, 6, 4, 0xe2d3b2),
      box(6.6, 2.4, -17.9, 4.4, 1, 0.45, 0xefe2c6), box(14.4, 2.4, -17.9, 4.4, 1, 0.45, 0xefe2c6), box(10.5, 2.4, -22, 1.7, 1.2, 1.7, 0xb59664),
      // garden house and hedges
      box(9.8, 0, -10.6, 7.4, 4.8, 5.4, 0xd89a62), box(-22.5, 0, 3, 1, 1.3, 6, 0x5b8a4c), box(-17.5, 0, 8.4, 6, 1.3, 1, 0x5b8a4c), box(-11.4, 0, 3.4, 1, 1.3, 4.4, 0x5b8a4c),
      ...palm(-18.6, 4.4), ...palm(-14.6, 5.4, 5), ...palm(-26.4, -8.4, 4.8), ...palm(-2.6, -12.8, 5.2), ...palm(-23, 14.5, 4.6),
      box(-27, 0, 9, 3.6, 1.2, 1, 0xefe2c6), box(-13, 0, -3.6, 3.4, 1.2, 1, 0xefe2c6), box(-19.6, 0, -4.4, 1.8, 1.8, 1.8, 0xb59664), box(-24.5, 0, -17, 1, 1.3, 4, 0xefe2c6), box(-6.6, 0, -19.6, 1.8, 1.8, 1.8, 0xb59664), box(3.2, 0, -14.2, 1, 1.25, 3, 0x5b8a4c)
    ])
  ],
  watch: watchSpots(25.5, 4.4),
  spawns: mirrorSpawns([[-31, 0, -18, -Math.PI / 2], [-31, 0, -9, -Math.PI / 2], [-31, 0, 0, -Math.PI / 2], [-31, 0, 15, -Math.PI / 2], [-26, 0, -21.5, -Math.PI / 2], [-25, 0, 19, -Math.PI / 2]]),
  zone: { x: 0, y: 0.8, z: 0, r: 5.6 }
};

// ---------- 1v1 ----------
const crates = {
  id: 'crates', name: 'Crate Yard', desc: 'Small and fast. Cover everywhere.', modes: SMALL, sky: 0xb9c4bd,
  boxes: [
    ...room(26, 18, 5, 0x767d74, 0x98a095, 2.4),
    box(0, 0, 0, 1.2, 2.6, 6, 0x8a6a45),
    ...mirror([box(-5, 0, -5, 1.8, 1.8, 1.8, 0xb59664), box(-5, 0, 2.5, 4, 1.1, 1, 0xa88a5a), box(-1.5, 0, -7, 2, 1.2, 1.4, 0xb59664), box(-8.5, 0, 5.5, 1.6, 1.6, 1.6, 0xc0a06c)])
  ],
  watch: watchSpots(9.5, 2.4),
  spawns: mirrorSpawns([[-12, 0, 0, -Math.PI / 2], [-12, 0, -7, -Math.PI / 2], [-12, 0, 7.5, -Math.PI / 2], [-12, 0, -3.5, -Math.PI / 2]])
};
const skybridge = {
  id: 'skybridge', name: 'Skybridge', desc: 'Two islands, one bridge, a long fall.', modes: SMALL, sky: 0x8fb4d6, killY: -8,
  boxes: [
    ...viewing(24, 10, 1.5, 3.6),
    box(0, -0.6, 0, 14, 0.6, 2.6, 0xc9ced4), box(0, 0, 0, 1, 1.4, 1.2, 0x8d97a1),
    ...mirror([
      box(-11.5, -2, 0, 9, 2, 13, 0x7b8f6e), box(-9, 0, -3.5, 1, 1.3, 3, 0x8d97a1), box(-12.5, 0, 3.5, 2, 2.2, 1.2, 0x8d97a1),
      box(-4.6, -0.6, -5, 2, 0.6, 2, 0xb8a35f), box(0, -0.6, -5.6, 2.4, 0.6, 2, 0xb8a35f), box(4.6, -0.6, -5, 2, 0.6, 2, 0xb8a35f)
    ])
  ],
  watch: watchSpots(10, 1.5),
  spawns: mirrorSpawns([[-14.5, 0, 0, -Math.PI / 2], [-14, 0, -5, -Math.PI / 2], [-14.5, 0, 5.5, -Math.PI / 2], [-14.5, 0, -2.5, -Math.PI / 2]])
};
const columns = {
  id: 'columns', name: 'Columns', desc: 'A grid of pillars. Peek carefully.', modes: SMALL, sky: 0xc4b8cf,
  boxes: [
    ...room(24, 24, 6, 0x80798c, 0xa29bb0, 2.6),
    ...[-6, 0, 6].flatMap(x => [-6, 0, 6].map(z => box(x, 0, z, 1.4, 6, 1.4, 0xc9c1d6))),
    ...mirror([box(-3, 0, -9, 3, 1.1, 0.8, 0x6b6478), box(-9, 0, 3, 0.8, 1.1, 3, 0x6b6478)])
  ],
  watch: watchSpots(12.5, 2.6),
  spawns: mirrorSpawns([[-11, 0, -11, -Math.PI * 0.75], [0, 0, -11, Math.PI], [11, 0, -11, Math.PI * 0.75], [-4, 0, -11, Math.PI]])
};

const pit = {
  id: 'pit', name: 'The Pit', desc: 'A sunken ring with ramps on both sides.', modes: PVP, sky: 0x8a9aa8,
  boxes: [
    ...room(34, 26, 7, 0x565c63, 0x7b838b, 4),
    box(0, 0, 0, 2, 2.4, 5, 0xc26a3f),
    ...mirror([
      box(-13.5, 0, 0, 7, 1.6, 10, 0x87909a), ...stairs(-7.9, 0, -1, 0, 4, 4, 0x9da6af), box(-10.4, 1.6, -3.4, 0.6, 1.1, 3, 0x5f6770), box(-10.4, 1.6, 3.4, 0.6, 1.1, 3, 0x5f6770),
      box(-4, 0, -7.5, 5, 1.3, 1, 0xc26a3f), box(-9, 0, -9.5, 2, 2, 2, 0x9c5636), box(4, 0, -5, 1.6, 2.6, 1.6, 0x9c5636)
    ])
  ],
  watch: watchSpots(13.5, 4),
  spawns: mirrorSpawns([[-15.5, 0, -10.5, -Math.PI / 2], [-15.5, 1.6, 0, -Math.PI / 2], [-15.5, 0, 9, -Math.PI / 2], [-12, 0, 11, -Math.PI / 2], [-13, 0, -7.5, -Math.PI / 2]]),
  zone: { x: 0, y: 0, z: 0, r: 4.5 }
};
const lanes = {
  id: 'lanes', name: 'Three Lanes', desc: 'Long lanes with doors between them. Made for teams.', modes: PVP, sky: 0xb4c2a8,
  boxes: [
    ...room(48, 24, 6, 0x7d8574, 0xa4ad98, 3.2),
    box(0, 0, 0, 3, 1.3, 1.6, 0xb59664),
    ...mirror([
      // wall between two lanes, with three doors
      box(-14, 0, -4, 6, 4, 0.8, 0x8d9782), box(-4.5, 0, -4, 7, 4, 0.8, 0x8d9782), box(5.5, 0, -4, 7, 4, 0.8, 0x8d9782), box(14.5, 0, -4, 5, 4, 0.8, 0x8d9782),
      box(-9, 0, -8.5, 1.8, 1.8, 1.8, 0xb59664), box(2, 0, -7, 1, 1.3, 3, 0xa88a5a), box(8, 0, -9.6, 1.8, 1.8, 1.8, 0xb59664), box(-10, 0, 1.6, 1, 1.3, 2.6, 0xa88a5a),
      box(-18.5, 0, 0, 1, 2.4, 3.4, 0x8d9782)
    ])
  ],
  watch: watchSpots(12.5, 3.2),
  spawns: mirrorSpawns([[-22, 0, -8, -Math.PI / 2], [-22, 0, 0, -Math.PI / 2], [-22, 0, 8, -Math.PI / 2], [-20.5, 0, 4, -Math.PI / 2], [-20.5, 0, -4, -Math.PI / 2]]),
  zone: { x: 0, y: 0, z: 0, r: 3.6 }
};
const temple = {
  id: 'temple', name: 'Sunken Temple', desc: 'A stepped altar in the middle and halls around it.', modes: PVP, sky: 0xd9c7a0,
  boxes: [
    ...room(32, 32, 7, 0x9c8f74, 0xbcae90, 3.6),
    box(0, 0, 0, 9, 0.4, 9, 0xb5a582), box(0, 0.4, 0, 7, 0.4, 7, 0xc2b28e), box(0, 0.8, 0, 5, 0.4, 5, 0xcfc09b), box(0, 1.2, 0, 1.4, 2.2, 1.4, 0x5f8f86),
    ...mirror([
      box(-9, 0, -9, 1.6, 5, 1.6, 0xd6c8a4), box(9, 0, -9, 1.6, 5, 1.6, 0xd6c8a4), box(0, 0, -10, 8, 1.3, 0.9, 0xa8987a),
      box(-11, 0, 0, 0.9, 3, 6, 0xa8987a), box(-6.5, 0, -12.5, 0.9, 2.6, 4, 0xa8987a), box(-13, 0, 6.5, 2, 1.2, 0.9, 0x8d7f64)
    ])
  ],
  watch: watchSpots(16.5, 3.6),
  spawns: mirrorSpawns([[-14, 0, -14, -Math.PI * 0.75], [0, 0, -14, Math.PI], [14, 0, -13, Math.PI * 0.75], [-3.5, 0, -14, Math.PI], [4, 0, -14, Math.PI]]),
  zone: { x: 0, y: 0.8, z: 0, r: 4.6 }
};
const gallery = {
  id: 'gallery', name: 'Glass Gallery', desc: 'One straight hall under the spectators. Pure aim.', modes: SMALL, sky: 0xaab6c4,
  boxes: [
    ...room(32, 12, 6, 0x5d6672, 0x8894a2, 2.4),
    ...mirror([box(-9, 0, -2.5, 1, 2.6, 3, 0x3f7f94), box(-4.5, 0, 2.6, 1, 1.3, 3, 0x4d93a9), box(-1.2, 0, -4.2, 1, 2.6, 2.4, 0x3f7f94)])
  ],
  watch: watchSpots(6.5, 2.4),
  spawns: mirrorSpawns([[-14.5, 0, 0, -Math.PI / 2], [-14.5, 0, -4, -Math.PI / 2], [-14.5, 0, 4, -Math.PI / 2], [-12.5, 0, 2, -Math.PI / 2]])
};

// ---------- aim race ----------
const rangeSpawns = [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].flatMap(x => [[x, 0, 9, 0], [x, 0, 11.5, 0]]);
const range = {
  id: 'range', name: 'Shooting Range', desc: 'Flat wall of targets.', modes: ['aimrace'], sky: 0x2a2d33,
  boxes: [...room(22, 28, 9, 0x4a4e55, 0x5a5f67), box(0, 0, 6, 22, 1, 0.5, 0x8d97a1)],
  spawns: rangeSpawns, targets: { x: [-8, 8], y: [1.6, 6.5], z: [-11, -9], r: 0.45 }
};
const deeprange = {
  id: 'deeprange', name: 'Deep Range', desc: 'Small targets at mixed distances.', modes: ['aimrace'], sky: 0x20262b,
  boxes: [...room(26, 48, 10, 0x465049, 0x56625a), box(0, 0, 6, 26, 1, 0.5, 0x97a18d)],
  spawns: rangeSpawns, targets: { x: [-10, 10], y: [1.4, 7.5], z: [-22, -4], r: 0.4 }
};

// ---------- training together ----------
// `dummies`: where practice bots stroll, [x, y, z, how far they go to each side]
const grounds = {
  id: 'grounds', name: 'Training Hall', desc: 'Target wall, bot pit and a jump corner in one hall.', modes: ['training'], sky: 0x23272e,
  boxes: [
    ...room(48, 44, 11, 0x474d56, 0x5c6470),
    box(-12, 0, -9, 22, 1, 0.5, 0x8d97a1), box(0, 0, -15.5, 0.8, 7, 13, 0x5c6470),                       // range on the left, bots on the right
    box(12, 0, -9, 22, 1, 0.5, 0xb0563f), box(7, 0, -15, 2, 1.2, 1, 0xb59664), box(16, 0, -17, 2, 1.2, 1, 0xb59664),
    // jump corner: a climb and a line of beams
    box(-20, 0, 12, 4, 0.9, 4, 0x7487b0), box(-14.6, 0, 12, 2.4, 1.8, 2.4, 0x5f7199), box(-10, 0, 12, 2, 2.7, 2, 0x7487b0), box(-5.6, 0, 12, 1.6, 3.4, 1.6, 0x5f7199),
    box(0, 3, 12, 5, 0.4, 0.8, 0x8d9dc2), box(5.6, 0, 12, 2, 3.8, 2, 0x7487b0), box(10.4, 0, 12, 1.6, 4.4, 1.6, 0x5f7199), box(15.4, 0, 12, 3, 5, 3, 0xff6a3d),
    box(20, 0, 17, 2.4, 0.3, 2.4, 0xe8b04a, { pad: 15 }), box(14, 0, 18, 4, 5, 3, 0xff6a3d), box(-20, 0, 18, 3, 1, 3, 0x7487b0), box(-15.4, 0.8, 18, 3, 0.5, 0.7, 0x8d9dc2), box(-10.4, 0.8, 18, 3, 0.5, 0.7, 0x8d9dc2), box(-5.2, 0, 18, 3, 2, 3, 0x7487b0)
  ],
  spawns: [2, -1.5].flatMap(z => [-2.5, 2.5, -7.5, 7.5, -12.5, 12.5].map(x => [x, 0, z, 0])),
  targets: { x: [-21, -3], y: [1.6, 7.5], z: [-20.5, -17], r: 0.45 },
  dummies: [[7, 0, -18, 4], [16, 0, -13, 4], [12, 0, -20, 6], [18, 0, -19, 3], [6, 0, -12, 3], [19, 0, -11, 2.5], [12, 0, -16, 5], [10, 0, -12.5, 4]]
};
const longfield = {
  id: 'longfield', name: 'Long Field', desc: 'Far targets and bots from 10 to 45 metres.', modes: ['training'], sky: 0x9db7c4,
  boxes: [
    ...room(44, 70, 12, 0x66735f, 0x84917c),
    box(0, 0, 21, 44, 1, 0.5, 0x9aa58f), box(-14, 0, 8, 3, 1.4, 1.2, 0xb59664), box(12, 0, 2, 3, 1.4, 1.2, 0xb59664), box(0, 0, -6, 6, 1.4, 1.2, 0xb59664),
    box(-15, 0, -18, 8, 2, 5, 0x9a8f6c), box(14, 0, -22, 9, 3, 5, 0x9a8f6c)
  ],
  spawns: [24, 28].flatMap(z => [-2.5, 2.5, -7.5, 7.5, -12.5, 12.5].map(x => [x, 0, z, 0])),
  targets: { x: [-19, 19], y: [3.5, 9], z: [-32, 4], r: 0.5 },
  dummies: [[-8, 0, 10, 4], [8, 0, 7, 5], [0, 0, -1, 8], [-15, 2, -18, 3], [14, 3, -22, 3.5], [0, 0, -14, 7], [-6, 0, -28, 8], [8, 0, 13, 6]]
};

for (const m of [depot, courtyard, oldtown, port, station, palace, rooftops, crates, skybridge, columns, pit, lanes, temple, gallery, range, deeprange, grounds, longfield]) m.arena = true; // drawn with details and shadows
export const MAPS = Object.fromEntries(
  [crates, skybridge, columns, gallery, pit, temple, lanes, depot, courtyard, rooftops, oldtown, port, station, palace,
    wave, canyonsurf, hops, rookie, harbor, frost, hurdles, slalom, stones, downhill, helix, skyline, canyon, launch, express, cliffs, tightrope, tower, gauntlet, marathon, ultra, range, deeprange, grounds, longfield].map(m => [m.id, m]));

// The same course, easier or harder. Built once, then always the same object
const built = {};
export const courseMap = (id, level = 'normal') => level === 'normal' || !MAPS[id].src ? MAPS[id] : built[id + level] ??= build(MAPS[id].src, level);

// What a finished run is worth, in jumps; a ramp takes as long as eight of them
export const jumpsOf = (map) => map.path.reduce((n, p, i) => n + (!i ? 0 : p.surf ? 8 : 1), 0);
export const mapsFor = (mode) => Object.values(MAPS).filter(m => m.modes.includes(mode));
