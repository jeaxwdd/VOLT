// Sounds get quieter, duller and move to the side they come from
import assert from 'node:assert/strict';
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { placeSound } = await import('../src/audio/SoundEngine.js');
const ears = { x: 0, y: 1.6, z: 0, yaw: 0 }, at = (x, z, near = 12, wall) => placeSound(ears, { x, y: 1.6, z }, near, wall);
let last = at(0, -0.5); assert(last.volume > 0.98);
for (const d of [2, 5, 10, 20, 40, 80]) { const p = at(0, -d); assert(p.volume < last.volume && p.freq <= last.freq, 'further is quieter ' + d); last = p; }
assert(Math.abs(at(0, -12).volume - 0.5) < 1e-9 && last.volume > 0.02 && at(0, -80, 4).volume < 0.02);
assert(at(10, 0).pan > 0.8 && at(-10, 0).pan < -0.8 && Math.abs(at(0, -10).pan) < 1e-9 && at(0.2, 0).pan < 0.1); // looking along -z, +x is right
assert(placeSound({ ...ears, yaw: Math.PI / 2 }, { x: 0, y: 1.6, z: -10 }, 12).pan > 0.8); // turned left: it is on the right now
assert(at(0, 10).freq < at(0, -10).freq, 'behind you is duller'); assert(at(0, -10, 12, true).volume < at(0, -10).volume && at(0, -3, 12, true).freq <= 1300);
console.log('sound: all checks passed');
process.exit();
