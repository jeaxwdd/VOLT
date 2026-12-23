// The game room: every throw can work, scores add up, turns pass on, nobody can fall out or break it.
import assert from 'node:assert/strict';
import * as A from '../shared/arcade.mjs';
import { LOBBY, zoneOf } from '../shared/freeroom.mjs';
import { newBody, stepPlayer, blocked } from '../shared/physics.mjs';
import { Room, PROTOCOL } from '../server/room.mjs';

const all = Array(10).fill(true), aimAt = (h, x, z) => { const dx = A.HOOPS[h] - x, dz = A.RING_Z - z, d = Math.hypot(dx, dz), e = [x, 1.65, z], yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(A.HOOP_Y - 1.65, d); return { e, yaw, pitch, k: A.ballNeed(h, e, yaw, pitch) }; };
// basketball: straight aim with the right power goes in from everywhere, the wrong power does not
for (const h of [0, 1]) for (let x = -36; x < -27; x++) for (let z = 28; z < 34; z++) {
  const t = aimAt(h, x, z); assert(t.k >= 0 && t.k <= 1, `power ${t.k} from ${x}, ${z}`);
  assert(A.flyBall(h, A.ballStart(t.e, t.yaw, t.pitch, t.k)).hit, `missed from ${x}, ${z}`);
  assert(!A.flyBall(h, A.ballStart(t.e, t.yaw + 0.2, t.pitch, t.k)).hit);
}
// darts
const at = (n, r) => { const a = A.DART_ORDER.indexOf(n) / 20 * Math.PI * 2; return A.dartName(A.dartScore(Math.sin(a) * r * A.DART_R, Math.cos(a) * r * A.DART_R)); };
for (const n of A.DART_ORDER) assert.deepEqual([at(n, 0.3), at(n, 0.61), at(n, 0.96), at(n, 1.02)], [String(n), 'T' + n, 'D' + n, '0']);
assert.equal(A.dartName(A.dartScore(0, 0)), '50');
// bowling
assert.equal(A.bowlCard(Array(12).fill(10)).total, 300); assert.equal(A.bowlCard(Array(21).fill(5)).total, 150); assert.equal(A.bowlCard(Array(20).fill(4)).total, 80);
assert.deepEqual(A.bowlCard([10, 3, 4]).frames.slice(0, 2).map(f => f.sum), [17, 24]);
assert(A.bowlCard([...Array(18).fill(0), 10, 10]).left === 10 && !A.bowlCard([...Array(18).fill(0), 10, 10]).over && A.bowlCard([...Array(18).fill(0), 3, 4]).over);
let strikes = 0;
for (let i = 0; i < 300; i++) { const r = A.rollBall((i % 30 - 15) / 40, 0, 0.6 + (i / 30 | 0) / 25, 0, all); const n = r.down.filter(Boolean).length; strikes += n === 10; assert(r.frames.length < 430 && r.frames.flat().every(Number.isFinite)); }
assert(strikes > 5 && strikes < 150, `${strikes} strikes of 300`);
assert(A.rollBall(0, A.MAX_ANGLE, 0.5, 0, all).gutter === 1 && !A.rollBall(0, 0, 0.5, 0, Array(10).fill(false)).down.some(Boolean));

// the building
assert(!blocked(LOBBY.boxes, A.ARCADE_SPOT[0], 0.01, A.ARCADE_SPOT[2]));
const shut = [...LOBBY.boxes, { x0: -23, x1: -14, y0: 0, y1: 9, z0: 24, z1: 25 }]; // not back out through the gate
for (const [x, z] of [[-26.6, 27], [-32, 36], [-40, 33], [-26, 52]]) for (let i = 0; i < 24; i++) {
  const p = newBody(x, 0.01, z), a = i / 24 * Math.PI * 2;
  for (let t = 0; t < 128 * 6; t++) stepPlayer(p, { x: Math.cos(a), z: Math.sin(a), jump: true }, shut);
  assert(p.y > -0.1 && zoneOf(p.x, p.z) === 'arcade' && !(p.z > A.FOUL_Z && p.x < A.APPROACH.x1), `left the game room at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`);
}

// a room with four players
const r = new Room({}), seen = [];
let now = 1e6;
r.now = () => now;
const sock = () => ({ readyState: 1, bufferedAmount: 0, close() {}, terminate() {}, send: (s) => { const m = JSON.parse(s); if (m.t === 'arc') seen.push(m); } });
const people = ['A', 'B', 'C', 'D'].map(name => r.join(sock(), { v: PROTOCOL, name, wallet: { coins: 0, xp: 1e8, own: [], wear: {} } })), [a, b] = people;
const wait = (ms) => { for (let t = 0; t < ms; t += 50) { now += 50; for (const p of people) { p.seen = now; p.lag = false; } r.tick(); } };
const go = (p, x, z) => { now += 20; r.message(p, { t: 's', c: now - 5e5, l: p.life, p: [x, 0, z, 0, 0] }); };
const arc = (p, m) => r.message(p, { t: 'arc', ...m }), G = r.arcade;
arc(a, { g: 'dart', i: 0, a: 'join' }); assert.equal(G.dart[0].phase, 'idle', 'only inside the game room');
people.forEach((p, i) => { go(p, -30 - i, 31); assert.equal(p.zone, 'arcade'); });
{ // a round of basketball: ten in a row, paid once
  for (let i = 0; i < 10; i++) { const t = aimAt(0, -30, 31); arc(a, { g: 'ball', i: 0, x: -30, y: 1.65, z: 31, yaw: t.yaw, pitch: t.pitch, k: t.k }); arc(a, { g: 'ball', i: 0, x: -30, y: 1.65, z: 31, yaw: t.yaw, pitch: t.pitch, k: t.k }); wait(1500); }
  const wide = Math.hypot(-30 - A.HOOPS[0], 31 - A.RING_Z) > A.THREE_M;
  assert.deepEqual([G.ball[0].made, G.ball[0].tries, G.ball[0].score], [10, 10, 10 * (wide ? 3 : 2) + 8]);
  const s = G.ball[0].score; wait(50000); assert(G.ball[0].by === 0 && a.coins === Math.min(A.ARC_PAY.ballMax, s * A.ARC_PAY.ball) && G.best.ball.n === s);
}
{ // 301 between two: T20 T20 T20, T20 T20 1, then bust and out
  const v = 0.61 * A.DART_R, throw3 = (p, l) => { for (const [x, y] of l) { arc(p, { g: 'dart', i: 1, a: 'throw', u: x, v: y }); wait(500); } wait(1800); };
  arc(a, { g: 'dart', i: 1, a: 'join' }); arc(b, { g: 'dart', i: 1, a: 'join' }); arc(a, { g: 'dart', i: 1, a: 'start' });
  const o = G.dart[1], had = a.coins;
  arc(b, { g: 'dart', i: 1, a: 'throw', u: 0, v: 0 }); assert.equal(o.darts.length, 0, 'not your turn');
  throw3(a, [[0, v], [0, v], [0, v]]); assert(o.seats[0].left === 121 && o.turn === 1); throw3(b, [[2, 2], [2, 2], [2, 2]]);
  throw3(a, [[0, v], [0, v]]); assert(o.bust === false && o.turn === 0 && o.seats[0].left === 1); arc(a, { g: 'dart', i: 1, a: 'throw', u: 0, v }); wait(400); assert(o.bust && o.seats[0].left === 121); wait(1800); assert.equal(o.turn, 1);
  throw3(b, [[2, 2], [2, 2], [2, 2]]); o.seats[0].left = o.from = 60; throw3(a, [[0, v]]); assert(o.phase === 'show' && o.win === a.id && a.coins === had + 2 * A.ARC_PAY.dart); wait(13000); assert.equal(o.phase, 'idle');
}
{ // a whole game of bowling for three, one leaves in the middle
  const o = G.bowl[0]; let n = 0;
  for (const p of people.slice(0, 3)) arc(p, { g: 'bowl', i: 0, a: 'join' }); arc(a, { g: 'bowl', i: 0, a: 'start' });
  while (o.phase === 'play' && n++ < 80) { const p = r.players.get(o.seats[o.turn].id); arc(p, { g: 'bowl', i: 0, a: 'throw', x: (n % 7 - 3) / 12, r: (n % 5 - 2) / 200, k: 0.7, s: 0 }); if (n === 9) go(people[1], 0, 0); wait(7600); }
  assert(o.phase === 'show' && o.seats.length === 2 && o.seats.every(s => A.bowlCard(s.rolls).over), `bowling stopped after ${n} balls in ${o.phase}`); assert(G.best.bowl.n >= 20);
}
{ // table football against the bot ends by itself; two people; standing up
  const o = G.foos[0]; arc(a, { g: 'foos', i: 0, a: 'sit', k: 0 }); assert.equal(o.phase, 'play');
  for (let i = 0; i < 6000 && o.phase === 'play'; i++) wait(50);
  assert(o.phase === 'show' && Math.max(...o.score) === A.FOOS_WIN, `score ${o.score}`);
  go(b, -31, 38); arc(b, { g: 'foos', i: 0, a: 'sit', k: 0 }); assert.equal(o.seats[0], a.id, 'the place is taken'); arc(b, { g: 'foos', i: 0, a: 'sit', k: 1 }); assert.deepEqual(o.seats, [a.id, b.id]);
  arc(a, { g: 'foos', i: 0, a: 'rod', r: 0.5, n: 1 }); assert(o.f.to[0] === 0.5 && o.f.k[0] > 0);
  r.leave(a); people.shift(); assert.equal(o.seats[0], 0); go(b, 0, 0); assert.equal(o.phase, 'idle');
}
{ // nonsense changes nothing
  people.forEach((p, i) => go(p, -30 - i, 31));
  const any = (l) => l[Math.floor(Math.random() * l.length)], junk = [undefined, null, NaN, 1e300, -1, 0, 1, 1.5, 'x', {}, [], '__proto__'];
  for (let i = 0; i < 20000; i++) { const m = { g: any(['ball', 'dart', 'bowl', 'foos', 'best', 'room', '__proto__', 5]), i: any([0, 1, 2, ...junk]), a: any(['join', 'start', 'leave', 'throw', 'sit', 'rod', null]) }; for (const k of ['x', 'y', 'z', 'yaw', 'pitch', 'k', 'u', 'v', 'r', 's', 'n']) m[k] = any([...junk, Math.random()]); arc(any(people), m); if (i % 3 === 0) wait(50); }
  wait(200000);
  for (const g of ['dart', 'bowl']) for (const o of G[g]) assert(['idle', 'show', 'join'].includes(o.phase), `${g} hangs in ${o.phase}`);
  for (const p of people) assert(Number.isInteger(p.coins) && p.coins >= 0);
  for (const o of G.foos) assert(o.f.r.every(Number.isFinite) && (!o.f.b || o.f.b.every(Number.isFinite)));
}
console.log('arcade: all checks passed');
process.exit();
