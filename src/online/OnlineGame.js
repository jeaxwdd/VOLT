// One online session: connection, own movement, other players, shooting.
// Nothing you do waits for the network: movement, aim, shots and hitmarkers are
// instant and the server only confirms health and score.
import * as THREE from 'three';
import { SkyLyrics, listenToMusic, lyricsSettings, setLyrics } from './lyrics.js';
import { MODES, MAPS, courseMap, PUSH, canPush, pushSpot, KNIFE_REACH } from '../../shared/maps.mjs';
import { LOBBY, SIDES, zoneOf, inStart, spotIn } from '../../shared/freeroom.mjs';
import { PLAYER, MOVE, TICK, newBody, stepPlayer, rayWorld, rayBox, rayBody, hitbox } from '../../shared/physics.mjs';
import { settingsManager } from '../core/SettingsManager.js';
import { soundManager } from '../audio/SoundEngine.js';
import { World, Rig } from './world.js';
import { Casino } from './casino.js';
import { Arcade } from './arcade.js';
import { Gates } from './gates.js';
import { Pet } from './pets.js';
import { DANCE_MS } from './dances.js';
import { boom, LOUD } from '../core/booms.js';
import { ITEMS, CZ } from '../../shared/casino.mjs';
import { wallet, saveWallet, worn } from '../core/wallet.js';
import { gameKey, keyed } from '../core/keys.js';
import { WEAPON_DEFINITIONS } from '../weapons/WeaponDefinitions.js';
import { OnlineHud } from './OnlineHud.js';
import { PeerSocket, isCode } from './p2p.js';
import { t as tr } from '../core/i18n.js'; // `t` is a distance or a time in here

export const PROTOCOL = 13;
export const DEFAULT_PORT = 27900;
const SEND_MS = 1000 / 60;
const CUT_MS = 800, GONE_MS = 10000; // no word from the room: stand still, then give up
const TEAM_COLORS = ['', '#f2645a', '#5a9bf2'];
const MODE_NAMES = new Set([...Object.values(MODES), ...Object.values(ITEMS)].map(m => m.name)); // names a notice may contain
const r3 = (v) => Math.round(v * 1000) / 1000;
const _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

// "192.168.1.20", "192.168.1.20:27900" or "http://192.168.1.20:27900/" -> ws url
export function parseAddress(text) {
  const clean = String(text || '').trim().replace(/^\w+:\/\//, '').replace(/\/.*$/, '');
  if (!clean) return null;
  try {
    const u = new URL(`ws://${clean}`);
    return `ws://${u.hostname}:${u.port || (/:80$/.test(clean) ? 80 : DEFAULT_PORT)}`;
  } catch { return null; }
}

export function connect(app, { address, name, pass = '', key = '' }) {
  const code = isCode(address), url = code || parseAddress(address);
  if (!url) return Promise.reject(new Error('That address does not look right. Example: K7F3QX or 192.168.1.20:27900'));
  return new Promise((resolve, reject) => {
    const ws = code ? new PeerSocket(address) : new WebSocket(url);
    let game = null;
    const timer = setTimeout(() => { reject(new Error('No answer. Is the room still open?')); ws.close(); }, code ? 32000 : 7000);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, name, pass, key, wallet: wallet() }));
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'welcome') {
        clearTimeout(timer);
        game = new OnlineGame(app, ws, m.id);
        resolve(game);
      } else if (m.t === 'error') {
        clearTimeout(timer);
        if (game) game.leave(m.text); else reject(new Error(m.text));
      } else {
        game?.message(m);
      }
    };
    ws.onclose = (e) => {
      clearTimeout(timer);
      if (game) game.leave('Connection to the room was lost.');
      else reject(new Error(code && e.reason || 'Could not connect. Check the address, and that the room is open.'));
    };
  });
}

class OnlineGame {
  constructor(app, ws, id) {
    this.app = app;
    this.ws = ws;
    this.id = id;
    this.room = null;
    this.world = new World();
    this.casino = new Casino(this);
    this.hud = new OnlineHud(this);
    this.gates = new Gates(this);
    this.arcade = new Arcade(this);
    this.world.more = [...this.casino.boards, ...this.arcade.boards];
    this.lyrics = new SkyLyrics(app.renderer, this.world.scene, app.camera);
    listenToMusic(true);
    this.fresh = true;              // something was never drawn yet, see World.preload
    this.remotes = new Map();       // id -> { rig, buf, offset, jitter }
    this.keys = new Set();
    this.body = newBody();
    this.prev = { x: 0, y: 0, z: 0 };
    this.acc = 0;
    this.turning = 0;               // how fast the view turns to the right, radians a second
    this.stepUp = 0;                // smooths the camera over stairs
    this.life = 0;
    this.alive = false;
    this.spec = false;
    this.follow = 0;                // id of the player the camera sticks to while watching
    this.hp = 100;
    this.gun = '';
    this.freezeUntil = 0;
    this.endsAt = 0;
    this.runStart = 0;
    this.cp = 0;
    this.ping = 0;
    this.lastSent = 0;
    this.lastPose = '';
    this.freshTrigger = false;
    this.ownWeapon = app.selectedWeaponId;
    this.people = [];
    this.zone = 'hall';             // where in the Free Room, see shared/freeroom.mjs

    this.onKeyUp = (e) => {
      const code = gameKey(e.code);
      this.keys.delete(code);
      if (code === 'Tab') this.hud.showBoard(false);
    };
    this.onBlur = () => { this.keys.clear(); this.hud.showBoard(false); };
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    // On a timer, not per frame: keeps the connection alive while the window is hidden
    // and tells quickly when it is gone
    this.heard = performance.now();
    this.pinger = setInterval(() => {
      if (performance.now() - this.heard > GONE_MS) return this.leave('Connection to the room was lost.');
      this.send({ t: 'ping', c: performance.now(), p: this.ping }, true);
    }, 250);
    app.enterOnline(this);
  }

  // quick: may get lost, but never waits for an older message (only matters with room codes)
  send(m, quick = false) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m), quick); }
  get me() { return this.room?.players.find(p => p.id === this.id); }
  get mode() { return MODES[this.room.mode]; }
  get inMatch() { return this.room?.phase === 'live' || this.room?.phase === 'end'; }
  get map() { return !this.inMatch ? LOBBY : this.mode.course ? courseMap(this.room.map, this.room.level) : MAPS[this.room.map]; }
  get free() { return !!this.room && !this.inMatch; }
  // The course under your feet: the one of the match, or the one behind a window of the Free Room
  get course() { return this.free ? this.world.lanes[this.zone]?.map : this.room.phase === 'live' && this.mode.course ? this.map : null; }
  get lanes() { return { west: this.world.lanes.west.map, east: this.world.lanes.east.map }; }
  zoneOf(id) { const p = id === this.id ? this.body : this.remotes.get(id)?.rig.last; return p ? zoneOf(p.x, p.z) : 'hall'; }
  get isHost() { return this.room?.host === this.id; }
  player(id) { return this.room?.players.find(p => p.id === id); }
  color(p) { return this.inMatch && p.team ? TEAM_COLORS[p.team] : p.color; }

  leave(why = '') {
    if (this.closed) return;
    this.closed = true;
    soundManager.wind(0);
    clearInterval(this.pinger);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.ws.close();
    this.hud.remove();
    this.app.exitOnline(why);
    this.remotes.forEach(r => { r.rig.remove(); r.pet?.remove(); });
    this.pet?.remove();
    this.self?.remove();
    this.casino.dispose();
    this.arcade.dispose();
    this.gates.dispose();
    this.lyrics.dispose();
    listenToMusic(false);
    this.world.dispose();
  }

  // ---------- messages ----------
  message(m) {
    const now = this.heard = performance.now();
    switch (m.t) {
      case 'room': return this.onRoom(m, now);
      case 'spawn': return this.onSpawn(m, now);
      case 's': return this.onPose(m.id, m.c, m.p, now);
      case 'b': for (const [id, ...p] of m.b) this.onPose(id, m.c, p, now); return;
      case 'shoot': return this.onRemoteShot(m);
      case 'round': {
        const mine = !this.spec && this.me?.team;
        this.hud.big(mine ? tr(mine === m.win ? 'Round won' : 'Round lost') : '', mine ? '' : tr(m.win === 1 ? 'Red wins the round' : 'Blue wins the round'), 1800);
        return;
      }
      case 'hurt': {
        const v = this.player(m.id);
        if (v) { v.hp = m.hp; this.hud.fighters(); }
        this.remotes.get(m.id)?.rig.flinch(m.b);
        if (m.by === this.id && m.id !== this.id) this.hud.damage(m.d, m.b, !m.hp);
        if (m.id === this.id) { this.hp = m.hp; this.hud.hurt(this.remotes.get(m.by)?.rig.last, this.body, this.app.cameraYaw); }
        return;
      }
      case 'kill': return this.onKill(m);
      case 'gun':
        this.gun = m.gun;
        this.giveWeapon();
        return;
      case 'targets':
        if (m.clear) this.world.clearTargets();
        m.add?.forEach(t => this.world.addTarget(t));
        if (m.del !== undefined) {
          const t = this.world.removeTarget(m.del);
          if (t) this.app.particleSystem.createTargetExplosion(t.mesh.position, this.player(m.by)?.color || 0xffffff, 14);
        }
        return;
      case 'finish': {
        const p = this.player(m.id);
        this.hud.feed(tr('{0} finished {1} in {2} s', p?.name, tr(MAPS[m.map.split('/')[0]].name), (m.ms / 1000).toFixed(2)));
        if (m.id === this.id) {
          this.runStart = 0;
          this.hud.big(tr('{0} s', (m.ms / 1000).toFixed(2)), keyed(tr('Finished! Press T to try for a better time'), tr), 5000);
          soundManager.playGameOver();
        }
        return;
      }
      case 'push': {
        const who = this.player(m.by), r = this.remotes.get(m.id === this.id ? m.by : m.id);
        if (m.id === this.id) {
          const b = this.body;
          Object.assign(b, { vx: m.x * PUSH.speed, vz: m.z * PUSH.speed, vy: PUSH.up, ground: false, coyote: 0, boosted: true }); // steer against it
          this.hud.big('', tr('{0} pushed you', who?.name), 1200);
        }
        if (m.id === this.id || m.by === this.id) soundManager.playPush();
        else if (r) this.hear(r.rig.last, 5, () => soundManager.playPush());
        return;
      }
      case 'back': // the connection was gone for a moment: continue where the others last saw us
        this.life = m.life;
        this.teleport(...m.p, this.app.cameraYaw, this.app.cameraPitch);
        return;
      case 'aimdone':
        this.hud.big(tr('{0} hits', m.score), tr('{0}% accuracy', m.hit) + (m.best ? `  ·  ${tr('New record')}` : ''), 3500);
        soundManager.playGameOver();
        return;
      case 'dance':
        if (m.id !== this.id) { const rig = this.remotes.get(m.id)?.rig; if (m.d) rig?.dance(m.d); else rig?.stopDance(); }
        else if (m.d) this.startDance(m.d);
        return;
      case 'level':
        this.hud.level(m.n, m.coins);
        soundManager.playCasino('big', 0.7);
        return;
      case 'wave':
        if (m.done) { this.hud.big(tr('Wave {0} survived', m.n), m.n < this.mode.limit ? tr('Take a breath, the next one is coming') : '', 3500); soundManager.playGameOver(); }
        else { this.hud.big(tr('Wave {0}', m.n), tr(m.n === this.mode.limit ? 'The last one' : 'They are coming'), 2600); soundManager.playZombie(); }
        return;
      case 'wallet': // `due` is money that already belongs to me but is still spinning
        saveWallet({ coins: m.coins + m.due, own: m.own, wear: m.wear, xp: m.xp });
        this.purse = m.coins;
        this.stat = m.stat;
        this.hud.money(m.coins, m.d, m.why);
        if (m.d > 0 && m.why && m.why !== 'Level up') soundManager.playCasino(m.d >= 2000 ? 'big' : 'win', 0.8);
        this.casino.refresh();
        return;
      case 'arc': return this.arcade.receive(m);
      case 'cas': return this.casino.receive(m);
      case 'pong': this.ping = Math.round(now - m.c); return;
      case 'chat': { const p = this.player(m.id); if (p) this.hud.chat(p.name, this.color(p), m.text); return; }
      case 'notice': return this.hud.feed(tr(m.text, ...(m.args || []).map(a => MODE_NAMES.has(a) ? tr(a) : a)));
      case 'load': {
        const r = this.remotes.get(m.id), def = WEAPON_DEFINITIONS[m.w];
        if (!r?.here || !def) return;
        r.rig.reload(def.reloadTime);
        return this.hear(r.rig.last, 3, () => soundManager.playReload(def.reloadTime, m.w === 'sheriff'));
      }
      case 'left': { const r = this.remotes.get(m.id); r?.rig.remove(); r?.pet?.remove(); this.remotes.delete(m.id); return; }
    }
  }

  // One position of another player or a bot; `c` is the sender's clock
  onPose(id, c, p, now) {
    const r = this.remotes.get(id);
    if (!r) return;
    const late = now - c, last = r.buf.at(-1);
    r.offset = Math.min(r.offset + 0.01, late);           // fastest trip seen, forgetting slowly
    if (last && c <= last.t) return;                      // overtaken by a newer one: not needed, and no reason to wait longer
    r.jitter = Math.max(r.jitter * 0.98, late - r.offset);
    // Standing still sends fewer packets: do not stretch the first step over that gap
    if (last && c - last.t > 50) r.buf.push({ t: c - 16, p: last.p });
    r.buf.push({ t: c, p });
    if (r.buf.length > 40) r.buf.shift();
  }

  onRoom(m, now) {
    const before = this.room;
    this.room = m;
    this.roomAt = now;
    this.endsAt = m.left ? now + m.left : 0;
    if (m.phase === 'starting') this.world.prepare(MAPS[m.map]);
    if (this.world.map !== this.map) {
      this.app.particleSystem.clearAll();
      this.world.load(this.map);
      this.remotes.forEach(r => { r.buf.length = 0; });
    }
    for (const p of m.players) {
      if (p.id === this.id) continue;
      let r = this.remotes.get(p.id);
      if (!r) this.remotes.set(p.id, r = { rig: new Rig(this.world.scene, p.name, p.color), buf: [], offset: Infinity, jitter: 0 });
      r.rig.setLook(p.name, this.color(p), this.inMatch && this.mode.teams && !this.mode.coop ? { ...p.wear, outfit: '', back: '', team: true } : p.wear); // teams must stay easy to tell apart
      r.wear = p.wear;
      r.knife = p.kn;
      r.gun = p.gun;
      r.show = p.alive || p.spec; // spectators stand behind the glass
      const pvp = m.phase === 'live' && this.mode.pvp;
      r.rig.label.visible = !r.rig.dead && (!pvp || p.spec || !!this.me?.spec || (!!p.team && p.team === this.me?.team)); // enemy names would give away positions
    }
    if (!this.free) { this.casino.show(false); this.arcade.hide(); this.gates.hide(); }
    if (this.free) {
      this.casino.draw(['rich']);
      const changed = this.world.setLanes(m.lanes);
      if (changed.includes(this.zone)) { this.goTo(this.zone); this.hud.big(tr(this.course.name), tr('New course'), 1800); }
      this.drawBoards(now);
    }
    if (before && before.phase !== m.phase) {
      if (m.phase === 'end') soundManager.playGameOver();
      if (m.phase !== 'starting') this.hud.big('', '', 0); // no leftover countdown
      if (m.phase === 'lobby') this.runStart = 0;
      this.lastCount = null;
    }
    const me = this.me;
    if (me) { if (!this.free) this.cp = Math.max(this.cp, me.cp); if (this.alive) this.hp = me.hp; }
    this.updateMarker();
    this.app.updatePresence('online');
    this.hud.refresh();
  }

  onSpawn(m, now) {
    if (m.id !== this.id) {
      const r = this.remotes.get(m.id);
      if (r) r.buf.length = 0;
      if (this.mode.waves && this.player(m.id)?.bot) this.app.particleSystem.createTargetExplosion(_a.set(m.p[0], m.p[1] + 0.9, m.p[2]), 0x8fd14f, 20);
      return;
    }
    this.endDance();
    const app = this.app;
    this.life = m.life;
    this.spec = m.spec;
    this.alive = !m.spec; // a spectator has a body too, but no health and no gun
    this.hp = 100;
    this.gun = m.gun;
    this.cp = 0;
    this.zone = 'hall';
    this.fallSent = false;
    this.follow = 0;
    this.freezeUntil = now + m.freeze;
    this.lastCount = null;
    this.runStart = this.room.phase === 'live' && this.mode.course ? this.freezeUntil : 0;
    this.teleport(...m.p);
    app.weaponController.refill();
    app.weaponController.resetRecoil();
    app.weaponController.stopShooting();
    if (app.weaponController.isAds) app.toggleADS(false);
    app.weaponController.setInfiniteAmmo(!this.pvp);
    app.updateInfiniteAmmoHUD();
    this.onCourse = !!this.course && !this.spec;
    this.giveWeapon(true);
    this.updateMarker();
    this.hud.refresh();
  }

  get pvp() { return this.inMatch && !!this.mode.pvp; }

  teleport(x, y, z, yaw, pitch = 0) {
    this.endDance();
    this.body = newBody(x, y, z);
    this.prev = { x, y, z };
    this.acc = 0;
    this.stepUp = 0;
    this.app.camera.position.set(x, y + PLAYER.eye, z);
    this.app.cameraYaw = yaw;
    this.app.cameraPitch = pitch;
  }

  onKill(m) {
    const v = this.player(m.id), k = this.player(m.by);
    if (!this.mode.waves || !v?.bot) this.hud.kill(k && { name: k.name, color: this.color(k) }, v && { name: v.name, color: this.color(v) }, m.w, m.by === this.id || m.id === this.id, m.head);
    if (m.id === this.id) {
      this.alive = false;
      this.hp = 0;
      this.app.weaponController.stopShooting();
      if (this.app.weaponController.isAds) this.app.toggleADS(false);
      this.deadAt = performance.now();
      this.hud.big(k ? tr('{0} got you', k.name) : tr('You fell'), tr(this.mode.versus ? 'You watch until the round is over' : this.mode.waves ? 'You are back after this wave' : 'Back in a moment'), 2000);
    } else {
      const r = this.remotes.get(m.id);
      if (r) {
        if (r.rig.root.visible) {
          const p = r.rig.last, walls = this.world.walls, down = rayWorld({ x: p.x, y: p.y + 0.6, z: p.z }, { x: 0, y: -1, z: 0 }, walls, 30);
          r.rig.die(m.by === this.id ? this.body : this.remotes.get(m.by)?.rig.last, !!m.head, down.box ? p.y + 0.6 - down.t : p.y - 30, (x, z) => rayWorld({ x: p.x, y: p.y + 0.5, z: p.z }, { x, y: 0, z }, walls, 4).t);
        }
        r.show = false;
        const at = _a.copy(r.rig.last).setY(r.rig.last.y + 1.1).clone(), fx = m.by === this.id ? wallet().wear.boom : this.remotes.get(m.by)?.wear?.boom;
        if (!boom(this.app.particleSystem, fx, at)) this.app.particleSystem.createTargetExplosion(at, r.rig.color, 14);
        else if (LOUD.has(fx)) this.hear(at, 14, () => soundManager.playBoom(fx));
      }
      if (m.by === this.id) { if (!this.mode.waves) this.hud.big('', tr('You got {0}', v?.name), 1200); soundManager.playHitSound(true); }
    }
  }

  // Server says which gun a mode forces; otherwise you keep your own
  giveWeapon(refill) {
    const app = this.app;
    if (!app.carried().includes(this.ownWeapon)) this.ownWeapon = app.loadout.main; // swapped for another one meanwhile
    const id = this.onCourse ? 'knife' : this.gun || this.ownWeapon;
    if (app.selectedWeaponId !== id || refill) app.selectWeapon(id, true);
  }

  // Called by the app when the player picks a gun (1-3, Q, the wheel or the page with all of them)
  changeWeapon(id) {
    if (this.onCourse || this.app.weaponController.meshHidden) return false;
    if (this.gun) { if (id !== 'knife' && id !== this.gun) { this.hud.feed(tr('This mode decides your gun')); return false; } } else this.ownWeapon = id;
    return true;
  }

  weaponChanged() {
    const wc = this.app.weaponController;
    this.send({ t: 'hold', k: !!wc.knife, w: wc.currentWeaponId });
  }

  // Everybody sees and hears me change the magazine
  reloads() { this.send({ t: 'load', w: this.app.weaponController.currentWeaponId }); }

  // ---------- shooting ----------
  trigger() {
    this.freshTrigger = true;
    if (this.watching) this.nextFollow();
    if (this.app.isPaused) return;
    if (this.dancing) return this.endDance();
    if (this.course) { this.shove(); return this.app.weaponController.swing(false, true); }
    if (!this.free) return;
    if (this.app.weaponController.knife && this.aimed?.item) this.press(); // a knife does not reach the boards
    else if (this.zone === 'casino') this.press(); // no guns in here, a click presses the button
    else if (this.zone === 'arcade') { if (this.aimed?.item && !this.arcade.seat) this.press(); else this.arcade.down(); }
  }
  release() { this.arcade.letGo(); }

  // Whoever I could push right now: on the same pushing place, close and in front of me
  shoveTarget() {
    const b = this.body, me = [b.x, b.y, b.z], map = this.course;
    if (!map || this.follow || this.spec || !pushSpot(map, me)) return 0;
    const sin = -Math.sin(this.app.cameraYaw), cos = -Math.cos(this.app.cameraYaw);
    let best = 0, near = PUSH.reach;
    for (const [id, r] of this.remotes) {
      if (!r.here) continue;
      const p = r.rig.last, dx = p.x - b.x, dz = p.z - b.z, far = Math.hypot(dx, dz);
      if (far < near && dx * sin + dz * cos > far * 0.3 && canPush(map, me, [p.x, p.y, p.z])) { best = id; near = far; }
    }
    return best;
  }
  shove() {
    const now = performance.now(), id = this.shoveTarget();
    if (!id || now - (this.shovedAt || 0) < PUSH.every) return;
    this.shovedAt = now;
    this.send({ t: 'push', id });
  }

  // The button under the crosshair
  press(item = this.aimed?.item) {
    if (!item || this.follow) return;
    if (this.casino.boards.includes(this.aimed?.board)) return this.casino.press(item.action);
    if (this.arcade.boards.includes(this.aimed?.board)) return this.arcade.press(item.action);
    this.send(item.action);
    soundManager.playUIClick();
  }

  // ---------- dancing ----------
  // You see yourself from outside meanwhile. The room says when it starts, so the others see the same
  startDance(id) {
    if (this.dancing || !this.alive || this.follow || this.arcade.busy) return;
    this.self ??= new Rig(this.world.scene, '', this.me.color);
    this.self.setLook('', this.me.color, wallet().wear);
    this.self.label.visible = false;
    this.self.dance(id);
    this.dancing = { at: performance.now(), yaw: this.app.cameraYaw };
    this.app.weaponController.stopShooting();
    if (this.app.weaponController.isAds) this.app.toggleADS(false);
    this.app.cameraYaw += Math.PI; // from the front
    this.app.cameraPitch = -0.12;
  }
  endDance() {
    if (!this.dancing) return;
    this.app.cameraYaw = this.dancing.yaw;
    this.app.cameraPitch = 0;
    this.dancing = null;
    this.self.stopDance();
    this.self.root.visible = false;
    this.send({ t: 'dance', on: false });
  }

  // Whoever has a pet is followed by it, except in a fight: there it would give away where you are
  walkPet(o, wear, show, p, yaw, air, delta) {
    const id = (show && (this.free || this.mode.course) && wear?.pet) || '';
    if ((o.pet?.id || '') !== id) { o.pet?.remove(); o.pet = id ? new Pet(this.world.scene, id) : null; }
    o.pet?.update(p, yaw, air, delta);
  }

  // ---------- watching ----------
  // Behind the glass, or dead until the next round of a versus match
  get watching() { return this.inMatch && (this.spec || (!this.alive && !!(this.mode.versus || this.mode.waves) && performance.now() - this.deadAt > 1200)); }

  // Next living fighter; after the last one a spectator is back in the viewing room
  nextFollow() {
    const list = this.room.players.filter(p => p.alive && !p.spec && p.id !== this.id && !(this.mode.waves && p.bot) && this.remotes.get(p.id)?.here).map(p => p.id);
    if (!this.spec && this.me?.team) list.sort((a, b) => (this.player(b).team === this.me.team) - (this.player(a).team === this.me.team));
    this.follow = list[list.indexOf(this.follow) + 1] || (this.spec || this.free ? 0 : list[0] || 0);
    this.hud.refresh();
  }

  // Walk there without walking
  goTo(zone) {
    this.arcade.standUp();
    this.follow = 0;
    this.keys.clear();
    this.teleport(...spotIn(zone, this.lanes));
    this.enterZone(zone);
    this.sendPose(performance.now(), true);
    this.hud.refresh();
  }

  enterZone(zone) {
    this.zone = zone;
    this.cp = 0;
    this.runStart = 0;
    this.app.weaponController.stopShooting();
    this.updateMarker();
    this.hud.refresh();
    this.drawBoards(performance.now());
  }

  // Only what is close can stop me: 128 steps a second over a few boxes instead of all of them
  nearBoxes() {
    const b = this.body, all = this.world.solid, n = this.near ??= {};
    if (n.all !== all || Math.abs(b.x - n.x) > 2 || Math.abs(b.z - n.z) > 2) Object.assign(n, { all, x: b.x, z: b.z, list: all.filter(k => k.x1 > b.x - 5 && k.x0 < b.x + 5 && k.z1 > b.z - 5 && k.z0 < b.z + 5) });
    return n.list;
  }

  // The boards show who is where and how much time is left
  drawBoards(now) {
    if (this.free && this.world.hallOn === false) return; // nobody sees them from the casino
    this.boardsAt = now;
    this.world.updateBoards(this.room, this.id, (zone) => this.room.players.filter(p => !p.bot && this.zoneOf(p.id) === zone).map(p => p.name), now - this.roomAt);
  }

  // Camera behind the followed player; the mouse still turns it. False when there is nobody to follow
  followCam() {
    if (this.free) { if (!this.follow) return false; if (!this.player(this.follow)) { this.nextFollow(); return false; } }
    else if (!this.watching) return false;
    else if ((!this.spec && !this.follow) || (this.follow && !this.player(this.follow)?.alive)) { this.follow = 0; this.nextFollow(); }
    const r = this.remotes.get(this.follow);
    if (!r?.here) return false;
    this.orbit(r.rig.last);
    return true;
  }
  orbit(p) {
    const app = this.app, cos = Math.cos(app.cameraPitch);
    const o = { x: p.x, y: p.y + 1.75, z: p.z };
    const d = { x: Math.sin(app.cameraYaw) * cos, y: -Math.sin(app.cameraPitch), z: Math.cos(app.cameraYaw) * cos };
    const back = Math.max(0.3, Math.min(3.4, rayWorld(o, d, this.world.walls).t - 0.25));
    app.camera.position.set(o.x + d.x * back, o.y + d.y * back, o.z + d.z * back);
  }

  // The knife does not need an exact aim: whoever is close and in front of it
  inReach(o, d) {
    let best = KNIFE_REACH, hit = null;
    for (const [id, r] of this.remotes) {
      if (!r.here) continue;
      const p = r.rig.last, box = hitbox(p.x, p.y, p.z), x = p.x - o.x, z = p.z - o.z, far = Math.hypot(x, z);
      const t = Math.min(rayBox(o, d, box), far > 0.01 && (x * d.x + z * d.z) / far / (Math.hypot(d.x, d.z) || 1) > 0.8 && Math.abs(p.y - o.y + PLAYER.eye) < 1.4 ? Math.max(0, far - 0.35) : Infinity);
      if (t < best && !(rayWorld(o, { x: x / (far || 1), y: 0, z: z / (far || 1) }, this.world.walls, far).t < far)) { best = t; hit = { id, r }; }
    }
    return hit && { ...hit, t: best };
  }

  stab(o, d) {
    const w = this.app.weaponController.heavy ? 'stab' : 'knife', wall = rayWorld(o, d, this.world.walls), hit = this.inReach(o, d), ps = this.app.particleSystem;
    const reach = hit ? hit.t : Math.min(wall.t, KNIFE_REACH), end = _b.copy(d).multiplyScalar(reach).add(o).clone();
    this.send({ t: 'shoot', e: [r3(end.x), r3(end.y), r3(end.z)], w }, true);
    const p = hit && this.player(hit.id);
    if (hit) {
      ps.createHitSparks(end, _n.copy(d).negate(), hit.r.rig.color, 12);
      soundManager.playKnife('flesh');
      this.app.weaponController.knife?.hit(false);
      if (this.room.phase === 'live' && (this.mode.pvp || p?.bot) && p?.alive && !p.spec && !(p.team && p.team === this.me.team)) {
        this.send({ t: 'hit', id: hit.id, w, c: r3(performance.now()) });
        this.app.showHitMarker();
      }
    } else if (wall.box && wall.t < KNIFE_REACH) {
      _n.set(0, 0, 0)[wall.axis] = wall.sign;
      ps.createHitSparks(end, _n, 0xffaa44, 8);
      soundManager.playKnife('wall');
      this.app.weaponController.knife?.hit(true);
    }
  }

  shoot(ray, muzzle) {
    if (this.app.weaponController.knife) return this.stab(ray.origin, ray.direction);
    const o = ray.origin, d = ray.direction, ps = this.app.particleSystem;
    const fresh = this.freshTrigger;
    this.freshTrigger = false;
    const wall = rayWorld(o, d, this.world.walls);
    let best = wall.t, hit = null;
    for (const [id, r] of this.remotes) {
      if (!r.here) continue;
      const p = r.rig.last, h = rayBody(o, d, p.x, p.y, p.z, r.rig.root.rotation.y);
      if (h.t < best) { best = h.t; hit = { id, r, part: h.part }; }
    }
    for (const t of this.world.targets.values()) {
      const c = _a.copy(t.mesh.position).sub(o), along = c.dot(d), off = c.lengthSq() - along * along;
      if (along > 0 && off < t.r * t.r && along < best) { best = along - Math.sqrt(t.r * t.r - off); hit = { target: t }; }
    }
    const button = this.free && this.world.pick(o, d, best);
    if (button) { best = button.t; hit = { panel: button.item }; }

    const end = _b.copy(d).multiplyScalar(best).add(o).clone();
    if (settingsManager.get('bulletTracers')) ps.createTracer(muzzle, end, worn('trail')?.c);
    this.send({ t: 'shoot', e: [r3(end.x), r3(end.y), r3(end.z)], w: this.app.weaponController.currentWeaponId },
      !this.room.booths.some(b => b.by === this.id)); // only looks, except at a range, where shots are counted

    if (hit?.r) {
      const p = this.player(hit.id);
      ps.createHitSparks(end, _n.copy(d).negate(), hit.r.rig.color, 10);
      if (this.room.phase === 'live' && (this.mode.pvp || p?.bot) && p?.alive && !p.spec && !(p.team && p.team === this.me.team)) {
        this.send({ t: 'hit', id: hit.id, w: this.app.weaponController.currentWeaponId, b: hit.part, c: r3(performance.now()) });
        this.app.showHitMarker(hit.part === 'head');
        soundManager.playHitSound(hit.part === 'head');
      }
    } else if (hit?.target) {
      const t = hit.target;
      if (this.free && this.room.booths[t.b]?.by !== this.id) return; // somebody else's round
      if (t.hp > 1) { t.hp--; ps.createHitSparks(end, _n.copy(d).negate(), 0xff6a3d, 5); }
      else { this.world.removeTarget(t.i); ps.createTargetExplosion(t.mesh.position, 0xff6a3d, 18); }
      this.app.showHitMarker();
      soundManager.playHitSound();
      this.send({ t: 'thit', i: t.i });
    } else if (hit && 'panel' in hit) {
      // One vote per click: holding the trigger must not toggle it back and forth
      if (fresh && hit.panel) { this.send(hit.panel.action); soundManager.playUIClick(); this.app.showHitMarker(); }
      ps.createHitSparks(end, _n.copy(d).negate(), 0xffffff, 6);
    } else if (wall.box) {
      _n.set(0, 0, 0)[wall.axis] = wall.sign;
      ps.createHitSparks(end, _n, 0xffaa44, 10);
      if (settingsManager.get('bulletHoles')) ps.createBulletHole(end, _n);
    }
  }

  onRemoteShot(m) {
    const r = this.remotes.get(m.id);
    if (!r?.here) return;
    const rig = r.rig, yaw = rig.root.rotation.y, ps = this.app.particleSystem;
    if (m.w === 'knife' || m.w === 'stab') {
      rig.kick = -0.32;
      if (r.knife === 2) return this.hear(rig.last, 5, () => soundManager.playZombie(true));
      return this.hear(rig.last, 4, () => soundManager.playKnife(m.w === 'stab' ? 'stab' : 'swing'));
    }
    const from = new THREE.Vector3(rig.last.x - Math.sin(yaw) * 0.7, rig.last.y + 1.3, rig.last.z - Math.cos(yaw) * 0.7);
    const to = new THREE.Vector3(...m.e);
    rig.kick = 0.07; r.gun = m.w; rig.busy = 0;
    ps.createTracer(from, to, ITEMS[r.wear?.trail]?.c);
    // Not right in front of your eyes: sparks there would cover the screen
    if (to.distanceTo(this.app.camera.position) > 2) ps.createHitSparks(to, _n.copy(from).sub(to).normalize(), 0xffaa44, 6);
    this.hear(from, 12, () => soundManager.playGunshot(m.w));
  }

  // Something other people do: how it sounds depends on where it is and on walls in between
  hear(p, near, play) {
    const c = this.app.camera.position, d = _a.set(p.x - c.x, p.y + (near < 12 ? 1 : 0) - c.y, p.z - c.z), far = d.length();
    if (far > 0.01) d.divideScalar(far);
    soundManager.playAt(p, near, far > 1 && rayWorld(c, d, this.world.walls, far).t < far - 0.5, play);
  }

  // Steps and landings of the others. Walking quietly (Shift) makes no sound
  footsteps(rig) {
    const n = Math.floor(rig.stride / Math.PI), landed = rig.wasAir && !rig.air;
    if (landed || (!rig.air && n !== rig.steps && rig.swing > 0.72)) {
      const c = this.app.camera.position;
      if (Math.hypot(rig.last.x - c.x, rig.last.z - c.z) < 24) this.hear(rig.last, 4, () => soundManager.playStep(landed));
    }
    rig.steps = n; rig.wasAir = rig.air;
  }

  // My own steps and landings, quietly
  ownSteps(wc) {
    const b = this.body, n = Math.floor(wc.step / Math.PI), landed = b.ground && this.wasUp, hard = this.fellAt < -9;
    if (!this.follow && this.alive && b.ground && (landed ? this.fellAt < -4 : n !== this.stepNo && wc.move.speed > 4.2 && !(this.course?.surf && wc.move.speed > 7.5))) {
      soundManager.playAt(b, hard ? 1.4 : 0.9, false, () => soundManager.playStep(landed));
    }
    this.stepNo = n; this.wasUp = !b.ground;
    if (!b.ground) this.fellAt = b.vy;
  }

  // ---------- input ----------
  // Returns true when the key belongs to the online game
  key(e) {
    if (this.app.isPaused || !this.room) return false;
    if (e.code === 'Tab') { e.preventDefault(); this.hud.showBoard(true); return true; }
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return e.code !== 'KeyR';
    this.keys.add(e.code);
    if (e.code === 'Space') { this.jumpPressed = true; return true; }
    if (e.code === 'Enter') { e.preventDefault(); this.keys.clear(); this.hud.openChat(); return true; }
    if (this.free) {
      if (this.arcade.seat && ['KeyE', 'KeyF', 'KeyT', 'Space'].includes(e.code)) { if (e.code === 'KeyE') this.arcade.standUp(); return true; }
      if (e.code === 'KeyF') { this.nextFollow(); return true; }
      if (e.code === 'KeyE') {
        if (this.follow) this.goTo(this.zoneOf(this.follow)); // join whoever you are watching
        else if (this.course) this.shove();
        else this.press();
        return true;
      }
      if (e.code === 'KeyB') { this.goTo('hall'); return true; }
      if (e.code === 'KeyT') { if (this.course) this.goTo(this.zone); return true; }
    }
    if (e.code === 'KeyH') {
      if (this.dancing) this.endDance();
      else if (this.alive && !this.follow && !this.arcade.busy && this.body.ground && !(this.pvp && this.room.phase === 'live')) this.send({ t: 'dance', on: true });
      return true;
    }
    if (e.code === 'KeyF' && this.watching) { this.nextFollow(); return true; }
    if (e.code === 'KeyE' && this.course) { this.shove(); return true; }
    if (e.code === 'KeyT') { this.send({ t: 'restart' }); return true; }
    if (e.code === 'KeyX' && this.course && !this.spec) {
      const hidden = !settingsManager.get('hideKnife');
      settingsManager.set('hideKnife', hidden);
      this.hud.feed(tr(hidden ? 'Knife put away' : 'Knife in your hand'));
      return true;
    }
    if (e.code === 'KeyL' && this.course) {
      const on = !lyricsSettings().on;
      setLyrics({ on });
      this.hud.feed(tr(!window.desktop?.music ? 'Song lyrics need the Windows app' : on ? 'Song lyrics on: play a song in Spotify' : 'Song lyrics off'));
      return true;
    }
    if (e.code === 'KeyC') return true; // no infinite-ammo switch online
    const vote = { Digit1: 'again', Digit2: 'next', Digit3: 'lobby' }[e.code];
    if (vote && this.room.phase === 'end') { this.send({ t: 'end', id: vote }); soundManager.playUIClick(); return true; }
    return false;
  }

  // ---------- every frame ----------
  update(delta, now) {
    const app = this.app, wc = app.weaponController;
    if (!this.room) return;
    const k = this.keys, act = !app.isPaused;
    // Cut off in a fight: the others stand still on this screen, so shooting them would be a gift
    const cut = this.pvp && now - this.heard > CUT_MS;
    if (cut !== !!this.cut) {
      this.cut = cut;
      if (cut) this.hud.big(tr('Connection problem'), tr('You can move again as soon as it is back'), GONE_MS);
      else this.hud.big('', '', 0);
    }
    const f = act ? (k.has('KeyW') || k.has('ArrowUp')) - (k.has('KeyS') || k.has('ArrowDown')) : 0;
    const s = act ? (k.has('KeyD') || k.has('ArrowRight')) - (k.has('KeyA') || k.has('ArrowLeft')) : 0;
    const waiting = now < this.freezeUntil, frozen = waiting || cut;
    const parkour = this.free ? this.zone === 'casino' || this.zone === 'arcade' || SIDES.includes(this.zone) || !!this.follow : !!this.mode.course || this.spec; // no gun
    if (this.dancing && (now - this.dancing.at > DANCE_MS || !this.alive || this.follow || !this.self.dancing || (act && (f || s || k.has('Space'))))) this.endDance();
    wc.disabled = !this.alive || frozen || parkour || !act || !!this.dancing;
    wc.fairRecoil = this.pvp;
    // Fights reward stopping before you shoot. The AWP is only accurate through the scope.
    const speed = Math.hypot(this.body.vx, this.body.vz), awp = wc.currentWeaponId === 'awp';
    wc.moveSpread = !this.pvp ? 0 : (this.body.ground ? Math.max(0, speed - 2) / 4.6 * (awp ? 4 : 1.8) : 4) + (awp && !wc.isAds ? 3.5 : 0);
    // On a course the knife is in your hand, unless you put it away (X)
    const running = !!this.course && !this.follow && !this.spec;
    if (running !== this.onCourse) { this.onCourse = running; this.giveWeapon(); }
    const hide = !this.alive || !!this.dancing || (running ? !!settingsManager.get('hideKnife') : parkour);
    if (wc.meshHidden !== hide) {
      wc.setMeshHidden(hide);
      if (!hide) this.giveWeapon();
    }
    if (this.noAmmo !== (hide || running)) app.ammoBoxEl.classList.toggle('hidden', this.noAmmo = hide || running);

    const sin = Math.sin(app.cameraYaw), cos = Math.cos(app.cameraYaw);
    const cam = app.camera.position;
    // How fast the view turns to the right, radians a second, over the last few frames
    this.turning += ((delta > 0 ? (this.yawBefore - app.cameraYaw) / delta : 0) - this.turning) * Math.min(1, delta * 25);
    this.yawBefore = app.cameraYaw;

    if (this.alive || this.spec) {
      const len = Math.hypot(f, s) || 1, surf = !!this.course?.surf;
      // With W held it is a strafe too, as long as the mouse turns the same way in the air
      const carve = f > 0 && !!s && (surf || this.turning * s > 0.6) && !this.body.ground, fw = carve ? 0 : f, by = carve ? 1 : len;
      const input = frozen || this.follow || this.arcade.busy ? { x: 0, z: 0 } : {
        x: (-sin * fw + cos * s) / by, z: (-cos * fw - sin * s) / by,
        jump: act && k.has('Space'), pressed: this.jumpPressed && act, walk: k.has('ShiftLeft'),
        strafe: !fw && !!s, surf, hold: surf && (this.course.level ?? this.room.level) === 'easy', bhop: this.pvp ? MOVE.bhopFight : surf ? MOVE.surfMax : MOVE.bhopMax, air: this.pvp ? MOVE.airFight : MOVE.airCourse
      };
      this.jumpPressed = false;
      this.acc += delta;
      while (this.acc >= TICK) {
        const b = this.body;
        this.prev.x = b.x; this.prev.y = b.y; this.prev.z = b.z;
        const grounded = b.ground;
        stepPlayer(b, input, this.nearBoxes());
        if (input.pressed) input.pressed = false;
        if (grounded && b.ground && b.y > this.prev.y) { this.stepUp += b.y - this.prev.y; this.prev.y = b.y; }
        this.acc -= TICK;
      }
      this.checkCourse(now);
      this.stepUp *= Math.max(0, 1 - delta * 14);
      const a = this.acc / TICK, b = this.body, p = this.prev;
      cam.set(p.x + (b.x - p.x) * a, p.y + (b.y - p.y) * a + PLAYER.eye - this.stepUp, p.z + (b.z - p.z) * a);
      this.sendPose(now);
    }

    const b = this.body, m = wc.move;
    Object.assign(m, { speed: this.alive && !this.follow ? Math.hypot(b.vx, b.vz) : 0, side: b.vx * cos - b.vz * sin, vy: b.vy, ground: b.ground });
    soundManager.wind(this.course?.surf && !this.follow && act ? (Math.hypot(b.vx, b.vy, b.vz) - 9) / 40 : 0, !!b.surf);
    soundManager.listen(cam.x, cam.y, cam.z, app.cameraYaw);
    this.updateRemotes(delta, now);
    this.walkPet(this, this.me?.wear, this.alive && m.speed < 14, b, this.dancing?.yaw ?? app.cameraYaw, !b.ground, delta);
    this.world.update(now, app.camera);
    this.followCam();
    if (this.dancing) { this.self.root.visible = true; this.self.pose(b.x, b.y, b.z, this.dancing.yaw, 0, delta); this.orbit(b); }
    if (this.free) {
      if (this.arcade.seat) this.arcade.look(now, act);
      app.updateCameraRotation();
      this.people.length = 0;
      this.people.push(app.camera.position);
      for (const { rig } of this.remotes.values()) if (rig.root.visible) this.people.push(rig.last);
      const see = this.gates.update(now, delta, app.camera, this.people);
      this.world.see(see);
      this.casino.show(see.casino); this.arcade.show(see.arcade);
      this.casino.update(now, delta, app.camera); this.arcade.update(now, delta, app.camera);
    }
    if (this.free && this.world.hallOn) this.world.film(now, app.renderer, app.camera, (side) => {
      for (const { rig } of this.remotes.values()) if (rig.root.visible && zoneOf(rig.last.x, rig.last.z) === side) return rig;
    });
    wc.update(delta);
    this.ownSteps(wc);
    app.particleSystem.update(delta);
    app.updateCameraRotation();
    if (this.free) { this.arcade.chase(app.camera); this.aim(); if (now - this.boardsAt > 400) this.drawBoards(now); }
    // Two checkpoints ahead: a direction that does not jump around with every turn
    const way = running && this.course?.checkpoints; // gone when this very frame took you off the course
    this.lyrics.update(now, delta, app.camera, app.cameraYaw, way ? way[Math.min(this.cp + 1, way.length - 1)] : null);
    this.hud.update(now, waiting);
    if (this.fresh && (this.boardsAt || !this.free)) { this.fresh = false; this.world.preload(app.renderer, app.camera); }
  }

  sendPose(now, force = false) {
    if (!force && now - this.lastSent < SEND_MS - 0.5) return;
    const b = this.body;
    const p = [r3(b.x), r3(b.y), r3(b.z), r3(this.dancing?.yaw ?? this.app.cameraYaw), r3(this.dancing ? 0 : this.app.cameraPitch)];
    const key = p.join();
    if (!force && key === this.lastPose && now - this.lastSent < 100) return;
    this.lastPose = key;
    // Keep an even 60 Hz instead of drifting with the frame rate
    this.lastSent = Math.max(this.lastSent + SEND_MS, now - SEND_MS);
    this.send({ t: 's', c: r3(now), l: this.life, p }, !force);
  }

  // The button under the crosshair lights up
  aim() {
    const c = this.app.camera, d = c.getWorldDirection(_n), show = !this.follow && !this.dancing && !this.app.isPaused && !this.arcade.seat;
    const hit = show ? this.world.pick(c.position, d, 60) : null;
    this.aimed = hit?.item && rayWorld(c.position, d, this.world.walls, hit.t - 0.1).box ? null : hit;
    this.world.pointer.at(this.aimed);
  }

  // Falling off and checkpoints
  checkCourse(now) {
    const b = this.body, live = this.room.phase === 'live';
    if (this.free) {
      const zone = zoneOf(b.x, b.z);
      if (zone !== this.zone) this.enterZone(zone);
    }
    const course = this.course, map = course || this.map;
    if (this.free && course) { // the clock runs from the first jump until the finish
      if (inStart(course, b.x, b.y, b.z)) { if (this.runStart || this.cp) { this.runStart = this.cp = 0; this.updateMarker(); } }
      else if (!this.runStart && this.cp < course.checkpoints.length) this.runStart = now;
    }
    // On a course you are back as soon as you are clearly below your part of it
    const bottom = course ? (map.floors[this.cp] ?? map.killY) - 6 : map.killY;
    if (bottom !== undefined && b.y < bottom) {
      if (live && this.mode.pvp && !this.spec) {
        if (!this.fallSent) { this.fallSent = true; this.send({ t: 'fell' }); }
        return;
      }
      const c = this.cp > 0 && map.checkpoints[this.cp - 1];
      const s = c ? [c.x, c.y, c.z, c.yaw] : this.free ? spotIn(this.zone, this.lanes) : (this.spec && map.watch || map.spawns)[0];
      this.teleport(...s);
      return;
    }
    const next = course && now >= this.freezeUntil && map.checkpoints[this.cp];
    const t = b.touched;
    if (next && t && t.y1 === next.y && Math.abs((t.x0 + t.x1) / 2 - next.x) < 0.01 && Math.abs((t.z0 + t.z1) / 2 - next.z) < 0.01) {
      this.sendPose(now, true); // the server checks where we stand
      this.send({ t: 'cp', i: this.cp });
      this.cp++;
      if (this.cp < map.checkpoints.length) { this.hud.big('', tr('Checkpoint {0} of {1}', this.cp, map.checkpoints.length), 1200); soundManager.playHitSound(true); }
      this.updateMarker();
    }
  }

  updateMarker() {
    const w = this.world, live = this.room?.phase === 'live';
    const z = live && this.room.mode === 'koth' && this.map.zone;
    const course = this.room && this.course, c = course && course.checkpoints[this.cp];
    if (z) w.setMarker(z.x, z.y, z.z, z.r, 3, '#f0c24a');
    else if (c) w.setMarker(c.x, c.y, c.z, 1.1, 14, this.cp === course.checkpoints.length - 1 ? '#ff6a3d' : '#4fb286');
    else w.marker.visible = false;
  }

  updateRemotes(delta, now) {
    for (const r of this.remotes.values()) {
      const buf = r.buf, root = r.rig.root;
      r.here = !!r.show && buf.length > 0;
      if (!r.here && r.pet) this.walkPet(r);
      if (!r.here && r.rig.dead) { root.visible = r.rig.fall(delta); continue; } // the body lies there for a moment
      root.visible = r.here;
      if (root.visible && !r.met) r.met = this.fresh = true;
      if (!root.visible) continue;
      // Stay just far enough in the past to have two packets to blend: ~24 ms on a
      // clean connection, more only when packets arrive unevenly
      const want = Math.min(140, Math.max(24, 18 + r.jitter * 1.1));
      r.delay = r.delay ? r.delay + (want - r.delay) * Math.min(1, delta * (want > r.delay ? 8 : 0.7)) : want;
      // Playback time never runs backwards, so nobody twitches back when the delay changes
      const t = r.t = Math.max(r.t || 0, now - r.offset - r.delay);
      while (buf.length > 2 && buf[1].t <= t) buf.shift();
      const a = buf[0], b = buf[1];
      let p = a.p;
      if (b) {
        const jump = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]) > 5; // respawned at a checkpoint
        const f = jump ? (t >= b.t ? 1 : 0) : Math.max(0, Math.min(1 + 60 / (b.t - a.t), (t - a.t) / (b.t - a.t))); // extrapolates 60 ms at most
        const yaw = Math.atan2(Math.sin(b.p[3] - a.p[3]), Math.cos(b.p[3] - a.p[3]));
        p = [a.p[0] + (b.p[0] - a.p[0]) * f, a.p[1] + (b.p[1] - a.p[1]) * f, a.p[2] + (b.p[2] - a.p[2]) * f, a.p[3] + yaw * f, a.p[4] + (b.p[4] - a.p[4]) * f];
      }
      r.rig.hold(this.free && p[2] > CZ.z0 ? 'hands' : r.knife === 2 ? 'claws' : r.knife ? 'blade' : 'arms', r.gun);
      r.rig.pose(p[0], p[1], p[2], p[3], p[4], delta);
      this.walkPet(r, r.wear, (r.rig.vx || 0) ** 2 + (r.rig.vz || 0) ** 2 < 196, r.rig.last, p[3], r.rig.air, delta);
      if (r.knife === 2 && Math.random() < delta * 0.09) this.hear(r.rig.last, 5, () => soundManager.playZombie());
      this.footsteps(r.rig);
    }
  }
}
