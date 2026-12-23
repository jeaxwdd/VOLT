import './style.css';
import * as THREE from 'three';
import { WeaponMeshBuilder } from './weapons/WeaponMeshBuilder.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import confetti from 'canvas-confetti';
import { soundManager } from './audio/SoundEngine.js';
import { settingsManager } from './core/SettingsManager.js';
import { findFastest, slowCause } from './core/fpsTuner.js';
import { GpuQueue, AutoQuality, LEVELS, betterCard } from './core/AutoQuality.js';
import { ParticleSystem } from './core/ParticleSystem.js';
import { MapManager, MAP_DEFINITIONS } from './environment/MapManager.js';
import { WEAPON_DEFINITIONS, weaponDef, slotOf, cleanLoadout } from './weapons/WeaponDefinitions.js';
import { KNIVES } from './weapons/knives.js';
import { weaponImages, makeWeaponImages } from './weapons/weaponImages.js';
import { WeaponController } from './weapons/WeaponController.js';
import { MODES_CONFIG } from './gamemodes/GameModesConfig.js';
import { TargetManager } from './gamemodes/TargetManager.js';
import { ScoreSystem } from './gamemodes/ScoreSystem.js';
import { CrosshairRenderer } from './ui/CrosshairRenderer.js';
import { ITEMS } from '../shared/casino.mjs';
import { wallet, saveWallet, worn, earn, onWallet, coins } from './core/wallet.js';
import { levelOf, xpFor, GIFTS, giftOf } from '../shared/casino.mjs';
import { ACHIEVEMENTS, DAILY_BONUS, dailyOf, finishRun, open as openTasks } from './core/tasks.js';
import { t, missing, scanPage, applyLanguage, onLanguage, setLanguage, lang } from './core/i18n.js';
import { gameKey, keyed, onKeys } from './core/keys.js';
import { mapPicture, arenaPicture } from './online/mapPictures.js';
import { MAPS } from '../shared/maps.mjs';
import { drillArt } from './ui/drillArt.js';
import { setupKeysPage } from './ui/KeysPage.js';
import { setupLyricsPage } from './ui/LyricsPage.js';
import { setupOnlineMenu } from './online/OnlineMenu.js';
import { MODES as ONLINE_MODES, KNIFE_REACH } from '../shared/maps.mjs';
import { version } from '../package.json';

// Rooms you are not in and players who are not here stay in the scene, hidden: three.js would still work out where
// all of their parts are, every frame. When they come back they are placed again before they are drawn
const placeAll = THREE.Object3D.prototype.updateMatrixWorld;
THREE.Object3D.prototype.updateMatrixWorld = function (force) { if (this.visible) placeAll.call(this, force); else if (force) this.matrixWorldNeedsUpdate = true; };

// Expose THREE for debugging/console tooling
window.THREE = THREE;

class AimGameApp {
  constructor() {
    window.aimGameApp = this;
    scanPage(); // before anything fills the page
    this.untranslated = missing; // for the UI test
    try {
      this.cacheDomElements();
      this.initState();
      this.initManagers();
      this.initPlayStats();
    } catch (err) {
      console.error('INITIALIZATION ERROR:', err);
      this.initializationError = err;
    }

    this.isPlaying = false;
    this.isPaused = false;
    this.isInspecting = false;
    this.isCountingDown = false;
    this.online = null; // OnlineGame while connected to a room

    try {
      this.setupUI();
      this.onlineMenu = setupOnlineMenu(this);
      this.setupPointerLock();
      this.renderCrosshairs();
      this.updateSensitivityDisplays();
      this.setupLanguage();
      this.openSettingsTabFromHash();
    } catch (err) {
      console.error('UI INITIALIZATION ERROR:', err);
      this.initializationError = err;
    }

    // Start Animation Loop (always starts so the menu background is alive)
    this.lastTime = performance.now();
    this.animate = this.animate.bind(this);
    this.gpuWaits = 0;
    this.lastFrameRenderTime = performance.now();
    requestAnimationFrame(this.animate);
  }

  // Settings has several pages behind one button of the main menu
  showTab(id) {
    const nav = document.getElementById('settings-nav');
    const inSettings = !!nav.querySelector(`[data-tab="${id}"]`);
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === `tab-${id}`));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === (inSettings ? 'settings' : id)));
    nav.classList.toggle('hidden', !inSettings);
    nav.parentElement.classList.toggle('in-settings', inSettings);
    nav.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
    if (id === 'weapons') this.takeWeaponPictures();
  }

  takeWeaponPictures() {
    if (!this.picturing) {
      this.picturing = true;
      makeWeaponImages(this.renderer, this.weaponController.meshes, (gun) => {
        document.querySelectorAll(`[data-weapon="${gun}"] .weapon-pic`).forEach(img => { img.src = weaponImages[gun]; });
      }).catch(err => console.error('Weapon pictures:', err));
    }
  }

  openSettingsTabFromHash() {
    const match = (window.location.hash || '').match(/[?&]tab=([\w-]+)/);
    if (!match) return false;
    const tabId = match[1];
    // Isolated settings entry: keep only the requested tab visible
    document.getElementById('ui-overlay')?.classList.add('settings-only');
    this.showTab(tabId);
    return true;
  }

  cacheDomElements() {
    this.canvas = document.getElementById('viewport-canvas');
    this.crosshairCanvas = document.getElementById('crosshair-canvas');
    this.previewCanvas = document.getElementById('crosshair-preview-canvas');

    // UI Elements
    this.uiOverlay = document.getElementById('ui-overlay');
    this.gameHud = document.getElementById('game-hud');
    this.pauseModal = document.getElementById('pause-modal');
    this.gameoverModal = document.getElementById('gameover-modal');
    this.countdownOverlay = document.getElementById('countdown-overlay');
    this.countdownNumber = document.getElementById('countdown-number');
    this.sniperScope = document.getElementById('sniper-scope-overlay');
    this.hitmarker = document.getElementById('hitmarker');

    // Cached HUD value elements for high-performance zero-overhead updates
    this.hudScoreEl = document.getElementById('hud-score');
    this.hudAccuracyEl = document.getElementById('hud-accuracy');
    this.hudStreakEl = document.getElementById('hud-streak');
    this.hudTimerEl = document.getElementById('hud-timer');
    this.ammoBoxEl = document.querySelector('.hud-ammo-box');
    this.hudStreakLabelEl = document.querySelector('.streak-box .hud-label');
    this.hudAccLabelEl = document.querySelector('.acc-box .hud-label');
    this.lastHudUpdate = 0;
  }

  initState() {
    // State
    this.isPlaying = false;
    this.isPaused = false;
    this.isInspecting = false;
    this.selectedModeId = 'gridshot';
    this.loadout = cleanLoadout(settingsManager.get('loadout'), KNIVES);
    this.selectedWeaponId = this.loadout.main;
    this.selectedMapId = 'gridshot_arena';
    this.timeLeft = 60;
    this.isCountingDown = false;
    this.pausedAt = 0;

    // FPS Meter state: counts only frames actually rendered, so an FPS cap
    // is reflected exactly in the displayed value.
    this.fpsLastTime = performance.now();
    this.lastFrameRenderTime = performance.now();
    this.fpsFrames = this.frames = this.jsMs = this.waitMs = 0;
    this.currentFps = 60;
    this.fpsElHeader = document.getElementById('fps-counter');
    this.fpsElHud = document.getElementById('hud-fps');
    this._camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.trackingRaycaster = new THREE.Raycaster();
    this.lastTrackingSoundTime = 0;
  }

  initManagers() {
    // Crosshair renderers
    this.hudCrosshair = new CrosshairRenderer(this.crosshairCanvas);
    this.previewCrosshair = new CrosshairRenderer(this.previewCanvas);

    // Three.js Core
    this.initThree();

    // Game Core Managers
    this.particleSystem = new ParticleSystem(this.scene);
    this.mapManager = new MapManager(this.scene);
    this.weaponController = new WeaponController(this.camera, this.scene, this.particleSystem);
    this.weaponController.setKnife(this.loadout.knife);
    if (this.selectedWeaponId !== 'ak47') this.weaponController.initWeapon(this.selectedWeaponId);
    this.targetManager = new TargetManager(this.scene, this.particleSystem);
    this.scoreSystem = new ScoreSystem();

    // Connect Weapon Raycast callback
    this.weaponController.onRaycastShoot = (raycaster, muzzlePos) => this.handleShootRay(raycaster, muzzlePos);
    this.weaponController.onAmmoChange = (current, max) => this.updateAmmoHUD(current, max);
    this.weaponController.onReload = () => this.online?.reloads();

    // Load initial map
    this.mapManager.loadMap(this.selectedMapId);
    this.applyQuality();
    this.weaponController.setMeshHidden(true); // menu first
    onWallet(() => this.weaponController.dress());

    this.particleSystem.warm();
  }

  initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
      precision: 'highp',
      stencil: false,
      depth: true
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    
    this.renderer.setPixelRatio(settingsManager.get('resolutionScale') || 1.0);
    // Reading shader logs makes the game wait for the driver on every new shader
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    const gl = this.renderer.getContext();
    this.gpuQueue = new GpuQueue(gl);
    this.autoQuality = new AutoQuality();
    this.gpuName = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
    this.displayHz = 60; // the desktop app knows the real one
    window.desktop?.displayHz?.().then(hz => { if (hz > 0) this.displayHz = hz; this.showPlayFps(); });
    window.desktop?.cards?.().then(cards => { this.fasterCard = betterCard(this.gpuName, cards); this.showGpuInfo(); });
    document.getElementById('app-version').textContent = version;
    const updateBtn = document.getElementById('btn-update');
    let update = null;
    const showUpdate = () => {
      if (!update) return;
      updateBtn.hidden = false;
      updateBtn.textContent = update.portable ? t('Download VOLT {0}', update.version) : t('Update to {0} and restart', update.version);
      updateBtn.title = update.portable ? '' : t('Installs by itself when you close the game.');
    };
    window.desktop?.onUpdate?.((info) => { update = info; showUpdate(); });
    onLanguage(showUpdate);
    updateBtn.addEventListener('click', () => window.desktop.installUpdate());
    this.renderer.toneMapping = THREE.NoToneMapping;

    // Studio reflections for the gun model only (maps keep their own lighting):
    // without them metal renders almost black
    const reflections = () => {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      WeaponMeshBuilder.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    };
    reflections();

    // The driver restarted or ran out of video memory: three.js uploads everything again
    // by itself, except what was drawn on the card (the reflections)
    this.canvas.addEventListener('webglcontextlost', () => {
      this.gpuQueue.reset();
      if (this.isPlaying && !this.isPaused) document.exitPointerLock?.(); // pauses
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      reflections();
      this.weaponController.rebuildMeshes();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070a10);

    // Camera setup (Player eye position)
    const fov = settingsManager.get('fov') || 103;
    this.camera = new THREE.PerspectiveCamera(fov, window.innerWidth / window.innerHeight, 0.05, 500);
    this.camera.position.set(0, 1.8, 2); // 1.8m eye level
    this.scene.add(this.camera);

    // Camera Light so weapon and player view are always crisply illuminated
    const playerLight = new THREE.DirectionalLight(0xffffff, 1.2);
    playerLight.position.set(0, 0.5, 1);
    this.camera.add(playerLight);

    // Camera rotation angles
    this.cameraPitch = 0; // vertical (up/down)
    this.cameraYaw = 0;   // horizontal (left/right)

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  // Chosen render scale and preset, lowered further by automatic quality when it is on
  applyQuality() {
    const auto = LEVELS[settingsManager.get('autoQuality') ? this.autoQuality.level : 0];
    this.renderer.setPixelRatio((settingsManager.get('resolutionScale') || 1) * auto.scale);
    this.mapManager.setSimple(auto.simple || ['low', 'potato'].includes(settingsManager.get('graphicsQuality')));
    this.showGpuInfo();
  }

  // ---------- "Improve my FPS" ----------
  // Through the controls of the page, so that they show what is set
  setGraphics(s) {
    for (const [id, value] of Object.entries(s)) {
      const el = document.getElementById(id);
      el.value = value;
      el.dispatchEvent(new Event(el.type === 'range' ? 'input' : 'change'));
    }
  }

  async tuneFps() {
    if (this.tuning) return;
    const btn = document.getElementById('btn-tune-fps'), out = document.getElementById('tune-result'), undo = document.getElementById('btn-tune-undo');
    const now = Object.fromEntries(['setting-graphics-quality', 'setting-resolution-scale', 'setting-particle-density', 'setting-bullet-holes-select', 'setting-fps-limit'].map(id => [id, document.getElementById(id).value]));
    const scale = +now['setting-resolution-scale'], free = { ...now, 'setting-fps-limit': 'unlimited' };
    const light = { ...free, 'setting-graphics-quality': 'low', 'setting-particle-density': now['setting-particle-density'] === 'off' ? 'off' : 'reduced', 'setting-bullet-holes-select': Math.min(15, +now['setting-bullet-holes-select']) };
    const steps = [free, light, ...[0.85, 0.7, 0.6].filter(k => k < scale).map(k => ({ ...light, 'setting-resolution-scale': k }))];
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    this.tuning = true;
    btn.disabled = true;
    undo.classList.add('hidden');
    out.textContent = t('Measuring, a few seconds ...');
    try {
      this.autoQuality = new AutoQuality();
      const r = await findFastest(steps, async (s) => {
        this.setGraphics(s);
        await wait(350); // the card gets going first
        const from = this.frames, at = performance.now();
        await wait(900);
        return Math.round((this.frames - from) * 1000 / (performance.now() - at));
      }, Math.max(this.displayHz, 144) * 1.5); // a match is more work than a menu
      this.setGraphics(steps[r.best]);
      const changed = Object.keys(now).some(id => String(now[id]) !== String(steps[r.best][id]));
      this.beforeTune = changed ? now : null;
      undo.classList.toggle('hidden', !changed);
      out.textContent = r.best ? t('{0} FPS before, {1} FPS now.', r.before, r.fps)
        : changed ? t('The FPS cap is off now: {0} FPS.', r.fps)
        : r.fps > this.displayHz ? t('{0} FPS: your settings are fine for this PC.', r.fps)
        : t('{0} FPS. A simpler picture does not help here, so nothing was changed. Play for a minute, then look below to see what slows it down.', r.fps);
    } finally {
      this.tuning = false;
      btn.disabled = false;
    }
  }

  undoTune() {
    if (!this.beforeTune) return;
    this.setGraphics(this.beforeTune);
    this.beforeTune = null;
    document.getElementById('btn-tune-undo').classList.add('hidden');
    document.getElementById('tune-result').textContent = t('Your old settings are back.');
  }

  // What the last game ran at and what held it back
  showPlayFps() {
    const f = settingsManager.get('playFps'), el = document.getElementById('play-fps');
    el.classList.toggle('hidden', !f);
    if (!f) return;
    el.textContent = `${t('Last game: {0} FPS on average, {1} at the slowest.', f.fps, f.low)} ${f.fps >= this.displayHz * 1.2 ? t('That is more than your {0} Hz monitor can show.', this.displayHz) : t({
      card: 'Your graphics card holds it back: a lower render scale helps.',
      game: 'Your processor holds it back: close other programs. A lower resolution does not help.',
      other: 'Something outside the game holds it back: close recordings, overlays, browsers and other programs.'
    }[f.cause])}`;
  }

  // Twice a second while playing
  notePlayFps(ms) {
    const p = this.play, n = this.fpsFrames;
    if (this.isPlaying && !this.isPaused && !this.tuning && document.hasFocus() && n) {
      if (!this.wasPlaying) this.play = { ms: 0, n: 0, js: 0, wait: 0, fps: [], skip: 4 };
      else if (p.skip) p.skip--; // the scene is still loading
      else { p.ms += ms; p.n += n; p.js += this.jsMs; p.wait += this.waitMs; p.fps.push(this.currentFps); if (p.fps.length > 1200) p.fps.shift(); }
      this.wasPlaying = true;
    } else if (this.wasPlaying) {
      this.wasPlaying = false;
      if (p.fps.length >= 10) { // five seconds
        const each = { ms: p.ms / p.n, js: p.js / p.n, wait: p.wait / p.n };
        settingsManager.set('playFps', { fps: Math.round(1000 / each.ms), low: [...p.fps].sort((a, b) => a - b)[Math.floor(p.fps.length * 0.05)], cause: slowCause(each), ...each, hz: this.displayHz });
        this.showPlayFps();
      }
    }
    this.jsMs = this.waitMs = 0;
  }

  showGpuInfo() {
    const el = document.getElementById('gpu-info');
    if (!el) return;
    // "ANGLE (AMD, AMD Radeon RX 6700 XT (0x000073DF) Direct3D11 ...)" -> "AMD Radeon RX 6700 XT"
    const name = (this.gpuName.match(/^ANGLE \([^,]*, (.*?)(?: \(0x| Direct3D|, )/)?.[1] || this.gpuName).trim();
    const software = /swiftshader|basic render|llvmpipe|software/i.test(this.gpuName);
    el.textContent = t('Graphics card: {0}', software ? t('none, the processor draws everything') : name)
      + ` · ${this.canvas.width} × ${this.canvas.height}`;
    document.getElementById('gpu-warning').classList.toggle('hidden', !software);
    const slow = document.getElementById('gpu-slow');
    slow.classList.toggle('hidden', !this.fasterCard);
    if (this.fasterCard) slow.textContent = t('VOLT is running on {0}, not on your fast {1}. Close the game and open it again. Still here? Plug the monitor into the graphics card, or pick High performance for VOLT in Windows Settings > Display > Graphics.', name, this.fasterCard);
  }

  // Raw input = Chromium's unadjustedMovement (bypasses OS mouse acceleration),
  // with a plain pointer lock fallback where it is not supported.
  lockPointer() {
    if (document.pointerLockElement === this.canvas) return;
    const raw = settingsManager.get('rawInput') !== false;
    const plain = () => { try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch (e) {} };
    try {
      const req = this.canvas.requestPointerLock(raw ? { unadjustedMovement: true } : undefined);
      if (req?.catch) req.catch(() => { if (raw) plain(); });
    } catch (e) {
      plain();
    }
  }

  setupPointerLock() {
    this.canvas.addEventListener('click', () => {
      if (this.isInspecting || (this.isPlaying && !this.isPaused)) this.lockPointer();
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      if (this.isCountingDown) this.lostMouse = !locked; // Esc or Alt+Tab during 3-2-1: the drill begins paused
      if (locked && this.isPaused) {
        this.resumeGame();
      } else if (!locked && this.isPlaying && !this.isPaused) {
        // Browsers swallow the ESC that releases the pointer, so losing the
        // lock mid-drill IS the pause signal (also covers alt-tab).
        this.pauseGame();
      }
    });

    document.addEventListener('pointerlockerror', () => {
      console.warn('Pointer lock failed or was not allowed yet (user interaction needed).');
    });

    document.addEventListener('mousemove', (e) => {
      if (this.isInspecting) {
        const radPerCount = settingsManager.getRadiansPerCount(false);
        const deltaX = e.movementX !== undefined ? e.movementX : 0;
        const deltaY = e.movementY !== undefined ? e.movementY : 0;
        this.cameraYaw -= deltaX * radPerCount;
        this.cameraPitch -= deltaY * radPerCount;
        const maxPitch = (Math.PI / 2) - 0.02;
        this.cameraPitch = Math.max(-maxPitch, Math.min(maxPitch, this.cameraPitch));
        this.updateCameraRotation();
        return;
      }

      if (!this.isPlaying || this.isPaused) return;

      const radPerCount = settingsManager.getRadiansPerCount(this.weaponController.isAds);
      const invertY = settingsManager.get('invertY') ? -1 : 1;

      // Raw pointer lock deltas
      const rawDeltaX = e.movementX !== undefined ? e.movementX : 0;
      const rawDeltaY = e.movementY !== undefined ? e.movementY : 0;

      // Prevent abnormal pointer lock teleports (> 1500px), but NEVER drop fast flicks or swipes
      const deltaX = Math.sign(rawDeltaX) * Math.min(Math.abs(rawDeltaX), 1500);
      const deltaY = Math.sign(rawDeltaY) * Math.min(Math.abs(rawDeltaY), 1500);

      // Mouse sway on weapon (visual only)
      this.weaponController.addMouseSway(deltaX, deltaY);

      // Camera Yaw and Pitch - direct 1:1 raw mouse input
      // Movement against the recoil uses the recoil up first (same view, nothing left to settle)
      const [yaw, pitch] = this.weaponController.recoil.absorb(-deltaX * radPerCount, -deltaY * radPerCount * invertY);
      this.cameraYaw += yaw;
      this.cameraPitch += pitch;

      // Clamp vertical pitch (-89 to +89 degrees)
      const maxPitch = (Math.PI / 2) - 0.02;
      this.cameraPitch = Math.max(-maxPitch, Math.min(maxPitch, this.cameraPitch));

      this.updateCameraRotation();
    });

    // Mouse buttons
    window.addEventListener('mousedown', (e) => {
      if (!this.isPlaying || this.isPaused) return;

      // Ensure pointer lock is maintained when aiming or shooting so aim never hits monitor edges
      this.lockPointer();
      this.stayAwake(true);

      if (e.button === 0) {
        // Left Click: Shoot
        this.online?.trigger();
        this.weaponController.startShooting();
      } else if (e.button === 2) {
        // Right Click: ADS
        this.toggleADS(true);
      }
    });

    // Mouse wheel: next or previous gun, one per notch (a touchpad sends many small steps)
    let wheeled = 0;
    window.addEventListener('wheel', (e) => {
      if (!this.isPlaying || this.isPaused || !e.deltaY || this.weaponController.disabled || document.pointerLockElement !== this.canvas) return;
      const now = performance.now();
      if (now - wheeled < 90) return;
      wheeled = now;
      const ids = this.carried(), n = ids.length;
      this.selectWeapon(ids[(ids.indexOf(this.selectedWeaponId) + Math.sign(e.deltaY) + n) % n]);
    }, { passive: true });

    window.addEventListener('mouseup', (e) => {
      if (this.awake && !e.buttons) this.stayAwake(false);
      if (e.button === 0) {
        this.online?.release();
        this.weaponController.stopShooting();
      } else if (e.button === 2) {
        this.toggleADS(false);
      }
    });

    // Disable context menu so right click ADS works seamlessly
    window.addEventListener('contextmenu', (e) => e.preventDefault());

    // Keyboard controls
    // Side buttons of the mouse can be keys too
    for (const [from, to] of [['mousedown', 'keydown'], ['mouseup', 'keyup']]) window.addEventListener(from, (e) => {
      if (e.button === 0 || e.button === 2) return;
      e.preventDefault(); // no "page back"
      window.dispatchEvent(new KeyboardEvent(to, { code: `Mouse${e.button + 1}` }));
    });
    window.addEventListener('keydown', (pressed) => {
      // Never hijack typing inside settings fields
      if (pressed.code !== 'Escape' && pressed.target.closest?.('input, select, textarea')) return;
      const e = { code: gameKey(pressed.code), repeat: pressed.repeat, preventDefault: () => pressed.preventDefault() };
      if (e.code !== pressed.code && this.isPlaying && !this.isPaused) e.preventDefault(); // Alt would open a menu
      if (this.online?.key(e)) return;
      if (e.repeat && e.code !== 'KeyR') return;

      // 1 main gun, 2 pistol, 3 knife, Q the one before, V look at the knife, G choose others
      if (e.code === 'KeyG' && this.isPlaying && (!this.isPaused || this.choosing)) { this.chooseWeapons(!this.choosing); return; }
      if (this.isPlaying && !this.isPaused) {
        const id = { Digit1: this.carried()[0], Digit2: this.carried().at(-2), Digit3: 'knife', KeyQ: this.lastWeapon }[e.code];
        if (id) { if (id !== this.selectedWeaponId) this.selectWeapon(id); return; }
        if (e.code === 'KeyV') { this.weaponController.inspect(); return; }
      }

      if (e.code === 'KeyR' && this.isPlaying && !this.isPaused) {
        this.weaponController.reload();
      }
      if (e.code === 'KeyC') {
        // Toggle Infinite Ammo anytime (works in menu and in game)
        e.preventDefault();
        this.toggleInfiniteAmmo();
      }
      if (e.code === 'KeyM') {
        // Toggle Mute Audio anytime (works in menu and in game)
        e.preventDefault();
        this.toggleMuteAudio();
      }
      if (e.code === 'Escape') {
        if (this.isInspecting) {
          this.exitArenaInspect();
          return;
        }
        if (this.isPlaying) {
          if (this.choosing) return this.chooseWeapons(false);
          if (this.isPaused) {
            // Ignore the same ESC press that just released the pointer lock
            if (performance.now() - this.pausedAt < 300) return;
            this.resumeGame();
          } else {
            this.pauseGame();
          }
        }
      }
    });
  }

  toggleADS(enable) {
    if (enable && this.weaponController.knife) { // the right button is a stab
      if (this.isPlaying && !this.isPaused) this.weaponController.swing(true, !!this.online?.course);
      return;
    }
    this.weaponController.setADS(enable);
    const def = this.weaponController.currentDef;

    if (enable) {
      if (!this.isPlaying || this.isPaused || this.weaponController.disabled) return;
      if (def.scopeType === 'sniper') {
        this.sniperScope.classList.remove('hidden');
        if (this.crosshairCanvas) this.crosshairCanvas.style.opacity = '0';
        if (this.weaponController.weaponMesh) this.weaponController.weaponMesh.visible = false;
      }
      this.weaponController.fov = (settingsManager.get('fov') || 103) / def.adsZoom;
      if (def.scopeType === 'sniper') this.camera.fov = this.weaponController.fov; // the scope is there at once
    } else {
      this.sniperScope.classList.add('hidden');
      if (this.crosshairCanvas) this.crosshairCanvas.style.opacity = '1';
      if (this.weaponController.weaponMesh) {
        this.weaponController.weaponMesh.visible = !this.weaponController.meshHidden;
      }
      this.weaponController.fov = settingsManager.get('fov') || 103;
      if (def.scopeType === 'sniper' || !this.isPlaying || this.isPaused) this.camera.fov = this.weaponController.fov;
    }
    this.camera.updateProjectionMatrix();
  }

  // The little key pictures show the keys of this player
  showKeys() {
    document.querySelectorAll('.key-chip').forEach(c => { if (!/\p{L}{2}/u.test(c.dataset.key ??= c.textContent)) c.textContent = keyed(c.dataset.key, t); });
    if (this.online?.room) this.online.hud.refresh();
  }

  // Everything the scripts wrote themselves is drawn again; index.html texts are handled in i18n.js
  setupLanguage() {
    const buttons = document.querySelectorAll('[data-lang]');
    buttons.forEach(b => b.addEventListener('click', () => { soundManager.playUIClick(); setLanguage(b.dataset.lang); }));
    onLanguage(() => {
      buttons.forEach(b => b.classList.toggle('selected', b.dataset.lang === lang()));
      this.populateModes();
      this.populateWeapons();
      this.populateMaps();
      this.updateMuteUI();
      this.updateInfiniteAmmoHUD();
      this.renderProfile();
      document.getElementById('hud-weapon-category').textContent = t(weaponDef(this.selectedWeaponId).category);
      document.getElementById('inspect-arena-bar')?.remove(); // rebuilt when it is opened again
      this.setPauseTexts();
      this.updatePresence();
      const o = this.online;
      if (o?.room) {
        o.hud.menuKey = null;
        o.hud.refresh();
        if (o.free) o.drawBoards(performance.now());
      }
    });
    applyLanguage();
  }

  // The pause window doubles as the room menu online (OnlineHud.fillMenu writes its title)
  setPauseTexts() {
    document.getElementById('btn-pause-to-menu').textContent = t(this.online ? 'Leave' : 'Main menu');
    if (this.online) return;
    document.getElementById('pause-title').textContent = t('Paused');
    document.getElementById('pause-subtitle').textContent = t('Press Esc or Resume to continue.');
  }

  toggleInfiniteAmmo() {
    if (this.online) return; // the room decides
    const next = !this.weaponController.infiniteAmmo;
    this.weaponController.setInfiniteAmmo(next);
    settingsManager.set('infiniteAmmo', next);
    soundManager.playUIClick();
    this.updateInfiniteAmmoHUD();
  }

  toggleMuteAudio() {
    const isMuted = soundManager.toggleMute();
    settingsManager.set('isMuted', isMuted);
    this.updateMuteUI();
  }

  updateMuteUI() {
    const isMuted = !!soundManager.isMuted;
    const btnHeader = document.getElementById('btn-mute-toggle');
    const pillHud = document.getElementById('hud-mute-pill');
    const stateHud = document.getElementById('hud-mute-state');

    if (btnHeader) {
      btnHeader.title = t(isMuted ? 'Unmute audio (M)' : 'Mute audio (M)');
      btnHeader.classList.toggle('is-muted', isMuted);
    }
    if (pillHud) {
      pillHud.classList.toggle('active', isMuted);
    }
    if (stateHud) {
      stateHud.textContent = t(isMuted ? 'OFF' : 'ON');
    }
  }

  updateInfiniteAmmoHUD() {
    const enabled = !!this.weaponController.infiniteAmmo;
    const pill = document.getElementById('hud-infinite-ammo');
    const state = document.getElementById('hud-inf-ammo-state');
    if (pill) pill.classList.toggle('active', enabled);
    if (state) state.textContent = t(enabled ? 'ON' : 'OFF');

    const ammoEl = document.getElementById('hud-ammo-current');
    if (ammoEl) {
      ammoEl.classList.toggle('is-infinite', enabled);
      ammoEl.textContent = enabled ? '\u221E' : this.weaponController.currentAmmo;
    }
  }

  updateCameraRotation() {
    this._camEuler.x = Math.min(Math.PI / 2 - 0.02, this.cameraPitch + this.weaponController.recoil.pitch); // recoil never flips the view over
    this._camEuler.y = this.cameraYaw + this.weaponController.recoil.yaw;
    this._camEuler.z = this.weaponController.recoil.roll;
    this.camera.quaternion.setFromEuler(this._camEuler);
  }

  handleShootRay(raycaster, muzzlePos) {
    if (this.online) return this.online.shoot(raycaster.ray, muzzlePos);
    if (this.weaponController.knife) { // drills are about guns: a knife scores nothing and misses nothing
      const hit = raycaster.intersectObjects(this.mapManager.colliders, false)[0];
      if (hit?.distance < KNIFE_REACH) { soundManager.playKnife('wall'); this.particleSystem.createHitSparks(hit.point, hit.face.normal, 0xffaa44, 8); }
      return;
    }
    const targetMeshes = this.targetManager.getTargetMeshes();
    const mapColliders = this.mapManager.colliders;
    const modeDef = MODES_CONFIG[this.selectedModeId];

    // Tracking drills score by time-on-target; shots are purely cosmetic there
    if (modeDef.isContinuousTracking) {
      const hit = raycaster.intersectObjects([...targetMeshes, ...mapColliders], false)[0];
      const end = hit ? hit.point : raycaster.ray.at(40, new THREE.Vector3());
      if (settingsManager.get('bulletTracers')) this.particleSystem.createTracer(muzzlePos, end, worn('trail')?.c);
      return;
    }

    // Check hit on targets first
    const targetIntersects = raycaster.intersectObjects(targetMeshes, false);

    if (targetIntersects.length > 0) {
      const hit = targetIntersects[0];
      const targetData = this.targetManager.getTargetDataByMesh(hit.object);

      if (targetData) {
        const reactionTimeMs = Math.round(performance.now() - targetData.spawnTime);
        // Crit = the shot line passes through the inner 45% of the target
        const isCrit = targetData.isHumanoid
          ? hit.object === targetData.head
          : raycaster.ray.distanceToPoint(targetData.group.position) <= targetData.radius * 0.45;

        // Record Score
        this.scoreSystem.recordHit(modeDef.scorePerHit, reactionTimeMs, isCrit);

        // Target Manager handle hit explosion & respawn
        this.targetManager.onTargetHit(targetData, isCrit);

        // Tracer line to hit
        if (settingsManager.get('bulletTracers')) {
          this.particleSystem.createTracer(muzzlePos, hit.point, worn('trail')?.c);
        }

        // Show Hitmarker
        this.showHitMarker(isCrit);

        // Update HUD
        this.updateStatsHUD();
        return;
      }
    }

    // Check hit on arena walls/floor
    const wallIntersects = raycaster.intersectObjects(mapColliders, false);
    if (wallIntersects.length > 0) {
      const hit = wallIntersects[0];

      this.scoreSystem.recordMiss(modeDef.penaltyPerMiss || 150);

      if (settingsManager.get('bulletTracers')) {
        this.particleSystem.createTracer(muzzlePos, hit.point, worn('trail')?.c);
      }

      // Spark particles
      this.particleSystem.createHitSparks(hit.point, hit.face ? hit.face.normal : new THREE.Vector3(0, 0, 1), 0xffaa44, 14);

      // Bullet hole decal
      if (settingsManager.get('bulletHoles') && hit.face) {
        this.particleSystem.createBulletHole(hit.point, hit.face.normal);
      }

      this.updateStatsHUD();
    } else {
      // Missed into void
      this.scoreSystem.recordMiss(modeDef.penaltyPerMiss || 150);
      const farPoint = new THREE.Vector3().copy(raycaster.ray.origin).add(raycaster.ray.direction.clone().multiplyScalar(40));
      if (settingsManager.get('bulletTracers')) {
        this.particleSystem.createTracer(muzzlePos, farPoint, worn('trail')?.c);
      }
      this.updateStatsHUD();
    }
  }

  // Update Continuous Tracking mode: check whether the crosshair is currently locked on target
  updateContinuousTracking(delta, now) {
    this.camera.updateMatrixWorld();
    this.trackingRaycaster.setFromCamera({ x: 0, y: 0 }, this.camera);
    const targetMeshes = this.targetManager.getTargetMeshes();
    const intersects = this.trackingRaycaster.intersectObjects(targetMeshes, false);

    let isOnTarget = false;
    let isCrit = false;

    if (intersects.length > 0) {
      const hit = intersects[0];
      const targetData = this.targetManager.getTargetDataByMesh(hit.object);
      if (targetData) {
        isOnTarget = true;
        // Crit if hitting head or close to head center
        isCrit = hit.object === targetData.core || hit.object === targetData.head;

        // Visual lock feedback on humanoid
        targetData.isLocked = true;

        // Subtle electric spark / beam lock effect at hit point (throttled to max 10 per second)
        if (now - this.lastTrackingSoundTime > 95) {
          this.lastTrackingSoundTime = now;
          soundManager.playTrackingTick(isCrit);

          this.particleSystem.createHitSparks(
            hit.point,
            new THREE.Vector3(0, 0, 1),
            isCrit ? 0xff0055 : 0x00f0ff,
            4
          );
        }

        // Dynamic crosshair glow / hitmarker pulse
        this.showHitMarker(isCrit);
      }
    }

    // Reset lock flag on target if not hit
    if (!isOnTarget) {
      this.targetManager.targets.forEach(t => {
        t.isLocked = false;
      });
    }

    this.scoreSystem.recordTrackingTick(delta, isOnTarget, isCrit);
    this.updateStatsHUD();
  }

  showHitMarker(isCrit = false) {
    this.hitmarker.classList.remove('hitmarker-hidden');
    this.hitmarker.classList.toggle('is-crit', isCrit);

    clearTimeout(this.hitmarkerTimeout);
    this.hitmarkerTimeout = setTimeout(() => {
      this.hitmarker.classList.add('hitmarker-hidden');
    }, 80);
  }

  updateStatsHUD(force = false) {
    const now = performance.now();
    // Throttle HUD updates to max 20Hz (every 50ms) during continuous tracking to eliminate DOM layout thrashing / drops
    if (!force && now - this.lastHudUpdate < 50) return;
    this.lastHudUpdate = now;

    const stats = this.scoreSystem.getStatsSummary();
    const modeDef = MODES_CONFIG[this.selectedModeId];

    if (this.hudScoreEl) this.hudScoreEl.textContent = stats.score.toLocaleString();
    if (this.hudAccuracyEl) this.hudAccuracyEl.textContent = `${stats.accuracy}%`;

    if (modeDef?.isContinuousTracking) {
      if (this.hudStreakLabelEl && this.hudStreakLabelEl.textContent !== t('Lock time')) {
        this.hudStreakLabelEl.textContent = t('Lock time');
      }
      if (this.hudAccLabelEl && this.hudAccLabelEl.textContent !== t('On target')) {
        this.hudAccLabelEl.textContent = t('On target');
      }
      if (this.hudStreakEl) {
        this.hudStreakEl.textContent = typeof stats.maxStreak === 'string' ? stats.maxStreak : `${stats.maxStreak}s`;
      }
    } else {
      if (this.hudStreakLabelEl && this.hudStreakLabelEl.textContent !== t('Streak')) {
        this.hudStreakLabelEl.textContent = t('Streak');
      }
      if (this.hudAccLabelEl && this.hudAccLabelEl.textContent !== t('Accuracy')) {
        this.hudAccLabelEl.textContent = t('Accuracy');
      }
      if (this.hudStreakEl) {
        this.hudStreakEl.textContent = `${stats.maxStreak}x`;
      }
    }
  }

  updateAmmoHUD(current, max) {
    const ammoEl = document.getElementById('hud-ammo-current');
    const maxEl = document.getElementById('hud-ammo-max');
    const infinite = !!this.weaponController?.infiniteAmmo;
    this.ammoBoxEl?.classList.toggle('is-knife', !!this.weaponController?.knife);
    if (ammoEl) {
      ammoEl.classList.toggle('is-infinite', infinite);
      ammoEl.textContent = infinite ? '\u221E' : current;
    }
    if (maxEl) maxEl.textContent = max;
  }

  setupUI() {
    // Navigation Tabs
    document.querySelectorAll('.nav-btn, #settings-nav button').forEach(btn => btn.addEventListener('click', () => {
      soundManager.playUIClick();
      this.showTab(btn.dataset.tab);
    }));

    // Populate Modes Grid
    this.populateModes();

    // Populate Weapons Grid
    this.populateWeapons();

    // Populate Maps Grid
    this.populateMaps();

    // Settings Listeners
    this.setupSettingsListeners();

    // Infinite Ammo Toggle (C key) — restore saved preference
    this.weaponController.setInfiniteAmmo(settingsManager.get('infiniteAmmo') === true);
    this.updateInfiniteAmmoHUD();
    const ammoPill = document.getElementById('hud-infinite-ammo');
    if (ammoPill) {
      ammoPill.addEventListener('click', () => this.toggleInfiniteAmmo());
    }

    // Audio Mute Toggle (M key or header button) — restore saved preference
    const savedMute = settingsManager.get('isMuted') === true;
    soundManager.setMuted(savedMute);
    this.updateMuteUI();

    const muteBtn = document.getElementById('btn-mute-toggle');
    if (muteBtn) {
      muteBtn.addEventListener('click', () => this.toggleMuteAudio());
    }
    const mutePill = document.getElementById('hud-mute-pill');
    if (mutePill) {
      mutePill.addEventListener('click', () => this.toggleMuteAudio());
    }

    // Action Buttons
    setupKeysPage(document.getElementById('keys-page'));
    setupLyricsPage(document.getElementById('lyrics-page'));
    onKeys(() => this.showKeys());
    onLanguage(() => this.showKeys());
    this.showKeys();
    document.getElementById('choose-close').addEventListener('click', () => this.chooseWeapons(false));
    document.getElementById('btn-resume-game').addEventListener('click', () => {
      soundManager.playUIClick();
      this.resumeGame();
    });

    document.getElementById('btn-restart-game').addEventListener('click', () => {
      soundManager.playUIClick();
      this.pauseModal.classList.add('hidden');
      this.startCountdownAndGame();
    });

    document.getElementById('btn-pause-to-menu').addEventListener('click', () => {
      soundManager.playUIClick();
      if (this.online) return this.online.leave();
      this.returnToMenu();
    });

    document.getElementById('btn-play-again').addEventListener('click', () => {
      soundManager.playUIClick();
      this.gameoverModal.classList.add('hidden');
      this.startCountdownAndGame();
    });

    document.getElementById('btn-back-menu').addEventListener('click', () => {
      soundManager.playUIClick();
      this.gameoverModal.classList.add('hidden');
      this.returnToMenu();
    });

    // Fullscreen
    document.getElementById('btn-fullscreen-toggle').addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen();
      } else {
        document.exitFullscreen();
      }
    });

    // Room menu: settings without leaving the room
    document.getElementById('btn-online-settings').addEventListener('click', () => {
      soundManager.playUIClick();
      this.pauseModal.classList.add('hidden');
      this.uiOverlay.classList.remove('hidden');
      document.querySelector('.nav-btn[data-tab="settings"]').click();
    });
    document.getElementById('btn-back-online').addEventListener('click', () => this.resumeGame());

    // Test Hit sound
    document.getElementById('btn-test-hitsound').addEventListener('click', () => {
      soundManager.playHitSound(true);
    });
  }

  populateModes() {
    const container = document.getElementById('modes-grid-container');
    container.innerHTML = '';

    const diffMap = {
      gridshot: 'Medium', spidershot: 'Hard', microshot: 'Expert', tracking: 'Medium',
      strafe_tracker: 'Hard', reflex360: 'Expert', strafing: 'Hard'
    };

    Object.values(MODES_CONFIG).forEach((mode, i) => {
      const card = document.createElement('div');
      card.className = `card-item ${mode.id === this.selectedModeId ? 'selected' : ''}`;
      card.style.setProperty('--i', i);
      const best = settingsManager.get('bests')?.[mode.id] || 0;

      card.innerHTML = `
        ${drillArt(mode.id)}
        <div class="card-top-row">
          <span class="card-header-badge">${t(mode.category)}</span>
          <span class="diff-badge">${t(diffMap[mode.id] || 'Medium')}</span>
        </div>
        <h3 class="card-title-text">${t(mode.name)}</h3>
        <p class="card-body-desc">${t(mode.description)}</p>
        <div class="card-line">${best ? t('Personal best {0}', best.toLocaleString()) : t('Not played yet')}</div>
        <div class="card-bottom-actions">
          <button type="button" class="btn-card-action btn-quick-play" data-mode="${mode.id}">${t('Play')}</button>
        </div>
      `;

      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn-quick-play')) return; // handled by button
        soundManager.playUIClick();
        document.querySelectorAll('#modes-grid-container .card-item').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        this.selectedModeId = mode.id;
      });

      const playBtn = card.querySelector('.btn-quick-play');
      playBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        soundManager.playUIClick();
        document.querySelectorAll('#modes-grid-container .card-item').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        this.selectedModeId = mode.id;
        this.startCountdownAndGame();
      });

      container.appendChild(card);
    });
  }

  populateWeapons() {
    const container = document.getElementById('weapons-grid-container');
    container.innerHTML = '';

    const SLOT_NAMES = { main: 'Main gun', side: 'Pistol', knife: 'Knife' };
    let slot = '';
    [...Object.values(WEAPON_DEFINITIONS)].sort((a, b) => (slotOf(a.id) === 'side') - (slotOf(b.id) === 'side')).forEach((weapon, i) => {
      if (slot !== slotOf(weapon.id)) {
        slot = slotOf(weapon.id);
        container.append(this.slotTitle(slot === 'main' ? 1 : 2, SLOT_NAMES[slot]));
      }
      const card = document.createElement('div');
      const isSelected = weapon.id === this.loadout[slot];
      card.className = `card-item ${isSelected ? 'selected' : ''}`;
      card.style.setProperty('--i', i);

      card.innerHTML = `
        <div class="card-top-row">
          <span class="card-header-badge">${t(weapon.category)}</span>
        </div>
        <h3 class="card-title-text">${weapon.name}</h3>
        <img class="weapon-pic" alt="" ${weaponImages[weapon.id] ? `src="${weaponImages[weapon.id]}"` : ''} />
        <div class="card-line">${t('{0} rpm', weapon.fireRate)} · ${t('{0} rounds', weapon.magSize)} · ${t('{0} s reload', weapon.reloadTime.toLocaleString(document.documentElement.lang || 'en'))} · ${t(weapon.automatic ? 'Auto' : 'Semi')}</div>
        <div class="card-bottom-actions">
          <button type="button" class="btn-card-sound btn-weapon-sound" title="${t('Play a shot')}">
            <svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 8.5a5 5 0 0 1 0 7" fill="none"/></svg>
          </button>
          <button type="button" class="btn-card-action btn-weapon-equip">${t(isSelected ? 'Equipped' : 'Equip')}</button>
        </div>
      `;

      card.dataset.weapon = weapon.id;
      const selectWeapon = () => {
        soundManager.playUIClick();
        this.equip(weapon.id);
      };

      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn-weapon-sound')) return;
        selectWeapon();
      });

      const soundBtn = card.querySelector('.btn-weapon-sound');
      soundBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        soundBtn.classList.add('playing');
        soundManager.playGunshot(weapon.id);
        setTimeout(() => soundBtn.classList.remove('playing'), 350);
      });

      const equipBtn = card.querySelector('.btn-weapon-equip');
      equipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectWeapon();
      });

      container.appendChild(card);
    });

    container.append(this.slotTitle(3, SLOT_NAMES.knife));
    Object.entries(KNIVES).forEach(([id, knife]) => {
      const card = document.createElement('div'), on = id === this.loadout.knife;
      card.className = `card-item ${on ? 'selected' : ''}`;
      card.dataset.weapon = id;
      card.innerHTML = `<h3 class="card-title-text">${t(knife.name)}</h3><img class="weapon-pic" alt="" ${weaponImages[id] ? `src="${weaponImages[id]}"` : ''} />
        <div class="card-bottom-actions"><button type="button" class="btn-card-action btn-weapon-equip">${t(on ? 'Equipped' : 'Equip')}</button></div>`;
      card.addEventListener('click', () => { soundManager.playUIClick(); this.equip(id); });
      container.append(card);
    });
  }

  slotTitle(key, name) {
    const h = document.createElement('h2');
    h.className = 'slot-title';
    h.innerHTML = `<span class="key-chip" data-key="${key}">${keyed(String(key), t)}</span> ${t(name)}`;
    return h;
  }

  // What the keys 1, 2, 3 and the wheel go through; a mode can replace both guns with its own
  carried() { const g = this.online?.gun; return g ? [g, 'knife'] : [this.loadout.main, this.loadout.side, 'knife']; }

  // Takes a gun or a knife along instead of the one in its place
  equip(id) {
    const slot = KNIVES[id] ? 'knife' : slotOf(id), held = this.selectedWeaponId === (slot === 'knife' ? 'knife' : this.loadout[slot]);
    if (this.loadout[slot] === id) return;
    this.loadout = { ...this.loadout, [slot]: id };
    settingsManager.set('loadout', this.loadout);
    this.renderHome();
    if (slot === 'knife') this.weaponController.setKnife(id);
    else if (held || !this.isPlaying) this.selectWeapon(id);
    if (this.lastWeapon && !this.carried().includes(this.lastWeapon)) this.lastWeapon = '';
    document.querySelectorAll('[data-weapon]').forEach(c => {
      const on = Object.values(this.loadout).includes(c.dataset.weapon), btn = c.querySelector('.btn-weapon-equip');
      c.classList.toggle('selected', on);
      if (btn) btn.textContent = t(on ? 'Equipped' : 'Equip');
    });
  }

  // The page with everything to carry, over the running game (G)
  chooseWeapons(open) {
    const page = document.getElementById('choose-weapons');
    this.choosing = open;
    page.classList.toggle('hidden', !open);
    if (!open) return this.resumeGame();
    this.pauseGame(true);
    document.exitPointerLock?.();
    this.takeWeaponPictures();
    this.fillChooser();
  }

  fillChooser() {
    const list = document.getElementById('choose-list'), own = wallet();
    const tile = (id, name) => `<button type="button" class="pick ${Object.values(this.loadout).includes(id) ? 'selected' : ''}" data-weapon="${id}"><img class="weapon-pic" alt="" ${weaponImages[id] ? `src="${weaponImages[id]}"` : ''} /><span>${KNIVES[id] ? t(name) : name}</span></button>`;
    const guns = (slot) => Object.values(WEAPON_DEFINITIONS).filter(w => slotOf(w.id) === slot).map(w => tile(w.id, w.name)).join('');
    const skins = (slot, title, none = 'Plain') => {
      const mine = own.own.filter(id => ITEMS[id].slot === slot);
      return `<div class="pick-skins"><b>${t(title)}</b>${mine.length ? ['', ...mine].map(id => `<button type="button" class="btn-chip ${(own.wear[slot] || '') === id ? 'selected' : ''}" data-skin="${slot}:${id}">${id ? `${ITEMS[id].c ? `<i style="background:${ITEMS[id].c}"></i>` : ''}${t(ITEMS[id].name)}` : t(none)}</button>`).join('') : `<span>${t('Sold in the casino of the Free Room')}</span>`}</div>`;
    };
    list.innerHTML = `<h3><span class="key-chip">1</span> ${t('Main gun')}</h3><div class="picks">${guns('main')}</div>
      <h3><span class="key-chip">2</span> ${t('Pistol')}</h3><div class="picks">${guns('side')}</div>
      <h3><span class="key-chip">3</span> ${t('Knife')}</h3><div class="picks">${Object.entries(KNIVES).map(([id, k]) => tile(id, k.name)).join('')}</div>
      ${skins('skin', 'Weapon skins')}${skins('knife', 'Knife skins')}
      <h3>${t('You')}</h3>${skins('char', 'Characters', 'None')}${skins('pet', 'Pets', 'None')}${skins('boom', 'Kill effects', 'Sparks')}${skins('dance', 'Dances', 'Wave')}`;
    this.showKeys();
    list.querySelectorAll('.pick').forEach(b => b.addEventListener('click', () => { soundManager.playUIClick(); this.equip(b.dataset.weapon); }));
    list.querySelectorAll('[data-skin]').forEach(b => b.addEventListener('click', () => {
      soundManager.playUIClick();
      const [slot, id] = b.dataset.skin.split(':'), w = wallet();
      if (id) w.wear[slot] = id; else delete w.wear[slot];
      saveWallet(w);
      this.online?.send({ t: 'cas', g: 'shop', a: 'wear', k: slot, id });
      this.fillChooser();
    }));
  }

  selectWeapon(id, given = false) {
    const weapon = weaponDef(id);
    if (!weapon) return;
    if (this.online && !given && (id === this.selectedWeaponId || !this.online.changeWeapon(id))) return;
    const wasAds = this.weaponController.isAds;
    if (wasAds) this.toggleADS(false);
    if (!given && this.isPlaying && id !== this.selectedWeaponId) this.lastWeapon = this.selectedWeaponId;
    this.selectedWeaponId = id;
    this.weaponController.initWeapon(id);
    this.online?.weaponChanged();
    if (!this.isPlaying) this.updatePresence?.();
    document.getElementById('hud-weapon-name').textContent = id === 'knife' ? t(KNIVES[this.loadout.knife].name) : weapon.name;
    document.getElementById('hud-weapon-category').textContent = t(weapon.category);
  }

  populateMaps() {
    const container = document.getElementById('maps-grid-container');
    container.innerHTML = '';

    for (const map of Object.values(MAP_DEFINITIONS)) {
      const card = document.createElement('div'), on = map.id === this.selectedMapId;
      card.className = `arena ${on ? 'selected' : ''}`;
      card.dataset.arena = map.id;
      card.style.backgroundImage = `url(${arenaPicture[map.id] || ''})`;
      card.innerHTML = `<button type="button" class="arena-pick" title="${t(map.description)}" aria-pressed="${on}">${t(map.name)}</button><button type="button" class="arena-look" title="${t('Look around this arena')}">${t('Inspect')}</button>`;
      const pick = () => {
        soundManager.playUIClick();
        container.querySelectorAll('.arena').forEach(c => { c.classList.toggle('selected', c === card); c.firstChild.setAttribute('aria-pressed', c === card); });
        this.selectedMapId = map.id;
        this.mapManager.loadMap(map.id);
        this.updatePresence();
      };
      card.firstChild.addEventListener('click', pick);
      card.lastChild.addEventListener('click', () => { pick(); this.inspectArenaMode(); });
      container.append(card);
    }
  }

  setupSettingsListeners() {
    const dpiInput = document.getElementById('setting-dpi');
    const sourceSelect = document.getElementById('setting-game-source');
    const sensRange = document.getElementById('setting-sens');
    const sensNum = document.getElementById('setting-sens-num');
    const scopedRange = document.getElementById('setting-scoped-sens');
    const invertY = document.getElementById('setting-invert-y');
    const fovRange = document.getElementById('setting-fov');
    const hitSoundSelect = document.getElementById('setting-hitsound');
    const masterVol = document.getElementById('setting-volume-master');
    const sfxVol = document.getElementById('setting-volume-sfx');

    // Crosshair inputs
    const chStyle = document.getElementById('ch-style');
    const chColor = document.getElementById('ch-color');
    const chSize = document.getElementById('ch-size');
    const chThickness = document.getElementById('ch-thickness');
    const chGap = document.getElementById('ch-gap');
    const chDot = document.getElementById('ch-dot');
    const chOutline = document.getElementById('ch-outline');

    // Bind current settings to UI
    dpiInput.value = settingsManager.get('dpi');
    sourceSelect.value = settingsManager.get('gameSource');
    sensRange.value = settingsManager.get('inGameSens');
    sensNum.value = settingsManager.get('inGameSens');
    scopedRange.value = settingsManager.get('scopedSensMultiplier');
    invertY.checked = settingsManager.get('invertY');
    fovRange.value = settingsManager.get('fov');
    hitSoundSelect.value = settingsManager.get('hitSound');
    soundManager.hitSoundType = settingsManager.get('hitSound');
    document.getElementById('val-scoped-sens').textContent = `${Number(scopedRange.value).toFixed(2)}x`;
    document.getElementById('val-fov').textContent = `${fovRange.value}°`;

    // Restore saved volumes (UI + engine)
    masterVol.value = settingsManager.get('masterVolume');
    sfxVol.value = settingsManager.get('sfxVolume');
    document.getElementById('val-volume-master').textContent = `${masterVol.value}%`;
    document.getElementById('val-volume-sfx').textContent = `${sfxVol.value}%`;
    soundManager.masterVolume = masterVol.value / 100;
    soundManager.sfxVolume = sfxVol.value / 100;
    soundManager.updateVolumes();

    // Raw input (unadjustedMovement) toggle
    const rawInput = document.getElementById('setting-raw-input');
    if (rawInput) {
      rawInput.checked = settingsManager.get('rawInput') !== false;
      rawInput.addEventListener('change', (e) => settingsManager.set('rawInput', e.target.checked));
    }

    // DPI & presets
    dpiInput.addEventListener('input', (e) => {
      settingsManager.set('dpi', parseInt(e.target.value) || 800);
      this.updateSensitivityDisplays();
    });

    document.querySelectorAll('[data-set-dpi]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = parseInt(btn.getAttribute('data-set-dpi'));
        dpiInput.value = val;
        settingsManager.set('dpi', val);
        this.updateSensitivityDisplays();
      });
    });

    // Sensitivity Sync
    sensRange.addEventListener('input', (e) => this.setSensitivity(e.target.value));
    sensNum.addEventListener('change', (e) => this.setSensitivity(e.target.value));
    const pauseSens = document.getElementById('pause-sens');
    if (pauseSens) pauseSens.addEventListener('change', (e) => this.setSensitivity(e.target.value));
    document.querySelectorAll('[data-sens-step]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = settingsManager.get('inGameSens') * parseFloat(btn.dataset.sensStep);
        this.setSensitivity(next.toFixed(3));
      });
    });

    sourceSelect.addEventListener('change', (e) => {
      settingsManager.set('gameSource', e.target.value);
      this.updateSensitivityDisplays();
    });

    scopedRange.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      document.getElementById('val-scoped-sens').textContent = `${val.toFixed(2)}x`;
      settingsManager.set('scopedSensMultiplier', val);
    });

    invertY.addEventListener('change', (e) => {
      settingsManager.set('invertY', e.target.checked);
    });

    // Recoil style + strength
    const recoilDesc = {
      cs2: 'Each gun climbs hard for about 10 bullets, then swings left and right until you stop. The view follows it: pull down and counter the swing.',
      valorant: 'The first two bullets land on the crosshair. After that bullets climb and spread above it while the crosshair moves little. Tap and burst to stay accurate.',
      classic: 'Climbs straight up, with no sideways swing.',
      off: 'No recoil in drills. Online fights use the CS2 style instead.'
    };
    const recoilBtns = document.querySelectorAll('[data-recoil]');
    const showRecoil = (style) => {
      recoilBtns.forEach(b => b.classList.toggle('active', b.dataset.recoil === style));
      document.getElementById('recoil-desc').textContent = t(recoilDesc[style] || '');
    };
    recoilBtns.forEach(b => b.addEventListener('click', () => {
      soundManager.playUIClick();
      settingsManager.set('recoilStyle', b.dataset.recoil);
      showRecoil(b.dataset.recoil);
    }));
    showRecoil(settingsManager.get('recoilStyle') || 'cs2');
    // Back to standard: every control goes back to what index.html says and reports it as if you had moved it
    document.querySelectorAll('[data-reset-page]').forEach(b => b.addEventListener('click', () => {
      soundManager.playUIClick();
      const page = b.closest('.set-page');
      for (const el of page.querySelectorAll('input, select')) {
        if (el.type === 'checkbox') el.checked = el.defaultChecked;
        else if (el.tagName === 'SELECT') el.value = ([...el.options].find(o => o.defaultSelected) || el.options[0]).value;
        else el.value = el.defaultValue;
        for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true }));
      }
      page.querySelector('[data-recoil="cs2"], #btn-target-color-reset')?.click();
    }));
    onLanguage(() => showRecoil(settingsManager.get('recoilStyle') || 'cs2'));
    const recoilScale = document.getElementById('setting-recoil-scale');
    const showScale = (v) => { document.getElementById('val-recoil-scale').textContent = `${Math.round(v * 100)}%`; };
    recoilScale.value = settingsManager.get('recoilScale') ?? 1;
    showScale(recoilScale.value);
    recoilScale.addEventListener('input', (e) => {
      settingsManager.set('recoilScale', parseFloat(e.target.value));
      showScale(e.target.value);
    });

    fovRange.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      document.getElementById('val-fov').textContent = `${val}°`;
      settingsManager.set('fov', val);
      this.camera.fov = this.weaponController.fov = val;
      this.camera.updateProjectionMatrix();
    });

    hitSoundSelect.addEventListener('change', (e) => {
      settingsManager.set('hitSound', e.target.value);
      soundManager.hitSoundType = e.target.value;
    });

    masterVol.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      document.getElementById('val-volume-master').textContent = `${val}%`;
      settingsManager.set('masterVolume', val);
      soundManager.masterVolume = val / 100;
      soundManager.updateVolumes();
    });

    sfxVol.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      document.getElementById('val-volume-sfx').textContent = `${val}%`;
      settingsManager.set('sfxVolume', val);
      soundManager.sfxVolume = val / 100;
      soundManager.updateVolumes();
    });

    // Enhanced visual, performance & target settings
    const targetSizeMult = document.getElementById('setting-target-size-mult');
    const targetColorCustom = document.getElementById('setting-target-color-custom');
    const graphicsQuality = document.getElementById('setting-graphics-quality');
    const bulletTracersCheck = document.getElementById('setting-bullet-tracers');
    const bulletHolesCheck = document.getElementById('setting-bullet-holes');
    const fpsLimitSelect = document.getElementById('setting-fps-limit');
    const showFpsCheck = document.getElementById('setting-show-fps');
    const bulletHolesSelect = document.getElementById('setting-bullet-holes-select');
    const btnFullscreenG = document.getElementById('btn-fullscreen-graphics');

    if (fpsLimitSelect) {
      fpsLimitSelect.value = settingsManager.get('maxFps') || 'unlimited';
      fpsLimitSelect.addEventListener('change', (e) => {
        settingsManager.set('maxFps', e.target.value);
      });
    }

    if (showFpsCheck) {
      showFpsCheck.checked = settingsManager.get('showFps') !== false;
      showFpsCheck.addEventListener('change', (e) => {
        settingsManager.set('showFps', e.target.checked);
        if (this.fpsElHeader) this.fpsElHeader.style.display = e.target.checked ? '' : 'none';
      });
    }

    if (bulletHolesSelect) {
      bulletHolesSelect.value = String(this.particleSystem.maxDecals);
      bulletHolesSelect.addEventListener('change', (e) => {
        const val = parseInt(e.target.value, 10);
        settingsManager.set('maxDecals', val);
        settingsManager.set('bulletHoles', val > 0);
        this.particleSystem.maxDecals = val;
        if (val === 0) this.particleSystem.clearBulletHoles();
      });
    }

    if (btnFullscreenG) {
      btnFullscreenG.addEventListener('click', () => {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      });
    }

    document.querySelectorAll('[data-set-res]').forEach(btn => {
      btn.addEventListener('click', () => {
        const scale = parseFloat(btn.getAttribute('data-set-res'));
        if (resScale) resScale.value = scale;
        document.getElementById('val-resolution-scale').textContent = `${Math.round(scale * 100)}%`;
        settingsManager.set('resolutionScale', scale);
        this.applyQuality();
      });
    });

    if (targetSizeMult) {
      targetSizeMult.value = settingsManager.get('targetSizeMult') || 1.0;
      document.getElementById('val-target-size-mult').textContent = `${parseFloat(targetSizeMult.value).toFixed(1)}x`;
      targetSizeMult.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        document.getElementById('val-target-size-mult').textContent = `${val.toFixed(1)}x`;
        settingsManager.set('targetSizeMult', val);
      });
    }

    if (targetColorCustom) {
      const hexLabel = document.getElementById('val-target-color-hex');
      const saved = settingsManager.get('targetColor');
      targetColorCustom.value = saved || '#00f0ff';
      hexLabel.textContent = saved || t('Drill default');
      onLanguage(() => { hexLabel.textContent = settingsManager.get('targetColor') || t('Drill default'); });
      targetColorCustom.addEventListener('input', (e) => {
        hexLabel.textContent = e.target.value;
        settingsManager.set('targetColor', e.target.value);
      });
      document.getElementById('btn-target-color-reset')?.addEventListener('click', () => {
        settingsManager.set('targetColor', '');
        hexLabel.textContent = t('Drill default');
      });
    }

    const resScale = document.getElementById('setting-resolution-scale');
    const particleDensity = document.getElementById('setting-particle-density');

    const applyGraphicsPreset = (q) => {
      const [scale, particles] = { ultra: [1.25, 'full'], high: [1, 'full'], medium: [0.85, 'reduced'], low: [0.75, 'reduced'], potato: [0.6, 'off'] }[q];
      if (resScale) resScale.value = scale;
      document.getElementById('val-resolution-scale').textContent = `${Math.round(scale * 100)}%`;
      if (particleDensity) particleDensity.value = particles;
      settingsManager.set('particleDensity', particles);
      settingsManager.set('resolutionScale', scale);
      this.applyQuality();
    };

    if (graphicsQuality) {
      graphicsQuality.value = settingsManager.get('graphicsQuality') || 'high';
      graphicsQuality.addEventListener('change', (e) => {
        const q = e.target.value;
        settingsManager.set('graphicsQuality', q);
        applyGraphicsPreset(q);
      });
    }

    const autoQuality = document.getElementById('setting-auto-quality');
    if (autoQuality) {
      autoQuality.checked = settingsManager.get('autoQuality');
      autoQuality.addEventListener('change', () => {
        settingsManager.set('autoQuality', autoQuality.checked);
        this.autoQuality = new AutoQuality();
        this.applyQuality();
      });
      window.addEventListener('resize', () => this.showGpuInfo());
      onLanguage(() => this.showGpuInfo());
    }

    document.getElementById('btn-tune-fps').addEventListener('click', () => this.tuneFps());
    document.getElementById('btn-tune-undo').addEventListener('click', () => this.undoTune());
    onLanguage(() => this.showPlayFps());

    if (resScale) {
      resScale.value = settingsManager.get('resolutionScale') || 1.0;
      document.getElementById('val-resolution-scale').textContent = `${Math.round(resScale.value * 100)}%`;
      resScale.addEventListener('input', (e) => {
        const scale = parseFloat(e.target.value);
        document.getElementById('val-resolution-scale').textContent = `${Math.round(scale * 100)}%`;
        settingsManager.set('resolutionScale', scale);
        this.applyQuality();
      });
    }

    if (particleDensity) {
      particleDensity.value = settingsManager.get('particleDensity') || 'full';
      particleDensity.addEventListener('change', (e) => {
        settingsManager.set('particleDensity', e.target.value);
      });
    }

    if (bulletTracersCheck) {
      bulletTracersCheck.checked = settingsManager.get('bulletTracers');
      bulletTracersCheck.addEventListener('change', (e) => {
        settingsManager.set('bulletTracers', e.target.checked);
      });
    }

    if (bulletHolesCheck) {
      bulletHolesCheck.checked = settingsManager.get('bulletHoles');
      bulletHolesCheck.addEventListener('change', (e) => {
        settingsManager.set('bulletHoles', e.target.checked);
      });
    }

    // Crosshair Settings: restore saved values into the controls first
    const savedCH = settingsManager.get('crosshair');
    chStyle.value = savedCH.style;
    chColor.value = savedCH.color;
    chSize.value = savedCH.size;
    chThickness.value = savedCH.thickness;
    chGap.value = savedCH.gap;
    chDot.checked = savedCH.dot;
    chOutline.checked = savedCH.outline;
    document.getElementById('val-ch-size').textContent = `${savedCH.size}px`;
    document.getElementById('val-ch-thickness').textContent = `${savedCH.thickness}px`;
    document.getElementById('val-ch-gap').textContent = `${savedCH.gap}px`;
    document.getElementById('ch-color-hex').textContent = savedCH.color;

    const updateCH = () => {
      const ch = settingsManager.get('crosshair');
      ch.style = chStyle.value;
      ch.color = chColor.value;
      ch.size = parseInt(chSize.value);
      ch.thickness = parseInt(chThickness.value);
      ch.gap = parseInt(chGap.value);
      ch.dot = chDot.checked;
      ch.outline = chOutline.checked;

      document.getElementById('val-ch-size').textContent = `${ch.size}px`;
      document.getElementById('val-ch-thickness').textContent = `${ch.thickness}px`;
      document.getElementById('val-ch-gap').textContent = `${ch.gap}px`;
      document.getElementById('ch-color-hex').textContent = ch.color;

      settingsManager.set('crosshair', ch);
      this.renderCrosshairs();
    };

    chStyle.addEventListener('change', updateCH);
    chColor.addEventListener('input', updateCH);
    chSize.addEventListener('input', updateCH);
    chThickness.addEventListener('input', updateCH);
    chGap.addEventListener('input', updateCH);
    chDot.addEventListener('change', updateCH);
    chOutline.addEventListener('change', updateCH);

    // Crosshair Presets
    document.querySelectorAll('[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.getAttribute('data-preset');
        const ch = settingsManager.get('crosshair');

        if (type === 'cs_green') {
          ch.style = 'cross';
          ch.color = '#00ff66';
          ch.size = 11;
          ch.thickness = 2;
          ch.gap = 4;
          ch.dot = false;
          ch.outline = true;
        } else if (type === 'val_cyan') {
          ch.style = 'cross';
          ch.color = '#00f0ff';
          ch.size = 8;
          ch.thickness = 2;
          ch.gap = 3;
          ch.dot = true;
          ch.outline = true;
        } else if (type === 'micro_dot') {
          ch.style = 'dot';
          ch.color = '#ff0055';
          ch.dot = true;
          ch.dotSize = 4;
          ch.outline = true;
        } else if (type === 'circle_holo') {
          ch.style = 'circle';
          ch.color = '#00ffcc';
          ch.size = 10;
          ch.thickness = 2;
          ch.gap = 5;
          ch.dot = true;
          ch.outline = true;
        }

        chStyle.value = ch.style;
        chColor.value = ch.color;
        chSize.value = ch.size;
        chThickness.value = ch.thickness;
        chGap.value = ch.gap;
        chDot.checked = ch.dot;
        chOutline.checked = ch.outline;

        updateCH();
      });
    });
  }

  setSensitivity(raw) {
    const val = Math.min(20, Math.max(0.01, parseFloat(raw) || 1));
    settingsManager.set('inGameSens', val);
    for (const id of ['setting-sens', 'setting-sens-num', 'pause-sens']) {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = val;
    }
    this.updateSensitivityDisplays();
  }

  updateSensitivityDisplays() {
    const curSource = settingsManager.get('gameSource');
    const sens = settingsManager.get('inGameSens');
    const cm360 = settingsManager.calculateCmPer360();


    const pauseCm = document.getElementById('pause-cm360');
    if (pauseCm) pauseCm.textContent = `${cm360} cm/360°`;
    document.getElementById('conv-cm').textContent = `${cm360} cm`;

    document.getElementById('conv-cs2').textContent = settingsManager.convertSens(curSource, 'cs2', sens);
    document.getElementById('conv-val').textContent = settingsManager.convertSens(curSource, 'valorant', sens);
    document.getElementById('conv-ow').textContent = settingsManager.convertSens(curSource, 'overwatch', sens);
  }

  renderCrosshairs() {
    const config = settingsManager.get('crosshair');
    this.hudCrosshair.render(config);
    if (this.previewCrosshair) this.previewCrosshair.render(config);
  }

  startCountdownAndGame() {
    if (this.isCountingDown) return;
    soundManager.ensureContext();
    this.isCountingDown = true;
    this.lostMouse = false;
    this.setMenuMode(false);
    // Fully stop any previous run (restart from pause / play again)
    this.isPlaying = false;
    this.isPaused = false;
    this.weaponController.stopShooting();
    if (this.weaponController.isAds) this.toggleADS(false);
    this.weaponController.refill(); // full magazines
    this.selectWeapon(this.loadout.main);
    this.weaponController.lastShootTime = 0;
    this.weaponController.resetRecoil();
    this.particleSystem.clearAll();
    this.particleSystem.warm();
    this.weaponController.warm(this.carried());
    // Lock now, while we still have the click's user activation
    this.lockPointer();
    this.uiOverlay.classList.add('hidden');
    this.pauseModal.classList.add('hidden');
    this.gameoverModal.classList.add('hidden');
    this.gameHud.classList.remove('hidden');

    // Reset camera orientation
    this.cameraPitch = 0;
    this.cameraYaw = 0;
    this.updateCameraRotation();

    // Prepare map and targets
    const mapDef = MAP_DEFINITIONS[this.selectedMapId];
    const modeDef = MODES_CONFIG[this.selectedModeId];
    this.targetManager.setMode(modeDef, mapDef.spawnDistance);

    // Show countdown overlay
    this.countdownOverlay.classList.remove('hidden');
    let count = 3;
    this.countdownNumber.textContent = count;
    soundManager.playCountdown();

    clearInterval(this.countInterval);
    const countInterval = this.countInterval = setInterval(() => {
      count--;
      if (count > 0) {
        this.countdownNumber.textContent = count;
        soundManager.playCountdown();
      } else if (count === 0) {
        this.countdownNumber.textContent = t('GO');
        soundManager.playCountdownStart();
      } else {
        clearInterval(countInterval);
        this.isCountingDown = false;
        this.countdownOverlay.classList.add('hidden');
        this.startGameplay();
      }
    }, 850);
  }

  // Playtime: counted while the window is visible, saved every 15 s and on exit
  initPlayStats() {
    this.stats = { total: 0, training: 0, online: 0, runs: 0, shots: 0, modes: {}, ...settingsManager.get('stats') };
    this.statsSavedAt = performance.now();
    window.addEventListener('beforeunload', () => settingsManager.set('stats', this.stats));
    document.querySelector('.nav-btn[data-tab="profile"]')?.addEventListener('click', () => this.renderProfile());
    document.querySelector('.nav-btn[data-tab="play"]')?.addEventListener('click', () => this.renderTasks()); // a new day may have begun
    onLanguage(() => this.renderTasks());
    this.renderProfile();
    this.renderTasks();
    this.renderHome();
    onLanguage(() => { this.renderHome(); this.nextHomeMap(); });
    onWallet(() => this.renderHome());
    this.nextHomeMap();
    setInterval(() => this.nextHomeMap(), 6000);
    document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => document.querySelector(`.nav-btn[data-tab="${b.dataset.go}"]`).click()));
    if (!this.uiOverlay.classList.contains('settings-only')) setTimeout(() => { if (!this.isPlaying) this.takeWeaponPictures(); }, 1200);
    this.updatePresence();
  }

  tickPlayStats(delta, now) {
    if (document.hidden) return;
    this.stats.total += delta;
    if (this.online) this.stats.online += delta;
    else if (this.isPlaying && !this.isPaused) {
      this.stats.training += delta;
      const m = this.stats.modes[this.selectedModeId] ||= { time: 0, runs: 0 };
      m.time += delta;
    }
    if (now - this.statsSavedAt > 15000) {
      this.statsSavedAt = now;
      settingsManager.set('stats', this.stats);
      this.renderProfile();
    }
  }

  // Daily tasks above the drills, achievements below them
  renderTasks() {
    const day = new Date().toLocaleDateString('sv'), s = openTasks(settingsManager.get('tasks'), day), list = dailyOf(day);
    const card = (a, goal, pay, value, done, level = '') => `<div class="task${done ? ' done' : ''}">
      <p>${t(a.text, goal.toLocaleString('de-DE'), t(a.drill || ''))}</p><b>${done ? '✓' : `+${coins(pay)}`}</b>
      <i><u style="width:${Math.min(100, value / goal * 100)}%"></u></i>
      <small>${coins(Math.min(value, goal))} / ${coins(goal)}</small><small>${level}</small></div>`;
    document.getElementById('tasks-daily').innerHTML = list.map(d => card(d, d.goals[0], d.pay[0], s.today[d.id] || 0, s.got.includes(d.id))).join('');
    document.getElementById('tasks-bonus').textContent = s.got.includes('all') ? t('All done. New ones tomorrow') : t('All three: {0} coins more', DAILY_BONUS);
    let got = 0, all = 0;
    document.getElementById('tasks-all').innerHTML = ACHIEVEMENTS.map(a => {
      const n = s.paid[a.id] || 0, i = Math.min(n, a.goals.length - 1);
      got += n; all += a.goals.length;
      return card(a, a.goals[i], a.pay[i], s.best[a.id] || 0, n === a.goals.length, '★'.repeat(n) + '☆'.repeat(a.goals.length - n));
    }).join('');
    document.getElementById('tasks-count').textContent = `${got} / ${all}`;
    document.getElementById('home-tasks').innerHTML = list.map(d => {
      const done = s.got.includes(d.id), n = done ? d.goals[0] : Math.min(d.goals[0], s.today[d.id] || 0);
      return `<p class="${done ? 'done' : ''}"><span>${t(d.text, d.goals[0].toLocaleString('de-DE'), t(d.drill || ''))}</span><b>${done ? '✓' : `+${coins(d.pay[0])}`}</b><i><u style="width:${n / d.goals[0] * 100}%"></u></i></p>`;
    }).join('');
  }

  // Start page: what you carry, your coins, and the maps one after another
  renderHome() {
    const w = wallet(), level = levelOf(w.xp), from = xpFor(level), badge = document.getElementById('head-level');
    document.getElementById('head-coins').textContent = coins(w.coins);
    badge.innerHTML = `${t('Level {0}', level)}<i><u style="width:${(w.xp - from) / (xpFor(level + 1) - from) * 100}%"></u></i>`;
    badge.title = t('{0} more until level {1}. Everything you earn by playing counts', coins(xpFor(level + 1) - w.xp), level + 1);
    this.renderGift();
    document.getElementById('home-guns').innerHTML = Object.values(this.loadout).map(id => `<figure data-weapon="${id}"><img class="weapon-pic" alt="" ${weaponImages[id] ? `src="${weaponImages[id]}"` : ''} /><figcaption>${KNIVES[id] ? t(KNIVES[id].name) : weaponDef(id).name}</figcaption></figure>`).join('');
  }

  // A present for every day you come back, better with every day in a row
  renderGift() {
    const box = document.getElementById('home-gift'), day = this.giftDay = new Date().toLocaleDateString('sv'), saved = settingsManager.get('gift'), gift = giftOf(saved, day);
    const row = gift ? gift.row : saved?.row || 1, at = Math.min(row, GIFTS.length);
    box.classList.toggle('taken', !gift);
    box.innerHTML = `<h2>${t('Gift of the day')}</h2><ol>${GIFTS.map((n, i) => `<li class="${i + 1 < at || (!gift && i + 1 === at) ? 'got' : i + 1 === at ? 'now' : ''}"><small>${i + 1}</small>${n >= 1000 ? `${n / 1000}K` : n}</li>`).join('')}</ol>`
      + (gift ? `<button type="button" class="btn-primary-action">${t('Take {0} coins', coins(gift.coins))}</button>` : `<p>${t('Tomorrow: {0} coins', coins(GIFTS[Math.min(row, GIFTS.length - 1)]))}</p>`);
    box.querySelector('button')?.addEventListener('click', () => {
      if (!giftOf(settingsManager.get('gift'), day)) return;
      settingsManager.set('gift', { day, row: gift.row });
      soundManager.playCasino('big', 0.8);
      earn(gift.coins, false);
      this.renderProfile();
    });
  }

  nextHomeMap() {
    if (this.giftDay !== new Date().toLocaleDateString('sv')) this.renderGift(); // past midnight
    const card = document.getElementById('home-map');
    if (!card.offsetParent || this.uiOverlay.classList.contains('hidden')) return;
    const list = Object.values(MAPS);
    this.homeMap = ((this.homeMap ?? Math.floor(Math.random() * list.length)) + 1) % list.length;
    const m = list[this.homeMap];
    card.style.backgroundImage = `url(${mapPicture[m.id]})`;
    card.querySelector('b').textContent = t(m.name);
    card.querySelector('span').textContent = t(m.desc);
  }

  renderProfile() {
    document.getElementById('pf-coins').textContent = coins(wallet().coins);
    document.getElementById('pf-level').textContent = levelOf(wallet().xp);
    const fmt = (sec) => {
      const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60);
      return h ? t('{0}h {1}m', h, m) : t('{0}m', m);
    };
    const st = this.stats;

    document.getElementById('pf-total').textContent = fmt(st.total);
    document.getElementById('pf-training').textContent = fmt(st.training);
    document.getElementById('pf-online').textContent = fmt(st.online);
    document.getElementById('pf-runs').textContent = st.runs.toLocaleString();
    document.getElementById('pf-shots').textContent = st.shots.toLocaleString();
    const bests = settingsManager.get('bests') || {};
    document.getElementById('pf-modes').innerHTML = Object.values(MODES_CONFIG).map(mode => {
      const m = st.modes[mode.id] || { time: 0, runs: 0 };
      return `<tr><td>${t(mode.name)}</td><td>${fmt(m.time)}</td><td>${m.runs}</td><td>${bests[mode.id] ? bests[mode.id].toLocaleString() : '—'}</td></tr>`;
    }).join('');
  }

  // Discord Rich Presence (desktop app only; window.desktop comes from electron/preload.cjs)
  updatePresence(state = 'menu', extra = '') {
    if (!window.desktop?.setPresence) return;
    const mode = MODES_CONFIG[this.selectedModeId];
    const weapon = weaponDef(this.selectedWeaponId)?.name;
    const map = t(MAP_DEFINITIONS[this.selectedMapId]?.name);
    const room = this.online?.room;
    if (this.online && !room) return;
    const p = room
      ? { details: room.phase === 'lobby' ? t('Online: in the Free Room') : t('Online: {0}', t(ONLINE_MODES[room.mode].name)), state: t('{0} of {1} players', room.players.length, room.max), start: this.onlineSince }
      : state === 'playing'
      ? { details: t(mode.name), state: `${weapon} · ${map}`, start: Date.now() }
      : state === 'results'
        ? { details: t('{0}: {1} points', t(mode.name), extra), state: t('Looking at results') }
        : { details: t('In the menu'), state: `${weapon} · ${map}` };
    window.desktop.setPresence({ ...p, button: t('Get VOLT') });
  }

  startGameplay() {
    this.isPlaying = true;
    this.isPaused = false;
    if (!this.lostMouse) this.lockPointer();

    const modeDef = MODES_CONFIG[this.selectedModeId];
    this.timeLeft = modeDef.duration;
    this.hudTimerEl.textContent = this.timeLeft.toFixed(1);

    this.scoreSystem.startSession();
    this.targetManager.populateTargets();
    this.updateStatsHUD(true);
    this.updatePresence('playing');
    if (this.lostMouse) this.pauseGame();
    // The timer itself runs in animate(): frame-accurate and frozen while paused
  }

  tickTimer(delta) {
    this.scoreSystem.activeTime += delta;
    this.timeLeft = Math.max(0, this.timeLeft - delta);
    const shown = this.timeLeft.toFixed(1);
    if (this.hudTimerEl.textContent !== shown) this.hudTimerEl.textContent = shown;
    this.hudTimerEl.classList.toggle('timer-low', this.timeLeft <= 5);
    if (this.timeLeft <= 0) this.endGame();
  }

  pauseGame(quiet = false) {
    this.isPaused = true;
    this.pausedAt = performance.now();
    this.weaponController.stopShooting();
    if (this.weaponController.isAds) this.toggleADS(false);
    if (quiet) return;
    const pauseSens = document.getElementById('pause-sens');
    if (pauseSens) pauseSens.value = settingsManager.get('inGameSens');
    this.updateSensitivityDisplays();
    this.pauseModal.classList.remove('hidden');
    this.online?.hud.fillMenu();
  }

  resumeGame() {
    if (!this.online && this.isPaused) for (const x of this.targetManager.targets) x.spawnTime += performance.now() - this.pausedAt; // the break is not reaction time
    this.isPaused = false;
    this.choosing = false;
    document.getElementById('choose-weapons').classList.add('hidden');
    if (this.online) this.uiOverlay.classList.add('hidden'); // settings opened from the room
    document.activeElement?.blur?.(); // or Space would press the last button
    this.pauseModal.classList.add('hidden');
    this.lockPointer();
  }

  endGame() {
    this.isPlaying = false;
    this.isPaused = false;
    this.weaponController.stopShooting();
    if (this.weaponController.isAds) this.toggleADS(false);
    if (document.exitPointerLock) document.exitPointerLock();

    soundManager.playGameOver();
    this.scoreSystem.endSession();
    this.targetManager.clearAllTargets();

    const stats = this.scoreSystem.getStatsSummary();
    const mode = MODES_CONFIG[this.selectedModeId];

    this.stats.runs++;
    this.stats.shots += (stats.hits || 0) + (stats.misses || 0);
    (this.stats.modes[mode.id] ||= { time: 0, runs: 0 }).runs++;
    settingsManager.set('stats', this.stats);
    // coins for the casino: a little for every run, more for tasks
    const tracking = !!mode.isContinuousTracking, on = parseFloat(stats.trackingTimeOn) || 0, base = Math.floor(Math.min(150, tracking ? on * 3 : stats.hits));
    const { state, won } = finishRun(settingsManager.get('tasks'), { mode: mode.id, tracking, on, hits: tracking ? 0 : stats.hits, acc: parseFloat(stats.accuracy) || 0, streak: tracking ? 0 : stats.maxStreak }, this.stats, new Date().toLocaleDateString('sv'));
    settingsManager.set('tasks', state);
    const up = earn(won.reduce((sum, w) => sum + w.coins, base));
    this.renderTasks();
    document.getElementById('summary-coins').innerHTML = [[t('This run'), base], ...(up ? [[t('Level {0} reached', levelOf(wallet().xp)), up, 1]] : []), ...won.map(w => [t(w.text, w.goal?.toLocaleString('de-DE'), t(w.drill || '')), w.coins, 1])]
      .map(([text, n, task]) => `<p${task ? ' class="task-won"' : ''}><span>${text}</span><b>+${coins(n)}</b></p>`).join('');
    this.renderProfile();
    this.updatePresence('results', stats.score.toLocaleString());

    document.getElementById('summary-mode-name').textContent = t(mode.name);
    document.getElementById('summary-score').textContent = stats.score.toLocaleString();
    document.getElementById('summary-accuracy').textContent = `${stats.accuracy}%`;

    // Dynamic stats label adaptation for tracking vs click drills
    const hmCell = document.querySelector('.stats-matrix .stat-cell:nth-child(2) .stat-name');
    const hmVal = document.getElementById('summary-hits-misses');
    const streakCell = document.querySelector('.stats-matrix .stat-cell:nth-child(4) .stat-name');
    if (mode?.isContinuousTracking) {
      if (hmCell) hmCell.textContent = t('On / off target');
      if (hmVal) hmVal.textContent = `${stats.trackingTimeOn}s / ${(mode.duration - parseFloat(stats.trackingTimeOn)).toFixed(1)}s`;
      if (streakCell) streakCell.textContent = t('Longest lock');
      document.getElementById('summary-streak').textContent = typeof stats.maxStreak === 'string' ? stats.maxStreak : `${stats.maxStreak}s`;
    } else {
      if (hmCell) hmCell.textContent = t('Hits / misses');
      if (hmVal) hmVal.textContent = `${stats.hits} / ${stats.misses}`;
      if (streakCell) streakCell.textContent = t('Best streak');
      document.getElementById('summary-streak').textContent = `${stats.maxStreak}x`;
    }

    document.getElementById('summary-reaction').textContent = `${stats.avgReactionTime}ms`;
    document.getElementById('summary-kps').textContent = stats.kps;
    document.getElementById('summary-weapon').textContent = weaponDef(this.selectedWeaponId).name;

    // Personal best per drill
    const bests = settingsManager.get('bests') || {};
    const prevBest = bests[mode.id] || 0;
    const isNewBest = stats.score > prevBest;
    if (isNewBest) {
      settingsManager.set('bests', { ...bests, [mode.id]: stats.score });
      this.populateModes();
    }
    const bestEl = document.getElementById('summary-best');
    if (bestEl) {
      bestEl.textContent = isNewBest
        ? (prevBest ? t('New personal best +{0}', (stats.score - prevBest).toLocaleString()) : t('First record set'))
        : t('Personal best {0}', prevBest.toLocaleString());
      bestEl.classList.toggle('is-new-best', isNewBest);
    }

    this.gameHud.classList.add('hidden');
    this.gameoverModal.classList.remove('hidden');
    this.setMenuMode(true);

    if (isNewBest && stats.score > 0) {
      confetti({
        particleCount: 90,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#ff6a3d', '#ffffff', '#ffb199']
      });
    }
  }

  // ---------- online ----------
  enterOnline(game) {
    this.online = game;
    this.onlineSince = Date.now();
    // A drill or free look may have been started while the connection was opening
    clearInterval(this.countInterval);
    this.isCountingDown = this.isInspecting = false;
    this.countdownOverlay.classList.add('hidden');
    this.gameoverModal.classList.add('hidden');
    document.getElementById('inspect-arena-bar')?.classList.add('hidden');
    this.weaponController.stopShooting();
    this.targetManager.clearAllTargets();
    this.offlineView = { infinite: this.weaponController.infiniteAmmo };
    this.particleSystem.clearAll();
    this.particleSystem.scene = game.world.scene;
    this.particleSystem.warm();
    this.weaponController.warm(this.carried());
    game.world.scene.add(this.camera); // the camera carries the gun and its lights
    document.body.classList.add('is-online');
    this.setPauseTexts();
    this.setMenuMode(false);
    this.uiOverlay.classList.add('hidden');
    this.pauseModal.classList.add('hidden');
    this.gameHud.classList.remove('hidden');
    this.isPlaying = true;
    this.isPaused = false;
    document.activeElement?.blur?.();
    this.renderer.compile(game.world.scene, this.camera);
    this.lockPointer();
  }

  exitOnline(why) {
    this.particleSystem.clearAll();
    this.particleSystem.scene = this.scene;
    this.scene.add(this.camera);
    this.camera.position.set(0, 1.8, 2);
    this.cameraPitch = 0;
    this.weaponController.disabled = false;
    this.weaponController.fairRecoil = false;
    this.weaponController.moveSpread = 0;
    Object.assign(this.weaponController.move, { speed: 0, side: 0, vy: 0, ground: true });
    this.weaponController.resetRecoil();
    this.online = null;
    this.weaponController.refill();
    this.selectWeapon(this.loadout.main);
    this.weaponController.setInfiniteAmmo(this.offlineView.infinite);
    this.updateInfiniteAmmoHUD();
    document.body.classList.remove('is-online');
    this.ammoBoxEl.classList.remove('hidden');
    document.getElementById('online-menu').replaceChildren();
    this.setPauseTexts();
    settingsManager.set('stats', this.stats);
    this.returnToMenu();
    document.querySelector('.nav-btn[data-tab="online"]').click();
    this.onlineMenu.status(why, !!why);
  }

  returnToMenu() {
    this.isPlaying = false;
    this.choosing = false;
    document.getElementById('choose-weapons').classList.add('hidden');
    this.isPaused = false;
    this.isInspecting = false;
    this.weaponController.stopShooting();
    if (document.exitPointerLock) document.exitPointerLock();

    const pill = document.getElementById('inspect-arena-bar');
    if (pill) pill.classList.add('hidden');

    this.targetManager.clearAllTargets();
    this.particleSystem.clearAll();
    this.gameHud.classList.add('hidden');
    this.pauseModal.classList.add('hidden');
    this.gameoverModal.classList.add('hidden');
    this.uiOverlay.classList.remove('hidden');
    this.setMenuMode(true);
    this.updatePresence();
  }

  // Menus: no crosshair, no viewmodel. Inspect mode keeps the crosshair as a look-dot.
  setMenuMode(on, keepCrosshair = false) {
    document.body.classList.toggle('in-menu', on && !keepCrosshair);
    this.weaponController.setMeshHidden(on);
  }

  inspectArenaMode() {
    this.isInspecting = true;
    this.setMenuMode(true, true);
    this.uiOverlay.classList.add('hidden');
    let pill = document.getElementById('inspect-arena-bar');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'inspect-arena-bar';
      pill.className = 'inspect-arena-bar';
      pill.innerHTML = `
        <div class="inspect-text"><b>${t('Free look')}</b> ${t('Click to look around')}</div>
        <button type="button" id="btn-close-inspect" class="btn-secondary">${t('Back to menu (Esc)')}</button>
      `;
      document.body.appendChild(pill);
      document.getElementById('btn-close-inspect').addEventListener('click', () => {
        this.exitArenaInspect();
      });
    }
    pill.classList.remove('hidden');
    this.lockPointer();
  }

  exitArenaInspect() {
    this.isInspecting = false;
    const pill = document.getElementById('inspect-arena-bar');
    if (pill) pill.classList.add('hidden');
    this.uiOverlay.classList.remove('hidden');
    this.setMenuMode(true);
    if (document.exitPointerLock) document.exitPointerLock();
  }

  // Frame pacing. Skipping rAF ticks to honour a cap starves Chromium's frame
  // scheduler (a 240 cap ran at ~110 FPS in the exe), so instead we sleep until
  // the next frame is due and only then ask for a frame.
  scheduleFrame() {
    let cap = settingsManager.get('maxFps') || 'unlimited';
    // Menus don't need thousands of FPS: keep them at the cap, 240 at most
    if ((!this.isPlaying || this.isPaused) && !this.isInspecting && (cap === 'unlimited' || +cap > 240)) cap = '240';
    // Light scenes (parkour) reach 3000+ FPS and fill the GPU queue, which then blocks for up to 80 ms
    if (cap === 'unlimited') cap = '1000';
    if (this.tuning) cap = '1000';
    // Nobody is looking (another window is in front): leave the graphics card to that window
    else if (!document.hasFocus() && (!this.isPlaying || this.isPaused)) cap = Math.min(+cap, this.online ? 60 : 30);
    // Fixed schedule (due += interval): an early or late frame shortens or stretches
    // the next wait, so the average lands exactly on the cap
    const now = performance.now();
    const interval = 1000 / +cap;
    this.frameDue = Math.max((this.frameDue || now) + interval, now - interval);
    const wait = this.frameDue - now;
    // While playing, ask for the next frame at once and hold it until it is due: after an idle
    // gap Chromium often delivers a frame ~18 ms late. Costs CPU, so menus and low caps sleep.
    if ((this.tuning || this.isPlaying && !this.isPaused) && interval < 9) {
      return this.afterMessages(() => { while (performance.now() < this.frameDue); this.animate(); });
    }
    if (wait > 1) setTimeout(() => requestAnimationFrame(this.animate), wait - 1);
    else this.afterMessages(this.animate);
  }

  // Asks for the next frame; every 15 ms only after all that is waiting had its turn. While a mouse
  // button is held Chromium puts frames before all else: with a frame always asked for, the packets
  // of the friends were not read for 2 seconds and everybody froze as long as you kept shooting.
  afterMessages(frame) {
    const now = performance.now();
    if (now - (this.turnAt || 0) < 15) return requestAnimationFrame(frame);
    this.turnAt = now;
    if (!this.turn) {
      this.turn = new MessageChannel();
      this.turn.port1.onmessage = () => requestAnimationFrame(this.nextFrame);
    }
    this.nextFrame = frame;
    this.turn.port2.postMessage(0);
  }

  // An invisible dot that moves while a button is held: otherwise the frame after such a turn is often 20 ms late
  stayAwake(on) {
    if (!this.awake) {
      const dot = document.body.appendChild(document.createElement('i'));
      dot.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;pointer-events:none;will-change:transform';
      this.awake = dot.animate([{ transform: 'none' }, { transform: 'translateX(1px)' }], { duration: 1000, iterations: Infinity });
    }
    if (on) this.awake.play(); else this.awake.pause();
  }

  animate() {
    const start = performance.now();
    try {
      this.renderFrame();
    } finally {
      this.jsMs += performance.now() - start;
      this.scheduleFrame();
    }
  }

  renderFrame() {
    const start = performance.now(), waited = this.gpuQueue.wait(); // first, so the frame uses the newest mouse input
    const now = performance.now();
    if (waited) this.gpuWaits++;
    this.waitMs += now - start;
    this.jsMs -= now - start;
    this.frames++;

    // Reset the measurement window anchor for the frame counter
    this.lastFrameRenderTime = now;
    this.fpsFrames++;

    const delta = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;
    this.tickPlayStats(delta, now);

    if (this.online) {
      this.online.update(delta, now);
    } else if (this.isPlaying && !this.isPaused) {
      this.targetManager.update(delta);
      this.weaponController.update(delta);
      this.particleSystem.update(delta);
      this.updateCameraRotation();

      // Continuous tracking mode live raycast logic
      const modeDef = MODES_CONFIG[this.selectedModeId];
      if (modeDef?.isContinuousTracking) {
        this.updateContinuousTracking(delta, now);
      }

      this.tickTimer(delta);
    } else {
      // Gentle idle scene rotation on menu (not while inspecting / counting down)
      if (!this.isPlaying && !this.isInspecting && !this.isCountingDown) {
        this.cameraYaw += delta * 0.04;
        this.updateCameraRotation();
      }
      this.particleSystem.update(delta);
    }

    const reloading = this.weaponController.isReloading;
    if (reloading !== this._wasReloading) {
      this._wasReloading = reloading;
      this.ammoBoxEl?.classList.toggle('is-reloading', reloading);
    }

    // Accurate Live FPS update every 500ms (average of rendered frames)
    if (now - this.fpsLastTime >= 500) {
      const elapsedMs = now - this.fpsLastTime;
      if (this.fpsFrames > 0 && elapsedMs > 0) {
        this.currentFps = Math.round((this.fpsFrames * 1000) / elapsedMs);
      }
      if (settingsManager.get('autoQuality') && document.hasFocus() && !this.tuning) {
        const target = Math.min(+settingsManager.get('maxFps') || Infinity, this.displayHz, 144);
        if (this.autoQuality.sample(this.currentFps, target, this.gpuWaits / this.fpsFrames)) this.applyQuality();
      }
      this.notePlayFps(elapsedMs);
      this.gpuWaits = 0;
      this.fpsFrames = 0;
      this.fpsLastTime = now;
      const showFps = settingsManager.get('showFps') !== false;
      if (this.fpsElHeader) {
        this.fpsElHeader.textContent = `${this.currentFps} FPS`;
        this.fpsElHeader.style.display = showFps ? '' : 'none';
      }
      if (this.fpsElHud) {
        this.fpsElHud.textContent = this.currentFps;
        this.fpsElHud.parentElement.classList.toggle('hidden', !showFps);
      }
    }

    this.particleSystem.pointScale.value = this.canvas.height / 2; // follows resize / render scale
    this.renderer.render(this.online ? this.online.world.scene : this.scene, this.camera);
    this.gpuQueue.push();
  }
}

// Instantiate on load (also re-triggered on DOM ready as a safety net)
function initApp() {
  if (window.aimGameApp) return;
  try {
    window.aimGameApp = new AimGameApp();
  } catch (err) {
    console.error('ERROR IN AimGameApp CONSTRUCTOR:', err);
  }
}

initApp();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp, { once: true });
}
