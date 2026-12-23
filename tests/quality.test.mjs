import assert from 'node:assert/strict';
import { AutoQuality, GpuQueue, LEVELS, betterCard } from '../src/core/AutoQuality.js';

const feed = (q, n, ...a) => { for (let i = 0; i < n; i++) q.sample(...a); return q.level; };

assert.equal(feed(new AutoQuality(), 100, 900, 144, 0), 0, 'fast card keeps full quality');
assert.equal(feed(new AutoQuality(), 100, 40, 144, 0), 0, 'slow processor: resolution is left alone');
assert.equal(feed(new AutoQuality(), 2, 40, 144, 1), 0, 'a short dip changes nothing');
assert.equal(feed(new AutoQuality(), 100, 40, 144, 1), LEVELS.length - 1, 'slow card goes down to the last level and stops');

// A card that manages the target at level 1 but not at 0 must not bounce for ever
const q = new AutoQuality();
let changes = 0;
for (let i = 0; i < 1000; i++) if (q.sample(q.level ? 144 : 90, 144, q.level ? 0 : 1)) changes++;
assert.equal(q.level, 1);
assert.equal(changes, 3);

// Queue: frame N waits for frame N-2 and for no other, and never when the card is done
let done = false;
const drawn = [], read = [];
let bound = null, id = 0;
const gpu = new GpuQueue({
  SIGNALED: 1, isContextLost: () => false, createBuffer: () => ({ id: id++ }), bindBuffer: (_, b) => { bound = b; }, bufferData() {}, flush() {},
  readPixels: () => drawn.push(bound.id), fenceSync: () => ({}), deleteSync() {}, getSyncParameter: () => (done ? 1 : 0), getBufferSubData: () => read.push(bound.id)
});
for (let i = 0; i < 4; i++) { gpu.wait(); gpu.push(); }
assert.deepEqual(drawn, [0, 1, 0, 1]);
assert.deepEqual(read, [0, 1]);
done = true;
gpu.wait();
assert.equal(read.length, 2);
// Which card: only speak up when a faster one is really there
const RTX = 'NVIDIA GeForce RTX 3050 Laptop GPU', UHD = 'ANGLE (Intel, Intel(R) UHD Graphics (0x00009A60) Direct3D11 vs_5_0 ps_5_0, D3D11)';
const VEGA = 'ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)';
assert.equal(betterCard(UHD, ['Intel(R) UHD Graphics', RTX]), RTX);
assert.equal(betterCard(VEGA, ['AMD Radeon(TM) Graphics', RTX]), RTX);
assert.equal(betterCard(VEGA, ['AMD Radeon(TM) Graphics', 'AMD Radeon RX 6600M']), 'AMD Radeon RX 6600M');
assert.equal(betterCard(UHD, ['Intel(R) UHD Graphics', 'Microsoft Basic Render Driver']), undefined);
assert.equal(betterCard(`ANGLE (NVIDIA, ${RTX} (0x000025A2) Direct3D11)`, ['Intel(R) UHD Graphics', RTX]), undefined);
assert.equal(betterCard('ANGLE (AMD, AMD Radeon RX 6700 XT (0x000073DF) Direct3D11)', ['AMD Radeon RX 6700 XT', RTX]), undefined);
console.log('quality: all checks passed');

// The button "Improve my FPS"
import { findFastest, slowCause } from '../src/core/fpsTuner.js';
const tune = (list, target) => findFastest(list, async (f) => f, target);
assert.deepEqual(await tune([700, 900], 300), { best: 0, before: 700, fps: 700 }, 'fast enough: nothing changes');
assert.deepEqual(await tune([100, 110, 180, 320, 400], 300), { best: 3, before: 100, fps: 320 }, 'stops at the first one that is enough');
assert.deepEqual(await tune([100, 101, 102, 99], 300), { best: 0, before: 100, fps: 100 }, 'nothing helps: the good picture stays');
assert.equal(slowCause({ ms: 6, js: 1, wait: 4 }), 'card');
assert.equal(slowCause({ ms: 6, js: 5, wait: 0 }), 'game');
assert.equal(slowCause({ ms: 6, js: 1, wait: 0.2 }), 'other');
