// Zombies: they find their way on every map, waves come and go, and the match ends the right way.
import assert from 'node:assert';
import { Room, PROTOCOL } from '../server/room.mjs';
import { runBots } from '../server/bots.mjs';
import { mapsFor, WAVE, MODES } from '../shared/maps.mjs';
import { ITEMS } from '../shared/casino.mjs';

function start(map, names = ['A']) {
  const r = new Room({}); let now = 1e6;
  r.now = () => now;
  const people = names.map(name => {
    const log = [], p = r.join({ readyState: 1, bufferedAmount: 0, send: (s) => log.push(JSON.parse(s)), close() {}, terminate() {} }, { v: PROTOCOL, name, wallet: { coins: 0 } });
    p.log = log;
    return p;
  });
  r.mode = 'zombies'; r.map = map; r.startMatch();
  const step = (ms) => { for (let t = 0; t < ms; t += 50) { now += 50; for (const p of people) p.seen = now; r.tick(); runBots(r, now); } };
  return { r, people, step, got: (p, t) => p.log.filter(m => m.t === t) };
}
const PERCHES = [['depot', -7.5, 1.2, 8.5], ['port', 2, 1.2, -3], ['palace', 12.5, 1.2, 12.5]];
const zombies = (r) => r.list().filter(p => p.zombie);

// Nobody can hide by standing still, wherever the match starts
let slowest = 0;
for (const { id } of mapsFor('zombies')) {
  const { r, people: [p], step, got } = start(id);
  assert.equal(p.team, 1); assert(!zombies(r).some(z => z.alive), 'nobody there before the first wave');
  let s = 0;
  while (r.phase === 'live' && s < 150) { step(1000); s++; }
  assert.equal(r.phase, 'end', `${id}: the zombies never came`);
  assert.equal(r.result.title, 'The zombies got you in wave {0}');
  assert.equal(r.result.order.length, 1, 'no zombies in the list');
  assert(got(p, 'hurt').every(h => h.d === WAVE.hurt(1, 'normal')), 'claws, not knives');
  slowest = Math.max(slowest, s);
}

// On top of a crate nobody is safe either: they leap up
for (const [map, x, y, z] of PERCHES) {
  const { r, people: [p], step } = start(map);
  let s = 0;
  while (r.phase === 'live' && s < 120) { for (let i = 0; i < 10; i++) { p.pos = [x, y, z, 0, 0]; step(100); } s++; }
  assert.equal(r.phase, 'end', `${map}: safe on the crate at ${x}, ${z}`);
}

// Two players: one falls, the other finishes the wave, both go on; ten waves are the end
{
  const { r, people: [a, b], step, got } = start('depot', ['A', 'B']);
  r.casino.give(a, 0, '');
  step(5200);
  assert.equal(r.wave.n, 1);
  r.kill(b, null, 'fall');
  for (let n = 1; n <= 10; n++) {
    assert.equal(r.wave.n, n);
    let shot = 0;
    for (let guard = 0; r.phase === 'live' && !r.wave.at && guard < 900; guard++) {
      a.hp = 100;
      for (const z of zombies(r)) if (z.alive) { assert(z.hp <= 200 && ITEMS[z.wear.char] && (!z.wear.outfit || ITEMS[z.wear.outfit]?.slot === 'outfit')); r.kill(z, a, 'ak47'); shot++; }
      step(50);
      if (n === 1 && guard < 5) assert(!b.alive, 'out until the wave is over');
    }
    assert.equal(shot, WAVE.size(n, 2), `wave ${n}`);
    if (n < 10) { assert(b.alive && b.hp === 100, 'back for the next one'); step(WAVE.rest + 100); }
  }
  assert.equal(r.phase, 'end');
  assert.equal(r.result.title, 'You survived all waves');
  assert.deepEqual(got(a, 'wave').filter(m => m.done).map(m => m.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert(a.coins > b.coins && b.coins > 1000 && got(a, 'level').length > 0, 'paid, and it counts for the level');
  const before = got(b, 'dance').length;
  r.toLobby();
  assert(!r.list().some(p => p.bot) && !r.wave);
  r.message(a, { t: 'dance', on: true });
  assert.equal(got(b, 'dance').length, before + 1); assert.equal(got(b, 'dance').at(-1).d, 'wave');
}

// No dancing in a fight
{
  const { r, people: [a], got } = start('depot');
  r.message(a, { t: 'dance', on: true });
  assert.equal(got(a, 'dance').length, 0);
}
assert.equal(MODES.zombies.limit, 10);
console.log(`zombies: all checks passed (longest hunt ${slowest} s)`);
