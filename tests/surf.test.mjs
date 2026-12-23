// A surfer with the hands of a person (only A or D, looks where they fly, decides 8 times a second) finishes every surf course
import assert from 'node:assert/strict';
import { LEVELS, MAPS, courseMap } from '../shared/maps.mjs';
import { newBody, stepPlayer, rampLine, rampPlace, rampSpot, MOVE, TICK, PLAYER } from '../shared/physics.mjs';

const step = (p, x, z, more) => stepPlayer(p, { x, z, strafe: true, surf: true, bhop: MOVE.surfMax, air: MOVE.airCourse, ...more }, p.boxes);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Holding the key towards the ridge keeps you on the ramp: neither over the top nor down the side
{
  const m = courseMap('wave', 'normal'), ramp = m.path[1].box.ramp, l = rampLine(ramp), s = rampSpot(ramp, 1), p = newBody(s.x - s.uz * 3.4, s.y - 6.6, s.z + s.ux * 3.4);
  p.boxes = m.boxes; p.vx = s.ux * 8; p.vz = s.uz * 8;
  const lat = [];
  for (let t = 0; t < 128 * 10; t++) { step(p, s.uz, -s.ux); const q = rampPlace(ramp, p.x, p.z); if (q.along > l.long - 1) break; if (p.surf) lat.push(q.lat); }
  assert(Math.min(...lat) > 1.2 && Math.max(...lat) < 5.5, `holding the key: ${Math.min(...lat)} to ${Math.max(...lat)} m beside the ridge`);
  assert(Math.hypot(p.vx, p.vz) > 17, `a ramp makes fast: ${Math.hypot(p.vx, p.vz)}`);
  // easy level: it holds you without a key
  const e = newBody(s.x - s.uz * 3.4, s.y - 6.6, s.z + s.ux * 3.4); e.boxes = m.boxes; e.vx = s.ux * 8; e.vz = s.uz * 8;
  for (let t = 0; t < 128; t++) step(e, 0, 0, { strafe: false, hold: true });
  assert(e.surf && rampPlace(ramp, e.x, e.z).lat < 5);
}

for (const id of Object.keys(MAPS).filter(c => MAPS[c].surf)) for (const level in LEVELS) for (const delay of [6, 10, 14, 18]) {
  const m = courseMap(id, level), p = newBody(...m.spawns[1].slice(0, 3)); p.boxes = m.boxes;
  let time = 0, top = 0, onRamp = 0, falls = 0, stage = 0, cp = 0; // stage: path number of the last checkpoint, cp: which one
  for (let i = 1; i < m.path.length; i++) {
    if (m.path[i - 1].push) { stage = i - 1; cp = m.path.slice(0, i).filter(s => s.push).length; }
    const s = m.path[i], ramp = s.box.ramp, after = m.path[i + 1], next = after?.box.ramp;
    let ok = false, key = 0;
    // which side of the ramp: the one that lies in front of me, or the one the next ramp asks for
    const from = ramp && rampPlace(ramp, p.x, p.z), side = ramp && (i > 1 && s.gap === 0 ? p.side : p.ground ? Math.sign(from.lat) || 1 : Math.sign(rampPlace(ramp, p.x + p.vx * 0.3, p.z + p.vz * 0.3).lat) || 1);
    p.side = side || p.side;
    for (let t = 0; t < 128 * 15 && !ok; t++, time += TICK) {
      const v = Math.hypot(p.vx, p.vz);
      top = Math.max(top, v); onRamp += p.surf ? TICK : 0;
      let tx, tz;
      if (ramp) {
        const l = rampLine(ramp), q = rampPlace(ramp, p.x, p.z);
        if (q.along > l.long - 0.3) { ok = p.surf || p.side; break; }
        const a = Math.min(l.long + 4, Math.max(1.5, q.along + Math.max(3, v * 0.35))), g = rampSpot(ramp, a), lat = side * 3.3 * ramp.w / 13;
        tx = g.x - g.uz * lat; tz = g.z + g.ux * lat;
      } else {
        if (p.touched === s.box) { ok = true; break; }
        tx = Math.max(s.box.x0 + 3, Math.min(s.box.x1 - 3, p.x + p.vx)); tz = Math.max(s.box.z0 + 3, Math.min(s.box.z1 - 3, p.z + p.vz));
      }
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1;
      if (p.ground) step(p, dx / d, dz / d, { strafe: false }); // walks or glides over the platform
      else {
        const off = wrap(Math.atan2(dz, dx) - Math.atan2(p.vz, p.vx));
        if (t % delay === 0) key = Math.abs(off) < 0.005 ? 0 : Math.sign(off);
        let ux = p.vx / (v || 1), uz = p.vz / (v || 1);
        if (ramp && p.surf) { // on the ramp: look along it, hold the key towards the ridge, let go when too close to it
          const q = rampPlace(ramp, p.x, p.z); ux = q.ux; uz = q.uz;
          const soon = side * (q.lat + (-p.vx * uz + p.vz * ux) * 0.25);
          if (t % delay === 0 || !key) key = soon > 2.9 ? -side : soon < 2 ? side : 0;
        }
        step(p, -uz * key, ux * key);
      }
      if (p.y < m.floors[cp] - 6) break;
    }
    if (!ok && falls++ < 3) { // back to the checkpoint, like in the game
      const c = m.checkpoints[cp - 1]; Object.assign(p, newBody(...(c ? [c.x, c.y, c.z] : m.spawns[1]))); i = stage; continue;
    }
    assert(ok, `${id} ${level}: step ${i} (${ramp ? 'ramp' : 'platform'}) is not makeable, surfer at ${[p.x, p.y, p.z].map(v => v.toFixed(1))}`);
  }
  assert(top > 24, `${id} ${level} is slow: ${top}`);
  assert(id !== 'wave' || !falls, `${id} ${level}: the course for beginners must not throw anybody off`);
  assert(falls || onRamp / time > 0.4, `${id} ${level}: only ${(onRamp / time * 100).toFixed(0)} % of the time on ramps`);
  // nothing in the way above a ramp or a platform
  for (const [i, a] of m.path.entries()) for (const b of m.path.slice(i + 2)) {
    const A = a.box, B = b.box;
    assert(!(A.x0 < B.x1 && A.x1 > B.x0 && A.z0 < B.z1 && A.z1 > B.z0) || A.y0 - B.y1 > 4 || B.y0 - A.y1 > 4, `${id} ${level}: step ${i} is over another one`);
  }
  console.log(id, level, m.path.filter(s => s.box.ramp).length, 'ramps', time.toFixed(1), 's', falls, 'falls, top', top.toFixed(1), 'm/s, on ramps', (onRamp / time * 100).toFixed(0) + ' %');
}
console.log('surf: all checks passed');
