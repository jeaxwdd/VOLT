// One room: players, votes, rounds, health, scores. No networking in here except
// `ws.send`, so the tests can drive it directly.
// Movement and aim are decided on each player's machine (no added input delay) and
// relayed immediately; health, score and match flow are decided here.
// ponytail: hits are trusted after range/rate checks - fine among friends, a public
// server would need position history and line-of-sight checks.
import { LOBBY, SIDES, DRILLS, AIM_TIME, BOOTHS, laneMap, newTarget, zoneOf, boothOf, inStart } from '../shared/freeroom.mjs';
import { MODES, MAPS, LEVELS, courseMap, jumpsOf, DAMAGE, damageOf, FIRE_RPM, KNIFE_FAR, BACK, fromBehind, WAVE, GUN_ORDER, SIZES, BOTS, SKILLS, teamSize, mapsFor, PUSH, canPush } from '../shared/maps.mjs';
import { PAY, levelOf } from '../shared/casino.mjs';
import { Casino } from './casino.mjs';
import { Arcade } from './arcade.mjs';
import { BOT_NAMES, BOT_GUNS } from './bots.mjs';

export const PROTOCOL = 13;
// Bad connections must not be an advantage: whoever is cut off keeps no moves or hits from that time
const LATE_MS = 350, CUT_MS = 700, GONE_MS = 8000;
const MAX_FIGHTERS = 14;
const WATCH = 3; // side: 0 anywhere, 1 red, 2 blue, 3 only watch
// Everything players vote on: message kind -> the player's vote, the allowed values
const VOTE = {
  mode: { key: 'vm', ok: (id) => Object.hasOwn(MODES, id) },
  map: { key: 'vp', ok: (id, r) => Object.hasOwn(MAPS, id) && MAPS[id].modes.includes(r.mode) },
  size: { key: 'vs', ok: (id) => SIZES.includes(id) },
  bots: { key: 'vb', ok: (id) => BOTS.map(String).includes(id) },
  level: { key: 'vd', ok: (id) => Object.hasOwn(LEVELS, id) },
  skill: { key: 'vk', ok: (id) => Object.hasOwn(SKILLS, id) }
};
const NO_VOTES = { vm: '', vp: '', vs: '', vb: '', vk: '', vd: '' };
const nobody = { readyState: 0, bufferedAmount: 0, send() {}, close() {}, terminate() {} }; // a bot has no connection
const ROTTEN = ['', '', 'hoodie', 'denim', 'fireman', 'chefcoat', 'track']; // what the zombies once were
const RESPAWN_MS = 2500, FREEZE_MS = 3000, START_MS = 5000, END_MS = 15000, PROTECT_MS = 1200;
const COLORS = ['#ff6a3d', '#4fb2e8', '#5ad58a', '#f0c24a', '#c77dff', '#ff7da8', '#6be0d0', '#d0d4dc', '#a5c84a', '#e07a5a', '#7d93ff', '#d6a77a'];

const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);
const r2 = (v) => Math.round(v * 100) / 100;
const isGun = (w) => typeof w === 'string' && Object.hasOwn(DAMAGE, w);

export class Room {
  constructor({ name = '', password = '', maxPlayers = 8, hostKey = '' } = {}) {
    this.name = text(name, 32) || 'My room';
    this.password = String(password || '').slice(0, 64);
    this.max = Math.min(12, Math.max(1, Math.floor(+maxPlayers) || 8));
    this.hostKey = hostKey;
    this.code = '';                // friends join with this; empty when there is no internet
    this.players = new Map();
    this.nextId = 1;
    this.host = 0;
    this.phase = 'lobby';          // lobby -> starting -> live -> end -> (live | lobby)
    this.pick = 'host';            // who chooses mode and map: 'vote' or 'host'
    this.mode = 'ffa';
    this.map = 'depot';
    this.size = '1v1';
    this.bots = '0';               // extra bots; versus fills its own empty places
    this.skill = 'normal';
    this.level = 'normal';         // parkour difficulty of a match
    // Free Room: what is set up behind the glass. Everybody may change it while nobody else is using it
    this.lanes = { west: { map: 'rookie', level: 'normal' }, east: { map: 'skyline', level: 'normal' } };
    this.booths = BOOTHS.map((_, i) => ({ drill: ['grid', 'flick', 'strafe', 'track'][i], level: 'normal', by: 0, endsAt: 0, score: 0, shots: 0, hits: 0, last: null }));
    this.aimBest = {};             // best result per drill and level
    this.records = {};             // best parkour time per map and level
    this.targets = new Map();
    this.nextTarget = 1;
    this.endsAt = 0;
    this.result = null;
    this.teamScore = null;
    this.wave = null;              // Zombies: { n, more: still to come, at: when the next wave starts, next: when the next one crawls out }
    this.dirty = false;
    this.casino = new Casino(this);
    this.arcade = new Arcade(this);
  }

  now() { return Date.now(); }
  list() { return [...this.players.values()]; }
  humans() { return this.list().filter(p => !p.bot); }
  get def() { return MODES[this.mode]; }
  get playing() { return this.phase === 'live' || this.phase === 'end'; }
  get mapDef() { return this.playing ? courseMap(this.map, this.def.course ? this.level : 'normal') : LOBBY; }
  lane(side) { return laneMap(side, this.lanes[side].map, this.lanes[side].level); }
  active() { return this.list().filter(p => !p.spec); }

  // ---------- messaging ----------
  send(p, msg) { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(msg)); }
  all(msg, except) {
    const s = JSON.stringify(msg);
    for (const p of this.players.values()) if (p !== except && p.ws.readyState === 1) p.ws.send(s);
  }
  // Skip whoever is backed up: old positions queueing on a bad connection are what causes lag
  pose(msg, except) {
    const s = JSON.stringify(msg);
    for (const p of this.players.values()) if (p !== except && p.ws.readyState === 1 && p.ws.bufferedAmount < 16384) p.ws.send(s);
  }
  // Texts travel as a template plus values, so every player reads them in their own language
  notice(msg, ...args) { this.all({ t: 'notice', text: msg, args }); }

  state() {
    return {
      t: 'room', name: this.name, code: this.code, phase: this.phase, pick: this.pick, mode: this.mode, map: this.map, size: this.size, bots: this.bots, skill: this.skill, level: this.level, host: this.host, max: this.max,
      left: this.endsAt ? Math.max(0, this.endsAt - this.now()) : 0, result: this.result, records: this.records, teams: this.teamScore,
      wave: this.wave && { n: this.wave.n, left: this.wave.more + this.list().filter(p => p.zombie && p.alive).length },
      lanes: this.lanes, aimBest: this.aimBest, booths: this.booths.map(({ endsAt, ...b }) => ({ ...b, left: endsAt ? Math.max(0, endsAt - this.now()) : 0 })),
      players: this.list().map(p => ({
        id: p.id, name: p.name, color: p.color, team: p.team, hp: p.hp, alive: p.alive, spec: p.spec, k: p.k, d: p.d, score: p.score,
        cp: p.cp, ft: p.ft, bot: p.bot, side: p.side, ready: p.ready, vm: p.vm, vp: p.vp, vs: p.vs, vb: p.vb, vk: p.vk, vd: p.vd, ve: p.ve, vl: p.vl, ping: p.ping, lag: p.lag, coins: p.coins, lvl: p.bot ? 0 : levelOf(p.xp || 0), wear: p.wear, zone: p.zone, kn: p.kn, gun: p.bot ? this.gunFor(p) || p.gun : p.w
      }))
    };
  }

  flush(force) {
    if (!this.dirty && !force) return;
    this.dirty = false;
    this.sentAt = this.now();
    this.all(this.state());
  }

  // ---------- join / leave ----------
  join(ws, m) {
    const fail = (why) => { ws.send(JSON.stringify({ t: 'error', text: why })); ws.close(); return null; };
    const isCreator = !!this.hostKey && m.key === this.hostKey;
    if (m.v !== PROTOCOL) return fail('Different game version. Everyone needs the same version.');
    if (this.password && m.pass !== this.password && !isCreator) return fail('Wrong password.');
    if (this.humans().length >= this.max) return fail('The room is full.');
    const p = this.add(ws, text(m.name, 16) || 'Player', { isCreator });
    if (isCreator || !this.host) this.host = p.id;
    this.casino.join(p, m.wallet);
    this.send(p, { t: 'welcome', id: p.id });
    this.flush(true); // the newcomer loads the right map before spawning
    this.enter(p);
    if (this.targets.size) this.send(p, { t: 'targets', add: [...this.targets.values()] });
    this.casino.welcome(p);
    this.arcade.welcome(p);
    this.notice('{0} joined', p.name);
    this.afterVote();
    return p;
  }

  add(ws, base, extra) {
    const used = new Set(this.list().map(p => p.color));
    let name = base, n = 2;
    while (this.list().some(p => p.name === name)) name = `${base.slice(0, 13)} ${n++}`;
    const p = {
      ws, id: this.nextId++, name, color: COLORS.find(c => !used.has(c)) || COLORS[0], team: 0, side: 0, bot: false, hp: 100, alive: true, spec: false,
      k: 0, d: 0, score: 0, cp: 0, ft: 0, start: 0, ready: false, ...NO_VOTES, ve: '', vl: false, ping: 0, lag: false, base: Infinity, late: 0, lateAt: 0, poseAt: 0, zone: 'hall', life: 0,
      pos: [0, 0, 0], yaw: 0, lastHit: 0, hurtBy: 0, hurtAt: 0, spawnedAt: 0, respawnAt: 0, seen: this.now(), chatAt: 0, ...extra
    };
    this.players.set(p.id, p);
    return p;
  }

  // Exactly these bots, given as a list of teams. Bots that are already here stay.
  setBots(teams) {
    const have = this.list().filter(p => p.bot);
    for (const b of have.splice(teams.length)) { this.players.delete(b.id); this.all({ t: 'left', id: b.id }); }
    teams.forEach((team, i) => {
      const b = have[i] || this.add(nobody, `BOT ${BOT_NAMES.find(n => !this.list().some(p => p.name === `BOT ${n}`)) || i}`, { bot: true });
      Object.assign(b, { team, spec: false });
    });
  }

  leave(p) {
    if (!this.players.has(p.id)) return;
    if (!p.bot) { this.arcade.leaveZone(p); this.casino.leave(p); }
    this.players.delete(p.id);
    this.stopAim(this.booths.findIndex(b => b.by === p.id));
    const left = this.humans();
    if (this.host === p.id) this.host = (left.find(q => q.isCreator) || left[0])?.id || 0;
    this.all({ t: 'left', id: p.id });
    this.notice('{0} left', p.name);
    this.dirty = true;
    if (!left.length) return this.toLobby();
    if (this.phase === 'live' && !p.spec) {
      if (this.def.versus) this.substitute(p.team);
      else if (this.active().length < this.def.min || (this.def.coop && !this.active().some(q => !q.bot))) this.finish('Not enough players');
      else if (this.def.teams && !this.def.coop) this.balance();
    }
    this.afterVote();
  }

  // Put a player into whatever is going on right now
  enter(p) {
    Object.assign(p, { k: 0, d: 0, score: 0, cp: 0, ft: 0, spec: false, team: 0, hurtBy: 0, ve: '', vl: false });
    if (this.phase === 'live' || this.phase === 'end') {
      p.spec = !!this.def.versus || (!!this.def.pvp && p.side === WATCH);
      if (this.def.coop) p.team = 1;
      else if (this.def.teams && !p.spec) p.team = this.smaller(p);
    }
    this.spawn(p);
  }

  smaller(p) {
    const size = (t) => this.active().filter(q => q !== p && q.team === t).length;
    return size(1) <= size(2) ? 1 : 2;
  }

  spawn(p, freeze = 0, index = -1) {
    const map = this.mapDef, live = this.phase === 'live' || this.phase === 'end';
    const dummy = live && p.bot && map.dummies?.[this.list().filter(q => q.bot).indexOf(p) % map.dummies.length];
    const spots = dummy ? [[...dummy.slice(0, 3), 0]] : p.spec && map.watch || map.spawns;
    if (dummy) p.walk = dummy[3];
    let i = index;
    if (i < 0) {
      if (p.spec) {
        i = this.list().filter(q => q.spec).indexOf(p);
      } else if (this.phase === 'live' && this.def.pvp) {
        // farthest from the nearest enemy; teams keep their half of the map
        const half = spots.length / 2;
        let options = spots.map((_, k) => k).filter(k => !p.team || (p.team === 1 ? k < half : k >= half));
        const foes = this.active().filter(q => q !== p && q.alive && (!p.team || q.team !== p.team));
        const dist = (k) => Math.min(p.zombie ? 14 : 99, ...foes.map(q => Math.hypot(q.pos[0] - spots[k][0], q.pos[2] - spots[k][2]))) + Math.random() * 4; // zombies come from anywhere that is not close
        if (p.zombie) options = spots.map((_, k) => k);
        i = options.map(k => [dist(k), k]).sort((a, b) => b[0] - a[0])[0][1];
      } else {
        i = this.list().indexOf(p);
      }
    }
    const s = spots[Math.max(0, i) % spots.length];
    p.pos = [s[0], s[1], s[2]];
    p.poseAt = this.now();
    this.leaveZone(p);
    p.zone = 'hall';
    p.yaw = s[3];
    if (p.bot) p.gun = BOT_GUNS[Math.floor(Math.random() * BOT_GUNS.length)];
    p.hp = p.zombie ? Math.round(WAVE.hp(this.wave.n) * (p.fast ? 0.6 : 1)) : 100;
    p.alive = !p.spec;
    p.life++;
    p.spawnedAt = this.now() + freeze;
    p.respawnAt = 0;
    p.hurtBy = 0;
    if (this.def.course && this.phase === 'live') { p.cp = 0; p.start = this.now() + freeze; }
    this.all({ t: 'spawn', id: p.id, p: s, life: p.life, freeze, spec: p.spec, gun: this.gunFor(p) });
    this.dirty = true;
  }

  gunFor(p) {
    if (this.phase !== 'live') return '';
    if (this.mode === 'gungame') return GUN_ORDER[Math.min(p.score, GUN_ORDER.length - 1)];
    return this.def.weapon || '';
  }

  // ---------- choosing mode / map ----------
  setMode(id) {
    if (this.mode === id) return;
    this.mode = id;
    if (!MAPS[this.map].modes.includes(id)) this.map = mapsFor(id)[0].id;
    for (const p of this.players.values()) if (p.vp && !MAPS[p.vp].modes.includes(id)) p.vp = '';
    this.dirty = true;
  }

  // Most votes wins; a tie keeps the current choice, otherwise the first one reached
  leader(key, current) {
    const count = {};
    for (const p of this.players.values()) if (p[key]) count[p[key]] = (count[p[key]] || 0) + 1;
    const top = Math.max(0, ...Object.values(count));
    if (!top || count[current] === top) return current;
    return Object.keys(count).find(k => count[k] === top);
  }

  afterVote() {
    this.dirty = true;
    const people = this.humans(), size = people.length;
    if (!size) return;
    if (this.phase === 'lobby' || this.phase === 'starting') {
      if (this.pick === 'vote') {
        this.setMode(this.leader('vm', this.mode));
        this.map = this.leader('vp', this.map);
        this.size = this.leader('vs', this.size);
        this.bots = this.leader('vb', this.bots);
        this.skill = this.leader('vk', this.skill);
        this.level = this.leader('vd', this.level);
        const ready = people.filter(p => p.ready).length;
        if (this.phase === 'lobby' && ready * 2 > size) this.begin();
        else if (this.phase === 'starting' && ready * 2 <= size && !this.forced) this.cancel('Start cancelled');
      }
      if (this.phase === 'starting' && !this.enough()) this.cancel('{0} needs {1} players', this.def.name, this.def.min);
    } else if (this.phase === 'live') {
      if (people.filter(p => p.vl).length * 2 > size) this.toLobby();
    } else if (this.phase === 'end' && this.pick === 'vote' && people.every(p => p.ve)) {
      this.next(this.leader('ve', ''));
    }
  }

  // People who want to play, bots included
  enough() {
    const line = this.humans().filter(p => !this.def.pvp || p.side !== WATCH).length;
    if (this.def.versus) return this.humans().length > 0; // bots take every empty place
    return line + (this.def.pvp && !this.def.coop ? +this.bots : 0) >= this.def.min;
  }

  begin(forced = false) {
    if (this.phase !== 'lobby') return;
    if (!this.enough()) return this.cancel('{0} needs {1} players', this.def.name, this.def.min);
    this.phase = 'starting';
    this.forced = forced;
    this.endsAt = this.now() + START_MS;
    this.dirty = true;
  }

  cancel(why, ...args) {
    this.phase = 'lobby';
    this.endsAt = 0;
    for (const p of this.players.values()) p.ready = false;
    this.notice(why, ...args);
    this.dirty = true;
  }

  // ---------- match flow ----------
  startMatch() {
    this.phase = 'live';
    this.result = null;
    this.roundAt = 0;
    this.zoneAt = 0;
    this.endsAt = this.now() + FREEZE_MS + this.def.time * 1000;
    this.teamScore = this.def.teams && !this.def.waves ? [0, 0] : null;
    this.wave = this.def.waves ? { n: 0, more: 0, at: this.now() + FREEZE_MS + 2000, next: 0 } : null;
    this.booths.forEach((_, i) => this.stopAim(i));
    this.clearTargets();
    for (const p of this.players.values()) Object.assign(p, { k: 0, d: 0, score: 0, cp: 0, ft: 0, ready: false, ...NO_VOTES, ve: '', vl: false });
    this.cast();
    this.flush(true); // clients load the map before anyone spawns
    for (const p of this.players.values()) p.alive = false; // so spawns only avoid players already placed
    for (const p of this.players.values()) if (p.spec || !(this.def.versus || p.zombie)) this.spawn(p, p.spec ? 0 : FREEZE_MS);
    if (this.def.versus) this.startRound();
    if (this.mapDef.targets) for (let k = 0; k < 6; k++) this.addTarget();
  }

  // Who fights in which team, who watches, and which bots are needed
  cast() {
    const def = this.def, humans = this.humans(), line = humans.filter(p => !def.pvp || p.side !== WATCH);
    for (const p of humans) { p.team = 0; p.spec = true; }
    if (def.versus) {
      const free = teamSize(this.size), used = [0, 0], fighters = line.slice(0, free[0] + free[1]);
      const put = (p, team) => { p.team = team; p.spec = false; free[team - 1]--; used[team - 1]++; };
      for (const p of fighters) if (p.side && free[p.side - 1]) put(p, p.side);
      for (const p of fighters) if (p.spec) put(p, !free[1] || (free[0] && used[0] <= used[1]) ? 1 : 2);
      return this.setBots([...Array(free[0]).fill(1), ...Array(free[1]).fill(2)]);
    }
    for (const p of line) { p.spec = false; if (def.teams) p.team = def.coop ? 1 : p.side; }
    this.setBots([]);
    if (def.teams) for (const p of line) if (!p.team) p.team = this.smaller(p);
    let bots = +this.bots;
    if (def.waves) bots = 6 + 2 * line.length; // so many at the same time
    else if (def.coop) bots ||= Math.max(3, line.length + 1);
    else if (this.mapDef.dummies) bots = Math.min(bots || 6, this.mapDef.dummies.length);
    else if (!def.pvp) bots = 0;
    const teams = [], count = [1, 2].map(t => line.filter(p => p.team === t).length);
    for (let i = 0; i < Math.min(bots, MAX_FIGHTERS - line.length); i++) {
      const t = !def.teams ? 0 : def.coop || count[1] < count[0] ? 2 : 1;
      if (t) count[t - 1]++;
      teams.push(t);
    }
    this.setBots(teams);
    if (def.waves) this.list().filter(p => p.bot).forEach((p, i) => Object.assign(p, { zombie: true, name: `Zombie ${i + 1}`, kn: 2 }));
  }

  // Zombies: a wave is over when all of them lie on the ground. Whoever was caught is back for the next one
  tickWaves(now) {
    const w = this.wave, all = this.active(), people = all.filter(p => !p.bot), dead = all.filter(p => p.zombie && !p.alive), up = all.length - people.length - dead.length;
    if (!people.some(p => p.alive)) return this.finish();
    if (w.at) {
      if (now < w.at) return;
      Object.assign(w, { n: w.n + 1, at: 0, more: WAVE.size(w.n + 1, people.length) });
      this.all({ t: 'wave', n: w.n });
      this.dirty = true;
    }
    if (w.more && dead.length && now >= w.next) {
      const z = dead[Math.floor(Math.random() * dead.length)];
      z.fast = w.n > 2 && Math.random() < 0.2; // some of them run
      z.wear = { char: 'c_zombie', outfit: z.fast ? 'basket' : ROTTEN[Math.floor(Math.random() * ROTTEN.length)] };
      this.dirty = true;
      this.spawn(z);
      w.more--;
      w.next = now + 350;
    } else if (!w.more && !up) {
      const pay = PAY.wave * w.n;
      this.all({ t: 'wave', n: w.n, done: pay });
      for (const p of people) {
        this.casino.give(p, pay, 'Wave survived');
        if (w.n >= this.def.limit) continue;
        if (p.alive) p.hp = 100; else this.spawn(p);
      }
      if (w.n >= this.def.limit) { w.won = true; return this.finish(); }
      w.at = now + WAVE.rest;
      this.dirty = true;
    }
  }

  // Versus: a round ends when one team is out
  startRound() {
    this.roundAt = 0;
    const half = this.mapDef.spawns.length / 2, side = Math.random() < 0.5 ? 0 : 1, start = Math.floor(Math.random() * half);
    for (const team of [1, 2]) {
      this.active().filter(p => p.team === team).forEach((p, i) => this.spawn(p, 1800, ((team + side) % 2) * half + (start + i) % half));
    }
  }

  // Somebody left a versus match: the next in line takes over, or a bot
  substitute(team) {
    const next = this.humans().find(q => q.spec && q.side !== WATCH);
    if (next) Object.assign(next, { spec: false, team });
    else this.setBots([...this.list().filter(p => p.bot).map(p => p.team), team]);
    this.flush(true);
    this.startRound();
  }

  balance() {
    const team = (t) => this.active().filter(p => p.team === t);
    const [a, b] = [team(1), team(2)];
    if (Math.abs(a.length - b.length) < 2) return;
    const big = a.length > b.length ? a : b, p = big.find(q => q.bot) || big.at(-1);
    p.team = 3 - p.team;
    this.notice(p.team === 1 ? '{0} moved to red' : '{0} moved to blue', p.name);
    this.spawn(p);
  }

  ranking() {
    if (this.def.course) return this.list().sort((a, b) => (a.ft || 1e12) - (b.ft || 1e12) || b.cp - a.cp);
    return this.list().sort((a, b) => a.spec - b.spec || b.score - a.score || b.k - a.k || a.d - b.d);
  }

  finish(why = '') {
    if (this.phase !== 'live') return;
    const order = this.ranking().filter(p => !p.zombie);
    let title = 'Draw', name = order[0]?.name, lost = 0;
    if (this.teamScore) {
      const [r, b] = this.teamScore, team = r > b ? 1 : 2, won = order.filter(p => p.team === team);
      if (r !== b) {
        lost = 3 - team;
        title = this.def.coop ? (team === 1 ? 'You beat the bots' : 'The bots win') : team === 1 ? 'Red team wins' : 'Blue team wins';
        if (this.def.versus && won.length === 1) { title = '{0} wins'; name = won[0].name; }
      }
    } else if (this.wave) {
      title = this.wave.won ? 'You survived all waves' : 'The zombies got you in wave {0}';
      name = this.wave.n;
    } else if (this.mode === 'training' || this.mode === 'freerun') {
      title = 'Match over';
    } else if (this.mode === 'parkour') {
      title = order[0]?.ft ? '{0} wins' : 'Nobody finished';
    } else if (order[0] && (order.length < 2 || order[1].spec || order[0].score !== order[1].score)) {
      title = '{0} wins';
    }
    this.result = { title, name, why, order: order.map(p => p.id) };
    if (this.mode === 'parkour' && order.length > 1) order.slice(0, 3).forEach((p, i) => { // the fastest three
      if (!p.ft) return;
      this.casino.give(p, PAY.podium[i], 'Fastest on the course');
      this.notice('{0}. {1}: {2} s, +{3} coins', i + 1, p.name, (p.ft / 1000).toFixed(2), PAY.podium[i]);
    });
    if (this.def.pvp) for (const p of this.active()) { // paid for the whole match, more for the winners
      const won = this.wave ? this.wave.won : this.teamScore ? lost && p.team !== lost : title === '{0} wins' && p === order[0];
      this.casino.give(p, PAY.match + (won ? PAY.win : 0), 'Match');
    }
    // Versus: winners stay, losers go to the back of the line if somebody is waiting
    if (this.def.versus && this.humans().some(p => p.spec && p.side !== WATCH)) {
      for (const p of this.humans()) if (p.team === lost) { this.players.delete(p.id); this.players.set(p.id, p); }
    }
    this.phase = 'end';
    this.endsAt = this.now() + END_MS;
    this.clearTargets();
    for (const p of this.players.values()) p.ve = '';
    this.dirty = true;
  }

  // After a match: 'again' | 'next' | 'lobby'
  next(choice) {
    if (choice === 'next') {
      const maps = mapsFor(this.mode).map(m => m.id);
      this.map = maps[(maps.indexOf(this.map) + 1) % maps.length];
    }
    if (choice === 'lobby' || !choice || !this.enough()) this.toLobby();
    else this.startMatch();
  }

  toLobby() {
    this.phase = 'lobby';
    this.endsAt = 0;
    this.result = null;
    this.teamScore = this.wave = null;
    this.clearTargets();
    this.setBots([]);
    for (const p of this.players.values()) Object.assign(p, { ready: false, ve: '', vl: false, ...NO_VOTES });
    this.flush(true);
    for (const p of this.players.values()) this.enter(p);
  }

  // ---------- combat ----------
  canFight(p) { return this.phase === 'live' && p.alive && !p.spec && this.now() >= p.spawnedAt; }

  hit(p, m) {
    const v = this.players.get(m.id);
    if (!v || v === p || !isGun(m.w) || (!this.def.pvp && !v.bot) || !this.canFight(p) || !v.alive || v.spec) return;
    if (p.team && p.team === v.team) return;
    if (num(m.c) && p.late > LATE_MS) return; // fired at where everybody was before the connection dropped
    const gun = this.gunFor(p), now = this.now();
    const knife = Object.hasOwn(BACK, m.w); // allowed next to every gun, but only up close
    if (gun && gun !== m.w && !knife) return;
    if (knife && Math.hypot(v.pos[0] - p.pos[0], v.pos[1] - p.pos[1], v.pos[2] - p.pos[2]) > KNIFE_FAR) return;
    if (now < v.spawnedAt + (v.zombie ? 0 : PROTECT_MS) || now - p.lastHit < 60000 / FIRE_RPM[m.w] * 0.6) return;
    p.lastHit = now;
    const part = knife ? '' : typeof m.b === 'string' ? m.b : 'chest', d = p.zombie ? WAVE.hurt(this.wave.n, this.skill) : knife ? (fromBehind(p.pos, v.pos) ? BACK : DAMAGE)[m.w] : damageOf(m.w, part);
    v.hp = Math.max(0, v.hp - d);
    v.hurtBy = p.id;
    v.hurtAt = now;
    this.all({ t: 'hurt', id: v.id, by: p.id, hp: v.hp, d, b: part });
    if (!v.hp) this.kill(v, p, p.zombie ? '' : m.w, part);
  }

  kill(v, by, w, part = '') {
    v.alive = false;
    v.hp = 0;
    v.d++;
    this.all({ t: 'kill', id: v.id, by: by?.id || 0, w, ...(part === 'head' && { head: 1 }) });
    if (by) {
      by.k++;
      this.casino.give(by, v.zombie ? PAY.zombie : PAY.kill, v.zombie ? '' : 'Kill'); // '': no jingle for every single zombie
      if (this.mode !== 'koth') by.score++;
      if (this.teamScore && !this.def.versus) this.teamScore[by.team - 1]++;
      if (this.mode === 'gungame' && by.score < this.def.limit) this.send(by, { t: 'gun', gun: this.gunFor(by) });
    }
    this.dirty = true;
    if (this.wave) return; // see tickWaves
    if (this.def.versus) {
      if (this.roundAt || this.active().some(p => p.team === v.team && p.alive)) return;
      const win = 3 - v.team;
      if (++this.teamScore[win - 1] >= this.def.limit) return this.finish();
      this.all({ t: 'round', win });
      this.roundAt = this.now() + 2200;
      return;
    }
    const best = this.teamScore ? Math.max(...this.teamScore) : by?.score || 0;
    if (this.mode !== 'koth' && best >= this.def.limit) return this.finish();
    v.respawnAt = this.now() + RESPAWN_MS;
  }

  fell(p) {
    if (!this.def.pvp || !this.canFight(p)) return;
    const by = this.now() - p.hurtAt < 5000 ? this.players.get(p.hurtBy) : null;
    this.kill(p, by, 'fall');
  }

  // ---------- parkour ----------
  // Pushing a friend, only on the checkpoint platforms (see maps.mjs)
  push(p, q) {
    const now = this.now(), course = this.courseOf(p);
    if (!q || q === p || q.bot || p.spec || q.spec || !course || (course.free && q.zone !== p.zone)) return;
    if (!canPush(course.free ? this.lane(p.zone) : this.mapDef, p.pos, q.pos)) return;
    if (now - (p.pushAt || 0) < PUSH.every || now - (q.pushedAt || 0) < PUSH.safe) return;
    p.pushAt = q.pushedAt = now;
    let x = q.pos[0] - p.pos[0], z = q.pos[2] - p.pos[2], far = Math.hypot(x, z);
    if (far < 0.05) { x = -Math.sin(p.pos[3]); z = -Math.cos(p.pos[3]); far = 1; } // inside each other: where the pusher looks
    this.all({ t: 'push', id: q.id, by: p.id, x: x / far, z: z / far });
  }

  // The course somebody is on: the one of the match, or one of the two in the Free Room
  courseOf(p) {
    if (this.playing) return this.def.course && this.phase === 'live' ? { cps: this.mapDef.checkpoints, key: `${this.map}/${this.level}` } : null;
    if (!SIDES.includes(p.zone)) return null;
    const l = this.lanes[p.zone];
    return { cps: this.lane(p.zone).checkpoints, key: `${l.map}/${l.level}`, free: true };
  }

  checkpoint(p, i) {
    const course = this.courseOf(p), now = this.now(), c = course?.cps[i];
    if (!c || i !== p.cp || !p.start || now < p.start) return;
    if (Math.hypot(p.pos[0] - c.x, p.pos[2] - c.z) > (c.r || 6) || Math.abs(p.pos[1] - c.y) > 4) return;
    p.cp++;
    this.dirty = true;
    if (p.cp < course.cps.length) return this.casino.give(p, PAY.checkpoint, '');
    const ms = now - p.start, first = !this.list().some(q => q.ft);
    if (!p.ft || ms < p.ft) p.ft = ms;
    const rec = this.records[course.key];
    const [id, level] = course.key.split('/');
    if (!rec || ms < rec.ms) this.records[course.key] = { name: p.name, ms, id: p.id };
    this.all({ t: 'finish', id: p.id, ms, map: course.key });
    if (rec && ms < rec.ms) { // the first time on a course is only the one to beat
      this.casino.give(p, (rec.id === p.id ? PAY.better : PAY.record) * PAY.jump[level], 'Course record');
      this.notice('{0} has the new record: {1} s', p.name, (ms / 1000).toFixed(2));
    }
    this.casino.give(p, jumpsOf(MAPS[id]) * PAY.jump[level], 'Course finished');
    if (course.free || this.mode !== 'parkour') return;
    if (first) this.endsAt = Math.min(this.endsAt, now + 60000);
    if (this.list().every(q => q.ft)) this.endsAt = Math.min(this.endsAt, now + 10000);
  }

  // ---------- Free Room ----------
  // Where somebody goes decides what he is doing: no menus, no asking
  roam(p) {
    const zone = zoneOf(p.pos[0], p.pos[2]);
    if (zone !== p.zone) {
      const b = boothOf(p.zone);
      if (b >= 0 && this.booths[b].by === p.id) this.stopAim(b);
      this.leaveZone(p);
      Object.assign(p, { zone, cp: 0, ft: 0, start: 0 });
      this.dirty = true;
    }
    if (!SIDES.includes(zone)) return;
    if (inStart(this.lane(zone), ...p.pos)) { // the clock starts with the first jump
      if (p.start) { p.start = 0; p.cp = 0; this.dirty = true; }
    } else if (!p.start) p.start = this.now();
  }

  leaveZone(p) {
    if (p.zone === 'casino') this.casino.leaveZone(p);
    if (p.zone === 'arcade') this.arcade.leaveZone(p);
  }

  // Somebody else who is using this lane or range right now
  busy(zone, p) { return this.humans().find(q => q !== p && q.zone === zone); }

  setLane(p, m) {
    const lane = SIDES.includes(m.side) && this.lanes[m.side];
    if (!lane || this.playing) return;
    const map = m.map ?? lane.map, level = m.level ?? lane.level;
    if (!Object.hasOwn(MAPS, map) || !MAPS[map].src || !Object.hasOwn(LEVELS, level) || (map === lane.map && level === lane.level)) return;
    const other = this.busy(m.side, p);
    if (other) return this.send(p, { t: 'notice', text: '{0} is running there. Take the other side, or wait.', args: [other.name] });
    this.lanes[m.side] = { map, level };
    if (p.zone === m.side) Object.assign(p, { cp: 0, start: 0 });
    this.dirty = true;
  }

  setBooth(p, m) {
    const b = Number.isInteger(m.i) && this.booths[m.i];
    if (!b || this.playing) return;
    const drill = m.drill ?? b.drill, level = m.level ?? b.level;
    if (!Object.hasOwn(DRILLS, drill) || !Object.hasOwn(LEVELS, level)) return;
    const other = this.busy('aim' + m.i, p);
    if (other) return this.send(p, { t: 'notice', text: '{0} is training there. Take another range.', args: [other.name] });
    this.stopAim(m.i);
    Object.assign(b, { drill, level, last: null });
    this.dirty = true;
  }

  // Start, or stop when it is already running
  startAim(p, i) {
    const b = Number.isInteger(i) && this.booths[i];
    if (!b || this.playing || p.zone !== 'aim' + i) return;
    if (b.by) { if (b.by === p.id) this.stopAim(i); return; }
    Object.assign(b, { by: p.id, endsAt: this.now() + AIM_TIME * 1000, score: 0, shots: 0, hits: 0, last: null });
    for (let k = 0; k < DRILLS[b.drill].n; k++) this.boothTarget(i);
    this.dirty = true;
  }

  boothTarget(i) {
    const b = this.booths[i], mine = [...this.targets.values()].filter(t => t.b === i);
    const t = { i: this.nextTarget++, ...newTarget(i, b.drill, b.level, mine) };
    this.targets.set(t.i, t);
    if (t.life) t.dies = this.now() + t.life;
    this.all({ t: 'targets', add: [t] });
  }

  stopAim(i, done = false) {
    const b = this.booths[i];
    if (!b?.by) return;
    const p = this.players.get(b.by), key = `${b.drill}/${b.level}`;
    for (const t of [...this.targets.values()]) if (t.b === i) { this.targets.delete(t.i); this.all({ t: 'targets', del: t.i, by: 0 }); }
    if (done && p) { // only full rounds count
      const best = b.score > (this.aimBest[key]?.score || 0);
      if (best) this.aimBest[key] = { name: p.name, score: b.score };
      b.last = { name: p.name, score: b.score, hit: b.shots ? Math.min(100, Math.round(b.hits / b.shots * 100)) : 0 };
      this.send(p, { t: 'aimdone', ...b.last, best });
      this.casino.give(p, Math.min(PAY.aim, b.score), 'Aim round');
    }
    Object.assign(b, { by: 0, endsAt: 0 });
    this.dirty = true;
  }

  // ---------- aim race ----------
  addTarget() {
    const a = this.mapDef.targets, rnd = (lo, hi) => r2(lo + Math.random() * (hi - lo));
    let t, tries = 0;
    do {
      t = { x: rnd(...a.x), y: rnd(...a.y), z: rnd(...a.z), r: a.r };
    } while (++tries < 20 && [...this.targets.values()].some(o => Math.hypot(o.x - t.x, o.y - t.y) < a.r * 3));
    t.i = this.nextTarget++;
    this.targets.set(t.i, t);
    this.all({ t: 'targets', add: [t] });
  }

  clearTargets() {
    if (this.targets.size) this.all({ t: 'targets', clear: true });
    this.targets.clear();
  }

  hitTarget(p, i) {
    const own = !this.playing && this.targets.get(i);
    if (own) {
      const b = this.booths[own.b];
      if (b?.by !== p.id || this.now() - p.lastHit < 40) return;
      p.lastHit = this.now();
      b.hits++;
      if (own.hp > 1) { own.hp--; return; }
      this.targets.delete(i);
      b.score++;
      this.all({ t: 'targets', del: i, by: p.id });
      this.boothTarget(own.b);
      this.dirty = true;
      return;
    }
    if (!this.canFight(p) || !this.targets.has(i) || this.now() - p.lastHit < 40) return;
    p.lastHit = this.now();
    this.targets.delete(i);
    p.score++;
    this.all({ t: 'targets', del: i, by: p.id });
    this.addTarget();
    this.dirty = true;
  }

  // How much longer than usual this message took; `c` is the player's own clock
  clock(p, c) {
    const now = this.now(), trip = now - c;
    p.base = Math.min(p.base + 0.02, trip);
    p.late = trip - p.base;
    if (p.late <= LATE_MS) p.lateAt = 0;
    else if (now - (p.lateAt ||= now) > 3000) p.base = trip; // that is not a hiccup: the clock jumped (PC was asleep)
  }

  // False: this position does not count. After a gap the player continues where everybody last saw them
  moved(p, m) {
    const now = this.now();
    if (this.def.pvp && this.canFight(p)) {
      if (p.late > LATE_MS) return false;
      if (now - p.poseAt > CUT_MS && Math.hypot(m.p[0] - p.pos[0], m.p[1] - p.pos[1], m.p[2] - p.pos[2]) > 1.5) {
        p.poseAt = now;
        this.send(p, { t: 'back', life: ++p.life, p: p.pos.slice(0, 3) });
        return false;
      }
    }
    p.poseAt = now;
    return true;
  }

  // ---------- messages from players ----------
  message(p, m) {
    p.seen = this.now();
    if (num(m.c)) this.clock(p, m.c);
    const isHost = p.id === this.host, inLobby = this.phase === 'lobby' || this.phase === 'starting';
    const tell = (msg) => this.send(p, { t: 'notice', text: msg });
    switch (m.t) {
      case 's': // position: relayed at once, no server tick in between
        if (m.l !== p.life || !Array.isArray(m.p) || m.p.length !== 5 || !m.p.every(num) || !num(m.c) || !this.moved(p, m)) return;
        p.pos = m.p;
        if (inLobby) this.roam(p);
        if (p.alive || p.spec) this.pose({ t: 's', id: p.id, c: m.c, p: m.p }, p);
        return;
      case 'shoot':
        if (!Array.isArray(m.e) || m.e.length !== 3 || !m.e.every(num) || !isGun(m.w) || p.spec) return;
        if (this.phase === 'live' && !this.canFight(p)) return;
        if (inLobby && !Object.hasOwn(BACK, m.w)) for (const b of this.booths) if (b.by === p.id) b.shots++;
        this.all({ t: 'shoot', id: p.id, e: m.e, w: m.w }, p);
        return;
      case 'hit': return this.hit(p, m);
      case 'hold': // the others see what I have in my hands
        if (isGun(m.w) && !Object.hasOwn(BACK, m.w) && p.w !== m.w) { p.w = m.w; this.dirty = true; }
        if (p.kn === !!m.k) return;
        p.kn = !!m.k;
        this.dirty = true;
        return;
      case 'load': // changes the magazine
        if (isGun(m.w) && p.alive && !p.spec) this.pose({ t: 'load', id: p.id, w: m.w }, p);
        return;
      case 'dance': { // everywhere but in a fight; again, or moving, stops it
        if (!p.alive || p.spec || (this.phase === 'live' && this.def.pvp) || p.seen - (p.dancedAt || 0) < 300 && m.on) return;
        p.dancedAt = p.seen;
        return this.all({ t: 'dance', id: p.id, d: m.on ? p.wear.dance || 'wave' : '' });
      }
      case 'thit': return this.hitTarget(p, m.i);
      case 'cp': return this.checkpoint(p, m.i);
      case 'fell': return this.fell(p);
      case 'push': return this.push(p, this.players.get(m.id));
      case 'restart':
        if (this.def.course && this.phase === 'live' && this.now() > p.start) this.spawn(p, 800);
        return;
      case 'ping':
        p.ping = Math.min(999, Math.max(0, m.p | 0));
        return this.send(p, { t: 'pong', c: m.c });
      case 'vote': { // shooting a panel, or clicking in the menu
        if (!inLobby) return;
        const kind = typeof m.kind === 'string' && Object.hasOwn(VOTE, m.kind) && VOTE[m.kind];
        if (!kind || typeof m.id !== 'string' || !kind.ok(m.id, this)) return;
        if (this.pick === 'host') {
          if (!isHost) return tell('The host picks the mode and map in this room');
          if (m.kind === 'mode') this.setMode(m.id); else this[m.kind] = m.id;
        } else {
          p[kind.key] = p[kind.key] === m.id ? '' : m.id;
        }
        return this.afterVote();
      }
      case 'arc': return this.arcade.message(p, m);
      case 'cas': return this.casino.message(p, m);
      case 'lane': return this.setLane(p, m);
      case 'booth': return this.setBooth(p, m);
      case 'aim': return this.startAim(p, m.i);
      case 'side': // red, blue, or watch from the viewing room; counts from the next match on
        if (![0, 1, 2, WATCH].includes(m.id) || this.phase === 'live') return;
        p.side = p.side === m.id ? 0 : m.id;
        return this.afterVote();
      case 'ready':
        if (!inLobby) return;
        if (this.pick === 'host') {
          if (!isHost) return tell('The host starts the match in this room');
          return this.phase === 'lobby' ? this.begin(true) : this.cancel('Start cancelled');
        }
        p.ready = !p.ready;
        return this.afterVote();
      case 'start':
        if (isHost) this.begin(true);
        return;
      case 'end':
        if (this.phase !== 'end' || !['again', 'next', 'lobby'].includes(m.id)) return;
        if (this.pick === 'host') return isHost ? this.next(m.id) : tell('The host decides what is next');
        p.ve = m.id;
        return this.afterVote();
      case 'leavematch': // vote to go back to the room; the host decides alone
        if (inLobby) return;
        if (isHost) return this.toLobby();
        p.vl = !p.vl;
        return this.afterVote();
      case 'pick':
        if (!isHost || (m.id !== 'vote' && m.id !== 'host') || this.pick === m.id) return;
        this.pick = m.id;
        for (const q of this.players.values()) Object.assign(q, NO_VOTES);
        if (this.phase === 'starting') this.cancel('Start cancelled');
        else if (this.phase === 'lobby') for (const q of this.players.values()) q.ready = false;
        this.notice(this.pick === 'vote' ? 'Everyone votes for mode and map now' : 'The host picks mode and map now');
        this.dirty = true;
        return;
      case 'kick': {
        const q = this.players.get(m.id);
        if (!isHost || !q || q === p || q.bot) return;
        this.send(q, { t: 'error', text: 'The host removed you from the room.' });
        q.ws.close();
        return this.leave(q);
      }
      case 'chat': {
        const msg = text(m.text, 140);
        if (!msg || p.seen - p.chatAt < 400) return;
        p.chatAt = p.seen;
        this.all({ t: 'chat', id: p.id, text: msg });
      }
    }
  }

  // 20 times a second: timers, respawns, zone scoring, coalesced room updates
  tick() {
    const now = this.now();
    for (const p of this.humans()) {
      const quiet = now - p.seen;
      if (quiet > GONE_MS) { p.ws.terminate?.(); this.leave(p); }
      else if (p.lag !== quiet > CUT_MS) { p.lag = !p.lag; this.dirty = true; }
    }
    if (this.endsAt && now >= this.endsAt) {
      if (this.phase === 'starting') this.startMatch();
      else if (this.phase === 'live') this.finish('Time is up');
      else if (this.phase === 'end') this.next(this.pick === 'vote' ? this.leader('ve', '') : 'lobby');
    }
    if (!this.playing) {
      this.booths.forEach((b, i) => { if (b.by && now >= b.endsAt) this.stopAim(i, true); });
      for (const t of [...this.targets.values()]) if (t.dies && now >= t.dies) { // too slow
        this.targets.delete(t.i);
        this.all({ t: 'targets', del: t.i, by: 0 });
        this.boothTarget(t.b);
      }
    }
    this.casino.tick();
    this.arcade.tick();
    if (now - (this.sentAt || 0) > 3000) this.dirty = true; // refreshes pings
    if (this.phase === 'live') {
      if (this.wave) this.tickWaves(now);
      if (this.roundAt && now >= this.roundAt) this.startRound();
      for (const p of this.players.values()) if (p.respawnAt && now >= p.respawnAt) this.spawn(p);
      if (this.mode === 'koth' && now - this.zoneAt >= 1000) {
        this.zoneAt = now;
        const z = this.mapDef.zone;
        const inside = this.active().filter(p => p.alive && !p.lag && Math.hypot(p.pos[0] - z.x, p.pos[2] - z.z) < z.r && Math.abs(p.pos[1] - z.y) < 2.5);
        if (inside.length === 1) {
          this.dirty = true;
          if (++inside[0].score >= this.def.limit) this.finish();
        }
      }
    }
    this.flush();
  }
}
