import * as THREE from 'three';
import { WEAPON_DEFINITIONS } from './WeaponDefinitions.js';
import { WeaponMeshBuilder } from './WeaponMeshBuilder.js';
import { dressGun } from './skins.js';
import { OUTFITS } from '../online/clothes.js';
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

export class WeaponController {
  constructor(camera, scene, particleSystem) {
    this.camera = camera;
    this.scene = scene;
    this.particleSystem = particleSystem;

    this.currentWeaponId = 'ak47';
    this.currentDef = WEAPON_DEFINITIONS.ak47;
    this.weaponMesh = null;
    this.meshes = {}; // weapon id -> model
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

    // Callbacks
    this.onAmmoChange = null;
    this.onHit = null;
    this.onMiss = null;

    this.initWeapon('ak47');
  }

  initWeapon(weaponId) {
    if (!WEAPON_DEFINITIONS[weaponId]) return;
    this.currentWeaponId = weaponId;
    this.currentDef = WEAPON_DEFINITIONS[weaponId];
    this.currentAmmo = this.currentDef.magSize;
    this.isReloading = false;
    this.recoil.heat = 0;

    // Every gun is built once and kept: switching costs nothing and leaks nothing
    if (this.weaponMesh) this.weaponRoot.remove(this.weaponMesh);
    this.weaponMesh = this.meshes[weaponId] ??= WeaponMeshBuilder.createWeaponMesh(weaponId, this.currentDef);
    this.dress();
    this.weaponRoot.add(this.weaponMesh);

    this.muzzleFlash = this.weaponMesh.getObjectByName('muzzleFlash');
    this.muzzleFlash.visible = false;
    this.muzzleLight.intensity = 0;
    this.weaponMesh.visible = !this.meshHidden;
    this.muzzleLight.color.setHex(this.currentDef.flashColor);

    // Position weapon in FPS view
    this.weaponPos = this.weaponMesh.position.copy(this.currentDef.viewOffset).clone();

    this.muzzleLight.position.copy(this.weaponMesh.position).add(this.muzzleFlash.position);

    if (this.onAmmoChange) {
      this.onAmmoChange(this.currentAmmo, this.currentDef.magSize);
    }
  }

  // Skin and gloves the player wears
  dress() { const w = wallet().wear; dressGun(this.weaponMesh, w.skin, w.glove, OUTFITS[w.outfit]?.sleeve); }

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
    return { style, scale: scale * DEG * (this.isAds ? 0.75 : 1) };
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

  // Draws the flash once, too small to see: its shader is ready before the first shot
  warm() {
    this.muzzleFlash.visible = true;
    this.muzzleFlash.scale.setScalar(1e-4);
    this.flashTimer = 0.35; // a frame counts 0.1 s at most: drawn at least twice, however long loading took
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
    if (this.infiniteAmmo) return;
    if (this.isReloading || this.currentAmmo === this.currentDef.magSize) return;
    this.isReloading = true;
    this.reloadProgress = 0;
    soundManager.playReload(this.currentDef.reloadTime);
  }

  setInfiniteAmmo(enabled) {
    this.infiniteAmmo = enabled;
    if (enabled) {
      // Cancel any pending reload and instantly fill the magazine
      this.isReloading = false;
      this.reloadProgress = 0;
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
      const finalX = targetPos.x + swayX;
      const finalY = targetPos.y + swayY;
      const finalZ = targetPos.z;

      const pos = this.weaponPos;
      pos.x += (finalX - pos.x) * speed;
      pos.y += (finalY - pos.y) * speed;
      pos.z += (finalZ - pos.z) * speed;
      this.hip += ((this.isAds ? 0 : 1) - this.hip) * speed;
      this.weaponMesh.position.set(pos.x, pos.y + this.kick * 0.1, pos.z + this.kick);

      // At the hip the muzzle points in towards the crosshair; plus sway and kick
      this.weaponMesh.rotation.x = 0.03 * this.hip + this.kick * 0.9 + swayY * 0.5;
      this.weaponMesh.rotation.y = 0.07 * this.hip + swayX * 0.8 + this.kick * this.kickRoll * 6;
      this.weaponMesh.rotation.z = -swayX * 0.4 + this.kick * this.kickRoll * 10;

      // Reload drop animation
      if (this.isReloading) {
        const p = this.reloadProgress / this.currentDef.reloadTime;
        const dip = Math.sin(p * Math.PI) * 0.15;
        this.weaponMesh.position.y -= dip;
        this.weaponMesh.rotation.z += Math.sin(p * Math.PI) * 0.25;
      }
    }

    this.recoil.update(delta, (performance.now() - this.lastShootTime) / 1000, this.currentDef);
  }

  resetRecoil() { this.recoil.reset(); }
}
