// The game room of a room: whose turn it is, what a throw was worth, who won.
// A throw is sent to everybody at once and counts when it has landed.
import {
  HOOPS, BALL_TIME, THREE_M, RING_Z, ballStart, flyBall, DARTS, DART_START, dartScore, LANES, MAX_ANGLE, rollBall, bowlCard,
  FOOS, FOOS_WIN, KICK, newFoos, kickOff, foosStep, foosBot, ARC_PAY
} from '../shared/arcade.mjs';

const SEATS = 4, TURN_MS = 40000, SHOW_MS = 12000;
const num = (v, max = 1e4) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;
const full = () => Array(10).fill(true);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Arcade {
  constructor(room) {
    this.room = room;
    this.ball = HOOPS.map(() => ({ by: 0, at: 0, score: 0, made: 0, tries: 0, streak: 0, last: null }));
    this.dart = DARTS.map(() => ({ phase: 'idle', seats: [], turn: 0, darts: [], from: 0, bust: false, win: 0, at: 0, busy: 0 }));
    this.bowl = LANES.map(() => ({ phase: 'idle', seats: [], turn: 0, up: full(), win: 0, at: 0, busy: 0 }));
    this.foos = FOOS.map(() => ({ seats: [0, 0], score: [0, 0], phase: 'idle', win: -1, at: 0, serve: 0, way: 1, wild: 0.5, hits: 0, f: newFoos() }));
    this.best = { ball: null, bowl: null, dart: null, foos: {} }; // foos: name -> matches won
    this.later = [];
  }
  now() { return this.room.now(); }
  name(id) { return this.room.players.get(id)?.name || '?'; }
  in(p) { return p.zone === 'arcade'; }
  after(ms, run) { this.later.push({ at: this.now() + ms, run }); }

  view(g, i) {
    const { at, busy, f, hits, serve, way, wild, ...s } = this[g][i];
    return { ...s, left: at ? Math.max(0, at - this.now()) : 0 };
  }
  push(g, i) { this.room.all({ t: 'arc', g, i, s: this.view(g, i) }); }
  welcome(p) {
    for (const g of ['ball', 'dart', 'bowl', 'foos']) this[g].forEach((_, i) => this.room.send(p, { t: 'arc', g, i, s: this.view(g, i) }));
    this.room.send(p, { t: 'arc', g: 'best', s: this.best });
  }
  record(k, p, n, better) {
    if (this.best[k] && !better(n, this.best[k].n)) return false;
    this.best[k] = { n, name: p.name };
    this.room.all({ t: 'arc', g: 'best', s: this.best });
    return true;
  }

  // ---------- messages ----------
  message(p, m) {
    if (!this.in(p) || this.room.playing || typeof m.g !== 'string' || !['ball', 'dart', 'bowl', 'foos'].includes(m.g)) return;
    const o = this[m.g][Number.isInteger(m.i) ? m.i : -1];
    if (!o) return;
    if (m.g === 'ball') this.shoot(p, m, o);
    else if (m.g === 'foos') this.play(p, m, o);
    else if (m.a === 'join') this.join(p, m, o);
    else if (m.a === 'start') { if (o.phase === 'join' && o.seats.some(s => s.id === p.id)) this.begin(m.g, m.i, o); }
    else if (m.a === 'leave') this.out(p, m.g, m.i);
    else if (m.a === 'throw') (m.g === 'dart' ? this.dartThrow : this.roll).call(this, p, m, o);
  }

  // ---------- basketball: 45 seconds, whoever throws first owns the hoop ----------
  shoot(p, m, o) {
    const now = this.now();
    if (![m.x, m.y, m.z, m.yaw, m.pitch, m.k].every(v => num(v)) || Math.hypot(m.x - p.pos[0], m.y - p.pos[1], m.z - p.pos[2]) > 3.5 || now - (p.threwAt || 0) < 350) return;
    p.threwAt = now;
    const from = ballStart([m.x, m.y, m.z], m.yaw, m.pitch, m.k), fly = flyBall(m.i, from), wide = Math.hypot(m.x - HOOPS[m.i], m.z - RING_Z) > THREE_M;
    this.room.all({ t: 'arc', g: 'ball', i: m.i, by: p.id, from }, p); // the thrower sees it already
    if (!o.by) {
      this.ball.forEach((h, i) => { if (h.by === p.id) this.ballEnd(i); });
      Object.assign(o, { by: p.id, at: now + BALL_TIME, score: 0, made: 0, tries: 0, streak: 0 });
      this.push('ball', m.i);
    }
    if (o.by !== p.id || now > o.at) return; // somebody else's round: only for fun
    const round = o.at;
    this.after((fly.hit || 1.4) * 1000, () => {
      if (o.by !== p.id || o.at !== round) return;
      o.tries++;
      if (fly.hit) { o.made++; o.streak++; o.score += (wide ? 3 : 2) + (o.streak > 2 ? 1 : 0); } else o.streak = 0;
      this.push('ball', m.i);
    });
  }
  ballEnd(i) {
    const o = this.ball[i], p = this.room.players.get(o.by);
    o.last = { id: o.by, name: this.name(o.by), score: o.score, best: false };
    if (p && o.score) { o.last.best = this.record('ball', p, o.score, (a, b) => a > b); this.room.casino.give(p, Math.min(ARC_PAY.ballMax, o.score * ARC_PAY.ball), 'Basketball'); }
    Object.assign(o, { by: 0, at: 0 });
    this.push('ball', i);
  }

  // ---------- darts and bowling: seats and turns ----------
  join(p, m, o) {
    if (!['idle', 'join', 'show'].includes(o.phase) || o.seats.length >= SEATS && o.phase === 'join') return;
    if (o.phase !== 'join') Object.assign(o, { phase: 'join', seats: [], win: 0, darts: [], bust: false, at: 0 });
    if (o.seats.some(s => s.id === p.id)) return;
    for (const g of ['dart', 'bowl']) this[g].forEach((_, i) => this.out(p, g, i)); // one game at a time
    o.seats.push(m.g === 'dart' ? { id: p.id, left: DART_START, n: 0 } : { id: p.id, rolls: [] });
    this.push(m.g, m.i);
  }
  begin(g, i, o) {
    Object.assign(o, { phase: 'play', turn: 0, busy: 0 });
    this.turn(g, i, o);
  }
  turn(g, i, o) {
    o.at = this.now() + TURN_MS;
    if (g === 'dart') Object.assign(o, { darts: [], bust: false, from: o.seats[o.turn].left });
    else if (bowlCard(o.seats[o.turn].rolls).over) return this.bowlEnd(i, o); // everybody has had ten frames
    else o.up = full();
    this.push(g, i);
  }
  next(g, i, o) { o.turn = (o.turn + 1) % o.seats.length; this.turn(g, i, o); }
  out(p, g, i) {
    const o = this[g][i], k = o.seats.findIndex(s => s.id === p.id);
    if (k < 0 || o.phase === 'show') return;
    o.seats.splice(k, 1);
    if (!o.seats.length) Object.assign(o, { phase: 'idle', at: 0, darts: [], up: full(), busy: 0 });
    else if (o.phase === 'play') {
      if (k < o.turn) o.turn--;
      else if (k === o.turn) { o.turn %= o.seats.length; o.busy = 0; o.token = 0; return this.turn(g, i, o); }
    }
    this.push(g, i);
  }
  // May this player throw now? Without a game everybody may practise
  may(p, o) {
    if (this.now() < o.busy || o.phase === 'show') return false;
    return o.phase !== 'play' || o.seats[o.turn].id === p.id;
  }
  won(g, i, o, id) {
    Object.assign(o, { phase: 'show', win: id, at: this.now() + SHOW_MS });
    this.push(g, i);
  }

  dartThrow(p, m, o) {
    if (!num(m.u, 3) || !num(m.v, 3) || !this.may(p, o)) return;
    const hit = dartScore(m.u, m.v), now = this.now(), d = { u: m.u, v: m.v, ...hit, by: p.id };
    o.busy = now + 420;
    this.room.all({ t: 'arc', g: 'dart', i: m.i, by: p.id, d }, p);
    if (o.phase !== 'play') { o.darts = [...o.darts.slice(o.darts.length >= 3 ? 3 : 0), d]; this.after(260, () => this.push('dart', m.i)); return; }
    const s = o.seats[o.turn], points = hit.n * hit.m, left = s.left - points;
    s.n++;
    o.darts.push(d);
    o.at = now + TURN_MS;
    if (left < 0) { o.bust = true; s.left = o.from; } else s.left = left;
    const end = left <= 0 || o.darts.length >= 3;
    if (end) o.busy = now + 60000;
    this.after(260, () => this.push('dart', m.i));
    if (!end) return;
    const token = o.token = {};
    this.after(left === 0 ? 700 : 1700, () => {
      if (o.token !== token || o.phase !== 'play') return;
      o.busy = 0;
      if (left) return this.next('dart', m.i, o);
      this.record('dart', p, s.n, (a, b) => a < b);
      this.room.casino.give(p, ARC_PAY.dart * o.seats.length, 'Darts');
      this.won('dart', m.i, o, p.id);
    });
  }

  roll(p, m, o) {
    if (![m.x, m.r, m.k, m.s].every(v => num(v, 2)) || !this.may(p, o)) return;
    const x = clamp(m.x, -0.55, 0.55), r = clamp(m.r, -MAX_ANGLE, MAX_ANGLE), k = clamp(m.k, 0, 1), s = clamp(m.s, -1, 1), play = o.phase === 'play', up = play ? o.up : full();
    const res = rollBall(x, r, k, s, up), ms = res.frames.length / 60 * 1000 + 500, token = o.token = {};
    o.busy = this.now() + ms + 300;
    if (play) o.at = this.now() + ms + TURN_MS;
    this.room.all({ t: 'arc', g: 'bowl', i: m.i, by: p.id, x, r, k, s, up });
    if (!play) return;
    this.after(ms, () => {
      if (o.token !== token || o.phase !== 'play' || o.seats[o.turn]?.id !== p.id) return;
      const seat = o.seats[o.turn], was = bowlCard(seat.rolls).at;
      seat.rolls.push(res.down.filter(Boolean).length);
      const card = bowlCard(seat.rolls);
      o.busy = 0;
      if (card.at === was) { o.up = card.fresh ? full() : o.up.map((u, n) => u && !res.down[n]); return this.push('bowl', m.i); }
      this.next('bowl', m.i, o);
    });
  }
  bowlEnd(i, o) {
    const all = o.seats.map(q => ({ id: q.id, n: bowlCard(q.rolls).total })).sort((a, b) => b.n - a.n);
    for (const a of all) { const q = this.room.players.get(a.id); if (!q) continue; this.record('bowl', q, a.n, (c, d) => c > d); this.room.casino.give(q, a.n * ARC_PAY.bowl, 'Bowling'); }
    this.won('bowl', i, o, all[0].id);
  }

  // ---------- table football ----------
  play(p, m, o) {
    const side = o.seats.indexOf(p.id);
    if (m.a === 'sit' && (m.k === 0 || m.k === 1) && !o.seats[m.k] && side < 0) {
      this.foos.forEach((_, i) => this.stand(p, i));
      o.seats[m.k] = p.id;
      Object.assign(o, { score: [0, 0], phase: 'play', win: -1, at: 0, serve: this.now() + 1800, way: Math.random() < 0.5 ? 1 : -1 });
      o.f.b = null;
      this.push('foos', m.i);
    } else if (m.a === 'leave') this.stand(p, m.i);
    else if (m.a === 'rod' && side >= 0 && num(m.r, 1)) {
      o.f.to[side] = m.r;
      if (Number.isInteger(m.n) && m.n !== (o['n' + side] ?? 0)) { o['n' + side] = m.n; if (o.f.k[side] <= 0.02) o.f.k[side] = KICK; } // counted, so a lost message loses no kick
    }
  }
  stand(p, i) {
    const o = this.foos[i], side = o.seats.indexOf(p.id);
    if (side < 0) return;
    o.seats[side] = 0;
    o['n' + side] = 0;
    Object.assign(o, { score: [0, 0], win: -1, at: 0, serve: this.now() + 1800, phase: o.seats.some(Boolean) ? 'play' : 'idle' });
    o.f.b = null;
    this.push('foos', i);
  }
  foosTick(i, now) {
    const o = this.foos[i], f = o.f;
    if (o.phase === 'show' && now > o.at) { Object.assign(o, { phase: o.seats.some(Boolean) ? 'play' : 'idle', score: [0, 0], win: -1, at: 0, serve: now + 1500 }); this.push('foos', i); }
    const ms = Math.min(150, now - (o.last || now)); // the timer is not exact
    o.last = now;
    if (o.phase !== 'play') return;
    if (!f.b && now >= o.serve) kickOff(f, o.way, Math.random() - 0.5);
    o.wild = clamp(o.wild + (Math.random() - 0.5) * 0.5, 0, 1);
    for (let k = Math.round(ms / 5), n = 0; n < k; n++) {
      if (n % 10 === 0) [0, 1].forEach(s => { if (!o.seats[s] && foosBot(f, s, o.wild) && f.k[s] <= 0 && Math.random() < 0.4) f.k[s] = KICK; });
      const g = foosStep(f, 0.005);
      if (g < 0) continue;
      o.score[g]++;
      f.b = null; o.way = g ? -1 : 1; o.serve = now + 1600;
      if (o.score[g] >= FOOS_WIN) {
        const p = this.room.players.get(o.seats[g]);
        Object.assign(o, { phase: 'show', win: g, at: now + 6000 });
        if (p) {
          const bot = !o.seats[1 - g];
          this.room.casino.give(p, bot ? ARC_PAY.foosBot : ARC_PAY.foos, 'Table football');
          if (!bot) { this.best.foos[p.name] = (this.best.foos[p.name] || 0) + 1; this.room.all({ t: 'arc', g: 'best', s: this.best }); }
        }
      }
      this.push('foos', i);
      break;
    }
    const r3 = (v) => Math.round(v * 1000) / 1000;
    this.room.pose({ t: 'arc', g: 'foos', i, f: { b: f.b && f.b.map(r3), r: f.r.map(r3), to: f.to.map(r3), k: f.k.map(r3) } });
  }

  // ---------- time ----------
  tick() {
    const now = this.now();
    this.ball.forEach((o, i) => { if (o.by && now > o.at + 2200) this.ballEnd(i); }); // the last ball may still be in the air
    for (const g of ['dart', 'bowl']) this[g].forEach((o, i) => {
      if (!o.at || now < o.at) return;
      if (o.phase === 'play') { const p = this.room.players.get(o.seats[o.turn].id); this.room.notice('{0} took too long', this.name(o.seats[o.turn].id)); this.out(p || { id: o.seats[o.turn].id }, g, i); }
      else if (o.phase === 'show') { Object.assign(o, { phase: 'idle', seats: [], darts: [], win: 0, at: 0, up: full() }); this.push(g, i); }
    });
    this.foos.forEach((_, i) => this.foosTick(i, now));
    if (!this.later.some(l => now >= l.at)) return;
    const ripe = this.later.filter(l => now >= l.at);
    this.later = this.later.filter(l => now < l.at);
    for (const l of ripe) l.run();
  }
  // Walked out, started a match or left the room: seats become free
  leaveZone(p) {
    this.ball.forEach((o, i) => { if (o.by === p.id) this.ballEnd(i); });
    for (const g of ['dart', 'bowl']) this[g].forEach((_, i) => this.out(p, g, i));
    this.foos.forEach((_, i) => this.stand(p, i));
  }
}
