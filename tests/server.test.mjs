// Plays the real server with fake players over real sockets.
import assert from 'node:assert';
import WebSocket from 'ws';
import { startServer, PROTOCOL } from '../server/server.mjs';
import { Room } from '../server/room.mjs';
import { runBots, gridFor, spotAt, findPath } from '../server/bots.mjs';
import { MAPS, mapsFor, LEVELS, GUN_ORDER } from '../shared/maps.mjs';
import { laneMap, BOOTHS, AIM_TIME } from '../shared/freeroom.mjs';

const s = await startServer({ port: 0, name: 'test', password: 'pw', hostKey: 'KEY', maxPlayers: 3 });
const { room } = s;
room.pick = 'vote';
let skew = 0; // fast-forward the room clock instead of waiting
room.now = () => Date.now() + skew;
const wait = (ms = 60) => new Promise(r => setTimeout(r, ms));
const skip = async (ms) => { skew += ms; for (const p of room.players.values()) Object.assign(p, { seen: room.now(), poseAt: room.now(), base: Infinity }); await wait(120); };
const get = (c) => room.players.get(c.id);

async function join(name, extra = {}, opts = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${s.port}`, opts);
  const c = { ws, log: [], room: null, id: 0, life: 0, send: (m) => ws.send(JSON.stringify(m)) };
  ws.on('message', d => {
    const m = JSON.parse(d);
    c.log.push(m);
    if (m.t === 'room') c.room = m;
    if (m.t === 'welcome') c.id = m.id;
    if (m.t === 'spawn' && m.id === c.id) c.life = m.life;
  });
  await new Promise(r => { ws.on('open', r); ws.on('error', () => { c.failed = true; r(); }); });
  if (!c.failed) c.send({ t: 'hello', v: PROTOCOL, name, pass: 'pw', ...extra });
  await wait();
  return c;
}

// a dropped connection is no advantage: late hits do not count, and moves made meanwhile are taken back
{
  const r = new Room({}), out = [];
  let now = 1e6;
  r.now = () => now;
  const sock = (log) => ({ readyState: 1, bufferedAmount: 0, send: (s) => log?.push(JSON.parse(s)), close() {}, terminate() {} });
  const p = r.join(sock(out), { v: PROTOCOL, name: 'P' }), q = r.join(sock(), { v: PROTOCOL, name: 'Q' });
  r.mode = 'ffa'; r.map = 'depot'; r.startMatch();
  const step = (ms) => { now += ms; q.seen = now; r.tick(); };
  const pose = (x, sent = now) => r.message(p, { t: 's', c: sent - 5e5, l: p.life, p: [x, 0, 0, 0, 0] });
  p.pos = [0, 0, 0];
  for (let i = 0; i < 100; i++) { step(50); pose(0); }
  const shot = (sent) => r.message(p, { t: 'hit', id: q.id, w: 'mp9', c: sent - 5e5 });
  const cut = now;
  step(1000);
  assert(p.lag && !q.lag, 'the others see who is cut off');
  shot(cut + 100);
  assert.equal(q.hp, 100, 'a hit from before the drop is refused');
  const life = p.life;
  pose(3, cut + 100); pose(9);
  assert.equal(p.pos[0], 0, 'no moving while cut off');
  assert(p.life === life + 1 && out.at(-1).t === 'back', 'the player is put back');
  step(50); pose(0.3); step(50); pose(0.6); shot(now);
  assert(p.pos[0] === 0.6 && !p.lag && q.hp < 100, 'everything is normal again afterwards');
  step(8100);
  assert(!r.players.has(p.id), 'gone for good after 8 s');
}

// pushing friends: only on a checkpoint platform, only close, not again and again
{
  const r = new Room({}), out = [];
  let now = 1e6;
  r.now = () => now;
  const sock = (log) => ({ readyState: 1, bufferedAmount: 0, send: (s) => log?.push(JSON.parse(s)), close() {}, terminate() {} });
  const p = r.join(sock(out), { v: PROTOCOL, name: 'P' }), q = r.join(sock(), { v: PROTOCOL, name: 'Q' });
  const lane = laneMap('west', 'rookie', 'normal'), b = lane.path.find(s => s.push).box, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
  const go = (a, ...at) => { now += 20; r.message(a, { t: 's', c: now - 5e5, l: a.life, p: [...at, 0, 0] }); };
  const push = (a, v) => { const n = out.filter(m => m.t === 'push').length; r.message(a, { t: 'push', id: v.id }); return out.filter(m => m.t === 'push').length > n; };
  go(p, ...lane.start); go(q, ...lane.start);
  assert(!push(p, q), 'the start is no pushing place');
  go(p, x, b.y1, z); assert(!push(p, q), 'too far away');
  go(q, x + 1, b.y1, z);
  assert(push(p, q)); const m = out.findLast(o => o.t === 'push');
  assert(m.id === q.id && m.by === p.id && m.x === 1 && m.z === 0, 'away from the pusher');
  now += 1300; assert(!push(p, q), 'a moment of peace for whoever was pushed'); assert(push(q, p));
  now += 600; assert(push(p, q)); assert(!push(p, p));
  r.message(p, { t: 'push', id: 'x' }); r.message(p, { t: 'push' });
  for (const id in MAPS) if (MAPS[id].path) assert(MAPS[id].path.filter(s => s.push).length >= 3, `${id} has too few pushing places`);
}

// Free Room: a run, an aim round and a course change at the same time, and nobody disturbs the others
{
  const r = new Room({}), out = [];
  let now = 1e6;
  r.now = () => now;
  const sock = (log) => ({ readyState: 1, bufferedAmount: 0, send: (s) => log?.push(JSON.parse(s)), close() {}, terminate() {} });
  const run = r.join(sock(), { v: PROTOCOL, name: 'Run' }), aim = r.join(sock(out), { v: PROTOCOL, name: 'Aim' });
  const go = (p, x, y, z) => { now += 20; r.message(p, { t: 's', c: now - 5e5, l: p.life, p: [x, y, z, 0, 0] }); };
  const tick = (ms) => { now += ms; run.seen = aim.seen = now; r.tick(); };
  r.message(aim, { t: 'lane', side: 'west', map: 'helix', level: 'hard' });
  assert.deepEqual(r.lanes.west, { map: 'helix', level: 'hard' });
  const lane = laneMap('west', 'helix', 'hard');
  go(run, ...lane.start); assert(run.zone === 'west' && !run.start);
  r.message(aim, { t: 'lane', side: 'west', map: 'rookie' });
  assert(r.lanes.west.map === 'helix' && out.at(-1).args[0] === 'Run', 'nobody changes the course under a runner');
  for (const bad of [{ side: 'east', map: 'depot' }, { side: 'east', level: 'toString' }, { side: '__proto__', map: 'helix' }]) r.message(aim, { t: 'lane', ...bad });
  assert.deepEqual(r.lanes.east, { map: 'skyline', level: 'normal' });
  // aim round meanwhile
  r.message(aim, { t: 'aim', i: 1 }); assert.equal(r.booths[1].by, 0, 'not from the hall');
  go(aim, BOOTHS[1], 0, -28);
  r.message(aim, { t: 'booth', i: 1, drill: 'grid', level: 'easy' }); r.message(aim, { t: 'aim', i: 1 });
  assert(r.booths[1].by === aim.id && r.targets.size === 3);
  for (let k = 0; k < 5; k++) { tick(100); r.message(aim, { t: 'shoot', e: [0, 0, 0], w: 'ak47' }); r.message(run, { t: 'thit', i: [...r.targets.keys()][0] }); r.message(aim, { t: 'thit', i: [...r.targets.keys()][0] }); }
  assert(r.booths[1].score === 5 && r.targets.size === 3, 'only the owner scores');
  // the run
  lane.checkpoints.forEach((c, i) => { go(run, c.x, c.y, c.z); r.message(run, { t: 'cp', i }); });
  assert(run.cp === lane.checkpoints.length && r.records['helix/hard'].name === 'Run');
  for (let k = 0; k < AIM_TIME * 10 + 5; k++) tick(100);
  assert(r.booths[1].by === 0 && r.targets.size === 0 && r.aimBest['grid/easy'].score === 5);
  assert(out.some(m => m.t === 'aimdone' && m.best && m.hit === 100));
  // drills where targets vanish keep going; leaving the range ends the round
  r.message(aim, { t: 'booth', i: 1, drill: 'reflex' }); r.message(aim, { t: 'aim', i: 1 });
  const seen = [...r.targets.keys()][0]; tick(1600); assert(r.targets.size === 1 && !r.targets.has(seen));
  go(aim, 0, 0, 0); assert(r.booths[1].by === 0 && r.targets.size === 0);
  // the match starts for everybody and brings everybody back
  r.message(aim, { t: 'start' }); assert.equal(r.phase, 'lobby', 'only the host starts');
  r.message(run, { t: 'vote', kind: 'mode', id: 'parkour' }); r.message(run, { t: 'vote', kind: 'level', id: 'hard' }); r.message(run, { t: 'start' });
  tick(5100); assert(r.phase === 'live' && r.mapDef !== MAPS[r.map] && r.level === 'hard');
  r.message(run, { t: 'leavematch' }); assert(r.phase === 'lobby' && run.zone === 'hall');
  r.leave(aim); r.leave(run);
}

// joining
assert((await join('x', { pass: 'no' })).log[0].text.includes('password'));
assert((await join('x', { v: 99 })).log[0].text.includes('version'));
assert((await join('x', {}, { origin: 'https://evil.example' })).failed, 'foreign website must be refused');
const a = await join('Ana'), b = await join('Ana'), h = await join('Host', { key: 'KEY' });
await wait();
assert.equal(h.room.players[1].name, 'Ana 2');
assert.equal(h.room.host, h.id, 'room creator is host');
assert((await join('late')).log[0].text.includes('full'));

// votes: majority picks the mode, map must fit the mode
a.send({ t: 'vote', kind: 'mode', id: 'duel' }); b.send({ t: 'vote', kind: 'mode', id: 'duel' });
h.send({ t: 'vote', kind: 'mode', id: 'parkour' });
await wait(120);
assert.equal(room.mode, 'duel');
assert(MAPS[room.map].modes.includes('duel'));
a.send({ t: 'vote', kind: 'map', id: 'rookie' }); a.send({ t: 'vote', kind: 'mode', id: '__proto__' });
b.send({ t: 'vote', kind: 'map', id: 'columns' });
await wait(120);
assert.equal(room.map, 'columns');
a.send({ t: 'ready' }); await wait();
assert.equal(room.phase, 'lobby');
b.send({ t: 'ready' }); await wait();
assert.equal(room.phase, 'starting');
await skip(5100);
assert.equal(room.phase, 'live');
assert(get(h).spec, 'third player watches the duel');

// duel: no damage while frozen, three 45-damage hits kill
a.send({ t: 'hit', id: b.id, w: 'deagle' }); await wait();
assert.equal(get(b).hp, 100, 'no damage before the round starts');
await skip(3500);
for (let i = 0; i < 2; i++) { a.send({ t: 'hit', id: b.id, w: 'deagle' }); await wait(180); }
assert.equal(get(b).hp, 10);
a.send({ t: 'hit', id: b.id, w: 'deagle' }); a.send({ t: 'hit', id: b.id, w: 'deagle' }); await wait();
assert(!get(b).alive);
assert.equal(get(a).score, 1);
for (let r = 0; r < 4; r++) { await skip(2300); await skip(2000); b.send({ t: 'fell' }); await wait(); }
assert.equal(room.phase, 'end');
assert.equal(room.result.title, '{0} wins');
assert.equal(room.result.name, 'Ana');
assert.equal([...room.players.keys()].at(-1), b.id, 'loser goes to the back of the line');

// everyone votes rematch -> straight into the next match with the waiting player
for (const c of [a, b, h]) c.send({ t: 'end', id: 'again' });
await wait(120);
assert.equal(room.phase, 'live');
assert(!get(h).spec && get(b).spec);
a.send({ t: 'leavematch' }); b.send({ t: 'leavematch' }); await wait();
assert.equal(room.phase, 'lobby', 'majority can return to the room');

// host picks
h.send({ t: 'pick', id: 'host' }); await wait();
a.send({ t: 'vote', kind: 'mode', id: 'koth' }); await wait();
assert.notEqual(room.mode, 'koth');
async function play(mode, map) {
  if (room.phase !== 'lobby') { h.send({ t: 'leavematch' }); await wait(); }
  h.send({ t: 'vote', kind: 'mode', id: mode }); h.send({ t: 'vote', kind: 'map', id: map }); h.send({ t: 'start' });
  await wait();
  await skip(5100);
  await skip(3100);
  assert.equal(room.phase, 'live', mode);
  assert.equal(room.map, map);
}

// parkour: checkpoints in order and only when standing there
await play('parkour', 'rookie');
a.send({ t: 'cp', i: 0 }); await wait();
assert.equal(get(a).cp, 0, 'too far away');
for (const [i, c] of MAPS.rookie.checkpoints.entries()) {
  a.send({ t: 's', c: 1, l: a.life, p: [c.x, c.y, c.z, 0, 0] });
  a.send({ t: 'cp', i });
  await wait();
}
assert(get(a).ft > 0);
assert.equal(room.records['rookie/normal'].name, 'Ana');

// zone: scores alone, nothing while contested
await play('koth', 'courtyard');
a.send({ t: 's', c: 1, l: a.life, p: [0, 0, 1, 0, 0] }); await wait();
await skip(1000); await skip(1000);
assert(get(a).score >= 2);
b.send({ t: 's', c: 1, l: b.life, p: [1, 0, 1, 0, 0] }); await wait();
const held = get(a).score;
await skip(1000); await skip(1000);
assert.equal(get(a).score, held);

// gun game forces the gun
await play('gungame', 'depot'); await skip(1500);
a.send({ t: 'hit', id: b.id, w: 'awp' }); await wait();
assert.equal(get(b).hp, 100);
for (let i = 0; i < 6; i++) { a.send({ t: 'hit', id: b.id, w: 'mp9' }); await wait(70); }
assert.equal(get(a).score, 1);
assert.equal(room.gunFor(get(a)), GUN_ORDER[1]);

// teams: no friendly fire
await play('tdm', 'depot'); await skip(1500);
const [m1, m2] = room.list().filter(p => p.team === 1);
[a, b, h].find(c => c.id === m1.id).send({ t: 'hit', id: m2.id, w: 'awp' }); await wait();
assert.equal(m2.hp, 100);

// aim race: a target counts once
await play('aimrace', 'range');
const [first, ...others] = room.targets.keys();
assert.equal(others.length, 5);
a.send({ t: 'thit', i: first }); b.send({ t: 'thit', i: first }); await wait();
assert.equal(get(a).score + get(b).score, 1);
await skip(61000);
assert.equal(room.phase, 'end');

// garbage does not hurt anyone; too few players ends the match; leaving empties the room
await play('ffa', 'depot'); await skip(1500);
for (const junk of ['{', 'null', '[]', '{"t":"s","p":[1]}', `{"t":"hit","id":${b.id},"w":"constructor"}`, `{"t":"kick","id":${b.id}}`]) a.ws.send(junk);
await wait();
assert.equal(room.players.size, 3);
assert.equal(get(b).hp, 100);
a.ws.close(); h.ws.close(); await wait(150);
assert.equal(room.phase, 'end');
assert.equal(room.host, b.id, 'host role moves on');
b.ws.close(); await wait(100);
assert.equal(room.phase, 'lobby');
assert.equal(room.players.size, 0);
await s.close();


// ---------- teams of any size, bots, watching ----------
{
  const s2 = await startServer({ port: 0, name: 'bots', maxPlayers: 4, hostKey: 'K' }), r = s2.room;
  let ahead = 0;
  r.now = () => Date.now() + ahead;
  const later = async (ms) => { ahead += ms; for (const p of r.players.values()) p.seen = r.now(); await wait(120); };
  const open = async (name) => {
    const ws = new WebSocket(`ws://127.0.0.1:${s2.port}`), c = { ws, log: [], send: (m) => ws.send(JSON.stringify(m)) };
    ws.on('message', d => { const m = JSON.parse(d); c.log.push(m); if (m.t === 'welcome') c.id = m.id; });
    await new Promise(ok => ws.on('open', ok));
    c.send({ t: 'hello', v: PROTOCOL, name, key: name === 'One' ? 'K' : '' });
    await wait();
    return c;
  };
  const one = await open('One'), two = await open('Two');
  one.send({ t: 'pick', id: 'host' }); one.send({ t: 'vote', kind: 'mode', id: 'duel' });
  const teams = () => [1, 2].map(t => r.active().filter(p => p.team === t).map(p => p.bot ? 'b' : 'h').sort().join(''));
  const start = async (size) => {
    if (r.phase !== 'lobby') { one.send({ t: 'leavematch' }); await wait(); }
    one.send({ t: 'vote', kind: 'size', id: size }); one.send({ t: 'start' });
    await wait(); await later(5100);
    assert.equal(r.phase, 'live', size);
  };
  for (const [size, want] of [['1v1', ['h', 'h']], ['1v2', ['h', 'bh']], ['1v3', ['h', 'bbh']], ['2v2', ['bh', 'bh']], ['2v3', ['bh', 'bbh']], ['4v4', ['bbbh', 'bbbh']]]) {
    await start(size);
    assert.deepEqual(teams(), want, size);
  }
  one.send({ t: 'leavematch' }); await wait();
  assert.equal(r.list().length, 2, 'bots leave with the match');
  one.send({ t: 'vote', kind: 'size', id: '9v9' }); one.send({ t: 'vote', kind: 'toString', id: 'x' }); await wait();
  assert.equal(r.size, '4v4');

  // together against bots, by choosing the same side; then one only watches from behind the glass
  one.send({ t: 'side', id: 2 }); two.send({ t: 'side', id: 2 }); await wait();
  await start('2v2');
  assert.deepEqual(teams(), ['bb', 'hh']);
  one.send({ t: 'leavematch' }); await wait();
  two.send({ t: 'side', id: 3 }); await wait();
  await start('1v1');
  const watcher = r.players.get(two.id);
  assert(watcher.spec && watcher.pos[1] >= 1.5, 'watcher stands in the viewing room');
  assert.deepEqual(teams(), ['b', 'h']);
  one.log.length = 0;
  two.send({ t: 's', c: 1, l: watcher.life, p: [1, 3, 20, 0, 0] }); await wait();
  assert(one.log.some(m => m.t === 's' && m.id === two.id), 'the fighters see who is watching');
  two.send({ t: 'hit', id: one.id, w: 'awp' }); await wait();
  assert.equal(r.players.get(one.id).hp, 100, 'spectators cannot shoot');
  // the fighter leaves: the watcher asked not to play, so a bot takes over and the match goes on
  one.ws.close(); await wait(150);
  assert.equal(r.phase, 'live');
  assert.deepEqual(teams(), ['b', 'b']);
  two.ws.close(); await wait(150);
  assert.equal(r.players.size, 0);
  await s2.close();
}

// ---------- bots play whole matches on every map ----------
for (const map of mapsFor('duel')) {
  const g = gridFor(map), at = (p) => spotAt(g, p[0], p[1], p[2], 1);
  for (const p of map.spawns) assert(findPath(g, at(map.spawns[0]), at(p)) && findPath(g, at(p), at(map.spawns[0])), `${map.id}: no way to spawn ${p}`);
  if (map.zone) assert(findPath(g, at(map.spawns[0]), at([map.zone.x + 1, map.zone.y, map.zone.z + 3])) , `${map.id}: no way to the zone`);
}
for (const [mode, map, skill] of [...mapsFor('duel').map(m => ['duel', m.id, 'normal']), ['ffa', 'rooftops', 'hard'], ['tdm', 'lanes', 'easy'], ['gungame', 'depot', 'normal'], ['sniper', 'temple', 'normal'], ['koth', 'pit', 'normal']]) {
  const r = new Room();
  let now = 0, falls = 0, kills = 0;
  r.now = () => now;
  const eye = r.add({ readyState: 0, close() {} }, 'Eye', { side: 3 });
  Object.assign(r, { mode, map, skill, size: '2v2', bots: '6', pick: 'host' });
  const kill = r.kill.bind(r);
  r.kill = (v, by, w) => { kills++; if (w === 'fall') falls++; kill(v, by, w); };
  r.startMatch();
  while (r.phase === 'live') { now += 16; eye.seen = now; if (now % 48 === 0) r.tick(); runBots(r, now); }
  console.log(`bots ${mode} on ${map} (${skill}): ${Math.round(now / 1000)} s, ${kills} kills, ${falls} falls, ${r.result.why || r.result.title}`);
  assert(kills >= 10, `${mode} on ${map}: bots hardly fight`);
  assert(falls <= kills * 0.15, `${mode} on ${map}: bots keep falling off`);
}
console.log('server: all checks passed');
process.exit();
