// Bunny hopping: strafing right makes you faster, everything else plays as before
import assert from 'node:assert/strict';
import { newBody, stepPlayer, MOVE, TICK } from '../shared/physics.mjs';

const floor = [{ x0: -900, x1: 900, y0: -1, y1: 0, z0: -900, z1: 900 }];
// turn: how far the mouse turns in one second (radians); keys: 'strafe' | 'forward' | 'side'
function run(seconds, { bhop = MOVE.bhopMax, turn = 0, keys = 'strafe', jump = true } = {}) {
  const p = newBody();
  let yaw = 0, side = 1, air = 0, top = 0;
  for (let t = 0; t < 128; t++) stepPlayer(p, { x: 0, z: -1, bhop }, floor); // run up
  for (let t = 0; t < seconds / TICK; t++) {
    const s = keys === 'forward' ? 0 : side, f = keys === 'strafe' ? 0 : keys === 'forward' ? 1 : 0;
    yaw -= side * turn * TICK;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const { landed } = stepPlayer(p, { x: -sin * f + cos * s, z: -cos * f - sin * s, jump, strafe: !f && !!s, bhop }, floor);
    if (landed) { side = -side; air++; }
    top = Math.max(top, Math.hypot(p.vx, p.vz));
  }
  return { top, end: Math.hypot(p.vx, p.vz), air, p };
}

const good = run(8, { turn: 1.8 });
console.log('good strafes:', good.end.toFixed(1), 'm/s after 8 s; 3 s:', run(3, { turn: 1.8 }).end.toFixed(1), ' slow turn:', run(8, { turn: 0.8 }).end.toFixed(1), ' wild turn:', run(8, { turn: 6 }).end.toFixed(1));
assert.ok(run(3, { turn: 1.8 }).end > 7.4, 'a few good hops are already felt');
assert.ok(good.end > 9.5);
assert.ok(good.top <= MOVE.bhopMax + 1e-6);
assert.ok(run(8, { turn: 0 }).end < 7.3, 'no speed without turning the mouse');
assert.ok(run(8, { turn: 1.8, keys: 'forward' }).top <= MOVE.speed + 1e-6, 'forward only is running speed');
assert.ok(run(8, { turn: 1.8, bhop: false }).top <= MOVE.speed + 1e-6, 'without it: never faster than running');
const fight = run(8, { turn: 1.8, bhop: MOVE.bhopFight });
assert.ok(fight.end > 7.6 && fight.top <= MOVE.bhopFight + 1e-6, `fights: a little faster, not more: ${fight.end}`);

// Speed is kept from hop to hop and gone after standing on the ground
const p = good.p;
for (let t = 0; t < 128 * 2; t++) stepPlayer(p, { x: 0, z: -1, jump: true, bhop: MOVE.bhopMax }, floor);
assert.ok(Math.hypot(p.vx, p.vz) > 6.5);
for (let t = 0; t < 128 * 2; t++) stepPlayer(p, { x: 0, z: -1, bhop: MOVE.bhopMax }, floor);
assert.ok(Math.hypot(p.vx, p.vz) <= MOVE.speed + 1e-6);
console.log('bhop: all checks passed');
