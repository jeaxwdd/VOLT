// What a player carries, the keys, knives on the server, coins for friends, prizes on courses
import assert from 'node:assert/strict';
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'en' }, configurable: true });
globalThis.document = { documentElement: { lang: 'en' } };

const { cleanLoadout, slotOf, weaponDef, WEAPON_DEFINITIONS } = await import('../src/weapons/WeaponDefinitions.js');
const { DAMAGE, FIRE_RPM, GUN_ORDER } = await import('../shared/maps.mjs');
const knives = { karambit: 1, tanto: 1 };
assert.deepEqual(cleanLoadout(null, knives), { main: 'ak47', side: 'deagle', knife: 'karambit' });
assert.deepEqual(cleanLoadout({ main: 'usps', side: 'awp', knife: 'constructor' }, knives), { main: 'ak47', side: 'deagle', knife: 'karambit' });
assert.deepEqual(cleanLoadout({ main: 'awp', side: 'glock', knife: 'tanto' }, knives), { main: 'awp', side: 'glock', knife: 'tanto' });
for (const id of Object.keys(DAMAGE)) assert(weaponDef(id) && FIRE_RPM[id], id);
assert(GUN_ORDER.every(id => WEAPON_DEFINITIONS[id]) && slotOf('knife') === 'knife');

const K = await import('../src/core/keys.js');
assert.equal(K.gameKey('KeyW'), 'KeyW'); assert.equal(K.gameKey('ArrowUp'), 'ArrowUp');
assert.equal(K.assign('KeyV', 'KeyN'), ''); assert.equal(K.gameKey('KeyN'), 'KeyV'); assert.equal(K.gameKey('KeyV'), '');
assert.equal(K.assign('KeyV', 'KeyE'), 'KeyE'); assert.equal(K.gameKey('KeyN'), 'KeyE'); assert.equal(K.gameKey('KeyE'), 'KeyV'); // changed places
assert.equal(K.keyed('V look   E or click   WASD move   Every 5', s => s), 'E look   N or click   W A S D move   Every 5');
assert.equal(K.assign('KeyV', 'KeyV'), ''); assert(!K.isMoved('KeyV') && K.isMoved('KeyE')); // one key back
assert.equal(K.assign('KeyE', 'KeyE'), ''); assert(!K.anyMoved());
K.assign('KeyW', 'KeyS'); K.assign('KeyS', 'KeyA'); K.assign('Space', 'Mouse4');
const ids = Object.values(K.KEY_GROUPS).flatMap(Object.keys); assert.equal(new Set(ids.map(K.keyOf)).size, ids.length); assert.equal(new Set(ids.map(id => K.gameKey(K.keyOf(id)))).size, ids.length);
assert.equal(K.assign('KeyW', 'Escape'), ''); K.resetKeys(); assert(!K.anyMoved());

// H was free before there were dances: whoever put something else on it keeps that, and all other changes
(await import('../src/core/SettingsManager.js')).settingsManager.set('keys', { KeyV: 'KeyH', KeyW: 'KeyS', KeyS: 'KeyW' });
const K2 = await import('../src/core/keys.js?saved');
assert.deepEqual(['KeyV', 'KeyH', 'KeyW'].map(K2.keyOf), ['KeyH', 'KeyV', 'KeyS']);

const { Room, PROTOCOL } = await import('../server/room.mjs');
const { PAY } = await import('../shared/casino.mjs');
let now = 1e6; const r = new Room({ name: 'R', now: () => now }), say = [];
r.now = () => now;
const join = (name, coins) => { const p = r.join({ readyState: 1, bufferedAmount: 0, close() {}, terminate() {}, send: (d) => say.push([name, JSON.parse(d)]) }, { v: PROTOCOL, name, wallet: { coins, xp: 1e8, own: [], wear: {} } }); now += 5000; return p; };
const a = join('A', 1000), b = join('B', 0);
a.zone = 'casino';
const send = (n, id = b.id) => r.message(a, { t: 'cas', g: 'send', id, n });
send(-5); send(1.5); send(5000); send(10, a.id); send(10, 999); assert(a.coins === 1000 && b.coins === 0);
send(300); assert(a.coins === 700 && b.coins === 300, 'coins sent');
a.zone = 'hall'; send(300); assert.equal(a.coins, 700);

// a knife: only close, more from behind
r.phase = 'live'; r.mode = 'gungame';
const fight = (w, from, yaw, gun = '') => { r.gunFor = () => gun; Object.assign(a, { alive: true, spec: false, spawnedAt: 0, pos: [0, 0, from, 0, 0], lastHit: 0 }); Object.assign(b, { alive: true, spec: false, spawnedAt: 0, hp: 100, pos: [0, 0, 0, yaw, 0] }); now += 10000; r.kill = () => {}; r.hit(a, { id: b.id, w }); return b.hp; };
assert.equal(fight('knife', 2, Math.PI), 60, 'cut from the front'); assert.equal(fight('knife', 2, 0), 20, 'cut into the back'); assert.equal(fight('stab', 2, 0), 0);
assert.equal(fight('knife', 5, 0), 100, 'too far'); assert.equal(fight('knife', 2, Math.PI, 'awp'), 60, 'next to a gun the mode gives'); assert.equal(fight('ak47', 2, 0, 'awp'), 100);

// the fastest on a course
r.phase = 'live'; r.mode = 'parkour'; r.teamScore = null; const had = [a.coins, b.coins];
a.ft = 30000; b.ft = 20000; r.finish(); assert.deepEqual([a.coins - had[0], b.coins - had[1]], [PAY.podium[1], PAY.podium[0]]);
console.log('loadout: all checks passed');
process.exit();
