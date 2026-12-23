// Every spawn must be free and supported, every parkour jump must be makeable.
import assert from 'node:assert';
import { existsSync } from 'node:fs';
import { MAPS, MODES, LEVELS, mapsFor, courseMap, damageOf } from '../shared/maps.mjs';
import { gridFor, spotAt, findPath } from '../server/bots.mjs';
import { LOBBY, COURSES, SIDES, DOOR_Z, HALL, laneMap, zoneOf, inStart, BOOTHS, DRILLS, newTarget } from '../shared/freeroom.mjs';
import { newBody, stepPlayer, blocked, rayWorld, rayBox, hitbox, rayBody, MOVE, TICK, PLAYER } from '../shared/physics.mjs';

const idle = { x: 0, z: 0 };
for (const id in MAPS) assert(existsSync(new URL(`../src/assets/maps/${id}.webp`, import.meta.url)), `${id} has no picture for the map choice`);
for (const m of [...Object.values(MAPS), LOBBY]) {
  m.spawns.forEach(([x, y, z], i) => {
    assert(!blocked(m.boxes, x, y + 0.01, z), `${m.id} spawn ${i} is inside a box`);
    const p = newBody(x, y + 0.01, z);
    for (let t = 0; t < 128; t++) stepPlayer(p, idle, m.boxes);
    assert(Math.abs(p.y - y) < 0.05 && p.ground, `${m.id} spawn ${i} has no floor (y ${p.y})`);
  });
  // spectators stand behind the glass and cannot fall out
  (m.watch || []).forEach(([x, y, z], i) => {
    const p = newBody(x, y + 0.01, z);
    for (let t = 0; t < 256; t++) stepPlayer(p, { x: Math.sin(i), z: Math.cos(i), jump: true }, m.boxes);
    assert(p.y >= y - 0.05, `${m.id} viewing spot ${i} is not closed`);
    assert(rayWorld({ x, y: y + 1.6, z }, { x: 0, y: 0, z: -1 }, m.boxes).box.glass, `${m.id} viewing spot ${i} has no glass in front`);
  });
  if (m.modes.includes('duel')) assert(m.watch.length >= 12 && m.spawns.length >= 8, `${m.id} is too small for 4v4`);
  if (m.zone) assert(m.modes.includes('koth'));
}
for (const id of Object.keys(MODES)) assert(mapsFor(id).length >= 2 && mapsFor(id).length <= 24, `${id} needs 2 to 24 maps`);

// Bot: run every parkour course, jumping at the platform edge
const clampTo = (v, a, b) => Math.max(a, Math.min(b, v));
for (const id of COURSES.filter(c => !MAPS[c].surf)) for (const level in LEVELS) for (const bhop of [0, MOVE.bhopMax]) { // surf: tests/surf.test.mjs
  const m = courseMap(id, level);
  const p = newBody(...m.spawns[1].slice(0, 3));
  let time = 0;
  assert(m.path.length > 130, `${id} is too short`);
  for (let i = 1; i < m.path.length; i++) {
    const from = m.path[i - 1], to = m.path[i].box, a = from.box;
    const cx = (to.x0 + to.x1) / 2, cz = (to.z0 + to.z1) / 2;
    // take off from the point of the current platform closest to the next one, like a player lining up
    const sx = clampTo(cx, a.x0 + 0.17, a.x1 - 0.17), sz = clampTo(cz, a.z0 + 0.17, a.z1 - 0.17);
    const boxes = m.boxes.filter(b => b.x1 > Math.min(a.x0, to.x0) - 9 && b.x0 < Math.max(a.x1, to.x1) + 9 && b.z1 > Math.min(a.z0, to.z0) - 9 && b.z0 < Math.max(a.z1, to.z1) + 9);
    let ok = false, phase = from.pad ? 'jump' : 'line';
    for (let t = 0; t < 128 * 9 && !ok; t++) {
      if (phase === 'line' && Math.hypot(p.x - sx, p.z - sz) < 0.25) phase = 'jump';
      const tx = phase === 'line' ? sx : cx, tz = phase === 'line' ? sz : cz;
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      // hurdles are walls right ahead: jump when blocked
      const stuck = p.ground && blocked(boxes, p.x + dx / (d || 1) * 0.6, p.y + 0.55, p.z + dz / (d || 1) * 0.6);
      const go = phase === 'jump' && p.ground && !from.pad;
      // steer like a player: brake before overshooting
      const sp = Math.min(6.6, d * 5), ex = (d ? dx / d * sp : 0) - p.vx, ez = (d ? dz / d * sp : 0) - p.vz;
      const near = p.ground ? d < 1 : d < 2.5, e = Math.hypot(ex, ez);
      const wx = near ? ex : dx, wz = near ? ez : dz, wl = near ? Math.max(1, e) : d || 1;
      stepPlayer(p, { x: wx / wl, z: wz / wl, pressed: go || !!stuck, bhop }, boxes);
      time += TICK;
      if (p.touched === to || (m.path[i].pad && p.vy > 9 && Math.abs(p.x - cx) < 2 && Math.abs(p.z - cz) < 2)) ok = true;
      if (p.y < m.killY) break;
    }
    assert(ok, `${m.id}: jump ${i} (gap ${m.path[i].gap}, dy ${m.path[i].dy}) is not makeable, bot at ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`);
  }
  // no platform hangs over another one inside jumping height
  for (const [i, a] of m.path.entries()) for (const b of m.path.slice(i + 1)) {
    const A = a.box, B = b.box;
    const over = A.x0 < B.x1 && A.x1 > B.x0 && A.z0 < B.z1 && A.z1 > B.z0;
    assert(!over || Math.abs(A.y1 - B.y1) > PLAYER.height + 1.9, `${m.id}: platforms overlap at step ${i}`);
  }
  console.log(`${m.id} ${level}${bhop ? ' bhop' : ''}: ${m.path.length - 1} jumps, ${m.checkpoints.length} checkpoints, bot ${time.toFixed(1)} s`);
}

// Free Room: every course can be walked to from the hall and stays outside of it
for (const side of SIDES) for (const id of COURSES) for (const level in LEVELS) {
  const lane = laneMap(side, id, level), boxes = [...LOBBY.boxes, ...lane.boxes], dir = side === 'west' ? -1 : 1, what = `${side} ${id} ${level}`;
  assert(lane.boxes.every(b => Math.min(Math.abs(b.x0), Math.abs(b.x1)) >= HALL.x + 0.5 && b.x0 * b.x1 > 0), `${what} runs through the building`);
  const p = newBody(dir * 19, 0.01, DOOR_Z);
  for (let t = 0; t < 128 * 6 && Math.abs(p.x - lane.start[0]) > 0.3; t++) stepPlayer(p, { x: Math.sign(lane.start[0] - p.x), z: (DOOR_Z - p.z) }, boxes);
  assert(Math.abs(p.x - lane.start[0]) < 0.4 && p.y > -0.1, `${what}: no way from the door to the start (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`);
  assert(zoneOf(p.x, p.z) === side && inStart(lane, p.x, p.y, p.z) && inStart(lane, ...lane.start), `${what}: start is not recognised`);
  const c = lane.checkpoints[0], q = newBody(c.x, c.y + 0.01, c.z);
  for (let t = 0; t < 64; t++) stepPlayer(q, idle, boxes);
  assert(q.ground && Math.abs(q.y - c.y) < 0.01 && !inStart(lane, q.x, q.y, q.z), `${what}: checkpoint is not on its platform`);
}
// The pads throw you onto the glass ring above the middle, and its rail holds you there
for (const s of [-1, 1]) {
  for (const walk of [0, -s]) {
    const p = newBody(s * 11.9, 0.4, -1.65);
    for (let t = 0; t < 128 * 3; t++) stepPlayer(p, { x: walk, z: 0 }, LOBBY.boxes);
    assert(p.ground && Math.abs(p.y - 4.5) < 0.05 && Math.abs(p.x) > 4.7, `pad ${s}: landed at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}`);
  }
}
// the ranges: one can walk in, not over the counter, and see every target
BOOTHS.forEach((x, i) => {
  const p = newBody(x, 0.01, -20);
  for (let t = 0; t < 128 * 5; t++) stepPlayer(p, { x: 0, z: -1, jump: true }, LOBBY.boxes);
  assert(zoneOf(p.x, p.z) === 'aim' + i && p.z > -32 && p.z < -30, `range ${i}: stopped at ${p.z}`);
  for (const drill in DRILLS) for (const level in LEVELS) for (let k = 0; k < 20; k++) {
    const t = newTarget(i, drill, level, []), o = { x, y: 1.65, z: -30 }, l = Math.hypot(t.x - o.x, t.y - o.y, t.z - o.z);
    assert(Math.abs(t.x - x) + (t.move || 0) + t.r < 5.35 && t.y - t.r > 0.9 && t.y + t.r < 7, `${drill}: target outside the range`);
    assert(rayWorld(o, { x: (t.x - o.x) / l, y: (t.y - o.y) / l, z: (t.z - o.z) / l }, LOBBY.boxes.filter(b => !b.barrier)).t > l, `${drill}: something is in front of a target`);
  }
});

// Rays
const w = rayWorld({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, [{ x0: -1, x1: 1, y0: 0, y1: 2, z0: -5, z1: -4 }]);
assert(Math.abs(w.t - 4) < 1e-9 && w.axis === 'z' && w.sign === 1);
assert(rayBox({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, hitbox(0, 0, -10)) < 10);
assert(rayBox({ x: 2, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, hitbox(0, 0, -10)) === Infinity);
// Hit zones: the same body, seen from the front, the side and turned around
for (const [y, part] of [[1.7, 'head'], [1.3, 'arm'], [1.0, 'belly'], [0.5, 'leg'], [0.05, 'foot']]) assert.equal(rayBody({ x: 0, y, z: 9 }, { x: 0, y: 0, z: -1 }, 0, 0, 0, Math.PI).part, part);
assert.equal(rayBody({ x: 0, y: 1.3, z: 9 }, { x: 0, y: 0, z: -1 }, 0, 0, 0, 0).part, 'chest', 'from behind the arms are not in the way');
assert.equal(rayBody({ x: 0.6, y: 1.7, z: 9 }, { x: 0, y: 0, z: -1 }, 0, 0, 0, 0).t, Infinity);
assert(damageOf('ak47', 'head') >= 100 && damageOf('awp', 'chest') >= 100 && damageOf('awp', 'leg') < 100 && damageOf('ak47', 'nonsense') === 27);
console.log('maps: all checks passed');

// Bots (and so players) can walk from every spawn of an arena to every other one and to the zone
for (const m of mapsFor('ffa')) {
  const g = gridFor(m), at = ([x, y, z]) => spotAt(g, x, y, z, 2), first = at(m.spawns[0]);
  for (const s of m.spawns) assert(findPath(g, first, at(s)) && findPath(g, at(s), first), `${m.id}: no way to the spawn ${s.slice(0, 3)}`);
  if (m.zone) assert(findPath(g, first, spotAt(g, m.zone.x + 3, m.zone.y, m.zone.z + 3, 4)), `${m.id}: no way to the zone`);
}
console.log('maps: arenas can be walked');
