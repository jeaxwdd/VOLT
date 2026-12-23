// The casino of a room: who bet what, what came out, who owns what. Every result is decided here.
// Money that is decided but not shown yet is `due`: a player who leaves early still gets it.
import {
  CHIPS, MAX_BET, HELP, ROUNDS, SLOT_MS, SLOT_Z, spinSlots, crashPoint, crashAt, crashTime, PLINKO, PLINKO_STEP, MINES, minesPay,
  shoe, deck, pokerPay, handValue, isNatural, BACK_PCT, AUTO_OUT, ITEMS, SLOTS, CASES, CASE_MS, REFUND, openCase, cleanWallet, gainXp, NO_XP, levelOf
} from '../shared/casino.mjs';

const CRASH_OPEN = 10000, CRASH_SHOW = 4000, BJ_OPEN = 14000, BJ_PLAY = 30000, BJ_SHOW = 5500, FLIP_MS = 3600;
const whole = (n) => Number.isInteger(n) && n > 0;

export class Casino {
  constructor(room) {
    this.room = room;
    this.later = [];   // { at, p, n, why }: winnings on their way
    this.rounds = Object.fromEntries(Object.keys(ROUNDS).map(g => [g, { phase: 'idle', at: 0, bets: {}, go: [], out: null, hist: [] }]));
    this.crash = { phase: 'idle', at: 0, bets: {}, go: [], hist: [] };
    this.bj = { phase: 'idle', at: 0, seats: {}, dealer: [], go: [] };
    this.slots = SLOT_Z.map(() => ({ by: 0, until: 0, s: [5, 5, 5], win: 0 }));
    this.mines = [0, 1].map(() => ({ by: 0, m: 5, n: 0, open: [], bombs: [], phase: 'idle', at: 0 }));
    this.poker = [0, 1].map(() => ({ by: 0, n: 0, cards: [], keep: [], phase: 'idle', win: 0, at: 0 }));
    this.duel = { phase: 'idle', by: 0, foe: 0, n: 0, side: 0, out: 0, at: 0 };
    this.case = { by: 0, id: '', item: '', seed: 0, until: 0, again: false };
    this.plinko = { hist: [] };
    this.ball = 1;
  }

  now() { return this.room.now(); }

  // ---------- money ----------
  join(p, wallet) { Object.assign(p, cleanWallet(wallet), { helpAt: -HELP.every, stat: {} }); }
  // What this player bet and got back since joining, game by game
  count(p, game, bet, won = 0) { if (!p) return; const s = p.stat[game] ??= [0, 0]; s[0] += bet; s[1] += won; }
  // Everything a player would still get when leaving right now
  due(p) {
    let sum = this.later.reduce((s, l) => s + (l.p === p ? l.n : 0), 0);
    const mine = (o) => Object.values(o || {}).reduce((s, n) => s + n, 0);
    for (const g in this.rounds) if (this.rounds[g].phase === 'bet') sum += mine(this.rounds[g].bets[p.id]);
    if (this.crash.phase === 'bet') sum += this.crash.bets[p.id]?.n || 0;
    if (this.bj.phase === 'bet') sum += this.bj.seats[p.id]?.n || 0;
    for (const m of this.mines) if (m.by === p.id && m.phase === 'play') sum += this.minesValue(m);
    for (const k of this.poker) if (k.by === p.id && k.phase === 'draw') sum += k.n * pokerPay(k.cards);
    if (this.duel.phase === 'open' && this.duel.by === p.id) sum += this.duel.n;
    return sum;
  }
  wallet(p, d = 0, why = '') { if (!p.bot) this.room.send(p, { t: 'wallet', coins: p.coins, due: this.due(p), own: p.own, wear: p.wear, xp: p.xp, stat: p.stat, d, why }); }
  give(p, n, why) { n = Math.floor(n); if (p.bot || n <= 0) return; if (Object.hasOwn(BACK_PCT, why)) this.count(p, why, 0, n); p.coins = Math.min(1e9, p.coins + n);
    const up = NO_XP.has(why) ? 0 : gainXp(p, n);
    this.wallet(p, n, why); this.room.dirty = true;
    if (up) { this.room.send(p, { t: 'level', n: levelOf(p.xp), coins: up }); this.wallet(p, up, 'Level up'); }
  }
  pay(p, n, ms, why = '') { n = Math.floor(n); if (n > 0) this.later.push({ at: this.now() + ms, p, n, why }); }
  take(p, n, limit = MAX_BET) {
    if (!whole(n) || n > limit) return false;
    if (n > p.coins) { this.room.send(p, { t: 'notice', text: 'Not enough coins' }); return false; }
    p.coins -= n;
    this.room.dirty = true;
    return true;
  }

  // ---------- telling everybody ----------
  view(g) {
    const left = (o) => Math.max(0, (o.at || 0) - this.now());
    if (this.rounds[g]) { const { at, ...r } = this.rounds[g]; return { ...r, left: left(this.rounds[g]) }; }
    if (g === 'crash') { const { at, point, ...c } = this.crash; return { ...c, left: left(this.crash), run: c.phase === 'run' ? this.now() - this.crash.from : 0, x: c.phase === 'show' ? point : 0 }; }
    if (g === 'bj') { const b = this.bj, hide = b.phase === 'play'; return { phase: b.phase, left: left(b), seats: b.seats, go: b.go, dealer: hide ? [b.dealer[0], -1] : b.dealer }; }
    if (g === 'slots') return this.slots.map(({ until, ...s }) => ({ ...s, left: Math.max(0, until - this.now()) }));
    if (g === 'mines') return this.mines.map(({ bombs, ...m }) => ({ ...m, bombs: m.phase === 'over' ? bombs : [], value: this.minesValue(m) }));
    if (g === 'poker') return this.poker.map(({ deck, at, ...k }) => k);
    if (g === 'duel') { const { at, ...d } = this.duel; return { ...d, out: d.phase === 'open' ? 0 : d.out, left: left(this.duel) }; }
    if (g === 'case') { const { until, ...c } = this.case; return { ...c, left: Math.max(0, until - this.now()) }; }
    return this.plinko;
  }
  push(g) { this.room.all({ t: 'cas', g, s: this.view(g) }); }
  welcome(p) {
    this.wallet(p);
    for (const g of [...Object.keys(this.rounds), 'crash', 'bj', 'slots', 'mines', 'poker', 'duel', 'case', 'plinko']) this.room.send(p, { t: 'cas', g, s: this.view(g) });
  }

  // ---------- messages ----------
  message(p, m) {
    if (m.g === 'shop' && m.a === 'wear' && !p.bot) return this.shop(p, m); // clothes can be changed anywhere
    if (p.bot || p.zone !== 'casino' || this.room.playing || typeof m.g !== 'string') return;
    const n = m.n;
    if (Object.hasOwn(this.rounds, m.g)) return this.roundMessage(p, m);
    switch (m.g) {
      case 'slots': return this.spin(p, m.i, n);
      case 'crash': return this.crashMessage(p, m);
      case 'bj': return this.bjMessage(p, m);
      case 'mines': return this.minesMessage(p, m);
      case 'poker': return this.pokerMessage(p, m);
      case 'duel': return this.duelMessage(p, m);
      case 'plinko': return this.drop(p, n);
      case 'case': return this.open(p, m.id);
      case 'shop': return this.shop(p, m);
      case 'send': return this.send(p, this.room.players.get(m.id), n);
      case 'help':
        if (p.coins + this.due(p) >= HELP.below) return this.tell(p, 'Come back when you have less than {0} coins', HELP.below);
        if (this.now() - p.helpAt < HELP.every) return this.tell(p, 'The cashier helps again in {0} s', Math.ceil((HELP.every - this.now() + p.helpAt) / 1000));
        p.helpAt = this.now();
        return this.give(p, HELP.coins, 'From the cashier');
    }
  }
  tell(p, text, ...args) { this.room.send(p, { t: 'notice', text, args }); }

  // Roulette, wheel, horses, dice, baccarat: open for bets, play, show, again
  roundMessage(p, m) {
    const r = this.rounds[m.g], def = ROUNDS[m.g], mine = r.bets[p.id];
    if (r.phase !== 'idle' && r.phase !== 'bet') return;
    if (m.a === 'bet') {
      if (typeof m.k !== 'string' || !def.ok(m.k)) return;
      if (!this.take(p, m.n, MAX_BET - Object.values(mine || {}).reduce((s, v) => s + v, 0))) return;
      (r.bets[p.id] ??= {})[m.k] = (r.bets[p.id][m.k] || 0) + m.n;
      if (r.phase === 'idle') { r.phase = 'bet'; r.at = this.now() + def.open; }
      r.go = r.go.filter(id => id !== p.id);
    } else if (m.a === 'clear' && mine) {
      p.coins += Object.values(mine).reduce((s, v) => s + v, 0);
      delete r.bets[p.id];
      r.go = r.go.filter(id => id !== p.id);
      if (!Object.keys(r.bets).length) { r.phase = 'idle'; r.at = 0; }
    } else if (m.a === 'go' && mine) this.ready(r, r.bets, p);
    else return;
    this.wallet(p);
    this.push(m.g);
  }
  // Nobody has to wait when everybody who bet is ready
  ready(r, bets, p) {
    if (!r.go.includes(p.id)) r.go.push(p.id);
    if (Object.keys(bets).every(id => r.go.includes(+id))) r.at = Math.min(r.at, this.now() + 300);
  }
  tickRound(g, r) {
    const def = ROUNDS[g], now = this.now();
    if (r.phase === 'idle' || now < r.at) return;
    if (r.phase === 'bet') {
      Object.assign(r, { phase: 'play', at: now + def.play, out: def.draw(Math.random), won: {} });
      for (const [id, bets] of Object.entries(r.bets)) {
        const p = this.room.players.get(+id), win = Math.floor(Object.entries(bets).reduce((s, [k, n]) => s + n * def.pay(k, r.out), 0));
        r.won[id] = win;
        if (p) { this.count(p, def.name, Object.values(bets).reduce((s, n) => s + n, 0)); this.pay(p, win, def.play, def.name); this.wallet(p); }
      }
    } else if (r.phase === 'play') {
      r.phase = 'show'; r.at = now + def.show;
      r.hist = [r.out, ...r.hist].slice(0, 12);
    } else Object.assign(r, { phase: 'idle', at: 0, bets: {}, go: [], out: r.out });
    this.push(g);
  }

  spin(p, i, n) {
    const s = this.slots[Number.isInteger(i) ? i : -1];
    if (!s || this.now() < s.until || !CHIPS.includes(n) || !this.take(p, n)) return;
    const { s: stops, pay } = spinSlots();
    Object.assign(s, { by: p.id, until: this.now() + SLOT_MS, s: stops, win: Math.floor(n * pay), n });
    this.count(p, 'Slots', n);
    this.pay(p, s.win, SLOT_MS, 'Slots');
    this.wallet(p);
    this.push('slots');
  }

  drop(p, n) {
    if (!whole(n) || this.now() - (p.dropAt || 0) < 350 || !this.take(p, n)) return;
    p.dropAt = this.now();
    const path = Array.from({ length: 12 }, () => (Math.random() < 0.5 ? 0 : 1)), bin = path.reduce((s, v) => s + v, 0), ms = 13 * PLINKO_STEP;
    this.count(p, 'Plinko', n);
    this.pay(p, n * PLINKO[bin], ms, 'Plinko');
    this.wallet(p);
    this.plinko.hist = [PLINKO[bin], ...this.plinko.hist].slice(0, 9);
    this.room.all({ t: 'cas', g: 'plinko', s: this.plinko, ball: { i: this.ball++, by: p.id, path, n } });
  }

  // ---------- crash ----------
  crashMessage(p, m) {
    const c = this.crash, mine = c.bets[p.id];
    if (m.a === 'bet' && (c.phase === 'idle' || c.phase === 'bet')) {
      if (!this.take(p, m.n, MAX_BET - (mine?.n || 0))) return;
      c.bets[p.id] = { n: (mine?.n || 0) + m.n, out: 0, auto: p.auto || 0 };
      if (c.phase === 'idle') { c.phase = 'bet'; c.at = this.now() + CRASH_OPEN; }
      c.go = c.go.filter(id => id !== p.id);
    } else if (m.a === 'auto' && AUTO_OUT.includes(m.k)) { // gets out by itself; for the next flight once this one is in the air
      p.auto = m.k;
      if (mine && c.phase === 'bet') mine.auto = m.k;
    } else if (m.a === 'go' && mine && c.phase === 'bet') this.ready(c, c.bets, p);
    else if (m.a === 'out' && mine && !mine.out && c.phase === 'run') {
      const x = crashAt(this.now() - c.from);
      if (this.now() >= c.at || x > c.point) return;
      mine.out = x;
      this.give(p, mine.n * x, 'Crash');
    } else return;
    this.wallet(p);
    this.push('crash');
  }
  tickCrash() {
    const c = this.crash, now = this.now();
    if (c.phase === 'run') for (const [id, b] of Object.entries(c.bets)) {
      if (!b.auto || b.out || b.auto > c.point || now < c.from + crashTime(b.auto)) continue;
      b.out = b.auto;
      const p = this.room.players.get(+id);
      if (p) this.give(p, b.n * b.out, 'Crash');
      this.push('crash');
    }
    if (c.phase === 'idle' || now < c.at) return;
    if (c.phase === 'bet') {
      c.point = crashPoint();
      Object.assign(c, { phase: 'run', from: now, at: now + crashTime(c.point) });
      for (const id in c.bets) { const p = this.room.players.get(+id); if (p) { this.count(p, 'Crash', c.bets[id].n); this.wallet(p); } }
    } else if (c.phase === 'run') {
      c.phase = 'show'; c.at = now + CRASH_SHOW;
      c.hist = [c.point, ...c.hist].slice(0, 10);
    } else Object.assign(c, { phase: 'idle', at: 0, bets: {}, go: [] });
    this.push('crash');
  }

  // ---------- blackjack: dealer stands on 17, a blackjack pays 3 to 2 ----------
  bjMessage(p, m) {
    const b = this.bj, seat = b.seats[p.id];
    if (m.a === 'bet' && (b.phase === 'idle' || b.phase === 'bet')) {
      if (!seat && Object.keys(b.seats).length >= 5) return this.tell(p, 'The table is full');
      if (!this.take(p, m.n, MAX_BET - (seat?.n || 0))) return;
      b.seats[p.id] = { n: (seat?.n || 0) + m.n, cards: [], done: false, win: 0, res: '' };
      if (b.phase === 'idle') { b.phase = 'bet'; b.at = this.now() + BJ_OPEN; }
      b.go = b.go.filter(id => id !== p.id);
    } else if (m.a === 'clear' && seat && b.phase === 'bet') {
      p.coins += seat.n;
      delete b.seats[p.id];
      b.go = b.go.filter(id => id !== p.id);
      if (!Object.keys(b.seats).length) { b.phase = 'idle'; b.at = 0; }
    } else if (m.a === 'go' && seat && b.phase === 'bet') this.ready(b, b.seats, p);
    else if (b.phase === 'play' && seat && !seat.done && ['hit', 'stand', 'double'].includes(m.a)) {
      if (m.a === 'double') {
        if (seat.cards.length !== 2 || isNatural(b.dealer) || !this.take(p, seat.n, MAX_BET)) return;
        this.count(p, 'Blackjack', seat.n);
        seat.n *= 2;
        seat.done = true;
      }
      if (m.a === 'stand') seat.done = true; else seat.cards.push(b.shoe.pop());
      if (handValue(seat.cards).sum >= 21) seat.done = true;
      if (Object.values(b.seats).every(s => s.done)) b.at = this.now() + 700;
    } else return;
    this.wallet(p);
    this.push('bj');
  }
  tickBj() {
    const b = this.bj, now = this.now();
    if (b.phase === 'idle' || now < b.at) return;
    const seats = Object.entries(b.seats);
    if (b.phase === 'bet') {
      b.shoe = shoe();
      b.dealer = [b.shoe.pop(), b.shoe.pop()];
      for (const [, s] of seats) { s.cards = [b.shoe.pop(), b.shoe.pop()]; s.done = isNatural(s.cards); }
      b.phase = 'play';
      b.at = now + (seats.every(([, s]) => s.done) || isNatural(b.dealer) ? 1500 : BJ_PLAY); // the dealer looks for a blackjack first
      for (const [id, s] of seats) { const p = this.room.players.get(+id); if (p) { this.count(p, 'Blackjack', s.n); this.wallet(p); } }
    } else if (b.phase === 'play') {
      if (seats.some(([, s]) => handValue(s.cards).sum <= 21 && !isNatural(s.cards))) while (handValue(b.dealer).sum < 17) b.dealer.push(b.shoe.pop());
      const d = handValue(b.dealer).sum, dn = isNatural(b.dealer), wait = 900 + (b.dealer.length - 2) * 700;
      for (const [id, s] of seats) {
        const v = handValue(s.cards).sum, natural = isNatural(s.cards), p = this.room.players.get(+id);
        const x = v > 21 ? 0 : natural ? (dn ? 1 : 2.5) : dn ? 0 : d > 21 || v > d ? 2 : v === d ? 1 : 0;
        Object.assign(s, { done: true, win: Math.floor(s.n * x), res: natural && x > 1 ? 'BLACKJACK' : v > 21 ? 'BUST' : x > 1 ? 'WIN' : x ? 'PUSH' : 'LOST' });
        if (p) { this.pay(p, s.win, wait, 'Blackjack'); this.wallet(p); }
      }
      b.phase = 'show'; b.at = now + wait + BJ_SHOW;
    } else Object.assign(b, { phase: 'idle', at: 0, seats: {}, dealer: [], go: [] });
    this.push('bj');
  }

  // ---------- mines ----------
  minesValue(m) { return m.phase !== 'play' ? 0 : m.open.length ? Math.floor(m.n * minesPay(m.m, m.open.length)) : m.n; }
  minesMessage(p, m) {
    const g = this.mines[Number.isInteger(m.i) ? m.i : -1], now = this.now();
    if (!g) return;
    if (m.a === 'count' && g.phase !== 'play' && MINES.includes(m.k)) g.m = m.k;
    else if (m.a === 'start' && g.phase !== 'play') {
      if (!this.take(p, m.n)) return;
      this.count(p, 'Mines', m.n);
      const cells = [...Array(25).keys()];
      Object.assign(g, { by: p.id, n: m.n, open: [], bombs: Array.from({ length: g.m }, () => cells.splice(Math.floor(Math.random() * cells.length), 1)[0]), phase: 'play', at: now + 90000 });
    } else if (g.phase === 'play' && g.by === p.id && m.a === 'open' && Number.isInteger(m.k) && m.k >= 0 && m.k < 25 && !g.open.includes(m.k)) {
      g.open.push(m.k);
      g.at = now + 90000;
      if (g.bombs.includes(m.k)) Object.assign(g, { phase: 'over', won: 0 });
      else if (g.open.length === 25 - g.m) return this.minesOut(g, p);
    } else if (g.phase === 'play' && g.by === p.id && m.a === 'out' && g.open.length) return this.minesOut(g, p);
    else return;
    this.wallet(p);
    this.push('mines');
  }
  minesOut(g, p) { const v = this.minesValue(g); Object.assign(g, { phase: 'over', won: v }); if (p) this.give(p, v, 'Mines'); this.push('mines'); }

  // ---------- video poker ----------
  pokerMessage(p, m) {
    const k = this.poker[Number.isInteger(m.i) ? m.i : -1];
    if (!k) return;
    if (m.a === 'deal' && k.phase !== 'draw') {
      if (!this.take(p, m.n)) return;
      this.count(p, 'Video Poker', m.n);
      const d = deck();
      Object.assign(k, { by: p.id, n: m.n, cards: d.splice(0, 5), deck: d, keep: [], phase: 'draw', win: 0, at: this.now() + 60000 });
    } else if (k.phase !== 'draw' || k.by !== p.id) return;
    else if (m.a === 'keep' && Number.isInteger(m.k) && m.k >= 0 && m.k < 5) k.keep = k.keep.includes(m.k) ? k.keep.filter(x => x !== m.k) : [...k.keep, m.k];
    else if (m.a === 'draw') return this.pokerDraw(k, p);
    else return;
    this.wallet(p);
    this.push('poker');
  }
  pokerDraw(k, p) {
    k.cards = k.cards.map((c, i) => (k.keep.includes(i) ? c : k.deck.pop()));
    Object.assign(k, { phase: 'over', win: k.n * pokerPay(k.cards), deck: null });
    if (p) { this.give(p, k.win, 'Video Poker'); this.wallet(p); }
    this.push('poker');
  }

  // ---------- heads or tails, one against one ----------
  duelMessage(p, m) {
    const d = this.duel;
    if (m.a === 'open' && d.phase === 'idle' && (m.k === 0 || m.k === 1)) {
      if (!this.take(p, m.n)) return;
      Object.assign(d, { phase: 'open', by: p.id, foe: 0, n: m.n, side: m.k, at: 0 });
    } else if (m.a === 'join' && d.phase === 'open' && d.by !== p.id) {
      if (!this.take(p, d.n)) return;
      const out = Math.random() < 0.5 ? 0 : 1, by = this.room.players.get(d.by), won = out === d.side ? by : p;
      this.count(p, 'Coin Duel', d.n); this.count(by, 'Coin Duel', d.n);
      Object.assign(d, { phase: 'flip', foe: p.id, out, at: this.now() + FLIP_MS });
      this.pay(won, d.n * 2, FLIP_MS, 'Coin Duel');
      this.wallet(by);
    } else if (m.a === 'cancel' && d.phase === 'open' && d.by === p.id) { p.coins += d.n; Object.assign(d, { phase: 'idle', by: 0 }); }
    else return;
    this.wallet(p);
    this.push('duel');
  }

  // ---------- coins for a friend ----------
  send(p, to, n) {
    if (!to || to === p || to.bot || !whole(n) || to.coins + n > 1e9 || !this.take(p, n, 1e9)) return;
    this.wallet(p);
    this.give(to, n, 'A present');
    this.room.notice('{0} gave {1} {2} coins', p.name, to.name, n);
  }

  // ---------- shop ----------
  shop(p, m) {
    if (m.a === 'wear' && typeof m.k === 'string' && Object.hasOwn(SLOTS, m.k)) {
      if (m.id && !(p.own.includes(m.id) && ITEMS[m.id].slot === m.k)) return;
      if (m.id) p.wear[m.k] = m.id; else delete p.wear[m.k];
    } else if (m.a === 'buy' && typeof m.id === 'string' && Object.hasOwn(ITEMS, m.id) && !p.own.includes(m.id)) {
      if (!this.take(p, ITEMS[m.id].price, 1e9)) return;
      p.own.push(m.id);
      p.wear[ITEMS[m.id].slot] = m.id;
      this.room.notice('{0} bought {1}', p.name, ITEMS[m.id].name);
    } else return;
    this.room.dirty = true;
    this.wallet(p);
  }
  open(p, id) {
    const c = this.case;
    if (typeof id !== 'string' || !Object.hasOwn(CASES, id) || this.now() < c.until || !this.take(p, CASES[id].price, 1e9)) return;
    const item = openCase(id), again = p.own.includes(item);
    Object.assign(c, { by: p.id, id, item, again, seed: Math.floor(Math.random() * 1e6), until: this.now() + CASE_MS });
    if (again) this.pay(p, ITEMS[item].price * REFUND, CASE_MS, 'You already have it');
    else p.own.push(item); // it is yours even if you leave before the reel stops
    this.wallet(p);
    this.push('case');
  }

  // ---------- time ----------
  tick() {
    const now = this.now();
    for (const g in this.rounds) this.tickRound(g, this.rounds[g]);
    this.tickCrash();
    this.tickBj();
    for (const m of this.mines) if (m.phase === 'play' && now > m.at) this.minesOut(m, this.room.players.get(m.by));
    for (const k of this.poker) if (k.phase === 'draw' && now > k.at) { k.keep = [0, 1, 2, 3, 4]; this.pokerDraw(k, this.room.players.get(k.by)); } // gone to sleep: the hand stays as it is
    const d = this.duel;
    if (d.phase === 'flip' && now >= d.at) { d.phase = 'show'; d.at = now + 4000; this.push('duel'); }
    else if (d.phase === 'show' && now >= d.at) { Object.assign(d, { phase: 'idle', by: 0, foe: 0 }); this.push('duel'); }
    const ripe = this.later.filter(l => now >= l.at);
    if (!ripe.length) return;
    this.later = this.later.filter(l => now < l.at);
    for (const l of ripe) if (this.room.players.has(l.p.id)) this.give(l.p, l.n, l.why);
  }

  // Walked out: a board that only this player uses becomes free. Bets on a table stay
  leaveZone(p) {
    if (this.crash.phase === 'run') this.crashMessage(p, { a: 'out' }); // a match begins while the rocket flies: out with what it is worth now
    for (const m of this.mines) if (m.by === p.id && m.phase === 'play') this.minesOut(m, p);
    for (const k of this.poker) if (k.by === p.id && k.phase === 'draw') { k.keep = [0, 1, 2, 3, 4]; this.pokerDraw(k, p); }
    if (this.duel.phase === 'open' && this.duel.by === p.id) this.duelMessage(p, { a: 'cancel' });
  }
  // Gone: what was `due` is already written down on the player's own PC
  leave(p) {
    this.leaveZone(p);
    this.later = this.later.filter(l => l.p !== p);
    for (const g in this.rounds) if (this.rounds[g].phase === 'bet' && this.rounds[g].bets[p.id]) { delete this.rounds[g].bets[p.id]; this.push(g); }
    if (this.crash.phase === 'bet') delete this.crash.bets[p.id];
    if (this.bj.phase === 'bet') delete this.bj.seats[p.id];
    else if (this.bj.seats[p.id]) this.bj.seats[p.id].done = true;
  }
}
