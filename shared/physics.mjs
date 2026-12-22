// Player movement + ray math for online maps. Pure functions, no three.js:
// the client runs it, the tests run it, and the server uses the same constants.
export const PLAYER = { half: 0.35, height: 1.8, eye: 1.65, hitHalf: 0.42, hitHeight: 1.88 };
export const MOVE = { speed: 6.6, walk: 3.4, jump: 7.8, gravity: 22, groundAccel: 14, airAccel: 5, friction: 11, step: 0.5, maxFall: 40, bhopMax: 12, bhopWish: 0.4, bhopAccel: 45 };
export const TICK = 1 / 128;

export function newBody(x = 0, y = 0, z = 0) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, ground: false, coyote: 0, buffer: 0, touched: null };
}

const EPS = 1e-4;
const overlaps = (b, x, y, z) =>
  x + PLAYER.half > b.x0 + EPS && x - PLAYER.half < b.x1 - EPS &&
  z + PLAYER.half > b.z0 + EPS && z - PLAYER.half < b.z1 - EPS &&
  y + PLAYER.height > b.y0 + EPS && y < b.y1 - EPS;

export function blocked(boxes, x, y, z) {
  for (const b of boxes) if (overlaps(b, x, y, z)) return b;
  return null;
}

function moveSide(p, boxes, axis, d) {
  const lo = axis + '0', hi = axis + '1', v = 'v' + axis;
  p[axis] += d;
  for (const b of boxes) {
    if (!overlaps(b, p.x, p.y, p.z)) continue;
    const rise = b.y1 - p.y;
    if (p.ground && rise <= MOVE.step && !blocked(boxes, p.x, b.y1, p.z)) { // walk up stairs
      p.y = b.y1;
      continue;
    }
    p[axis] = d > 0 ? b[lo] - PLAYER.half : b[hi] + PLAYER.half;
    p[v] = 0;
  }
}

// input: { x, z } wish direction in world space (length <= 1), jump (held), pressed (edge), walk,
// strafe (only A or D is down), bhop (speed may be built up like in CS: hold jump, press only A or D
// in the air and turn the mouse the same way). Off in fights, where it would be unfair.
export function stepPlayer(p, input, boxes, dt = TICK) {
  const max = input.walk ? MOVE.walk : MOVE.speed, before = Math.hypot(p.vx, p.vz);
  const hops = input.bhop && p.ground && (input.jump || input.pressed || p.buffer > 0); // leaves again at once: nothing to brake
  const strafe = input.bhop && input.strafe && !p.ground && before > MOVE.speed * 0.75;
  if (p.ground && !hops) {
    const drop = Math.max(0, 1 - MOVE.friction * dt);
    p.vx *= drop; p.vz *= drop;
  }
  // Quake-style accelerate: only adds speed up to `max` along the wish direction
  const len = Math.hypot(input.x, input.z);
  if (len > 0.01) {
    const wx = input.x / len, wz = input.z / len;
    const add = (strafe ? MOVE.bhopWish : max * Math.min(1, len)) - (p.vx * wx + p.vz * wz);
    if (add > 0) {
      const a = Math.min(add, strafe ? MOVE.bhopAccel * dt : (p.ground ? MOVE.groundAccel : MOVE.airAccel) * max * dt);
      p.vx += wx * a; p.vz += wz * a;
    }
    // Without bunny hopping nothing gets faster than running; with it, only the right strafe does
    const sp = Math.hypot(p.vx, p.vz), top = strafe ? MOVE.bhopMax : input.bhop ? Math.max(MOVE.speed, Math.min(before, MOVE.bhopMax)) : MOVE.speed;
    if (sp > top && !p.boosted) { p.vx *= top / sp; p.vz *= top / sp; }
  }

  p.buffer = input.pressed ? 0.12 : Math.max(0, p.buffer - dt);
  p.coyote = p.ground ? 0.1 : Math.max(0, p.coyote - dt);
  let jumped = false;
  if ((p.buffer > 0 || (input.jump && p.ground)) && p.coyote > 0) {
    p.vy = MOVE.jump; p.ground = false; p.coyote = 0; p.buffer = 0; jumped = true;
  }

  p.vy = Math.max(-MOVE.maxFall, p.vy - MOVE.gravity * dt);
  moveSide(p, boxes, 'x', p.vx * dt);
  moveSide(p, boxes, 'z', p.vz * dt);

  const wasGround = p.ground;
  p.ground = false;
  p.touched = null;
  p.y += p.vy * dt;
  for (const b of boxes) {
    if (!overlaps(b, p.x, p.y, p.z)) continue;
    if (p.vy <= 0) {
      p.y = b.y1; p.ground = true; p.touched = b; p.boosted = false;
    } else {
      p.y = b.y0 - PLAYER.height;
    }
    p.vy = 0;
  }
  if (p.touched?.pad) { // jump pad
    p.vy = p.touched.pad; p.ground = false; p.coyote = 0; p.boosted = true;
  }
  return { jumped, landed: p.ground && !wasGround };
}

// Ray vs axis-aligned box. Returns distance or Infinity; `out.axis/sign` = face normal.
export function rayBox(o, d, b, out) {
  let t0 = 0, t1 = Infinity, axis = null, sign = 0;
  for (const a of ['x', 'y', 'z']) {
    const lo = b[a + '0'], hi = b[a + '1'];
    if (Math.abs(d[a]) < 1e-9) {
      if (o[a] < lo || o[a] > hi) return Infinity;
      continue;
    }
    let n = (lo - o[a]) / d[a], f = (hi - o[a]) / d[a], s = -1;
    if (n > f) { [n, f] = [f, n]; s = 1; }
    if (n > t0) { t0 = n; axis = a; sign = s; }
    if (f < t1) t1 = f;
    if (t0 > t1) return Infinity;
  }
  if (axis === null) return Infinity; // started inside
  if (out) { out.axis = axis; out.sign = sign; }
  return t0;
}

export function rayWorld(o, d, boxes, max = 200) {
  const face = {}, best = { t: max, axis: null, sign: 0, box: null };
  for (const b of boxes) {
    const t = rayBox(o, d, b, face);
    if (t < best.t) { best.t = t; best.axis = face.axis; best.sign = face.sign; best.box = b; }
  }
  return best;
}

// One simple body hitbox: no headshot bonus, every hit counts the same
export const hitbox = (x, y, z) => ({
  x0: x - PLAYER.hitHalf, x1: x + PLAYER.hitHalf,
  y0: y, y1: y + PLAYER.hitHeight,
  z0: z - PLAYER.hitHalf, z1: z + PLAYER.hitHalf
});
