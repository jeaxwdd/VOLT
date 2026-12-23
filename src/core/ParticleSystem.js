import * as THREE from 'three';
import { settingsManager } from './SettingsManager.js';

const TRACER = 0xffe680;
const MOST = 64;   // particles in one burst
const HOLES = 35;  // bullet holes, the most the settings offer
const _m = new THREE.Object3D();
const _far = new THREE.Vector3(0, -50, 0);
const _up = new THREE.Vector3(0, 1, 0);

// Shooting must cost a slow PC nothing, so a shot creates no geometry and uploads almost
// nothing: every burst draws the same buffer of random directions, moved and coloured in the
// shader, every tracer is one unit line that gets scaled, and all bullet holes are one draw call.
export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.bulletTracers = [];
    this.queue = []; // [seconds left, what then]
    this.free = { burst: [], tracer: [] }; // finished effects, used again. Never disposed: the shaders would go too

    // Point size scale (drawing-buffer height / 2), shared by all bursts
    this.pointScale = { value: 450 };

    const dirs = new Float32Array(MOST * 3), rnd = new Float32Array(MOST * 2), v = new THREE.Vector3();
    for (let i = 0; i < MOST; i++) v.randomDirection().toArray(dirs, i * 3);
    for (let i = 0; i < rnd.length; i++) rnd[i] = Math.random();
    this.burstGeom = new THREE.BufferGeometry();
    this.burstGeom.setAttribute('position', new THREE.BufferAttribute(dirs, 3));
    this.burstGeom.setAttribute('rnd', new THREE.BufferAttribute(rnd, 2));
    this.burstShader = {
      vertexShader: `
        attribute vec2 rnd;
        uniform float uTime, uSize, uScale, uSeed, uCount, uVary, uSpread;
        uniform vec2 uSpeed;
        uniform vec3 uNormal, uColor;
        varying vec3 vTint;
        void main() {
          vTint = clamp(uColor + (rnd.y - 0.5) * uVary, 0.0, 1.0);
          if (float(gl_VertexID) >= uCount) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; return; }
          float s = sin(uSeed), c = cos(uSeed); // turned, so no two bursts look the same
          vec3 d = vec3(c * position.x - s * position.z, position.y, s * position.x + c * position.z);
          vec3 velocity = (uNormal * 0.7 + d * uSpread) * (uSpeed.x + uSpeed.y * rnd.x);
          vec4 mv = modelViewMatrix * vec4(velocity * uTime + vec3(0.0, -4.9 * uTime * uTime, 0.0), 1.0);
          gl_PointSize = uSize * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vTint;
        void main() {
          if (length(gl_PointCoord - 0.5) > 0.5) discard; // round sparks
          gl_FragColor = vec4(vTint, uOpacity);
        }`
    };
    this.lineGeom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 1, 1)]);

    this.maxDecals = settingsManager.get('maxDecals') ?? HOLES;
    this.holes = new THREE.InstancedMesh(new THREE.CircleGeometry(0.045, 12), new THREE.MeshBasicMaterial({
      color: 0x111111,
      polygonOffset: true,
      polygonOffsetFactor: -1.0,
      polygonOffsetUnits: -4.0,
      side: THREE.DoubleSide
    }), HOLES);
    this.holes.frustumCulled = false;
    this.clearBulletHoles();
  }

  // Draws one of everything where nobody sees it. A shader is only built when it is first
  // drawn, and again for every arena with other lights: without this the first shot froze.
  warm() {
    this.burst(_far, 0xffffff, 1, 0.1, 0.35, 0, _up, 1, 1, 1); // 0.35 s: drawn at least twice even right after loading
    this.createTracer(_far, _up.clone().add(_far));
    this.bulletTracers.at(-1).maxLife = 0.35;
    this.addHole(_far, _up);
  }

  makeBurst() {
    const uniforms = {
      uTime: { value: 0 }, uOpacity: { value: 1 }, uSize: { value: 0 }, uScale: this.pointScale, uSeed: { value: 0 }, uCount: { value: 0 },
      uVary: { value: 0 }, uSpread: { value: 1 }, uSpeed: { value: new THREE.Vector2() }, uNormal: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color() }
    };
    return new THREE.Points(this.burstGeom, new THREE.ShaderMaterial({
      ...this.burstShader, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
  }

  makeTracer() {
    return new THREE.Line(this.lineGeom, new THREE.LineBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending }));
  }

  show(kind, list, maxLife) {
    const mesh = this.free[kind].pop() || (kind === 'burst' ? this.makeBurst() : this.makeTracer());
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    list.push({ mesh, life: 0, maxLife });
    return mesh;
  }

  hide(kind, list, i) {
    const { mesh } = list[i];
    mesh.removeFromParent();
    this.free[kind].push(mesh);
    list.splice(i, 1);
  }

  burst(pos, color, count, size, life, vary, normal, spread, slowest, range) {
    const mesh = this.show('burst', this.particles, life), u = mesh.material.uniforms;
    mesh.position.copy(pos);
    u.uTime.value = 0;
    u.uOpacity.value = 1;
    u.uSize.value = size;
    u.uSeed.value = Math.random() * Math.PI * 2;
    u.uCount.value = Math.min(count, MOST);
    u.uVary.value = vary;
    u.uSpread.value = spread;
    u.uSpeed.value.set(slowest, range);
    if (normal) u.uNormal.value.copy(normal); else u.uNormal.value.set(0, 0, 0);
    u.uColor.value.set(color);
  }

  // A little later, in game time
  after(seconds, f) { if (seconds > 0) this.queue.push([seconds, f]); else f(); }

  // How many particles the player wants to see
  amount(count) {
    const density = settingsManager.get('particleDensity');
    return density === 'off' ? 0 : density === 'reduced' ? Math.round(count * 0.4) : count;
  }

  // Hit sparks on walls / tracking targets: sprayed out along the surface normal
  createHitSparks(pos, normal, color = 0x00f0ff, count = 18) {
    if ((count = this.amount(count))) this.burst(pos, color, count, 0.10, 0.45, 0.2, normal, 0.5, 4, 8);
  }

  // Target shatter explosion: uniform sphere burst
  createTargetExplosion(pos, color = 0x00ffff, count = 28) {
    if ((count = this.amount(count))) this.burst(pos, color, count, 0.14, 0.55, 0.3, null, 1, 5, 10);
  }

  // Bullet tracer line from muzzle to hit position
  createTracer(from, to, color) {
    const line = this.show('tracer', this.bulletTracers, 0.08);
    line.position.copy(from);
    line.scale.subVectors(to, from);
    line.material.opacity = 0.95;
    line.material.color.set(color === 'rainbow' ? `hsl(${performance.now() / 4 % 360 | 0}, 100%, 65%)` : color || TRACER);
  }

  // Bullet hole decal on walls: the oldest one makes room
  createBulletHole(pos, normal) {
    if (this.maxDecals) this.addHole(pos, normal);
  }

  addHole(pos, normal) {
    const most = Math.min(this.maxDecals || 1, HOLES), i = this.holeCount++ % most, { instanceMatrix } = this.holes;
    _m.position.copy(pos).addScaledVector(normal, 0.005);
    _m.lookAt(pos.x + normal.x, pos.y + normal.y, pos.z + normal.z);
    _m.updateMatrix();
    this.holes.setMatrixAt(i, _m.matrix);
    instanceMatrix.addUpdateRange(i * 16, 16);
    instanceMatrix.needsUpdate = true;
    this.holes.count = Math.min(this.holeCount, most);
    if (this.holes.parent !== this.scene) this.scene.add(this.holes);
  }

  update(delta) {
    if (this.queue.length) for (const q of this.queue.splice(0)) if ((q[0] -= delta) > 0) this.queue.push(q); else q[1]();
    // Just a clock and a fade per effect; the motion is in the shader
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i], u = p.mesh.material.uniforms;
      p.life += delta;
      u.uTime.value = p.life;
      u.uOpacity.value = Math.max(0, 1 - p.life / p.maxLife);
      if (p.life >= p.maxLife) this.hide('burst', this.particles, i);
    }
    for (let i = this.bulletTracers.length - 1; i >= 0; i--) {
      const p = this.bulletTracers[i];
      p.life += delta;
      p.mesh.material.opacity = Math.max(0, 1 - p.life / p.maxLife);
      if (p.life >= p.maxLife) this.hide('tracer', this.bulletTracers, i);
    }
  }

  clearAll() {
    this.queue.length = 0;
    while (this.particles.length) this.hide('burst', this.particles, 0);
    while (this.bulletTracers.length) this.hide('tracer', this.bulletTracers, 0);
    this.clearBulletHoles();
  }

  clearBulletHoles() {
    this.holeCount = this.holes.count = 0;
    this.holes.removeFromParent();
  }
}
