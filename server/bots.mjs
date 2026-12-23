// Bots: they use the same movement and the same hit check as players, and they aim
// at where you were a moment ago, so dodging works against them.
import { FIRE_RPM, WAVE } from '../shared/maps.mjs';
import { PLAYER, MOVE, newBody, stepPlayer, blocked, rayWorld, rayBody } from '../shared/physics.mjs';

// notice: ms before reacting, lag: how fast the aim follows, err: aim error in degrees, turn: rad/s, rest: ms between bursts
const SKILL = {
  easy:   { notice: 750, lag: 5,  err: 4.2, turn: 3.5, rest: 900 },
  normal: { notice: 450, lag: 8,  err: 2.6, turn: 6,   rest: 550 },
  hard:   { notice: 240, lag: 14, err: 1.5, turn: 11,  rest: 300 }
};
export const BOT_NAMES = ['Atlas', 'Nova', 'Rex', 'Juno', 'Echo', 'Milo', 'Vera', 'Otto', 'Zed', 'Iris', 'Kai', 'Lena'];
export const BOT_GUNS = ['ak47', 'm4a1', 'vandal', 'phantom', 'mp9', 'spectre'];
const STEP = 1 / 64, CELL = 0.5;

// ---------- where can one walk? ----------
// A grid of standing spots, linked when one step, hop or drop leads to the next
const grids = new WeakMap();
const cellKey = (i, k) => i * 4096 + k;

function build(map) {
  const cells = new Map(), nodes = [];
  const solid = map.boxes;
  for (const b of solid) {
    if (b.pad || b.glass) continue;
    for (let i = Math.ceil(b.x0 / CELL); i * CELL <= b.x1; i++) for (let k = Math.ceil(b.z0 / CELL); k * CELL <= b.z1; k++) {
      const x = i * CELL, z = k * CELL, y = b.y1;
      if (blocked(solid, x, y + 0.51, z)) continue; // anything lower is a step you walk up
      const list = cells.get(cellKey(i, k)) || [];
      if (list.some(n => Math.abs(n.y - y) < 0.05)) continue;
      const n = { x, y, z, i, k, id: nodes.length, next: null };
      list.push(n); nodes.push(n);
      cells.set(cellKey(i, k), list);
    }
  }
  return { map, cells, nodes, from: new Int32Array(nodes.length) };
}

export function gridFor(map) {
  if (!grids.has(map)) grids.set(map, build(map));
  return grids.get(map);
}

function links(g, n) {
  if (n.next) return n.next;
  n.next = [];
  const solid = g.map.boxes;
  for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) {
    if (!di && !dk) continue;
    for (const m of g.cells.get(cellKey(n.i + di, n.k + dk)) || []) {
      const rise = m.y - n.y;
      if (rise > 1.15 || rise < -5) continue;
      if (blocked(solid, (n.x + m.x) / 2, Math.max(n.y, m.y) + 0.51, (n.z + m.z) / 2)) continue;
      // no cutting corners next to a drop or a wall
      if (di && dk && ![[di, 0], [0, dk]].every(([a, b]) => (g.cells.get(cellKey(n.i + a, n.k + b)) || []).some(q => Math.abs(q.y - n.y) < 0.5))) continue;
      n.next.push(m);
    }
  }
  return n.next;
}

export function spotAt(g, x, y, z, reach = 1) {
  const ci = Math.round(x / CELL), ck = Math.round(z / CELL);
  let best = null, score = Infinity;
  for (let di = -reach; di <= reach; di++) for (let dk = -reach; dk <= reach; dk++) {
    for (const n of g.cells.get(cellKey(ci + di, ck + dk)) || []) {
      const s = Math.abs(n.y - y) * 2 + Math.hypot(n.x - x, n.z - z);
      if (n.y < y + 0.6 && s < score) { score = s; best = n; }
    }
  }
  return best;
}

// Breadth-first: a few thousand spots at most, well under a millisecond
// near: when there is no way, go to the reachable spot closest to it instead
export function findPath(g, a, b, near = false) {
  if (!a || !b) return null;
  const from = g.from.fill(-1), queue = [a];
  from[a.id] = a.id;
  const back = (end) => { const path = []; for (let m = end; m !== a; m = g.nodes[from[m.id]]) path.push(m); return path.reverse(); };
  for (let q = 0; q < queue.length; q++) {
    const n = queue[q];
    if (n === b) return back(b);
    for (const m of links(g, n)) if (from[m.id] < 0) { from[m.id] = n.id; queue.push(m); }
  }
  if (!near) return null;
  const off = (n) => Math.hypot(n.x - b.x, n.z - b.z) + Math.abs(n.y - b.y) * 0.5;
  return back(queue.reduce((s, n) => (off(n) < off(s) ? n : s), a));
}

// Straight walk from here to there with floor all the way
function walkable(g, x, y, z, n) {
  const d = Math.hypot(n.x - x, n.z - z), steps = Math.ceil(d / 0.3);
  for (let i = 1; i <= steps; i++) {
    const px = x + (n.x - x) * i / steps, pz = z + (n.z - z) * i / steps;
    if (!(g.cells.get(cellKey(Math.round(px / CELL), Math.round(pz / CELL))) || []).some(q => Math.abs(q.y - y) < 0.05)) return false;
  }
  return true;
}

// ---------- one bot ----------
export class Bot {
  constructor(room, p) {
    this.room = room;
    this.p = p;
    this.life = -1;
  }

  reset() {
    const p = this.p;
    this.life = p.life;
    this.b = newBody(...p.pos);
    this.yaw = p.yaw; this.pitch = 0;
    this.path = null; this.thinkAt = 0; this.pathAt = 0;
    this.foe = null; this.sees = false; this.seenAt = 0;
    this.aim = null; this.off = [0, 0]; this.offTo = [0, 0]; this.offAt = 0;
    this.strafe = 1; this.strafeAt = 0;
    this.shotAt = 0; this.burst = 0; this.bite = 0; this.leap = false;
    this.home = p.pos.slice();
    this.stuck = 0;
  }

  enemies() { return this.room.active().filter(q => q !== this.p && q.alive && !(this.p.team && q.team === this.p.team)); }

  think(now) {
    const r = this.room, p = this.p, b = this.b, solid = r.mapDef.boxes, eye = { x: b.x, y: b.y + PLAYER.eye, z: b.z };
    this.thinkAt = now + 100 + Math.random() * 40;
    let best = null, near = Infinity, foe = null, dist = Infinity;
    for (const q of this.enemies()) {
      const dx = q.pos[0] - eye.x, dy = q.pos[1] + 1.2 - eye.y, dz = q.pos[2] - eye.z, d = Math.hypot(dx, dy, dz) || 1;
      if (d < dist) { dist = d; foe = q; }
      if (d < near && rayWorld(eye, { x: dx / d, y: dy / d, z: dz / d }, solid, d).t >= d - 0.01) { near = d; best = q; }
    }
    if (best && (best !== this.foe || !this.sees)) { this.seenAt = now; this.aim = null; }
    this.sees = !!best;
    this.foe = best || foe;
    this.dist = best ? near : dist;
    if (now < this.pathAt) return;
    // Where to go: the zone, otherwise the nearest enemy, sometimes another corner of the map
    const g = gridFor(r.mapDef), z = r.mode === 'koth' && r.mapDef.zone, spots = r.mapDef.spawns;
    const to = z ? [z.x + (Math.random() - 0.5) * z.r, z.y, z.z + (Math.random() - 0.5) * z.r]
      : this.foe && (r.def.versus || Math.random() < 0.7) ? this.foe.pos : spots[Math.floor(Math.random() * spots.length)];
    this.path = findPath(g, spotAt(g, b.x, b.y, b.z, 2), spotAt(g, to[0], to[1], to[2], 3));
    this.pathAt = now + (this.path ? 900 : 300) + Math.random() * 500;
  }

  step(now) {
    const b = this.b, r = this.room, dt = STEP, input = { x: 0, z: 0 };
    if (now >= this.p.spawnedAt) {
      if (this.p.zombie) this.hunt(now, dt, input);
      else if (r.def.pvp) this.fight(now, dt, input);
      else this.stroll(now, input);
    }
    stepPlayer(b, input, r.mapDef.boxes, dt);
    this.p.pos = [b.x, b.y, b.z, this.yaw, this.pitch];
    if (r.mapDef.killY !== undefined && b.y < r.mapDef.killY) r.fell(this.p);
  }

  // Along the path; gives back the spot it walks to
  walk(dt, input) {
    const b = this.b, g = gridFor(this.room.mapDef);
    if (!this.path?.length) return null;
    while (this.path.length && Math.hypot(this.path[0].x - b.x, this.path[0].z - b.z) < 0.35 && Math.abs(this.path[0].y - b.y) < 0.9) this.path.shift();
    let n = this.path[0];
    if (n) {
      for (let i = Math.min(9, this.path.length - 1); i > 0; i--) {
        if (Math.abs(this.path[i].y - b.y) < 0.05 && walkable(g, b.x, b.y, b.z, this.path[i])) { n = this.path[i]; break; }
      }
      const dx = n.x - b.x, dz = n.z - b.z, d = Math.hypot(dx, dz) || 1;
      // steer against the sideways drift, so it stays on narrow planks
      const vx = dx / d * 6.6 - b.vx * 0.6, vz = dz / d * 6.6 - b.vz * 0.6, l = Math.hypot(vx, vz) || 1;
      input.x = vx / l; input.z = vz / l;
      input.pressed = b.ground && n.y > b.y + 0.55 && d < 1.3;
      // Wedged somewhere: hop and pick another way
      this.stuck = Math.hypot(b.vx, b.vz) < 0.8 ? this.stuck + dt : 0;
      if (this.stuck > 0.6) { this.stuck = 0; input.pressed = true; this.pathAt = 0; }
    }
    return n;
  }

  // Zombies only know one thing: the nearest player
  hunt(now, dt, input) {
    const r = this.room, b = this.b, w = r.wave;
    if (now >= this.thinkAt) {
      this.thinkAt = now + 180 + Math.random() * 80;
      let foe = null, near = Infinity;
      for (const q of this.enemies()) { const d = Math.hypot(q.pos[0] - b.x, (q.pos[1] - b.y) * 2, q.pos[2] - b.z); if (d < near) { near = d; foe = q; } }
      this.foe = foe;
      if (foe && now >= this.pathAt) {
        const g = gridFor(r.mapDef);
        this.path = findPath(g, spotAt(g, b.x, b.y, b.z, 2), spotAt(g, foe.pos[0], foe.pos[1], foe.pos[2], 3), true);
        this.pathAt = now + (near < 8 ? 250 : 700) + Math.random() * 300;
      }
    }
    const foe = this.foe?.alive ? this.foe : null;
    if (!foe) return;
    const dx = foe.pos[0] - b.x, dz = foe.pos[2] - b.z, dy = foe.pos[1] - b.y, d = Math.hypot(dx, dz) || 1, close = d < 6 && Math.abs(dy) < 0.6 && walkable(gridFor(r.mapDef), b.x, b.y, b.z, { x: foe.pos[0], z: foe.pos[2] });
    let look = null;
    if (close) { if (d > 1.3) { input.x = dx / d; input.z = dz / d; } } else look = this.walk(dt, input);
    for (const q of r.active()) if (q.zombie && q !== this.p && q.alive) { // not all on the same spot
      const x = b.x - q.pos[0], z = b.z - q.pos[2], far = Math.hypot(x, z);
      if (far < 0.8 && far > 0.01 && Math.abs(b.y - q.pos[1]) < 1) { input.x += x / far * 0.5; input.z += z / far * 0.5; }
    }
    // Standing on something they cannot climb does not help: they leap up from below
    if (b.ground && !close && dy > 0.55 && dy < 4 && d < 4.5 && !this.path?.length && now >= this.shotAt) {
      b.vy = Math.sqrt(2 * MOVE.gravity * (dy + 0.55)); b.ground = false; b.coyote = 0;
      this.shotAt = now + 1200;
      this.leap = true;
    }
    if (b.ground) this.leap = false;
    if (this.leap && d > 0.9) { input.x = dx / d; input.z = dz / d; }
    const l = Math.hypot(input.x, input.z), pace = this.p.fast ? 1 : WAVE.pace(w.n, r.skill) * (0.92 + this.p.id % 5 * 0.04);
    if (l > 0) { input.x *= pace / Math.max(1, l); input.z *= pace / Math.max(1, l); }
    const want = look && !close ? Math.atan2(b.x - look.x, b.z - look.z) : Math.atan2(-dx, -dz);
    this.yaw += Math.max(-7 * dt, Math.min(7 * dt, Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw))));
    const reach = d < 1.9 && Math.abs(dy) < 1.7;
    if (this.bite) { // the arm is on its way: whoever steps back in time is lucky
      if (now < this.bite) return;
      this.bite = 0;
      if (reach) r.hit(this.p, { id: foe.id, w: 'knife' });
    } else if (reach && now >= this.shotAt) {
      this.shotAt = now + 950;
      this.bite = now + 230;
      r.all({ t: 'shoot', id: this.p.id, e: foe.pos.slice(0, 3), w: 'knife' });
    }
  }

  // Practice bots only walk up and down
  stroll(now, input) {
    const b = this.b, w = this.p.walk;
    if (now > this.strafeAt) { this.strafeAt = now + 500 + Math.random() * 1400; this.strafe = Math.random() < 0.5 ? -1 : 1; }
    if (b.x > this.home[0] + w) this.strafe = -1;
    if (b.x < this.home[0] - w) this.strafe = 1;
    input.x = this.strafe * { easy: 0.45, normal: 0.7, hard: 1 }[this.room.skill];
    this.yaw = Math.PI;
  }

  fight(now, dt, input) {
    const r = this.room, p = this.p, b = this.b, sk = SKILL[r.skill];
    if (now >= this.thinkAt) this.think(now);
    const foe = this.sees && this.foe?.alive ? this.foe : null;
    const g = gridFor(r.mapDef);
    const inZone = r.mode === 'koth' && Math.hypot(b.x - r.mapDef.zone.x, b.z - r.mapDef.zone.z) < r.mapDef.zone.r - 0.6;

    // ---- moving ----
    let look = null;
    if (foe && now - this.seenAt > 150 && (this.dist < 16 || inZone)) { // side to side, never off a ledge
      if (now > this.strafeAt) { this.strafeAt = now + 350 + Math.random() * 800; this.strafe = Math.random() < 0.15 ? 0 : Math.random() < 0.5 ? -1 : 1; }
      const dx = foe.pos[0] - b.x, dz = foe.pos[2] - b.z, d = Math.hypot(dx, dz) || 1, push = this.dist > 9 ? 0.5 : this.dist < 4 ? -0.6 : 0;
      const wx = (-dz / d) * this.strafe + (dx / d) * push, wz = (dx / d) * this.strafe + (dz / d) * push, wl = Math.hypot(wx, wz);
      if (wl > 0.1) {
        const floor = spotAt(g, b.x + wx / wl * 1.1, b.y, b.z + wz / wl * 1.1, 0);
        if (floor && Math.abs(floor.y - b.y) < 0.6) { input.x = wx / wl; input.z = wz / wl; } else this.strafe = -this.strafe;
      }
    } else if (!inZone) look = this.walk(dt, input);

    // ---- aiming ----
    let wantYaw = this.yaw, wantPitch = 0;
    if (foe && now - this.seenAt > sk.notice * 0.4) {
      const f = foe.pos, a = this.aim ||= [f[0], f[1], f[2]], k = Math.min(1, dt * sk.lag);
      for (let i = 0; i < 3; i++) a[i] += (f[i] - a[i]) * k;
      if (now > this.offAt) { // the hand is never perfectly still, and settles after a moment
        this.offAt = now + 180 + Math.random() * 220;
        const e = sk.err * (1 + 1.2 * Math.exp((this.seenAt - now) / 700)) * Math.PI / 180;
        this.offTo = [(Math.random() + Math.random() - 1) * 2 * e, (Math.random() + Math.random() - 1) * 1.4 * e];
      }
      for (let i = 0; i < 2; i++) this.off[i] += (this.offTo[i] - this.off[i]) * Math.min(1, dt * 9);
      const dx = a[0] - b.x, dy = a[1] + 1.05 - b.y - PLAYER.eye, dz = a[2] - b.z;
      wantYaw = Math.atan2(-dx, -dz) + this.off[0];
      wantPitch = Math.atan2(dy, Math.hypot(dx, dz)) + this.off[1];
    } else if (look) {
      wantYaw = Math.atan2(b.x - look.x, b.z - look.z);
    }
    const turn = sk.turn * dt, dy = Math.atan2(Math.sin(wantYaw - this.yaw), Math.cos(wantYaw - this.yaw));
    this.yaw += Math.max(-turn, Math.min(turn, dy));
    this.pitch += Math.max(-turn, Math.min(turn, wantPitch - this.pitch));

    if (foe && now - this.seenAt > sk.notice && Math.abs(dy) < 0.12 && now >= this.shotAt) this.shoot(now, sk);
  }

  shoot(now, sk) {
    const r = this.room, p = this.p, b = this.b, w = r.gunFor(p) || p.gun, gap = 60000 / FIRE_RPM[w];
    if (this.burst <= 0) this.burst = gap < 130 ? 4 + Math.floor(Math.random() * 6) : 2 + Math.floor(Math.random() * 3);
    this.shotAt = now + gap * (w === 'awp' ? 1.3 : 1.02) + (--this.burst <= 0 ? sk.rest * (0.6 + Math.random() * 0.8) : 0);
    const c = Math.cos(this.pitch), o = { x: b.x, y: b.y + PLAYER.eye, z: b.z };
    const d = { x: -Math.sin(this.yaw) * c, y: Math.sin(this.pitch), z: -Math.cos(this.yaw) * c };
    let t = rayWorld(o, d, r.mapDef.boxes).t, hit = null, part = '';
    for (const q of this.enemies()) {
      const h = rayBody(o, d, q.pos[0], q.pos[1], q.pos[2], q.pos[3]);
      if (h.t < t) { t = h.t; hit = q; part = h.part; }
    }
    const e = [o.x + d.x * t, o.y + d.y * t, o.z + d.z * t].map(v => Math.round(v * 1000) / 1000);
    r.all({ t: 'shoot', id: p.id, e, w });
    if (hit) r.hit(p, { id: hit.id, w, b: part });
  }
}

// Moves every bot up to `now` in fixed steps and tells everyone in one message
export function runBots(room, now) {
  const bots = room.list().filter(p => p.bot);
  if (!bots.length || room.phase !== 'live') { room.botTime = 0; return; }
  if (!room.botTime || now - room.botTime > 250) room.botTime = now - STEP * 1000; // first step, or the PC was busy
  let moved = false;
  while (room.botTime + STEP * 1000 <= now) {
    room.botTime += STEP * 1000;
    moved = true;
    for (const p of bots) {
      if (!p.alive || p.spec) continue;
      const brain = p.brain ||= new Bot(room, p);
      if (brain.life !== p.life) brain.reset();
      brain.step(room.botTime);
      if (room.phase !== 'live') return; // that shot ended the match
    }
  }
  if (!moved) return;
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const b = bots.filter(p => p.alive && p.brain?.life === p.life).map(p => [p.id, ...p.pos.map(r3)]);
  if (b.length) room.pose({ t: 'b', c: r3(room.botTime), b });
}
