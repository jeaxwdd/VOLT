// Shooting for a long time must not create new objects: that is what made slow PCs stutter
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ParticleSystem } from '../src/core/ParticleSystem.js';

const scene = new THREE.Scene(), ps = new ParticleSystem(scene), up = new THREE.Vector3(0, 1, 0);
const shot = (i) => { const p = new THREE.Vector3(i, 0, 0); ps.createTracer(up, p); ps.createHitSparks(p, up); ps.createBulletHole(p, up); };
const run = (n, from = 0) => { for (let i = 0; i < n; i++) { shot(from + i); ps.update(0.07); } };

run(50);
const seen = new Set([...scene.children, ...ps.free.burst, ...ps.free.tracer]);
run(1000, 50);
for (const o of [...scene.children, ...ps.free.burst, ...ps.free.tracer]) assert.ok(seen.has(o), 'effects are used again');
assert.ok(scene.children.length < 12);

// Bullet holes: the newest ones stay
const at = () => Array.from({ length: ps.holes.count }, (_, i) => ps.holes.instanceMatrix.array[i * 16 + 12]).sort((a, b) => a - b);
assert.deepEqual(at(), Array.from({ length: 35 }, (_, i) => 1015 + i));
ps.maxDecals = 15;
run(20, 2000);
assert.deepEqual(at(), Array.from({ length: 15 }, (_, i) => 2005 + i));
ps.clearAll();
assert.equal(scene.children.length, 0);

// Tracer: from the muzzle to the hit
ps.createTracer(new THREE.Vector3(1, 2, 3), new THREE.Vector3(-4, 2, 9));
const line = scene.children[0];
line.updateMatrixWorld();
assert.deepEqual(new THREE.Vector3(1, 1, 1).applyMatrix4(line.matrixWorld).toArray(), [-4, 2, 9]);
ps.clearAll();
ps.warm();
ps.update(1);
assert.equal(ps.particles.length + ps.bulletTracers.length, 0);
console.log('effects: all checks passed');
