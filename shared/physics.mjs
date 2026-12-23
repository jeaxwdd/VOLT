// Player movement + ray math for online maps. Pure functions, no three.js:
// the client runs it, the tests run it, and the server uses the same constants.
export const PLAYER = { half: 0.35, height: 1.8, eye: 1.65, hitHalf: 0.42, hitHeight: 1.88 };
export const MOVE = { speed: 6.6, walk: 3.4, jump: 7.8, gravity: 22, groundAccel: 14, airAccel: 5, friction: 11, step: 0.5, maxFall: 40, bhopMax: 18, bhopFight: 9.5, surfMax: 60, glide: 1.6,
  // Air strafing works with the rule of Counter-Strike: 30 units a second along the pressed key (one unit is 2.64 cm here,
  // so that 250 units are running speed), sv_airaccelerate 12 in fights and 100 on courses, like on surf and hop servers
  airWish: 0.79, airFight: 12, airCourse: 100 };
export const TICK = 1 / 128;

export function newBody(x = 0, y = 0, z = 0) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, ground: false, coyote: 0, buffer: 0, touched: null };
}

const EPS = 1e-4;
const overlaps = (b, x, y, z) => !b.ramp &&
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

// ---------- surf ramps ----------
// A ramp is a long roof: ridge from a to b, w wide and h high. Both sides are too steep to stand on, so you
// slide along them; pressing towards the ridge holds you up. With c it is a quarter of a circle around [x, z] c.
// The box around it is only for searching and drawing
export function rampLine(ramp) {
  if (ramp.line) return ramp.line;
  const { a, b, c } = ramp;
  let r = 0, from = 0, way = 0, long = Math.hypot(b[0] - a[0], b[2] - a[2]);
  if (c) {
    r = Math.hypot(a[0] - c[0], a[2] - c[1]); from = Math.atan2(a[2] - c[1], a[0] - c[0]);
    const turn = Math.atan2(b[2] - c[1], b[0] - c[0]) - from, t = Math.atan2(Math.sin(turn), Math.cos(turn));
    way = Math.sign(t); long = Math.abs(t) * r;
  }
  return ramp.line = { r, from, way, long, fall: (b[1] - a[1]) / long, ux: (b[0] - a[0]) / long, uz: (b[2] - a[2]) / long };
}
// The ridge after `along` metres: place and direction
export function rampSpot(ramp, along) {
  const l = rampLine(ramp), { a, c } = ramp, y = a[1] + l.fall * along;
  if (!c) return { x: a[0] + l.ux * along, y, z: a[2] + l.uz * along, ux: l.ux, uz: l.uz };
  const t = l.from + l.way * along / l.r, cos = Math.cos(t), sin = Math.sin(t);
  return { x: c[0] + cos * l.r, y, z: c[1] + sin * l.r, ux: -sin * l.way, uz: cos * l.way };
}
// How far along the ramp a point is, and how far beside the ridge (right of it is positive)
export function rampPlace(ramp, x, z) {
  const l = rampLine(ramp), { a, c } = ramp;
  let along;
  if (c) { const t = Math.atan2(z - c[1], x - c[0]) - l.from; along = Math.atan2(Math.sin(t), Math.cos(t)) * l.way * l.r; }
  else along = (x - a[0]) * l.ux + (z - a[2]) * l.uz;
  const s = rampSpot(ramp, along);
  return Object.assign(s, { along, lat: -(x - s.x) * s.uz + (z - s.z) * s.ux });
}
export function rampBox(ramp, color, extra) {
  const { a, b, c, w, h } = ramp, along = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]), sx = along && !c ? 0 : w / 2, sz = along || c ? w / 2 : 0;
  return { x0: Math.min(a[0], b[0]) - sx, x1: Math.max(a[0], b[0]) + sx, y0: Math.min(a[1], b[1]) - h, y1: Math.max(a[1], b[1]), z0: Math.min(a[2], b[2]) - sz, z1: Math.max(a[2], b[2]) + sz, c: color, ramp, ...extra };
}
function slide(p, boxes) {
  p.surf = null;
  const r = PLAYER.half;
  for (const b of boxes) {
    if (!b.ramp || p.x + r < b.x0 || p.x - r > b.x1 || p.z + r < b.z0 || p.z - r > b.z1 || p.y > b.y1 || p.y + PLAYER.height < b.y0) continue;
    const l = rampLine(b.ramp), q = rampPlace(b.ramp, p.x, p.z), { along, ux, uz } = q;
    if (along < -r || along > l.long + r) continue;
    const k = b.ramp.h / (b.ramp.w / 2), fall = l.fall * (l.r ? l.r / Math.max(1, l.r - l.way * q.lat) : 1); // the inside of a bend is shorter, so steeper
    let best = null, deep = Infinity;
    for (const s of [1, -1]) {
      let x = -uz * s * k - ux * fall, y = 1, z = ux * s * k - uz * fall;
      const m = Math.hypot(x, 1, z); x /= m; y /= m; z /= m;
      const far = x * (q.x - p.x + Math.sign(x) * r) + y * (q.y - p.y) + z * (q.z - p.z + Math.sign(z) * r); // how deep the nearest corner of the feet is
      if (far <= 0) { best = null; break; }
      if (far < deep) { deep = far; best = { x, y, z }; }
    }
    if (!best) continue;
    const under = p.y + PLAYER.height - (q.y - b.ramp.h);
    if (under < deep) { if (under > 0) { p.y -= under; p.vy = Math.min(0, p.vy); } continue; } // the head against the underside
    const v = p.vx * ux + p.vz * uz;
    if (deep > 0.9 && (v > 0 ? along < 0.6 : along > l.long - 0.6)) { // straight into the front end
      const back = v > 0 ? -r - along : l.long + r - along;
      p.x += ux * back; p.z += uz * back; p.vx -= ux * v; p.vz -= uz * v;
      continue;
    }
    p.x += best.x * deep; p.y += best.y * deep; p.z += best.z * deep;
    const into = p.vx * best.x + p.vy * best.y + p.vz * best.z;
    if (into < 0) { p.vx -= best.x * into; p.vy -= best.y * into; p.vz -= best.z * into; }
    p.surf = best;
  }
}

// input: { x, z } wish direction in world space (length <= 1), jump (held), pressed (edge), walk,
// strafe (A or D is down, and nothing works against it), bhop (speed may be built up like in CS: hold jump,
// press A or D in the air and turn the mouse the same way). bhop is the top speed: MOVE.bhopMax, or less in fights;
// air is how hard one can steer in the air, surf: the course has ramps, so the rule of CS counts at any speed.
// hold: without a key to the side the ramp holds you by itself (easy level).
export function stepPlayer(p, input, boxes, dt = TICK) {
  const max = input.walk ? MOVE.walk : MOVE.speed, before = Math.hypot(p.vx, p.vz);
  const hops = input.bhop && p.ground && (input.jump || input.pressed || p.buffer > 0); // leaves again at once: nothing to brake
  const strafe = input.bhop && !p.ground && (input.surf || (input.strafe && before > MOVE.speed * 0.75));
  if (p.ground && !hops) { // platforms between ramps are slippery: the speed of one ramp is there for the next
    const drop = Math.max(0, 1 - (input.surf && before > MOVE.speed + 0.5 ? MOVE.glide : MOVE.friction) * dt);
    p.vx *= drop; p.vz *= drop;
  }
  // Quake-style accelerate: only adds speed up to `max` along the wish direction
  if (input.hold && p.surf && !input.strafe) input = { ...input, x: -p.surf.x, z: -p.surf.z };
  const len = Math.hypot(input.x, input.z);
  if (len > 0.01) {
    const wx = input.x / len, wz = input.z / len;
    const add = (strafe ? MOVE.airWish : max * Math.min(1, len)) - (p.vx * wx + p.vz * wz);
    if (add > 0) {
      let a = Math.min(add, strafe ? (input.air || MOVE.airCourse) * MOVE.speed * dt : (p.ground ? MOVE.groundAccel : MOVE.airAccel) * max * dt);
      // Counter-Strike counts 64 times a second, this 128 times: with the full push every time a ramp would throw you over its ridge
      if (strafe && p.surf) a *= 0.5;
      p.vx += wx * a; p.vz += wz * a;
    }
    // Without bunny hopping nothing gets faster than running; with it, only the right strafe does
    const sp = Math.hypot(p.vx, p.vz), top = strafe ? input.bhop : input.bhop ? Math.max(MOVE.speed, Math.min(before, input.bhop)) : MOVE.speed;
    if (sp > top && !p.boosted) { p.vx *= top / sp; p.vz *= top / sp; }
  }

  p.buffer = input.pressed ? 0.12 : Math.max(0, p.buffer - dt);
  p.coyote = p.ground ? 0.1 : Math.max(0, p.coyote - dt);
  let jumped = false;
  if ((p.buffer > 0 || (input.jump && p.ground)) && p.coyote > 0) {
    p.vy = MOVE.jump; p.ground = false; p.coyote = 0; p.buffer = 0; jumped = true;
  }

  p.vy = Math.max(input.surf ? -MOVE.surfMax : -MOVE.maxFall, p.vy - MOVE.gravity * dt);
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
  slide(p, boxes);
  if (p.touched?.pad) { // jump pad
    if (p.touched.toss) [p.vx, p.vz] = p.touched.toss; // some throw you in a direction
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
    if (b.ramp) continue; // nobody shoots on a course
    const t = rayBox(o, d, b, face);
    if (t < best.t) { best.t = t; best.axis = face.axis; best.sign = face.sign; best.box = b; }
  }
  return best;
}

// ---------- where a bullet hits ----------
// The body in pieces, seen from its middle: x to its right, z backwards. They turn with the player
const BODY = [
  ['head', -0.19, 0.19, 1.5, 1.9, -0.21, 0.19],
  ['chest', -0.29, 0.29, 1.14, 1.5, -0.22, 0.24],
  ['belly', -0.27, 0.27, 0.86, 1.14, -0.21, 0.21],
  ['arm', -0.45, -0.29, 0.86, 1.48, -0.5, 0.2], ['arm', 0.29, 0.45, 0.86, 1.48, -0.5, 0.2], ['arm', -0.29, 0.29, 1.16, 1.42, -0.55, -0.22],
  ['leg', -0.28, 0.28, 0.16, 0.86, -0.3, 0.3],
  ['foot', -0.28, 0.28, 0, 0.16, -0.38, 0.36]
].map(([part, x0, x1, y0, y1, z0, z1]) => ({ part, x0, x1, y0, y1, z0, z1 }));
const _o = {}, _d = {};
export function rayBody(o, d, x, y, z, yaw) {
  const hit = { t: Infinity, part: '' };
  if (rayBox(o, d, { x0: x - 0.75, x1: x + 0.75, y0: y, y1: y + 1.9, z0: z - 0.75, z1: z + 0.75 }) === Infinity && Math.hypot(o.x - x, o.z - z) > 1.1) return hit;
  const s = Math.sin(yaw), c = Math.cos(yaw), dx = o.x - x, dz = o.z - z;
  _o.x = dx * c - dz * s; _o.y = o.y - y; _o.z = dx * s + dz * c;
  _d.x = d.x * c - d.z * s; _d.y = d.y; _d.z = d.x * s + d.z * c;
  for (const b of BODY) { const t = rayBox(_o, _d, b); if (t < hit.t) { hit.t = t; hit.part = b.part; } }
  return hit;
}

// The whole body as one box: for knives, and for everything that needs no exact spot
export const hitbox = (x, y, z) => ({
  x0: x - PLAYER.hitHalf, x1: x + PLAYER.hitHalf,
  y0: y, y1: y + PLAYER.hitHeight,
  z0: z - PLAYER.hitHalf, z1: z + PLAYER.hitHalf
});
