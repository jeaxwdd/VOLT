// Every game must be fair: what comes back on average stays between 94 and 99 percent, and money never appears from nowhere.
import assert from 'node:assert';
import * as C from '../shared/casino.mjs';
import { LOBBY, zoneOf } from '../shared/freeroom.mjs';
import { newBody, stepPlayer, blocked } from '../shared/physics.mjs';

const N = 400000, show = (name, v) => console.log(`${name}: ${(v * 100).toFixed(1)} %`);
const fair = (name, v, lo = 0.945, hi = 0.99) => { show(name, v); assert(v > lo && v < hi, `${name} returns ${v}`); };
// exact where that is easy
for (const k of ['red', 'odd', 'low', 'd2', 'c3', 'n0', 'n17']) assert(Math.abs([...Array(37).keys()].reduce((s, n) => s + C.ROUNDS.roulette.pay(k, n), 0) / 37 - 36 / 37) < 1e-9, k);
assert(C.FIELDS.length === 50 && new Set(C.POCKETS).size === 37);
for (const x of [2, 4, 8, 12, 24, 48]) assert.equal(C.FIELDS.filter(f => f === x).length * x, 48, `wheel x${x}`);
{
  let sum = {}; for (let a = 1; a < 7; a++) for (let b = 1; b < 7; b++) for (const k in C.DICE_PAY) sum[k] = (sum[k] || 0) + C.ROUNDS.dice.pay(k, [a, b]) / 36;
  for (const k in sum) fair(`dice ${k}`, sum[k]);
}
C.HORSES.forEach((h, i) => fair(`horse ${h.name}`, h.p * h.pay));
assert(Math.abs(C.HORSES.reduce((s, h) => s + h.p, 0) - 1) < 1e-9);
{ const b = [1, 12, 66, 220, 495, 792, 924, 792, 495, 220, 66, 12, 1]; fair('plinko', C.PLINKO.reduce((s, m, i) => s + m * b[i] / 4096, 0)); }
// played
const mean = (f, n = N) => { let s = 0; for (let i = 0; i < n; i++) s += f(); return s / n; };
fair('slots', mean(() => C.spinSlots().pay, 3e6), 0.95, 0.985);
{ const hits = mean(() => (C.spinSlots().pay > 0 ? 1 : 0)); show('slots, spins that pay', hits); assert(hits > 0.37 && hits < 0.42); }
for (const x of [1.1, 1.5, 3, 10]) fair(`crash, out at ${x}`, mean(() => (C.crashPoint() >= x ? x : 0), 2e6), 0.975, 1);
assert(C.crashPoint(() => 0) === 1 && C.crashPoint(() => 0.99999999) === 100);
for (const k of ['player', 'banker', 'tie']) { let s = 0; for (let i = 0; i < 60000; i++) s += C.ROUNDS.baccarat.pay(k, C.ROUNDS.baccarat.draw(Math.random)); fair(`baccarat ${k}`, s / 60000, k === 'tie' ? 0.9 : 0.96, 1.01); }
for (const m of C.MINES) for (const open of [1, 4]) { let p = 1; for (let i = 0; i < open; i++) p *= (25 - m - i) / (25 - i); fair(`mines ${m}, ${open} open`, p * C.minesPay(m, open), 0.95); }
{ // the horse that wins is in front at the end, nobody runs backwards much
  for (let k = 0; k < 200; k++) { const o = C.ROUNDS.horses.draw(Math.random), end = C.HORSES.map((_, i) => C.horseAt(o, i, 1)); assert(end.indexOf(Math.max(...end)) === o.order[0] && Math.max(...end) <= 1.001); }
}
{ // video poker: the paytable, and a simple way to play that already gets most of it back
  const h = (s) => s.split(' ').map(c => 'A23456789TJQK'.indexOf(c[0]) + 13 * 'shdc'.indexOf(c[1])), name = (s) => C.POKER[C.pokerHand(h(s))]?.[0];
  for (const [s, n] of [['As Ks Qs Js Ts', 'Royal flush'], ['9s Ks Qs Js Ts', 'Straight flush'], ['As 2h 3s 4s 5s', 'Straight'], ['As Ah Ad Ac 5s', 'Four of a kind'], ['3s 3h 3d 5c 5s', 'Full house'], ['As 9s 3s 4s 5s', 'Flush'], ['3s 3h 3d 6c 5s', 'Three of a kind'], ['3s 3h 5d 5c 6s', 'Two pairs'], ['Js Jh 5d 4c 6s', 'Jacks or better'], ['Ts Th 5d 4c 6s', undefined], ['Qs Kh As 2c 3s', undefined]]) assert.equal(name(s), n, s);
  const count = (c, f) => c.filter(x => c.filter(y => f(y) === f(x)).length > 1), high = (c) => c.filter(x => [0, 10, 11, 12].includes(C.rank(x)));
  const v = mean(() => {
    const d = C.deck(), c = d.splice(0, 5), pay = C.pokerPay(c); if (pay >= 4) return pay;
    const four = [0, 1, 2, 3].map(s => c.filter(x => C.suit(x) === s)).find(x => x.length === 4), pairs = count(c, C.rank), keep = pairs.length && (pay || !four) ? pairs : four || high(c).slice(0, 2);
    return C.pokerPay([...keep, ...d.splice(0, 5 - keep.length)]);
  }, 6e5);
  fair('video poker, simple play', v, 0.93, 1);
}
{ // blackjack with the hint of the table
  let cards = [];
  const v = mean(() => {
    if (cards.length < 60) cards = C.shoe(); const q = cards, me = [q.pop(), q.pop()], de = [q.pop(), q.pop()]; let n = 1;
    if (C.isNatural(me)) return C.isNatural(de) ? 0 : 1.5; if (C.isNatural(de)) return -1;
    for (;;) { const m = C.bjBest(me, de[0]); if (m === 'stand') break; me.push(q.pop()); if (m === 'double') { n = 2; break; } if (C.handValue(me).sum > 21) break; }
    const a = C.handValue(me).sum; if (a > 21) return -n; while (C.handValue(de).sum < 17) de.push(q.pop()); const b = C.handValue(de).sum; return b > 21 || a > b ? n : a === b ? 0 : -n;
  }, 4e5);
  fair('blackjack with the hint', 1 + v, 0.98, 1.005);
}
{ // hands
  assert.deepEqual(C.handValue([0, 12]), { sum: 21, soft: true }); assert.deepEqual(C.handValue([0, 0, 9]), { sum: 12, soft: false }); assert(C.isNatural([0, 9]) && !C.isNatural([5, 5, 8]));
}
for (const id in C.CASES) { let v = 0; for (let i = 0; i < 1e5; i++) v += C.ITEMS[C.openCase(id)].price; show(`case ${id}, worth of what comes out`, v / 1e5 / C.CASES[id].price); }
assert.deepEqual(C.cleanWallet({ coins: -5, own: ['cap', 'cap', 'x', '__proto__', 7], wear: { hat: 'cap', skin: 'gold' } }), { coins: 0, own: ['cap'], wear: { hat: 'cap' }, xp: 0 });
assert.equal(C.cleanWallet(undefined).coins, C.START_COINS);
{ // levels and the present of the day
  for (let l = 1; l < 200; l++) assert(C.levelOf(C.xpFor(l)) === l && (l === 1 || C.levelOf(C.xpFor(l) - 1) === l - 1), 'level ' + l);
  const w = { coins: 0, xp: 0 }; assert.equal(C.gainXp(w, 149), 0); assert.equal(C.gainXp(w, 1), C.levelPay(2)); assert.equal(w.coins, C.levelPay(2));
  assert.equal(C.gainXp(w, C.xpFor(5) - 150), C.levelPay(3) + C.levelPay(4) + C.levelPay(5), 'several levels at once are all paid');
  let g = C.giftOf(undefined, '2026-12-30'); assert(g.row === 1 && g.coins === 300); assert.equal(C.giftOf(g, '2026-12-30'), null); assert.equal(C.giftOf(g, '2026-12-29'), null, 'clock set back');
  for (const [d, row, n] of [['2026-12-31', 2, 400], ['2027-01-01', 3, 500], ['2027-01-03', 1, 300]]) { g = C.giftOf(g, d); assert(g.row === row && g.coins === n, d); }
  assert.equal(C.giftOf({ day: '2026-12-30', row: 12 }, '2026-12-31').coins, 2000);
}
for (const c of Object.values(C.CASES)) c.odds.forEach((o, r) => assert(!o || Object.values(C.ITEMS).some(i => i.r === r && c.slots.includes(i.slot)), c.name + ' has nothing of rarity ' + r));

// the building: the gates lead into the casino and the game room, every table and wall holds
for (const s of [-1, 1]) {
  const p = newBody(s * C.GATE.x, 0.01, 16);
  for (let t = 0; t < 128 * 3; t++) stepPlayer(p, { x: (s * C.GATE.x - p.x) * 3, z: 1 }, LOBBY.boxes);
  assert(zoneOf(p.x, p.z) === (s > 0 ? 'casino' : 'arcade') && p.y > -0.1, `gate ${s}: stopped at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
}
for (const [x, y, z] of C.CASINO_SPOTS) assert(!blocked(LOBBY.boxes, x, y + 0.01, z), `spot ${x}, ${z}`);
for (const [x, z] of Object.values(C.TABLES)) assert(!blocked(LOBBY.boxes, x, 0.01, z - 1.8));
const shut = [...LOBBY.boxes, { x0: -23, x1: 23, y0: 0, y1: 9, z0: 24, z1: 25 }]; // not back out through a gate
for (let i = 0; i < 40; i++) {
  const p = newBody(0, 0.01, 30.5), a = i / 40 * Math.PI * 2;
  for (let t = 0; t < 128 * 9; t++) stepPlayer(p, { x: Math.cos(a), z: Math.sin(a), jump: true }, shut);
  assert(p.y > -0.1 && zoneOf(p.x, p.z) === 'casino', `fell out of the casino at ${p.x}, ${p.z}`);
}
// four players press everything at random in a real room: coins never appear, vanish or go below zero
{
  const { Room, PROTOCOL } = await import('../server/room.mjs');
  const r = new Room({}), purse = {}, people = [];
  let now = 1e6, spent = 0, seed = 7;
  r.now = () => now;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, any = (a) => a[Math.floor(rnd() * a.length)];
  const join = (name, wallet) => { const p = r.join({ readyState: 1, bufferedAmount: 0, close() {}, terminate() {}, send: (s) => { const m = JSON.parse(s); if (m.t === 'wallet') purse[name] = m; if (m.t === 'cas' && m.g === 'crash') assert(!('point' in m.s), 'the crash point stays secret'); if (m.t === 'cas' && m.g === 'bj' && m.s.phase === 'play') assert(m.s.dealer[1] === -1, 'the hidden card stays hidden'); if (m.t === 'cas' && m.g === 'mines') for (const b of m.s) assert(b.phase === 'over' || !b.bombs.length, 'mines stay hidden'); } }, { v: PROTOCOL, name, wallet }); people.push(p); return p; };
  for (const n of ['A', 'B', 'C', 'D']) join(n, { coins: 200000, own: [], wear: {} });
  assert(purse.A.coins === 200000);
  r.message(people[0], { t: 'cas', g: 'slots', i: 0, n: 100 }); assert(people[0].coins === 200000, 'only inside the casino');
  const go = (p, z) => { now += 20; r.message(p, { t: 's', c: now - 5e5, l: p.life, p: [0, 0, z, 0, 0] }); };
  for (const p of people) go(p, 40);
  const keys = { roulette: ['red', 'n7', 'd1', 'zz'], wheel: ['x2', 'x48'], horses: ['h0', 'h5'], dice: ['under', 'seven', 'double'], baccarat: ['player', 'banker', 'tie'] };
  const moves = [
    () => { const g = any(Object.keys(keys)); return { g, a: any(['bet', 'bet', 'bet', 'clear', 'go']), k: any(keys[g]), n: any(C.CHIPS) }; },
    () => ({ g: 'slots', i: Math.floor(rnd() * 7), n: any(C.CHIPS) }), () => ({ g: 'crash', a: any(['bet', 'out', 'out', 'go']), n: any(C.CHIPS) }), () => ({ g: 'bj', a: any(['bet', 'hit', 'stand', 'double', 'go', 'clear']), n: any(C.CHIPS) }),
    () => ({ g: 'mines', i: Math.floor(rnd() * 2), a: any(['start', 'open', 'open', 'out', 'count']), k: Math.floor(rnd() * 25), n: 100 }), () => ({ g: 'duel', a: any(['open', 'join', 'cancel']), k: 1, n: 500 }), () => ({ g: 'plinko', n: 50 }),
    () => ({ g: 'poker', i: Math.floor(rnd() * 2), a: any(['deal', 'keep', 'draw']), k: Math.floor(rnd() * 6), n: any(C.CHIPS) }), () => ({ g: 'crash', a: 'auto', k: any([0, 1.5, 3, 4, 'x']) }),
    () => ({ g: 'case', id: any(['hats', 'skins', 'style', 'fun', 'nope']) }), () => ({ g: 'shop', a: any(['buy', 'wear']), id: any(Object.keys(C.ITEMS)), k: any(Object.keys(C.SLOTS)) }),
    () => ({ g: any(['slots', 'crash', 'bj', 'mines', 'duel', 'plinko', 'roulette', 'constructor', '__proto__']), a: any(['bet', 'start', 'open', 5, null]), k: any([-1, 1.5, 'red', null, {}]), i: any([-1, 0, 1.5, 'x']), n: any([-100, 0, 0.5, NaN, 1e12, '100', null]) })
  ];
  let turnover = 0;
  for (let i = 0; i < 60000; i++) {
    const p = any(people), had = p.coins;
    r.message(p, { t: 'cas', ...any(moves)() });
    turnover += Math.max(0, had - p.coins);
    now += 40; for (const q of people) { q.seen = now; q.lag = false; assert(Number.isInteger(q.coins) && q.coins >= 0, 'coins ' + q.coins); }
    if (i % 2) r.tick();
    if (i % 997 === 0) { go(p, 0); go(p, 40); }
    for (const q of people) if (q.coins < 20000) q.coins += 200000;
  }
  for (let k = 0; k < 4000; k++) { now += 50; for (const q of people) q.seen = now; r.tick(); } // everything ends by itself
  for (const p of people) assert.equal(r.casino.due(p), 0, 'nothing is left hanging');
  for (const g in keys) assert(r.casino.rounds[g].phase === 'idle' && r.casino.rounds[g].hist.length, g + ' was never played to the end');
  assert(r.casino.bj.phase === 'idle' && r.casino.crash.phase === 'idle' && r.casino.crash.hist.length && turnover > 1e6);
  { const s = people[0].stat; assert(s.Slots[0] > 0 && s['Video Poker'][0] > 0 && s.Crash[0] > 0, 'every bet is counted'); }
  // leaving early costs nothing: what is saved on the player's PC is coins + due
  const a = people[0]; a.coins = 1000; r.message(a, { t: 'cas', g: 'roulette', a: 'bet', k: 'red', n: 100 });
  assert(purse.A.coins === 900 && purse.A.due === 100);
  for (const p of people) r.leave(p);
  const e = join('E', { coins: 0, own: ['cap'], wear: { hat: 'cap' } }); go(e, 40);
  assert(e.wear.hat === 'cap'); r.message(e, { t: 'cas', g: 'help' }); assert.equal(e.coins, C.HELP.coins); r.message(e, { t: 'cas', g: 'shop', a: 'buy', id: 'gold' }); assert(!e.own.includes('gold'));
  // a match begins while the rocket flies: paid what it is worth at that moment
  { const c = r.casino.crash; e.coins = 900; c.phase = 'run'; c.from = now - 5000; c.point = 100; c.at = now + 60000; c.bets = { [e.id]: { n: 100, out: 0, auto: 0 } };
    r.casino.leaveZone(e); assert(c.bets[e.id].out > 1 && e.coins >= 1000, 'the bet of a flying rocket is lost'); }
}
console.log('casino: all checks passed');
process.exit();
