// The Free Room: one big hall where everybody does what they like, in sight of the others.
//   west and east   a whole parkour course behind a wall of glass
//   north           four aim ranges behind glass
//   south           the stage where the host starts matches; left and right of it the gates to the casino and the game room
// Box extras: deco = only drawn, glow = full brightness, barrier = stops players, not bullets or eyes.
import { box, courseMap, mapsFor } from './maps.mjs';
import { CASINO, CASINO_SPOTS, GATE } from './casino.mjs';
import { ARCADE, ARCADE_SPOT, inArcade } from './arcade.mjs';

export const HALL = { x: 22, z: 24, h: 11 };
export const DOOR_Z = 9;        // both course doors
const WALL = HALL.x + 0.5, RANGE_Z = -50, COUNTER_Z = -31.5;
export const ACCENT = { west: 0x35d0ba, east: 0xa586ff, north: 0xff6a3d, south: 0xf0c24a };
export const SIDES = ['west', 'east'];

// ---------- aim ranges ----------
export const BOOTHS = [-16.5, -5.5, 5.5, 16.5];
export const AIM_TIME = 45;     // seconds
// n: targets at once, r: radius, span: part of the wall that is used, move: metres left and right, life: ms, hp: hits needed
export const DRILLS = {
  grid:    { name: 'Three Targets', desc: 'Three at a time. Speed counts.', n: 3, r: 0.42, span: 0.8 },
  flick:   { name: 'Flick', desc: 'One target, anywhere.', n: 1, r: 0.38, span: 1 },
  tiny:    { name: 'Tiny Dots', desc: 'Small and close together.', n: 1, r: 0.17, span: 0.4 },
  strafe:  { name: 'Side to Side', desc: 'Targets that never stand still.', n: 2, r: 0.42, span: 0.8, move: 2 },
  reflex:  { name: 'Quick Look', desc: 'Gone again after a second.', n: 1, r: 0.4, span: 0.9, life: 1000 },
  track:   { name: 'Follow It', desc: 'Stay on it with a rapid-fire gun.', n: 1, r: 0.55, span: 0.4, move: 3, hp: 12 }
};
const AIM = { easy: { r: 1.35, speed: 0.65, life: 1.5 }, normal: { r: 1, speed: 1, life: 1 }, hard: { r: 0.72, speed: 1.5, life: 0.75 } };
const r2 = (v) => Math.round(v * 100) / 100;

export function newTarget(booth, drill, level, others, random = Math.random) {
  const d = DRILLS[drill], k = AIM[level], x = BOOTHS[booth], move = d.move || 0;
  const wide = Math.max(0.3, 4.6 * d.span - move * 0.5), high = 1.65 * d.span;
  let t, tries = 0;
  do {
    t = { b: booth, x: r2(x + (random() * 2 - 1) * Math.min(wide, 4.6 - move)), y: r2(3.2 + (random() * 2 - 1) * high), z: r2(-41 - random() * 4), r: r2(d.r * k.r) };
  } while (++tries < 20 && others.some(o => Math.hypot(o.x - t.x, o.y - t.y) < t.r * 2.6));
  if (move) Object.assign(t, { move, speed: r2((1.1 + random() * 0.5) * k.speed), turn: r2(random() * 6.28) });
  if (d.life) t.life = Math.round(d.life * k.life);
  if (d.hp) t.hp = d.hp;
  return t;
}
export const targetX = (t, seconds) => t.x + (t.move ? Math.sin(t.turn + seconds * t.speed) * t.move : 0);

// ---------- where is somebody? ----------
export const zoneOf = (x, z) => inArcade(x, z) ? 'arcade' : x < -WALL - 0.1 ? 'west' : x > WALL + 0.1 ? 'east'
  : z > HALL.z + 0.6 ? 'casino' : z < -HALL.z - 0.6 ? 'aim' + Math.max(0, Math.min(3, Math.floor((x + 22) / 11))) : 'hall';
export const boothOf = (zone) => zone.startsWith('aim') ? +zone[3] : -1;
export const inStart = (lane, x, y, z) => Math.abs(x) < lane.edge && z > lane.z0 && z < lane.z1 && y > -1 && y < 2;
export const spotIn = (zone, lanes) => SIDES.includes(zone) ? lanes[zone].start : zone === 'hall' ? [0, 0, 6, 0] : zone === 'casino' ? CASINO_SPOTS[0] : zone === 'arcade' ? ARCADE_SPOT : [BOOTHS[boothOf(zone)], 0, -28, 0];

// ---------- a course next to the hall ----------
// Turned so that it runs along the window first and never through the building
const lanes = {};
export function laneMap(side, id, level) {
  return lanes[side + id + level] ??= (() => {
    const map = courseMap(id, level), dir = side === 'west' ? -1 : 1;
    const low = (k) => Math.min(...map.boxes.map(b => b[k])), high = (k) => Math.max(...map.boxes.map(b => b[k]));
    const back = { x: -low('x0'), '-x': high('x1'), z: high('z1') }; // how far it reaches back over its own start
    const way = Math.min(back.x, back['-x']) <= back.z + 12 ? (back.x <= back['-x'] ? 'x' : '-x') : 'z';
    const near = WALL + 1.4 + back[way];
    const put = (x, z) => way === 'z' ? [dir * (near - z), DOOR_Z + x] : [dir * (near + (way === 'x' ? x : -x)), DOOR_Z + z];
    const turn = (yaw) => { // same turn for a direction
      const [ox, oz] = put(0, 0), [px, pz] = put(-Math.sin(yaw), -Math.cos(yaw));
      return Math.atan2(-(px - ox), -(pz - oz));
    };
    const move = (b) => {
      const [ax, az] = put(b.x0, b.z0), [bx, bz] = put(b.x1, b.z1);
      return { ...b, x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
    };
    const first = move(map.boxes[0]), edge = dir < 0 ? -first.x1 : first.x0, mid = dir * (WALL + edge) / 2, long = edge - WALL;
    const [sx, sz] = put(0, 1.5), c = ACCENT[side];
    return {
      side, id, level, name: map.name, start: [sx, 0, sz, turn(0)],
      edge: dir < 0 ? -first.x0 : first.x1, z0: first.z0, z1: first.z1,
      floors: map.floors, path: map.path.map(p => ({ ...p, box: move(p.box) })),
      checkpoints: map.checkpoints.map(q => { const [x, z] = put(q.x, q.z); return { x, y: q.y, z, yaw: turn(q.yaw) }; }),
      boxes: [
        ...map.boxes.map(move),
        box(mid, -0.5, DOOR_Z, long, 0.5, 3, 0x343a46), // bridge from the door to the start
        ...[-1.4, 1.4].map(k => box(mid, 0, DOOR_Z + k, long, 0.06, 0.1, c, { deco: true, glow: true }))
      ]
    };
  })();
}

// ---------- the building ----------
const FLOOR = 0x5b6270, WOOD = 0xa08468, SLATE = 0x3d4553, DARK = 0x1c2027, STEEL = 0x6a7383, CEIL = 0xc79a6b, LAMP = 0xfff1dc, PANE = 0xbfe6f2, SOFA = 0x56657d;
const { x: X, z: Z, h: H } = HALL;
const TOP = 5.6; // upper edge of all windows; the boards hang above
const pane = (x, y, z, w, h, d) => box(x, y, z, w, h, d, PANE, { glass: true });
const deco = (x, y, z, w, h, d, c, glow = true) => box(x, y, z, w, h, d, c, { deco: true, glow });

const sideWall = (s) => {
  const x = s * (X + 0.25), c = s < 0 ? ACCENT.west : ACCENT.east;
  return [
    box(x, 0, -8.5, 0.5, 0.45, 31, SLATE), pane(x, 0.45, -8.65, 0.16, TOP - 0.45, 30.7),             // window
    ...[0, 1, 2, 3, 4, 5].map(i => box(x, 0.45, -23.9 + i * 6.1, 0.4, TOP - 0.45, 0.22, STEEL)),
    box(x, 0, 6.95, 0.5, TOP, 0.5, SLATE), pane(x, 3.6, DOOR_Z, 0.16, TOP - 3.6, 3.6), box(x, 3.5, DOOR_Z, 0.5, 0.14, 3.6, STEEL), // door
    box(x, 0, 17.4, 0.5, TOP, 13.2, SLATE), box(x, TOP, 0, 0.5, H - TOP, 2 * Z + 1, SLATE),
    // lit door frame, lines along the window and under the boards
    ...[-1.75, 1.75].map(k => deco(x, 0, DOOR_Z + k, 0.62, 3.6, 0.1, c)), deco(x, 3.55, DOOR_Z, 0.62, 0.1, 3.6, c),
    deco(x, 0.42, -8.6, 0.56, 0.05, 30.6, c), deco(x, TOP + 0.02, 0, 0.6, 0.07, 2 * Z, c),
    deco(s * (X + 0.52), H - 0.4, 0, 0.1, 0.12, 2 * Z + 1, c), deco(s * (X + 0.52), -0.6, 0, 0.1, 0.12, 2 * Z + 1, c),
    // a wooden beam between the high boards and the ceiling
    deco(s * (X - 0.08), H - 0.6, 0, 0.16, 0.6, 2 * Z - 1, CEIL, false), deco(s * (X - 0.17), H - 0.6, 0, 0.03, 0.05, 2 * Z - 1, LAMP)
  ];
};

const ranges = [
  box(0, -1, -37.25, 2 * X + 1, 1, 25.5, 0x3a3f49), box(0, 7.4, -37.25, 2 * X + 1, 0.4, 25.5, 0x8a93a3),
  box(0, 0, RANGE_Z + 0.25, 2 * X + 1, 7.4, 0.5, 0x262b34),
  ...[-1, 1].flatMap(s => [ // glass ends: the runners outside see the shooters
    box(s * (X + 0.25), 0, -37, 0.5, 0.6, 25, SLATE), pane(s * (X + 0.25), 0.6, -37, 0.16, 5.4, 25), box(s * (X + 0.25), 6, -37, 0.5, 1.4, 25, SLATE),
    ...[-26, -32, -38, -44].map(z => box(s * (X + 0.25), 0.6, z, 0.4, 5.4, 0.2, STEEL))
  ]),
  ...[-11, 0, 11].flatMap(x => [box(x, 0, -37, 0.3, 1, 25, SLATE), pane(x, 1, -37, 0.12, 4.4, 25), deco(x, 1, -37, 0.34, 0.05, 25, ACCENT.north)]),
  ...BOOTHS.flatMap(x => [
    // front: sill, glass, door in the middle
    ...[-1, 1].flatMap(s => [
      box(x + s * 3.4, 0, -Z - 0.25, 4.2, 0.45, 0.5, SLATE), pane(x + s * 3.4, 0.45, -Z - 0.25, 4.2, TOP - 0.45, 0.16),
      deco(x + s * 1.3, 0, -Z - 0.25, 0.1, 3.4, 0.62, ACCENT.north), box(x + s * 5.5, 0.45, -Z - 0.25, 0.2, TOP - 0.45, 0.4, STEEL)
    ]),
    pane(x, 3.4, -Z - 0.25, 2.6, TOP - 3.4, 0.16), deco(x, 3.35, -Z - 0.25, 2.6, 0.1, 0.62, ACCENT.north),
    // counter; nobody climbs over it, bullets fly
    box(x, 0, COUNTER_Z, 10.7, 0.9, 0.6, SLATE), box(x, 0.9, COUNTER_Z, 10.7, 0.08, 0.8, WOOD), box(x, 0.98, COUNTER_Z, 10.7, 6.4, 0.2, 0, { barrier: true }),
    deco(x, 0.55, COUNTER_Z + 0.31, 10.2, 0.05, 0.04, ACCENT.north),
    // depth: lines on the floor and the frame of the target wall, lamps
    ...[-35, -38.5, -42].map(z => deco(x, 0.005, z, 10.4, 0.01, 0.05, 0x59616f)),
    deco(x, 0.5, RANGE_Z + 0.53, 9.8, 0.06, 0.04, ACCENT.north), deco(x, 5.55, RANGE_Z + 0.53, 9.8, 0.06, 0.04, ACCENT.north),
    ...[-4.9, 4.9].map(k => deco(x + k, 0.5, RANGE_Z + 0.53, 0.06, 5.1, 0.04, ACCENT.north)),
    ...[-3, 3].map(k => deco(x + k, 7.34, -36, 0.25, 0.07, 20, LAMP))
  ])
];

// The leaves are drawn by world.js
export const PLANTS = [-1, 1].flatMap(s => [[s * 18.6, -10.5], [s * 18.6, -3.5], [s * 18.6, 4.2], [s * 11, -22.8], [s * 9.3, 11.4], [s * 9.3, -11.4]]);
const pot = ([x, z]) => [box(x, 0, z, 1.1, 0.62, 1.1, 0xe2dbcf), deco(x, 0.62, z, 0.94, 0.03, 0.94, 0x3b2f27, false)];
// A sofa along z, open towards `way`, with a low table in front of it
const sofa = (x, z, way) => [
  box(x, 0.12, z, 1.1, 0.34, 4.6, SOFA), box(x - way * 0.42, 0.46, z, 0.28, 0.5, 4.6, 0x4a586f), ...[-2.15, 2.15].map(k => box(x, 0.46, z + k, 1.1, 0.24, 0.3, 0x4a586f)),
  deco(x, 0, z, 0.9, 0.12, 4.3, DARK, false), ...[-0.68, 0.68].map(k => deco(x + way * 0.14, 0.46, z + k * 1.47, 0.78, 0.1, 1.9, 0x6b7c97, false)),
  deco(x - way * 0.2, 0.56, z - 1.5, 0.22, 0.42, 0.5, way < 0 ? ACCENT.east : ACCENT.west, false), deco(x - way * 0.2, 0.56, z + 1.45, 0.22, 0.42, 0.5, ACCENT.north, false),
  box(x + way * 1.8, 0.34, z, 0.9, 0.08, 2.2, CEIL), box(x + way * 1.8, 0, z, 0.5, 0.34, 1.5, DARK), deco(x + way * 1.8, 0.03, z, 0.54, 0.03, 1.54, LAMP)
];
const bench = (x, z) => [box(x, 0.36, z, 0.9, 0.14, 4.4, WOOD), box(x, 0, z - 1.7, 0.6, 0.36, 0.2, DARK), box(x, 0, z + 1.7, 0.6, 0.36, 0.2, DARK), deco(x, 0.3, z, 0.5, 0.04, 3.2, LAMP)];

const all = [
  // floor: wood in the middle, stone around it, an island of rock below
  box(0, -1, 0, 26, 1, 30, WOOD), box(0, -1, -19.75, 2 * X + 1, 1, 9.5, FLOOR), box(0, -1, 19.75, 2 * X + 1, 1, 9.5, FLOOR),
  ...[-1, 1].map(s => box(s * 17.75, -1, 0, 9.5, 1, 30, FLOOR)),
  box(0, -2.2, -12.5, 2 * X - 3, 1.2, 72, 0x333945), box(0, -4.6, -12.5, 34, 2.4, 58, 0x2a303b), box(0, -8.6, -12.5, 22, 4, 40, 0x222732), box(0, -14, -12.5, 10, 5.4, 20, 0x1b2029),
  ...sideWall(-1), ...sideWall(1), ...ranges,
  box(0, TOP, -Z - 0.25, 2 * X + 1, H - TOP, 0.5, SLATE), deco(0, TOP + 0.02, -Z - 0.25, 2 * X, 0.07, 0.6, ACCENT.north),
  // south wall with the two gates
  box(0, 0, Z + 0.25, 2 * GATE.x - GATE.w, H, 0.5, SLATE), box(0, GATE.h, Z + 0.25, 2 * X + 1, H - GATE.h, 0.5, SLATE),
  ...[-1, 1].map(s => box(s * 21.05, 0, Z + 0.25, 2.9, GATE.h, 0.5, SLATE)), // the gates themselves are in src/online/gates.js
  // roof with a large skylight
  ...[-1, 1].flatMap(s => [box(s * 16.5, H, 0, 12, 0.5, 2 * Z + 1, CEIL), box(0, H, s * 20.25, 21, 0.5, 8.5, CEIL)]),
  pane(0, H + 0.1, 0, 21, 0.12, 32), ...[-12, -6, 0, 6, 12].map(z => box(0, H - 0.25, z, 21, 0.4, 0.22, STEEL)), box(0, H - 0.25, 0, 0.22, 0.4, 32, STEEL),
  ...[-1, 1].flatMap(s => [deco(s * 10.6, H - 0.12, 0, 0.14, 0.1, 32, LAMP), deco(0, H - 0.12, s * 16.1, 21, 0.1, 0.14, LAMP), deco(s * 16.2, H - 0.06, 0, 0.35, 0.06, 40, LAMP)]),
  ...[-1, 1].flatMap(sx => [-1, 1].map(sz => box(sx * (X - 0.5), 0, sz * (Z - 0.5), 1, H, 1, 0x4a5361))),
  // stage
  box(0, 0, 21, 29, 0.4, 6, 0x343a46), box(0, 0, 17.7, 29, 0.2, 0.6, 0x3f4653), deco(0, 0.36, 17.97, 29, 0.05, 0.05, ACCENT.south), deco(0, 0.16, 17.37, 29, 0.05, 0.05, ACCENT.south),
  deco(0, 0.7, Z - 0.03, 29, 7.9, 0.08, DARK, false), ...[-1, 1].map(s => deco(s * 14.48, 0.02, 20.9, 0.05, 0.05, 6.1, ACCENT.south)),
  // coloured paths from the middle to everything
  ...[-1, 1].flatMap(s => [-1, 1].map(k => deco(s * 13.6, 0.004, DOOR_Z + k * 1.5, 16.8, 0.008, 0.07, s < 0 ? ACCENT.west : ACCENT.east))),
  ...BOOTHS.flatMap(x => [-1, 1].map(k => deco(x + k * 1.2, 0.004, -20.5, 0.07, 0.008, 7, ACCENT.north))),
  deco(0, 0.004, -15.05, 26.1, 0.008, 0.1, STEEL), deco(0, 0.004, 15.05, 26.1, 0.008, 0.1, STEEL), ...[-1, 1].map(s => deco(s * 13.05, 0.004, 0, 0.1, 0.008, 30, STEEL)),
  ...[-1, 1].flatMap(s => [...bench(s * 18.6, -14), ...bench(s * 18.6, -7), ...bench(s * 18.6, 0), ...sofa(s * 11.2, -6.5, -s), ...sofa(s * 11.2, 3.2, -s)]), ...PLANTS.flatMap(pot)
];

export const LOBBY = {
  id: 'lobby', name: 'Free Room', modes: [], sky: 0x1b1f33, killY: -30,
  draw: all.filter(b => !b.barrier),
  casino: CASINO.filter(b => !b.hidden),
  arcade: ARCADE.filter(b => !b.barrier),
  boxes: [...all, ...CASINO, ...ARCADE].filter(b => !b.deco),
  spawns: [3, 6].flatMap(z => [0, -2.2, 2.2, -4.4, 4.4, -6.6].map(x => [x, 0, z, 0]))
};
export const COURSES = mapsFor('parkour').map(m => m.id);
