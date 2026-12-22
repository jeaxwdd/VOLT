import assert from 'node:assert/strict';
import { Recoil, patternAt } from '../src/weapons/Recoil.js';
import { WEAPON_DEFINITIONS as W } from '../src/weapons/WeaponDefinitions.js';

const DEG = Math.PI / 180, dt = 1 / 240;
const near = (a, b, e, why) => assert(Math.abs(a - b) < e, `${why}: ${a} is not ${b}`);
// Fires `shots`, player pulls against the view with strength `pull` (0 none, 1 perfect); returns the camera and the recoil
function spray(def, shots, pull, style = 'cs2', rest = 2) {
  const r = new Recoil(), gap = 60 / def.fireRate;
  let cam = 0, high = 0, since = 9, fired = 0, t = 0;
  while (t < shots * gap + rest) {
    if (fired < shots && t >= fired * gap) { r.shoot(def, style, DEG); fired++; since = 0; }
    r.update(dt, since, def);
    if (pull && fired) cam += r.absorb(0, -r.pitch * pull)[1];
    high = Math.max(high, cam + r.pitch);
    t += dt; since += dt;
  }
  return { r, end: (cam + r.pitch) / DEG, high: high / DEG };
}
for (const def of Object.values(W)) {
  const free = spray(def, def.magSize, 0);
  assert(free.high > 1.2 && free.high < 12, `${def.id} climbs ${free.high}`);
  near(free.end, 0, 0.1, `${def.id} returns to where you aimed`);
  // The old bug: countering the recoil left you aiming below the target afterwards
  near(spray(def, def.magSize, 1).end, 0, 0.1, `${def.id} stays on target after countering`);
  for (let n = 1; n < 200; n++) {
    const a = patternAt(def.recoil, n - 1), b = patternAt(def.recoil, n);
    assert(Math.abs(b[0] - a[0]) < 1.3 && b[1] >= a[1], `${def.id} pattern jumps at bullet ${n}`);
  }
}
// Moving with the recoil, or without any, is ordinary aiming
const r = new Recoil();
assert.deepEqual(r.absorb(0.1, -0.2), [0.1, -0.2]);
r.pitch = r.kickPitch = 0.1;
assert.equal(r.absorb(0, 0.05)[1], 0.05);
near(r.absorb(0, -0.3)[1], -0.2, 1e-9, 'only the recoil part is used up');
// First bullet exact, also when tapping
near(new Recoil().cone(W.ak47, 'cs2', 1), 0, 1e-9, 'first bullet');
console.log('recoil: all checks passed');
