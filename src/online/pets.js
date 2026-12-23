// Pets: one small mesh that trots or flies after its owner, as if on a leash. Only looks: they are
// not drawn in fights, where they would give away who is behind a corner.
import * as THREE from 'three';
import { bake, BODY_MAT } from './world.js';
import { cube, tube, ball, ring, curve, both, plate } from './clothes.js';

const cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n);
const BLACK = 0x15161a, WHITE = 0xffffff;
const eyes = (x, y, z, r, c = BLACK) => both(k => [[ball(r, x * k, y, z), c], [ball(r * 0.4, x * k + r * 0.25, y + r * 0.45, z - r * 0.8), WHITE, false, true]]);
const legs = (c, x, z, h, r = 0.02) => both(k => [-z, z].map(q => [tube(r, r * 0.9, h, x * k, h / 2, q), c]));
const cat = (c, light, eye) => [
  [ball(0.085, 0, 0.17, 0.03, 0.85, 0.85, 1.5), c], [ball(0.075, 0, 0.27, -0.115), c], ...legs(c, 0.045, 0.075, 0.13), ...both(k => [[ball(0.024, 0.045 * k, 0.012, -0.085, 1, 0.6, 1.2), light]]),
  ...both(k => [[cone(0.03, 0.06, 4).rotateY(0.785).scale(1, 1, 0.6).rotateZ(-0.2 * k).translate(0.042 * k, 0.345, -0.11), c], [ball(0.022, 0.018 * k, 0.25, -0.18, 1, 0.8, 0.8), light]]), [ball(0.009, 0, 0.268, -0.197), 0xe88b9c],
  ...eyes(0.032, 0.288, -0.178, 0.013, eye), [curve([[0, 0.2, 0.14], [0, 0.24, 0.23], [0.03, 0.36, 0.25], [0.01, 0.43, 0.21]], 0.016), c], [ball(0.022, 0.01, 0.435, 0.205), light]
];

// fly: how high it hovers; the rest walks
const PETS = {
  p_chick: { parts: () => [[ball(0.1, 0, 0.125, 0.01, 1, 0.95, 1.1), 0xffd84a], [ball(0.075, 0, 0.245, -0.045), 0xffe066], [cone(0.02, 0.045, 6).rotateX(-1.5708).translate(0, 0.238, -0.13), 0xf0851e], ...eyes(0.034, 0.262, -0.107, 0.013), ...both(k => [[ball(0.05, 0.095 * k, 0.13, 0.02, 0.35, 0.8, 1.1), 0xf2bf2c], [tube(0.007, 0.007, 0.05, 0.035 * k, 0.025, 0), 0xf0851e], [ball(0.022, 0.035 * k, 0.006, -0.012, 1, 0.3, 1.4), 0xf0851e]]), [cone(0.014, 0.05, 5).translate(0, 0.33, -0.04), 0xf2bf2c]] },
  p_turtle: { parts: () => [[new THREE.SphereGeometry(0.15, 14, 8, 0, 6.2832, 0, 1.5708).scale(1, 0.8, 1.15).translate(0, 0.07, 0.02), 0x4b7a3a], [tube(0.158, 0.15, 0.03, 0, 0.065, 0.02, 1.15), 0xd8c98a], ...[[0, 0.185, 0.02], [0.075, 0.15, 0.06], [-0.075, 0.15, 0.06], [0.07, 0.15, -0.055], [-0.07, 0.15, -0.055], [0, 0.15, 0.12]].map(([x, y, z]) => [ball(0.036, x, y, z, 1, 0.45, 1), 0x6fa352]), [ball(0.056, 0, 0.13, -0.19), 0x8cc46a], ...eyes(0.026, 0.146, -0.232, 0.011), ...both(k => [-0.09, 0.12].map(z => [ball(0.038, 0.11 * k, 0.03, z, 1, 0.8, 1.2), 0x8cc46a])), [cone(0.018, 0.06).rotateX(1.8).translate(0, 0.06, 0.21), 0x8cc46a]] },
  p_slime: { soft: true, parts: () => [[new THREE.SphereGeometry(0.15, 16, 10, 0, 6.2832, 0, 1.75).scale(1, 1.15, 1).translate(0, 0.03, 0), 0x57d97a], [ball(0.05, -0.05, 0.15, -0.075, 1, 0.8, 0.6), 0xb8ffc9, false, true], ...eyes(0.045, 0.1, -0.142, 0.018), [curve([[-0.022, 0.066, -0.147], [0, 0.056, -0.151], [0.022, 0.066, -0.147]], 0.005, 8), BLACK]] },
  p_dog: { parts: () => [[ball(0.095, 0, 0.19, 0.03, 0.9, 0.9, 1.5), 0xb9793f], [ball(0.075, 0, 0.17, -0.05, 0.85, 0.9, 1), 0xf3e6d2], ...legs(0xb9793f, 0.052, 0.085, 0.15, 0.024), ...both(k => [-0.085, 0.085].map(z => [ball(0.028, 0.052 * k, 0.012, z - 0.008, 1, 0.6, 1.3), 0xf3e6d2])), [ball(0.082, 0, 0.31, -0.125), 0xb9793f], [ball(0.044, 0, 0.285, -0.195, 1, 0.8, 1.2), 0xf3e6d2], [ball(0.016, 0, 0.302, -0.245), BLACK], [ball(0.018, 0, 0.255, -0.215, 0.9, 0.5, 1.4), 0xe8607a], ...eyes(0.035, 0.332, -0.192, 0.014), ...both(k => [[ball(0.045, 0.08 * k, 0.3, -0.11, 0.35, 1.25, 0.8), 0x7a4a22]]), [new THREE.TorusGeometry(0.058, 0.012, 7, 18).rotateX(1.1).translate(0, 0.245, -0.085), 0xd8303a], [ball(0.013, 0, 0.2, -0.132), 0xffd23f], [curve([[0, 0.23, 0.16], [0, 0.31, 0.21], [0, 0.36, 0.19]], 0.02, 8), 0xb9793f]] },
  p_cat: { parts: () => cat(0x6d7482, 0xf1f1ee, 0x2c8a4a) },
  p_golden: { parts: () => [...cat(0xf0b93a, 0xffe49a, 0x7a2fd0), [new THREE.TorusGeometry(0.05, 0.01, 7, 18).rotateX(1.2).translate(0, 0.215, -0.09), 0xc0203a], [new THREE.OctahedronGeometry(0.02).translate(0, 0.175, -0.135), 0x49c3ff, false, true]] },
  p_bee: { fly: 1, parts: () => [[ball(0.1, 0, 0, 0.02, 0.95, 0.9, 1.25), 0xffcf3a], ...[-0.01, 0.055, 0.115].map((z, i) => [tube(0.097 - i * 0.013, 0.097 - i * 0.013, 0.026).rotateX(1.5708).translate(0, 0, z), BLACK]), [ball(0.07, 0, 0.02, -0.115), 0xffcf3a], ...eyes(0.032, 0.034, -0.17, 0.016), ...both(k => [[ball(0.085, 0.09 * k, 0.095, 0.03, 0.9, 0.12, 0.55).rotateZ(0.3 * k), 0xe6f6ff, false, true], [curve([[0.02 * k, 0.08, -0.13], [0.035 * k, 0.13, -0.15], [0.045 * k, 0.15, -0.18]], 0.004, 6), BLACK], [ball(0.01, 0.045 * k, 0.15, -0.182), BLACK]]), [cone(0.012, 0.04).rotateX(1.5708).translate(0, -0.01, 0.16), BLACK]] },
  p_ghost: { fly: 0.95, parts: () => [[ball(0.12, 0, 0.06, 0), 0xf4f6ff], [tube(0.12, 0.115, 0.15, 0, -0.02, 0), 0xf4f6ff], ...Array.from({ length: 7 }, (_, i) => [ball(0.035, Math.sin(i * 0.9) * 0.085, -0.1, Math.cos(i * 0.9) * 0.085, 1, 1.3, 1), 0xdfe5ff]), ...both(k => [[ball(0.02, 0.042 * k, 0.075, -0.112, 0.9, 1.4, 0.6), BLACK], [ball(0.035, 0.125 * k, 0, -0.02, 1.2, 0.7, 0.8), 0xf4f6ff], [ball(0.013, 0.07 * k, 0.035, -0.105), 0xffb0c8]]), [ball(0.014, 0, 0.025, -0.117, 1, 1.3, 0.6), BLACK]] },
  p_drone: { fly: 1.6, parts: () => [[cube(0.16, 0.05, 0.2), 0x2f343d], [cube(0.1, 0.03, 0.13, 0, 0.038, 0), 0x59626f], [ball(0.034, 0, -0.03, -0.08), 0x11161d], [ball(0.016, 0, -0.034, -0.108), 0x2fe8ff, false, true], ...both(k => [-1, 1].flatMap(q => [[cube(0.13, 0.014, 0.02).rotateY(0.7 * k * q).translate(0.115 * k, 0.012, 0.115 * q), 0x59626f], [new THREE.TorusGeometry(0.066, 0.006, 6, 20).rotateX(1.5708).translate(0.16 * k, 0.035, 0.155 * q), q > 0 ? 0xff3428 : 0x4dff7a, false, true], [tube(0.062, 0.062, 0.003, 0.16 * k, 0.036, 0.155 * q), 0x9aa3b2]])), ...both(k => [[cube(0.008, 0.06, 0.14, 0.06 * k, -0.055, 0), 0x59626f]])] },
  p_robodog: { parts: () => [[cube(0.15, 0.12, 0.28, 0, 0.21, 0.02), 0x8b95a5], [cube(0.1, 0.02, 0.2, 0, 0.28, 0.03), 0x2fe8ff, false, true], ...both(k => [-0.09, 0.12].flatMap(z => [[cube(0.035, 0.1, 0.045, 0.075 * k, 0.13, z), 0x59626f], [cube(0.03, 0.08, 0.035, 0.075 * k, 0.04, z - 0.012), 0x2b3038]])), [cube(0.13, 0.11, 0.12, 0, 0.32, -0.17), 0x9aa5b5], [cube(0.11, 0.05, 0.01, 0, 0.332, -0.234), 0x0c0f14], ...both(k => [[cube(0.022, 0.026, 0.01, 0.027 * k, 0.332, -0.238), 0x2fe8ff, false, true], [cube(0.02, 0.07, 0.04, 0.05 * k, 0.4, -0.15), 0x59626f]]), [tube(0.006, 0.006, 0.12).rotateX(-0.7).translate(0, 0.31, 0.2), 0x2b3038], [ball(0.016, 0, 0.36, 0.24), 0xff3428, false, true]] },
  p_dragon: { fly: 1.15, parts: () => [[ball(0.085, 0, 0, 0.03, 0.9, 0.95, 1.35), 0xd8402f], [ball(0.065, 0, -0.022, -0.005, 0.85, 0.9, 1.3), 0xffd08a], [ball(0.075, 0, 0.1, -0.1), 0xd8402f], [ball(0.042, 0, 0.082, -0.165, 1, 0.75, 1.1), 0xe8604a], ...eyes(0.034, 0.122, -0.158, 0.016, 0x2a1408), ...both(k => [[cone(0.014, 0.06, 6).rotateX(0.5).translate(0.032 * k, 0.185, -0.075), 0xffe9c0], [plate([[0, 0], [0.1, 0.13], [0.27, 0.12], [0.22, 0.03], [0.17, 0.04], [0.13, -0.03], [0.07, 0]].map(([x, y]) => [x * k, y]), 0.008).rotateY(-0.4 * k).translate(0.05 * k, 0.05, 0.05), 0xff8a3a], [ball(0.024, 0.045 * k, -0.085, -0.02, 1, 0.8, 1.3), 0xb02c20]]), [curve([[0, 0, 0.13], [0, -0.05, 0.22], [0.03, -0.02, 0.32]], 0.025), 0xd8402f], [cone(0.03, 0.06, 4).rotateX(1.3).translate(0.035, -0.005, 0.36), 0xff8a3a], ...[[0.16, -0.03], [0.09, 0.05], [0.07, 0.11]].map(([y, z]) => [cone(0.014, 0.035, 4).translate(0, y, z), 0xff8a3a])] }
};
const shapes = {};
export const petShape = (id) => shapes[id] ??= bake(PETS[id].parts());

const FAR = 1.15; // length of the leash
export class Pet {
  constructor(scene, id) {
    this.id = id;
    this.def = PETS[id];
    this.mesh = new THREE.Mesh(petShape(id), BODY_MAT);
    this.mesh.visible = false;
    this.mesh.rotation.order = 'YXZ';
    this.time = Math.random() * 9;
    this.step = 0;
    scene.add(this.mesh);
  }

  // p: where the owner stands, air: the owner is in the middle of a jump
  update(p, yaw, air, delta) {
    const m = this.mesh, q = this.at ??= { x: 0, y: 0, z: 0 };
    if (!m.visible || Math.hypot(p.x - q.x, p.z - q.z) > 7 || Math.abs(p.y - q.y) > 5) { // just arrived, or the owner jumped somewhere else
      q.x = p.x + Math.sin(yaw) * 0.8 + Math.cos(yaw) * 0.6; q.y = p.y; q.z = p.z + Math.cos(yaw) * 0.8 - Math.sin(yaw) * 0.6;
      m.visible = true;
    }
    const dx = p.x - q.x, dz = p.z - q.z, far = Math.hypot(dx, dz) || 1, go = Math.max(0, far - FAR) * Math.min(1, delta * 7);
    q.x += dx / far * go; q.z += dz / far * go;
    if (!air || this.def.fly) q.y += (p.y - q.y) * Math.min(1, delta * 9);
    this.time += delta;
    const speed = delta > 0 ? go / delta : 0, fly = this.def.fly;
    this.run = (this.run || 0) + (Math.min(1, speed / 4) - (this.run || 0)) * Math.min(1, delta * 9);
    this.step += go * 7;
    const want = Math.atan2(-dx, -dz), turn = Math.atan2(Math.sin(want - m.rotation.y), Math.cos(want - m.rotation.y));
    m.rotation.y += turn * Math.min(1, delta * 6);
    if (fly) {
      m.position.set(q.x, q.y + fly + Math.sin(this.time * 2.1) * 0.06, q.z);
      m.rotation.x = -0.3 * this.run; m.rotation.z = Math.sin(this.time * 1.7) * 0.07;
    } else {
      const hop = Math.abs(Math.sin(this.step)) * this.run, breath = Math.sin(this.time * 3) * 0.015;
      m.position.set(q.x, q.y + hop * (this.def.soft ? 0.16 : 0.055), q.z);
      m.rotation.x = Math.cos(this.step * 2) * 0.07 * this.run; m.rotation.z = Math.sin(this.step) * 0.06 * this.run;
      const k = this.def.soft ? 0.16 * hop - 0.1 * this.run + breath * 3 : breath; // a slime stretches
      m.scale.set(1 - k * 0.6, 1 + k, 1 - k * 0.6);
    }
  }
  // On show in the shop
  stand(x, y, z, yaw, delta) {
    this.time += delta;
    this.mesh.visible = true;
    this.mesh.rotation.y = yaw;
    this.mesh.position.set(x, y + (this.def.fly ? 0.55 + Math.sin(this.time * 2.1) * 0.05 : 0), z);
  }
  remove() { this.mesh.removeFromParent(); }
}
