import * as THREE from 'three';
import { WEAPON_DEFINITIONS, weaponDef } from './WeaponDefinitions.js';
import { KNIVES, KnifeHand, valueAt } from './knives.js';
import { WeaponMeshBuilder } from './WeaponMeshBuilder.js';
import { dressGun } from './skins.js';
import { OUTFITS } from '../online/clothes.js';
import { CHARS } from '../online/chars.js';
import { wallet } from '../core/wallet.js';
import { Recoil } from './Recoil.js';
import { soundManager } from '../audio/SoundEngine.js';
import { settingsManager } from '../core/SettingsManager.js';

const _offE = new THREE.Euler(0, 0, 0, 'YXZ');
const _offQ = new THREE.Quaternion();
const _raycaster = new THREE.Raycaster();
const _center = new THREE.Vector2(0, 0);
const DEG = Math.PI / 180;
const GUN_VIEW = Math.tan(60 * DEG / 2);

// Changing the magazine, [part of the reload time, value]; the sounds in SoundEngine.playReload fit to it.
// x y z = turn of the gun in degrees, py = its height; mx my = magazine and the hand that holds it; hand: 0 = on the gun, 1 = at the magazine
const RELOAD = {
  x: [[0, 0], [0.1, 13], [0.17, 15], [0.21, 9], [0.32, 14], [0.56, 12], [0.62, 21], [0.68, 12], [0.8, 6], [0.84, 12], [0.9, 3], [1, 0]],
  y: [[0, 0], [0.12, 9], [0.6, 11], [0.74, -3], [0.9, -3], [1, 0]],
  z: [[0, 0], [0.12, -32], [0.56, -38], [0.64, -28], [0.76, 11], [0.88, 12], [1, 0]],
  py: [[0, 0], [0.12, -0.8], [0.2, -0.6], [0.34, 2.2], [0.54, 2], [0.62, 4], [0.66, 1.5], [0.7, -0.4], [0.82, -0.2], [0.85, -1.3], [1, 0]],
  my: [[0, 0], [0.13, 0], [0.18, -3], [0.33, -36], [0.4, -36], [0.55, -5], [0.62, 0], [1, 0]],
  mf: [[0, 0], [0.18, 0], [0.33, -8], [0.4, -8], [0.55, 2], [0.62, 0], [1, 0]],
  hand: [[0, 0], [0.1, 1], [0.64, 1], [0.78, 0], [1, 0]],
  slide: [[0, 0], [0.78, 0], [0.83, 1], [0.87, 1], [0.9, 0], [1, 0]]
};

// l = speed loader, seen from the open cylinder; h = left hand, in centimetres
const REVOLVER = {
  x: [[0, 0], [0.12, 16], [0.24, 30], [0.34, 26], [0.46, 8], [0.6, 6], [0.66, 9], [0.78, 5], [0.85, -4], [1, 0]],
  y: [[0, 0], [0.14, -6], [0.6, -14], [0.76, -8], [1, 0]],
  z: [[0, 0], [0.1, 10], [0.24, -8], [0.6, -12], [0.76, -6], [0.84, 14], [1, 0]],
  py: [[0, 0], [0.14, 1.5], [0.3, 4], [0.6, 3.4], [0.66, 2.6], [0.8, 1], [0.86, 0.2], [1, 0]],
  open: [[0, 0], [0.08, 0], [0.18, 1], [0.76, 1], [0.84, 0], [1, 0]],
  spin: [[0, 0], [0.7, 0], [0.9, 1], [1, 1]],
  lx: [[0, -6], [0.36, -6], [0.52, -1], [0.57, 0], [1, 0]],
  ly: [[0, -20], [0.36, -20], [0.52, -2], [0.57, 0], [0.66, 0], [0.7, -6], [1, -6]],
  lz: [[0, 9], [0.36, 9], [0.54, 5], [0.62, 0], [0.66, 0], [0.7, 6], [1, 6]],
  hx: [[0, 0], [0.12, -3], [0.24, -5], [0.36, -9], [0.52, -6], [0.62, -5], [0.68, -7], [0.8, -4], [0.9, 0], [1, 0]],
  hy: [[0, 0], [0.12, 3], [0.24, 1], [0.36, -20], [0.52, 1], [0.62, 3], [0.68, -3], [0.8, 3], [0.9, 0], [1, 0]],
  hz: [[0, 0], [0.12, -4], [0.24, -2], [0.36, 6], [0.52, 5], [0.62, 1], [0.68, 4], [0.8, -3], [0.9, 0], [1, 0]]
};

// Looking at the gun (V): one side, the other side, and what this kind of gun has to show.
// The same channels as above; slide = pistol pulled back a little, open / spin = drum of the revolver
const LOOK = {
  long: { time: 3.6, x: [[0, 0], [0.4, 14], [1.3, 10], [1.8, 6], [2.9, 12], [3.6, 0]], y: [[0, 0], [0.45, 34], [1.35, 38], [1.9, -38], [2.8, -42], [3.6, 0]], z: [[0, 0], [0.45, -26], [1.35, -34], [1.9, 42], [2.8, 50], [3.6, 0]],
    px: [[0, 0], [0.45, -6], [1.35, -6], [1.9, -2], [2.8, -3], [3.6, 0]], py: [[0, 0], [0.45, 3], [1.35, 3.4], [1.65, 1.5], [1.9, 4], [2.8, 4.6], [3.6, 0]], cue: [[0.05, 'cloth'], [1.5, 'cloth'], [3.1, 'catch']] },
  side: { time: 3.3, x: [[0, 0], [0.35, 26], [1, 22], [1.5, 8], [2.6, 12], [3.3, 0]], y: [[0, 0], [0.35, 38], [1, 42], [1.5, -40], [2.5, -44], [3.3, 0]], z: [[0, 0], [0.35, -18], [1, -26], [1.5, 30], [2.5, 38], [3.3, 0]],
    px: [[0, 0], [0.35, -5], [1, -5], [1.5, -3], [2.5, -4], [3.3, 0]], py: [[0, 0], [0.35, 3], [1, 3], [1.5, 4], [2.5, 4.4], [3.3, 0]], slide: [[1.75, 0], [1.95, 0.55], [2.2, 0.55], [2.28, 0]], cue: [[0.05, 'cloth'], [1.25, 'cloth'], [1.9, 'click'], [2.27, 'clack']] },
  drum: { time: 3.4, x: [[0, 0], [0.35, 24], [2, 18], [2.35, 26], [2.55, -4], [3.4, 0]], y: [[0, 0], [0.35, -10], [1.9, -18], [2.6, 0], [3.4, 0]], z: [[0, 0], [0.3, 14], [0.7, -14], [2.1, -18], [2.35, -24], [2.5, 22], [3.4, 0]],
    px: [[0, 0], [0.4, -4], [2, -5], [3.4, 0]], py: [[0, 0], [0.4, 4], [2, 4.4], [2.6, 1], [3.4, 0]], open: [[0.4, 0], [0.62, 1], [2.32, 1], [2.48, 0]], spin: [[0.75, 0], [2.2, 4]], cue: [[0.4, 'click'], [0.8, 'ring'], [2.46, 'clack']] }
};
// Brass flying out of the gun: [seconds alive, how many at once]
const SHELL = 0.55, SHELLS = 10, _s = new THREE.Object3D();

export class WeaponController {
  constructor(camera, scene, particleSystem) {
    this.camera = camera;
    this.scene = scene;
    this.particleSystem = particleSystem;

    this.currentWeaponId = 'ak47';
    this.currentDef = WEAPON_DEFINITIONS.ak47;
    this.weaponMesh = null;
    this.meshes = {}; // weapon id -> model
    this.mags = {};   // bullets left in the guns that are not in the hand
    this.knifeId = 'karambit';
    this.knives = {}; // knife -> how it moves
    this.knife = null; // the one in the hand now
    this.weaponRoot = new THREE.Group();
    this.camera.add(this.weaponRoot);

    // Subtle viewmodel fill light so FPS gun is crisp in every arena
    const gunLight = new THREE.PointLight(0xffffff, 1.2, 3);
    gunLight.position.set(0.2, 0.2, -0.2);
    this.weaponRoot.add(gunLight);

    // One permanent muzzle light, flashed via intensity. Never hidden/removed:
    // changing the scene's light count makes every lit shader switch programs.
    this.muzzleLight = new THREE.PointLight(0xffaa33, 0, 4);
    this.weaponRoot.add(this.muzzleLight);
    this.shells = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0034, 0.0034, 0.016, 7).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd9a24a }), SHELLS);
    this.shells.frustumCulled = false;
    this.shells.count = 0;
    this.flying = [];
    this.weaponRoot.add(this.shells);
    this.meshHidden = false;

    // Ammo state
    this.currentAmmo = this.currentDef.magSize;
    this.isReloading = false;
    this.reloadProgress = 0;

    // Firing state
    this.lastShootTime = 0;
    this.isTriggerDown = false;
    this.isAds = false; // Aim Down Sights (Right click)
    this.infiniteAmmo = false; // Toggled with C key
    this.disabled = false;     // Online: dead, frozen, watching
    this.fairRecoil = false;   // Online fights: recoil cannot be turned off or down

    // Recoil and sway
    this.recoil = new Recoil();
    this.moveSpread = 0;  // Degrees, set by online fights: running and jumping cost accuracy
    this.currentSway = new THREE.Vector2(0, 0);
    this.targetSway = new THREE.Vector2(0, 0);

    // Gun kickback animation: a damped spring, pushed by every shot
    this.kick = 0;
    this.kickSpeed = 0;
    this.kickRoll = 0;
    this.hip = 1; // 1 = held at the hip, 0 = aiming down the sights
    // How the gun follows the player: set by online rooms every frame, see carry()
    this.move = { speed: 0, side: 0, vy: 0, ground: true };
    this.step = 0;      // phase of the steps
    this.pace = 0;      // 0 standing .. 1 running
    this.tilt = 0;      // leans into a strafe
    this.lift = this.liftSpeed = 0; // a soft spring: jumps, falls and landings
    this.raise = 0;     // 1 = just being pulled out
    this.slide = 0;     // the slide of a pistol or the bolt, thrown back by a shot
    this.fov = null;    // the view eases to this one (aiming)

    // Callbacks
    this.onAmmoChange = null;
    this.onHit = null;
    this.onMiss = null;

    this.initWeapon('ak47');
  }

  // Every gun keeps its bullets while it is put away: changing guns is not a free reload
  refill() { this.mags = {}; this.currentAmmo = this.currentDef.magSize; this.stopReload(); }
  stopReload() { if (this.isReloading) soundManager.stopReload(); this.isReloading = false; this.reloadProgress = 0; }

  initWeapon(weaponId) {
    if (!weaponDef(weaponId)) return;
    const changed = this.currentWeaponId !== weaponId;
    if (this.weaponMesh) this.mags[this.currentWeaponId] = this.currentAmmo;
    this.currentWeaponId = weaponId;
    this.currentDef = weaponDef(weaponId);
    this.currentAmmo = this.infiniteAmmo ? this.currentDef.magSize : this.mags[weaponId] ?? this.currentDef.magSize;
    this.stopReload();
    this.look = null;
    this.recoil.heat = 0;

    // Every gun is built once and kept: switching costs nothing and leaks nothing
    this.cool();
    if (this.weaponMesh) this.weaponRoot.remove(this.weaponMesh);
    const knife = weaponId === 'knife' && this.knifeId;
    this.weaponMesh = this.modelOf(weaponId);
    this.knife = knife ? this.knives[knife] ??= new KnifeHand(this.weaponMesh, (what) => soundManager.playKnife(what)) : null;
    this.knife?.play('draw');
    this.knife?.update(0);
    this.dress();
    this.weaponRoot.add(this.weaponMesh);

    this.muzzleFlash = this.weaponMesh.getObjectByName('muzzleFlash');
    this.parts = Object.fromEntries(['mag', 'off', 'slide', 'cyl', 'case'].map(n => [n, this.weaponMesh.children.find(o => o.name === n)]));
    this.muzzleFlash.visible = false;
    this.muzzleLight.intensity = 0;
    this.weaponMesh.visible = !this.meshHidden;
    this.muzzleLight.color.setHex(this.currentDef.flashColor);

    // Position weapon in FPS view
    this.weaponPos = this.weaponMesh.position.copy(this.currentDef.viewOffset).clone();
    if (changed) { // it takes a moment until it is up
      if (!knife) { this.raise = 1; if (!this.meshHidden) soundManager.playKnife('cloth'); }
      this.lastShootTime = performance.now() - 60000 / this.currentDef.fireRate + 350;
    }

    this.muzzleLight.position.copy(this.weaponMesh.position).add(this.muzzleFlash.position);

    if (this.onAmmoChange) {
      this.onAmmoChange(this.currentAmmo, this.currentDef.magSize);
    }
    if (!this.currentAmmo) this.reload();
  }

  setKnife(id) {
    if (!KNIVES[id] || id === this.knifeId) return;
    this.knifeId = id;
    if (this.knife) this.initWeapon('knife');
  }

  inspect() {
    if (this.meshHidden) return;
    if (this.knife) { if (!this.knife.inspecting) this.knife.play('inspect'); return; }
    if (this.look || this.isReloading || this.isAds) return;
    this.look = { clip: LOOK[this.parts.cyl ? 'drum' : this.parts.slide && this.currentWeaponId !== 'awp' ? 'side' : 'long'], t: 0, said: 0 };
  }

  // How far looking at the gun has got; a shot, aiming or a reload puts it back quickly
  looking(delta) {
    const l = this.look;
    if (!l) return null;
    if (this.isReloading || this.isAds || this.isTriggerDown) l.stop = true;
    l.fade = Math.max(0, (l.fade ?? 1) - (l.stop ? delta * 9 : 0));
    l.t += delta;
    if (l.t >= l.clip.time || !l.fade) { this.look = null; return null; }
    while (!l.stop && l.said < l.clip.cue.length && l.t >= l.clip.cue[l.said][0]) soundManager.playKnife(l.clip.cue[l.said++][1]);
    return (k) => valueAt(l.clip[k], l.t) * l.fade;
  }

  // An empty case leaves the gun on its right side
  eject() {
    if (this.meshHidden || this.isAds && this.currentDef.scopeType === 'sniper' || settingsManager.get('particleDensity') === 'off') return;
    const p = this.weaponMesh.position, side = !!this.parts.slide && this.currentWeaponId !== 'awp', r = () => Math.random() - 0.5;
    if (this.flying.length === SHELLS) this.flying.shift();
    this.flying.push({ age: 0, x: p.x + 0.018, y: p.y + (side ? 0.05 : 0.036), z: p.z - (side ? 0.03 : 0.05), vx: 0.85 + r() * 0.35, vy: 0.75 + r() * 0.3, vz: 0.25 + r() * 0.3, a: r() * 3, b: r() * 3, va: 14 + r() * 16, vb: 9 + r() * 14 });
  }
  moveShells(delta) {
    const list = this.flying;
    if (!list.length) { if (!this.warming) this.shells.count = 0; return; }
    for (const s of list) { s.age += delta; s.vy -= 5.5 * delta; s.x += s.vx * delta; s.y += s.vy * delta; s.z += s.vz * delta; s.a += s.va * delta; s.b += s.vb * delta; }
    while (list.length && list[0].age > SHELL) list.shift();
    list.forEach((s, i) => { _s.position.set(s.x, s.y, s.z); _s.rotation.set(s.a, s.b, 0); _s.updateMatrix(); this.shells.setMatrixAt(i, _s.matrix); });
    this.shells.count = list.length;
    this.shells.instanceMatrix.needsUpdate = true;
  }

  // A cut or a stab. On courses only for show
  swing(heavy = false, show = false) {
    const now = performance.now();
    if (!this.knife || now < (this.nextSwing || 0) || (this.disabled && !show) || this.meshHidden) return; // a click may come just before the knife is in hand
    this.nextSwing = now + (heavy ? 1000 : 430);
    this.lastShootTime = now;
    this.heavy = heavy;
    // Three different cuts in a row; after a pause it starts again with the first
    this.combo = heavy || now - (this.cutAt || 0) > 1100 ? 0 : (this.combo + 1) % 3;
    this.cutAt = now;
    this.knife.play(heavy ? 'stab' : ['slashA', 'slashB', 'slashC'][this.combo]);
    this.recoil.rollSpeed += heavy ? 0.15 : [0.32, -0.32, 0.12][this.combo]; // the view goes along a little
    soundManager.playKnife(heavy ? 'stab' : 'swing');
    if (!show) this.executeBulletHit();
  }

  // Skin and gloves the player wears
  dress(mesh = this.weaponMesh, knife = !!this.knife) { const w = wallet().wear, who = CHARS[w.char]; dressGun(mesh, knife ? w.knife : w.skin, w.glove, OUTFITS[w.outfit]?.sleeve ?? who?.sleeve, who?.hand); }

  // The graphics card lost its memory: the models need the new reflections
  rebuildMeshes() {
    for (const mesh of Object.values(this.meshes)) {
      mesh.traverse(o => { for (const m of [o.material, o.userData.skin, o.userData.plain?.mat]) if (m?.envMap) m.envMap = WeaponMeshBuilder.envMap; });
    }
  }

  // Menus hide the gun model only; lights stay so shaders never switch
  setMeshHidden(hidden) {
    this.meshHidden = hidden;
    if (this.weaponMesh) this.weaponMesh.visible = !hidden;
  }

  setADS(enable) {
    this.isAds = enable;
  }

  startShooting() {
    this.isTriggerDown = true;
    this.shoot();
  }

  stopShooting() {
    this.isTriggerDown = false;
  }

  canShoot() {
    if (this.knife) return performance.now() >= (this.nextSwing || 0);
    if (this.infiniteAmmo) {
      const minIntervalInf = (60 / this.currentDef.fireRate) * 1000;
      return performance.now() - this.lastShootTime >= minIntervalInf;
    }
    if (this.isReloading) return false;
    if (this.currentAmmo <= 0) return false;
    const minInterval = (60 / this.currentDef.fireRate) * 1000;
    return performance.now() - this.lastShootTime >= minInterval;
  }

  shoot() {
    if (this.disabled) return;
    if (this.knife) return this.swing();
    if (!this.canShoot()) {
      if (this.currentAmmo <= 0 && !this.isReloading) {
        soundManager.playDryFire();
        this.reload();
      }
      return;
    }

    const now = performance.now();
    this.lastShootTime = now;
    if (!this.infiniteAmmo) this.currentAmmo--;

    if (this.onAmmoChange) {
      this.onAmmoChange(this.currentAmmo, this.currentDef.magSize);
    }

    // Play gunshot sound
    soundManager.playGunshot(this.currentWeaponId);

    // Show Muzzle Flash
    this.triggerMuzzleFlash();

    // Gun Kickback
    this.kickSpeed += this.currentDef.automatic ? 1.5 : this.currentWeaponId === 'awp' ? 4 : 2.6;
    this.kickRoll = (Math.random() - 0.5) * 0.05;
    this.slide = 1;
    if (!this.parts.cyl && this.currentWeaponId !== 'awp') this.eject(); // a revolver keeps them, the AWP waits for its bolt

    // The bullet leaves before this shot's recoil lands: first shot is always on the crosshair
    this.executeBulletHit();
    this.applyRecoil();

    // Auto reload if empty (skipped while infinite ammo is enabled)
    if (this.currentAmmo <= 0 && !this.infiniteAmmo) {
      this.reload();
    }
  }

  // Recoil styles (Settings > Mouse), see Recoil.js:
  //  cs2      - the view follows the whole pattern: pull down and counter the swing.
  //  valorant - the crosshair moves little, the bullets climb and spread above it.
  //  classic  - vertical climb only.
  //  off      - laser beam (drills only, never in online fights).
  recoilSettings() {
    let style = settingsManager.get('recoilStyle') || 'cs2';
    let scale = settingsManager.get('recoilScale') ?? 1;
    if (this.fairRecoil) {
      if (style === 'off') style = 'cs2';
      scale = Math.max(1, scale);
    }
    if (style === 'off') scale = 0;
    return { style, scale: scale * DEG * (this.isAds ? 0.55 : 1) }; // aiming holds the gun steadier
  }

  applyRecoil() {
    const { style, scale } = this.recoilSettings();
    this.recoil.shoot(this.currentDef, style, scale);
  }

  // Random part of a bullet's direction: grows with the spray and with movement (online)
  bloom() {
    const { style, scale } = this.recoilSettings();
    const cone = this.recoil.cone(this.currentDef, style, scale) + this.moveSpread * DEG;
    const r = cone * Math.sqrt(Math.random()), a = Math.random() * Math.PI * 2;
    return [Math.sin(a) * r, Math.cos(a) * r];
  }

  triggerMuzzleFlash() {
    const flash = this.muzzleFlash;
    if (!flash) return;
    flash.visible = true;
    flash.scale.setScalar(1);
    flash.rotation.z = Math.random() * Math.PI * 2;
    this.muzzleLight.intensity = 2;
    this.flashTimer = 0.04;
  }

  modelOf(id) {
    const knife = id === 'knife' && this.knifeId, key = knife ? `knife:${knife}` : id;
    return this.meshes[key] ??= knife ? WeaponMeshBuilder.createKnife(knife) : WeaponMeshBuilder.createWeaponMesh(id, WEAPON_DEFINITIONS[id]);
  }

  // Draws the flash and the other weapons you carry once, too small to see: everything is on the
  // graphics card before the first shot and the first change of weapon
  warm(ids = []) {
    this.cool();
    this.warming = ids.filter(id => id !== this.currentWeaponId).map(id => this.modelOf(id));
    for (const m of this.warming) { this.dress(m, m.name === 'weapon_knife'); m.visible = true; m.scale.setScalar(1e-4); m.position.set(0, 0, -0.5); this.weaponRoot.add(m); }
    this.muzzleFlash.visible = true;
    this.muzzleFlash.scale.setScalar(1e-4);
    this.shells.setMatrixAt(0, _s.matrix.makeScale(0, 0, 0)); this.shells.instanceMatrix.needsUpdate = true; this.shells.count = 1;
    this.flashTimer = 0.35; // a frame counts 0.1 s at most: drawn at least twice, however long loading took
  }

  cool() {
    for (const m of this.warming || []) { m.scale.setScalar(1); if (m !== this.weaponMesh) this.weaponRoot.remove(m); }
    this.warming = null;
  }

  executeBulletHit() {
    // Raycaster from screen center (crosshair)
    const raycaster = _raycaster;
    // Use the orientation from the latest mouse input, not the last rendered frame
    this.camera.updateMatrixWorld();
    raycaster.setFromCamera(_center, this.camera);
    const [up, left] = this.bloom();
    if (up || left || this.recoil.spreadPitch || this.recoil.spreadYaw) {
      _offQ.setFromEuler(_offE.set(this.recoil.spreadPitch + up, this.recoil.spreadYaw + left, 0));
      raycaster.ray.direction.set(0, 0, -1).applyQuaternion(_offQ).applyQuaternion(this.camera.quaternion);
    }

    // Calculate tracer start (world position of gun muzzle)
    const muzzlePos = new THREE.Vector3();
    if (this.muzzleFlash) {
      this.muzzleFlash.getWorldPosition(muzzlePos);
    } else {
      muzzlePos.copy(this.camera.position);
    }

    // Hit targets and arena walls
    if (this.onRaycastShoot) {
      this.onRaycastShoot(raycaster, muzzlePos);
    }
  }

  reload() {
    if (this.infiniteAmmo || this.knife) return;
    if (this.isReloading || this.currentAmmo === this.currentDef.magSize) return;
    this.isReloading = true;
    this.reloadProgress = 0;
    soundManager.playReload(this.currentDef.reloadTime, !!this.parts.cyl);
    this.onReload?.();
  }

  setInfiniteAmmo(enabled) {
    this.infiniteAmmo = enabled;
    if (enabled) {
      // Cancel any pending reload and instantly fill the magazine
      this.stopReload();
      this.currentAmmo = this.currentDef.magSize;
    }
    if (this.onAmmoChange) {
      this.onAmmoChange(this.currentAmmo, this.currentDef.magSize);
    }
  }

  addMouseSway(deltaX, deltaY) {
    this.targetSway.x -= deltaX * 0.0003;
    this.targetSway.y -= deltaY * 0.0003;
    this.targetSway.x = THREE.MathUtils.clamp(this.targetSway.x, -0.04, 0.04);
    this.targetSway.y = THREE.MathUtils.clamp(this.targetSway.y, -0.04, 0.04);
  }

  update(delta) {
    // Continuous automatic fire
    if (this.isTriggerDown && this.currentDef.automatic) {
      if (this.canShoot()) {
        this.shoot();
      }
    }

    if (this.flashTimer > 0) {
      this.flashTimer -= delta;
      if (this.flashTimer <= 0 && this.muzzleFlash) {
        this.muzzleFlash.visible = false;
        this.muzzleLight.intensity = 0;
        this.cool();
      }
    }

    // Reload timer
    if (this.isReloading) {
      this.reloadProgress += delta;
      if (this.reloadProgress >= this.currentDef.reloadTime) {
        this.currentAmmo = this.currentDef.magSize;
        this.isReloading = false;
        if (this.onAmmoChange) {
          this.onAmmoChange(this.currentAmmo, this.currentDef.magSize);
        }
      }
    }

    // Aiming zooms in softly instead of with a jump
    if (this.fov && this.camera.fov !== this.fov) {
      const d = this.fov - this.camera.fov;
      this.camera.fov = Math.abs(d) < 0.05 ? this.fov : this.camera.fov + d * (1 - Math.exp(-delta * 22));
      this.camera.updateProjectionMatrix();
    }

    // The gun keeps its own field of view, like in other shooters: the wide view of the
    // game would stretch it, and zooming would blow it up
    const wide = Math.tan(this.camera.fov * DEG / 2) / GUN_VIEW;
    this.weaponRoot.scale.set(wide, wide, 1);

    // Weapon Sway interpolation (frame-rate independent factors, clamped to 1)
    this.targetSway.multiplyScalar(Math.max(0, 1 - delta * 8));
    this.currentSway.lerp(this.targetSway, Math.min(1, delta * 15));

    // Gun kickback: spring back without wobbling, the same at every frame rate
    const steps = Math.min(8, Math.ceil(delta / 0.004)), h = Math.min(delta, 0.032) / steps;
    for (let i = 0; i < steps; i++) {
      this.kickSpeed += (-420 * this.kick - 36 * this.kickSpeed) * h;
      this.kick += this.kickSpeed * h;
    }

    // Positioning: Normal vs ADS
    if (this.weaponMesh) {
      const targetPos = this.isAds ? this.currentDef.adsOffset : this.currentDef.viewOffset;
      const speed = Math.min(1, delta * 14);

      // Base target position + sway + kick
      // Aiming: the sight has to stay on the crosshair while the mouse moves
      const calm = 0.15 + 0.85 * this.hip, swayX = this.currentSway.x * calm, swayY = this.currentSway.y * calm;
      const c = this.carry(delta);
      const finalX = targetPos.x + swayX;
      const finalY = targetPos.y + swayY;
      const finalZ = targetPos.z;

      const pos = this.weaponPos;
      pos.x += (finalX - pos.x) * speed;
      pos.y += (finalY - pos.y) * speed;
      pos.z += (finalZ - pos.z) * speed;
      this.hip += ((this.isAds ? 0 : 1) - this.hip) * speed;
      // Aiming: the kick goes straight back, the sight stays on the target
      const free = 0.4 + 0.6 * this.hip;
      this.weaponMesh.position.set(pos.x + c.x, pos.y + this.kick * 0.1 * free + c.y, pos.z + this.kick * (0.55 + 0.45 * this.hip));

      // At the hip the muzzle points in towards the crosshair; plus sway and kick
      this.weaponMesh.rotation.x = 0.03 * this.hip + this.kick * 0.9 * free + swayY * 0.5 + c.rx;
      this.weaponMesh.rotation.y = 0.07 * this.hip + swayX * 0.8 + this.kick * this.kickRoll * 6 * free + c.ry;
      this.weaponMesh.rotation.z = -swayX * 0.4 + this.kick * this.kickRoll * 10 * free + c.rz;

      if (!this.knife) this.handle(delta);
      this.moveShells(delta);
    }

    if (this.knife) { this.knife.busy = this.move.speed > 1 || this.meshHidden; this.knife.update(delta); }
    this.recoil.update(delta, (performance.now() - this.lastShootTime) / 1000, this.currentDef);
  }

  // Steps, strafes, jumps and pulling the gun out: how much the gun moves in front of the camera
  carry(delta) {
    const m = this.move, soft = Math.min(1, delta * 10), calm = 0.12 + 0.88 * this.hip, o = this.carried ??= {};
    const run = m.ground ? Math.min(1, m.speed / 6.6) : 0;
    this.pace += (run - this.pace) * soft;
    this.step += Math.min(m.speed, 9) * delta * 1.75;
    this.tilt += (Math.max(-1, Math.min(1, m.side / 6.6)) - this.tilt) * Math.min(1, delta * 8);
    if (m.ground && this.wasUp) this.liftSpeed -= Math.min(0.55, 0.14 + Math.abs(this.fell || 0) * 0.035); // landing
    this.wasUp = !m.ground;
    if (!m.ground) this.fell = m.vy;
    const steps = Math.min(8, Math.ceil(delta / 0.004)), h = Math.min(delta, 0.032) / steps, want = m.ground ? 0 : Math.max(-0.02, Math.min(0.028, -m.vy * 0.0035));
    for (let i = 0; i < steps; i++) { this.liftSpeed += ((want - this.lift) * 260 - this.liftSpeed * 24) * h; this.lift += this.liftSpeed * h; }
    this.raise = Math.max(0, this.raise - delta / 0.36);
    this.breath = (this.breath || 0) + delta;
    const up = this.raise * this.raise * (3 - 2 * this.raise), s = Math.sin(this.step), w = this.pace * calm, rest = (1 - this.pace) * calm, b = Math.sin(this.breath * 1.6);
    o.x = s * 0.0075 * w - this.tilt * 0.006 * calm;
    o.y = -Math.abs(Math.cos(this.step)) * 0.0085 * w + 0.004 * w + this.lift * calm + b * 0.0011 * rest - up * 0.13;
    o.rx = Math.cos(this.step * 2) * 0.006 * w + this.lift * 1.3 * calm + b * 0.0025 * rest - up * 0.75;
    o.ry = s * 0.011 * w + up * 0.35;
    o.rz = -s * 0.013 * w - this.tilt * 0.055 * calm + up * 0.3;
    return o;
  }

  // Magazine, left hand and slide
  handle(delta) {
    const l = this.lookAt = this.looking(delta), m = this.weaponMesh;
    if (l) {
      m.rotation.x += l('x') * DEG; m.rotation.y += l('y') * DEG; m.rotation.z += l('z') * DEG;
      m.position.x += l('px') / 100; m.position.y += l('py') / 100;
    }
    if (this.parts.cyl) return this.revolve(delta);
    const mesh = this.weaponMesh, { mag, off, slide } = this.parts, bolt = this.currentWeaponId === 'awp';
    const pistol = slide && !bolt, at = this.isReloading ? this.reloadProgress / this.currentDef.reloadTime : 0, v = (k) => (at ? valueAt(RELOAD[k], at) : 0);
    if (at) {
      mesh.rotation.x += v('x') * DEG; mesh.rotation.y += v('y') * DEG; mesh.rotation.z += v('z') * DEG;
      mesh.position.y += v('py') / 100;
    }
    if (mag) mag.position.set(0, v('my') / 100, -v('mf') / 100);
    if (off) { // the hand goes from the handguard to the magazine, down with it and back
      const k = v('hand'), f = pistol ? -0.02 : this.currentWeaponId === 'mp9' ? -0.2 : this.currentWeaponId === 'spectre' ? -0.08 : -0.15;
      off.position.set(0, k * (pistol ? -0.075 : -0.1) + v('my') / 100, -k * f - v('mf') / 100);
    }
    if (slide) {
      const since = (performance.now() - this.lastShootTime) / 1000;
      if (bolt) { // after each shot: up, back, forward, down
        const t = at ? (at - 0.76) / 0.2 : this.currentAmmo ? (since - 0.3) / 0.75 : 0, k = Math.max(0, Math.min(1, t)), turn = Math.min(1, Math.min(k, 1 - k) * 5);
        slide.rotation.z = turn * 0.9;
        slide.position.set(0.024 * Math.sin(turn * 0.9), 0.024 * (1 - Math.cos(turn * 0.9)), Math.max(0, Math.sin((k - 0.15) / 0.7 * Math.PI)) * (k > 0.15 && k < 0.85 ? 0.07 : 0));
        if (!at && k > 0.45 && this.boltShot !== this.lastShootTime && since < 2) { this.boltShot = this.lastShootTime; this.eject(); }
        if (!at) { const tug = Math.sin(k * Math.PI) * this.hip; mesh.rotation.z += tug * 0.07; mesh.rotation.x += tug * 0.03; }
      } else { // thrown back by the shot; stays open when the magazine is empty
        this.slide *= Math.exp(-delta * 26);
        slide.position.z = 0.034 * Math.max(this.slide, l ? l('slide') : 0, this.currentAmmo || this.infiniteAmmo ? 0 : at < 0.83 ? 1 : 1 - valueAt([[0.83, 0], [0.9, 1]], at));
      }
    }
  }

  // The revolver: the cylinder turns with each shot; reloading: swing it out, tip the cases out, all six rounds in, snap it shut
  revolve(delta) {
    const mesh = this.weaponMesh, { mag, off, cyl, case: cases } = this.parts, { y, pivot } = mesh.userData.cylinder;
    const at = this.isReloading ? this.reloadProgress / this.currentDef.reloadTime : 0, l = this.lookAt, v = (k) => (at ? valueAt(REVOLVER[k], at) : l && (k === 'open' || k === 'spin') ? l(k) : 0);
    mesh.rotation.x += v('x') * DEG; mesh.rotation.y += v('y') * DEG; mesh.rotation.z += v('z') * DEG; mesh.position.y += v('py') / 100;
    const want = (this.currentDef.magSize - this.currentAmmo) * Math.PI / 3; // one chamber further per shot
    this.spun ??= 0; if (want < this.spun - 0.01) this.spun = want; // full again: looks the same, and must not turn back
    this.spun += (want - this.spun) * Math.min(1, delta * 22);
    const swing = v('open') * 1.75, spin = this.spun + v('spin') * Math.PI * 2, s = Math.sin(swing), c = Math.cos(swing), dx = -pivot[0], dy = y - pivot[1];
    const mx = pivot[0] + dx * c - dy * s, my = pivot[1] + dx * s + dy * c; // where its middle is now
    const place = (o, turn, x = 0, up = 0, back = 0) => { o.rotation.z = turn; o.position.set(mx + y * Math.sin(turn) + x, my - y * Math.cos(turn) + up, back); };
    place(cyl, swing + spin);
    // empty cases slide out of the back and fall; before and after they are the bottoms of the rounds in the chambers
    const out = Math.max(0, at - 0.27) * this.currentDef.reloadTime;
    cases.visible = !(at > 0.27 && (out > 0.42 || at > 0.62)) || at > 0.62;
    place(cases, swing + (at > 0.62 ? spin : this.spun), 0, at > 0.27 && at < 0.62 ? -4.9 * Math.max(0, out - 0.05) ** 2 * 1.6 : 0, at > 0.27 && at < 0.62 ? Math.min(0.06, out * 0.5) : 0);
    mag.visible = at > 0.36 && at < 0.7;
    if (mag.visible) place(mag, swing + this.spun, v('lx') / 100, v('ly') / 100, v('lz') / 100);
    if (off) off.position.set(v('hx') / 100, v('hy') / 100, v('hz') / 100);
  }

  resetRecoil() { this.recoil.reset(); }
}
