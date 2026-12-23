// Everything drawn over the 3D view while online: health, timer, kill feed,
// scoreboard, chat, match result, and the room section of the pause menu.
import { MOVE } from '../../shared/physics.mjs';
import { mapPicture } from './mapPictures.js';
import { MODES, MAPS, SIZES, BOTS, SKILLS, LEVELS, mapsFor } from '../../shared/maps.mjs';
import { SIDES, DRILLS, COURSES, BOOTHS, boothOf } from '../../shared/freeroom.mjs';
import { keyed } from '../core/keys.js';
import { weaponDef } from '../weapons/WeaponDefinitions.js';
import { soundManager } from '../audio/SoundEngine.js';
import { t } from '../core/i18n.js';

const PART = { head: 'HEAD', chest: 'CHEST', belly: 'STOMACH', arm: 'ARM', leg: 'LEG', foot: 'FOOT' };
import { coins } from '../core/wallet.js';

const $ = (id) => document.getElementById(id);
// Names and chat come from other people: always textContent, never innerHTML
const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const secs = (ms) => (ms / 1000).toFixed(2);

export class OnlineHud {
  constructor(game) {
    this.game = game;
    this.root = el('div', 'online-hud');
    this.root.innerHTML = `
      <div class="oh-top"><b></b><div><span class="oh-mode"></span><span class="oh-time"></span><span class="oh-goal"></span></div><b></b></div>
      <div class="oh-fighters"></div>
      <div class="oh-net"></div>
      <div class="oh-push hidden"></div>
      <div class="oh-coins"><b></b><span></span></div>
      <div class="oh-feed"></div>
      <div class="oh-big"><b></b><span></span></div>
      <div class="oh-dir"></div>
      <div class="oh-hurt"></div>
      <div class="oh-level"><i></i><b></b><span></span></div>
      <div class="oh-damage"></div>
      <div class="oh-chat"><div class="oh-log"></div><input type="text" maxlength="140" class="hidden" /></div>
      <div class="oh-hp"><span></span><b>100</b><i><u></u></i></div>
      <div class="oh-help"></div>
      <div class="oh-speed hidden"><b></b><small>m/s</small><i><u></u></i></div>
      <div class="oh-board hidden"></div>`;
    document.body.append(this.root);
    const q = (c) => this.root.querySelector(c);
    Object.assign(this, {
      topEl: q('.oh-top'), modeEl: q('.oh-mode'), timeEl: q('.oh-time'), fightersEl: q('.oh-fighters'), goalEl: q('.oh-goal'), net: q('.oh-net'), speedEl: q('.oh-speed'), pushEl: q('.oh-push'), feedEl: q('.oh-feed'), bigEl: q('.oh-big'),
      dir: q('.oh-dir'), hurtEl: q('.oh-hurt'), log: q('.oh-log'), input: q('input'), hpEl: q('.oh-hp'), help: q('.oh-help'), coinsEl: q('.oh-coins'), board: q('.oh-board')
    });
    this.lastDraw = 0;
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { const text = this.input.value.trim(); if (text) game.send({ t: 'chat', text }); this.closeChat(); }
      else if (e.key === 'Escape') this.closeChat();
      e.stopPropagation();
    });
    this.input.addEventListener('blur', () => this.closeChat());
  }

  remove() { this.root.remove(); }

  money(n, d = 0, why = '') {
    const [now, change] = this.coinsEl.children;
    now.textContent = coins(n);
    if (!(d > 0)) return;
    change.textContent = `+${coins(d)}${why ? `  ${t(why)}` : ''}`;
    change.getAnimations().forEach(a => a.cancel());
    change.animate([{ opacity: 1, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none', offset: 0.15 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], 2600);
  }

  // ---------- small messages ----------
  addLine(box, node, max, ms) {
    box.append(node);
    while (box.children.length > max) box.firstChild.remove();
    setTimeout(() => node.classList.add('gone'), ms - 400);
    setTimeout(() => node.remove(), ms);
  }
  feed(text) { this.addLine(this.feedEl, el('div', 'oh-line', text), 6, 5000); }
  // What my hit did, next to the crosshair: how much, and where
  damage(n, part, dead) {
    const e = el('div', `od${part === 'head' ? ' head' : ''}${dead ? ' dead' : ''}`), box = this.root.querySelector('.oh-damage');
    e.append(el('b', '', String(n)), el('span', '', PART[part] ? t(PART[part]) : ''));
    this.side = -(this.side || 1);
    e.style.left = `${this.side * (30 + Math.random() * 14)}px`;
    e.style.top = `${-34 - (box.children.length >> 1) * 24}px`;
    box.append(e);
    while (box.children.length > 5) box.firstChild.remove();
    e.animate([{ opacity: 0, transform: 'translate(-50%, 6px) scale(1.35)' }, { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.12 }, { opacity: 1, transform: 'translate(-50%, -14px)', offset: 0.6 }, { opacity: 0, transform: 'translate(-50%, -34px)' }], { duration: 900, easing: 'ease-out' }).onfinish = () => e.remove();
  }
  kill(by, victim, w, mine, head) {
    const line = el('div', `oh-line${mine ? ' mine' : ''}`);
    const name = (p) => { const s = el('b', '', p.name); s.style.color = p.color; return s; };
    if (by) line.append(name(by));
    line.append(el('span', '', w === 'fall' ? (by ? t('pushed') : '') : t(weaponDef(w)?.name || '')));
    if (head) line.append(el('i', 'oh-head', t('HEAD')));
    if (victim) line.append(name(victim));
    if (!by) line.append(el('span', '', t('fell')));
    this.addLine(this.feedEl, line, 6, 5000);
  }
  chat(name, color, text) {
    const line = el('div', 'oh-line');
    const who = el('b', '', name); who.style.color = color;
    line.append(who, el('span', '', text));
    this.addLine(this.log, line, 7, 9000);
    soundManager.playUIClick();
  }
  big(title, sub, ms) {
    this.bigEl.children[0].textContent = title;
    this.bigEl.children[1].textContent = sub;
    this.bigEl.classList.add('on');
    clearTimeout(this.bigTimer);
    this.bigTimer = setTimeout(() => this.bigEl.classList.remove('on'), ms);
  }
  // A new level: a badge that drops in at the top
  level(n, pay) {
    const box = this.root.querySelector('.oh-level'), [badge, title, sub] = box.children;
    badge.textContent = n; title.textContent = t('Level up'); sub.textContent = `+${coins(pay)}`;
    box.getAnimations().forEach(a => a.cancel());
    box.animate([{ opacity: 0, transform: 'translate(-50%, -26px) scale(0.9)' }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.08 }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.88 }, { opacity: 0, transform: 'translate(-50%, -12px)' }], { duration: 3800, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }
  hurt(from, me, yaw) {
    this.hurtEl.getAnimations().forEach(a => a.cancel());
    this.hurtEl.animate([{ opacity: 0.8 }, { opacity: 0 }], 450);
    if (!from) return;
    // Arc around the crosshair pointing at whoever shot you
    const a = Math.atan2(-(from.x - me.x), -(from.z - me.z)) - yaw;
    this.dir.style.transform = `rotate(${-a}rad)`;
    this.dir.getAnimations().forEach(x => x.cancel());
    this.dir.animate([{ opacity: 1 }, { opacity: 0 }], 1100);
  }

  openChat() { this.input.classList.remove('hidden'); this.input.value = ''; this.input.focus(); }
  closeChat() { if (!this.input.classList.contains('hidden')) { this.input.classList.add('hidden'); this.input.blur(); } }

  // ---------- per frame (text only changes 15 times a second) ----------
  update(now, frozen) {
    if (now - this.lastDraw < 66) return;
    this.lastDraw = now;
    const near = this.game.shoveTarget();
    if (near !== this.near) {
      this.near = near;
      this.pushEl.textContent = near ? keyed(t('E or click: push {0}'), t).replace('{0}', () => this.game.player(near)?.name) : '';
      this.pushEl.classList.toggle('hidden', !near);
    }
    const g = this.game, r = g.room;
    const set = (e, v) => { if (e.textContent !== v) e.textContent = v; };
    const left = g.endsAt ? g.endsAt - now : 0;
    const booth = g.free && r.booths[boothOf(g.zone)];
    if ((g.free && g.follow) || (r.wave && r.phase === 'live')) set(this.timeEl, '');
    else if (booth?.by) set(this.timeEl, clock(booth.left - (now - g.roomAt)));
    else if ((g.free ? r.phase === 'lobby' : r.phase === 'live' && MODES[r.mode].course) && g.runStart) set(this.timeEl, secs(Math.max(0, now - g.runStart)));
    else set(this.timeEl, g.endsAt ? clock(left) : '');
    if (g.free && g.zone === 'arcade' && !g.follow) set(this.goalEl, g.arcade.status());
    set(this.net, `${g.ping} ms  ·  ${g.app.currentFps} FPS`);
    // Bunny hopping: how fast am I?
    const v = Math.hypot(g.body.vx, g.body.vz), hop = !g.follow && (!!g.course || v > MOVE.speed + 0.2);
    this.speedEl.classList.toggle('hidden', !hop);
    if (hop) {
      set(this.speedEl.firstChild, v.toFixed(1));
      this.speedEl.querySelector('u').style.transform = `scaleX(${Math.min(1, v / (g.course?.surf ? 50 : MOVE.bhopMax))})`;
      this.speedEl.classList.toggle('fast', v > MOVE.speed + 0.2);
    }
    // Countdown before a match, a round, or a respawned run
    const wait = r.phase === 'starting' ? left : frozen ? g.freezeUntil - now : 0;
    const n = wait > 0 ? Math.ceil(wait / 1000) : 0;
    if (n !== g.lastCount && (r.phase === 'starting' || (g.alive && r.phase === 'live'))) {
      if (n) { this.big(String(n), r.phase === 'starting' ? t('{0} on {1}', this.modeName(), t(MAPS[r.map].name)) : t('Get ready'), 1000); soundManager.playCountdown(); }
      else if (g.lastCount) { this.big(t('GO'), '', 600); soundManager.playCountdownStart(); }
      g.lastCount = n;
    }
    const showHp = g.pvp && !g.spec;
    this.hpEl.classList.toggle('hidden', !showHp);
    if (showHp) {
      set(this.hpEl.children[1], String(g.hp));
      this.hpEl.querySelector('u').style.transform = `scaleX(${g.hp / 100})`;
      this.hpEl.classList.toggle('low', g.hp <= 30);
    }
  }

  // The keys of this place: for a while after they change, and as long as Tab is held
  showHelp() {
    this.help.classList.remove('gone');
    clearTimeout(this.helpTimer);
    this.helpTimer = setTimeout(() => this.help.classList.add('gone'), this.game.course ? 9000 : 14000);
  }

  modeName() { const r = this.game.room, m = MODES[r.mode]; return t(m.name) + (m.versus ? ` ${r.size}` : ''); }

  // For everyone watching: who is alive and how much health they have
  fighters() {
    const g = this.game, r = g.room, show = r.phase === 'live' && MODES[r.mode].pvp && (g.spec || ((MODES[r.mode].versus || MODES[r.mode].waves) && !g.alive));
    this.fightersEl.classList.toggle('hidden', !show);
    if (!show) return;
    this.fightersEl.replaceChildren(...r.players.filter(p => !p.spec && !(r.wave && p.bot)).sort((a, b) => a.team - b.team).map(p => {
      const chip = el('div', `of-chip${p.alive ? '' : ' out'}${p.id === g.follow ? ' on' : ''}`), bar = el('i');
      const name = el('b', '', p.name), fill = el('u');
      name.style.color = fill.style.background = g.color(p);
      fill.style.transform = `scaleX(${p.alive ? p.hp / 100 : 0})`;
      bar.append(fill);
      chip.append(name, el('span', '', String(p.k)), bar);
      return chip;
    }));
  }

  goal() {
    const g = this.game, r = g.room, me = g.me, m = MODES[r.mode];
    if (!me) return '';
    if (g.free) {
      const b = r.booths[boothOf(g.zone)];
      if (g.follow) return this.place(g.zoneOf(g.follow));
      if (g.zone === 'arcade') return g.arcade.status();
      if (g.course) return t('Checkpoint {0} of {1}', g.cp, g.course.checkpoints.length);
      if (b) return b.by ? t('{0} hits', b.score) : t('Shoot START when you are ready');
      return t('{0} of {1} players', r.players.filter(p => !p.bot).length, r.max);
    }
    if (r.phase === 'end') return r.result ? t(r.result.title, r.result.name) : '';
    if (r.wave) return r.wave.n ? `${t('Wave {0} of {1}', r.wave.n, m.limit)}   ${r.wave.left ? t('{0} to go', r.wave.left) : ''}`.trim() : t('They are coming');
    if (r.teams) return t('to {0}', m.limit) + (g.spec ? `   ${t('(watching)')}` : ''); // the points stand left and right of it
    if (m.course) return t('Checkpoint {0} of {1}', me.cp, MAPS[r.map].checkpoints.length) + (me.ft ? `   ${t('best {0}', secs(me.ft))}` : '');
    if (r.mode === 'training') return t('You {0}', me.score);
    const top = Math.max(0, ...r.players.filter(p => p !== me).map(p => p.score));
    return t('You {0}   best other {1}', me.score, top) + (m.limit ? `   ${t('(to {0})', m.limit)}` : '');
  }

  // What somebody is doing in the Free Room
  place(zone, short = false) {
    const r = this.game.room, b = r.booths[boothOf(zone)], l = r.lanes[zone];
    if (zone === 'casino') return t('Casino');
    if (zone === 'arcade') return t('Game Room');
    if (l) return `${t(MAPS[l.map].name)}, ${t(LEVELS[l.level].name)}`;
    if (b) return short ? t('Aim {0}', boothOf(zone) + 1) : `${t(DRILLS[b.drill].name)}, ${t(LEVELS[b.level].name)}`;
    return t('Hall');
  }

  // Called when the room state changes
  refresh() {
    const g = this.game, r = g.room;
    const room = r.phase === 'lobby' || r.phase === 'starting';
    this.modeEl.textContent = room ? (g.follow ? t('Watching {0}', g.player(g.follow)?.name) : g.zone === 'hall' ? r.name : this.place(g.zone)) : `${this.modeName()}, ${t(MAPS[r.map].name)}${MODES[r.mode].course ? `, ${t(LEVELS[r.level].name)}` : ''}`;
    this.hpEl.children[0].textContent = t('Health');
    this.input.placeholder = t('Say something, Enter to send');
    this.input.setAttribute('aria-label', t('Chat message'));
    this.goalEl.textContent = this.goal();
    [this.topEl.firstChild, this.topEl.lastChild].forEach((e, i) => { e.textContent = !room && r.teams ? r.teams[i] : ''; });
    const helped = this.help.textContent;
    this.help.textContent = t(room ? (g.follow ? 'F next player   E join in   Mouse look around'
      : SIDES.includes(g.zone) ? 'T restart   V look at the knife   X hide it   L song lyrics   B back to the hall   H dance   F watch others   Enter chat   Tab players'
        : g.zone === 'casino' ? 'Click or E press a button   B back to the hall   H dance   F watch others   Enter chat   Tab players'
        : g.zone === 'arcade' ? (g.arcade.seat ? 'Mouse or W S slide the men   Click kick   E stand up' : 'Hold left click, let go to throw   E press a button   B back to the hall   F watch others   Tab players')
        : g.zone !== 'hall' ? 'B back to the hall   H dance   F watch others   1 2 3 or wheel: weapon   G choose weapons   Enter chat   Tab players'
          : 'WASD move   Space jump   Shoot or press E on a board   H dance   F watch others   Enter chat   Tab players   Esc menu')
      : g.watching ? (g.spec ? 'WASD walk around   F or click: follow a fighter, then back to the glass' : 'F or click: next player   Mouse: look around')
        : MODES[r.mode].course ? 'Space jump   T restart   V look at the knife   X hide it   L song lyrics   Tab times   Enter chat' : '');
    if (g.course && !g.follow) this.help.textContent += `\n${g.course.surf ? t('Hold A or D towards the ramp and turn the mouse along it. Do not hold W') + ((g.course.level ?? r.level) === 'easy' ? `\n${t('Easy: without a key the ramp holds you by itself')}` : '') : `${t('Hold Space, then only A or D and turn the mouse the same way: every hop is faster')}\n${t('Pink edges: you can push friends there with E or a click')}`}`;
    this.help.textContent = keyed(this.help.textContent, t);
    if (this.help.textContent !== helped) this.showHelp();
    this.fighters();
    this.showBoard(this.boardOpen);
    if (g.app.isPaused) this.fillMenu();
  }

  // ---------- scoreboard and result ----------
  showBoard(open) {
    this.boardOpen = open;
    const g = this.game, r = g.room;
    if (!r) return;
    const end = r.phase === 'end';
    this.board.classList.toggle('hidden', !open && !end);
    if (open) this.showHelp();
    if (!open && !end) return;
    this.board.replaceChildren();
    if (end && r.result) this.board.append(el('div', 'ob-why', t(r.result.why || 'Match over')), el('h2', 'ob-title', t(r.result.title, r.result.name)));
    else this.board.append(el('h2', 'ob-title', r.name));
    const free = g.free, race = !free && MODES[r.mode].course, order = free ? null : r.result?.order;
    const list = r.players.filter(p => !(r.wave && p.bot)).sort((a, b) => order ? (order.indexOf(a.id) + 99) % 99 - (order.indexOf(b.id) + 99) % 99
      : race ? (a.ft || 1e12) - (b.ft || 1e12) || b.cp - a.cp : b.score - a.score);
    const table = el('table', 'profile-table'), head = el('tr');
    for (const h of ['Player', 'Level', ...(free ? ['Coins'] : []), free ? 'Place' : race ? 'Time' : 'Score', ...(!free && MODES[r.mode].pvp ? ['Kills', 'Deaths'] : []), 'Ping']) head.append(el('th', '', t(h)));
    table.append(head);
    for (const p of list) {
      const tr = el('tr', p.id === g.id ? 'me' : ''), name = el('td', '', p.name + (p.id === r.host ? `  ${t('(host)')}` : ''));
      name.style.color = g.color(p);
      tr.append(name, el('td', 'ob-level', p.lvl ? String(p.lvl) : ''));
      if (free) tr.append(el('td', '', coins(p.coins || 0)));
      tr.append(el('td', '', free ? this.place(g.zoneOf(p.id)) : race ? (p.ft ? t('{0} s', secs(p.ft)) : t('checkpoint {0}', p.cp)) : String(p.score)));
      if (!free && MODES[r.mode].pvp) tr.append(el('td', '', String(p.k)), el('td', '', String(p.d)));
      tr.append(el('td', '', p.bot ? '' : p.lag ? t('no connection') : p.spec ? t('watching') : `${p.ping} ms`));
      table.append(tr);
    }
    this.board.append(table);
    if (!end) return;
    const can = r.pick === 'vote' || g.isHost;
    const row = el('div', 'ob-next');
    [['again', 'Rematch'], ['next', 'Next map'], ['lobby', 'Back to the room']].forEach(([id, label], i) => {
      const o = el('div', `ob-opt${g.me?.ve === id ? ' on' : ''}`);
      o.append(el('span', 'key-chip', String(i + 1)), el('span', '', t(label)));
      const n = r.players.filter(p => p.ve === id).length;
      if (n) o.append(el('b', '', String(n)));
      row.append(o);
    });
    this.board.append(can ? row : el('p', 'ob-wait', t('The host chooses what is next')));
  }

  // ---------- pause menu, room section ----------
  fillMenu() {
    const g = this.game, r = g.room, box = $('online-menu');
    if (!r) return;
    // Rebuild only on a real change, so a click is never lost to a redraw
    const key = JSON.stringify({ ...r, left: 0, booths: 0, aimBest: 0, records: 0, players: r.players.map(p => ({ ...p, hp: 0, ping: 0, lag: false, coins: 0, zone: 0 })) }); // a redraw would close an open dropdown
    if (key === this.menuKey) return;
    this.menuKey = key;
    box.replaceChildren();
    $('pause-title').textContent = r.name;
    $('pause-subtitle').textContent = (r.code ? `${t('Room code: {0}', r.code)}  ·  ` : '') + t('The match keeps running while this menu is open.');
    const send = (m) => () => { soundManager.playUIClick(); g.send(m); };
    const button = (label, m, cls = 'btn-chip') => { const b = el('button', cls, t(label)); b.type = 'button'; b.onclick = send(m); return b; };
    const section = (title, nodes, cls = 'om-row') => { const s = el('div', cls); s.append(...nodes); box.append(el('h3', 'card-title', title), s); };

    const humans = r.players.filter(p => !p.bot);
    const people = humans.map(p => {
      const row = el('div', 'om-player'), name = el('span', '', p.name);
      name.style.color = p.color;
      row.append(name, el('small', '', [p.id === r.host && t('host'), p.ready && t('ready')].filter(Boolean).join(', ')));
      if (g.isHost && p.id !== g.id) row.append(button('Remove', { t: 'kick', id: p.id }));
      return row;
    });
    section(t('Players {0} of {1}', humans.length, r.max), people, 'om-players');

    const lobby = r.phase === 'lobby' || r.phase === 'starting', can = r.pick === 'vote' || g.isHost;
    if (lobby) {
      const go = (label, zone) => { const b = el('button', 'btn-chip', label); b.type = 'button'; b.onclick = () => { soundManager.playUIClick(); g.goTo(zone); g.app.resumeGame(); }; return b; };
      section(t('Go to'), [go(t('Hall'), 'hall'), go(t('Casino'), 'casino'), go(t('Game Room'), 'arcade'), ...SIDES.map(s => go(this.place(s), s)), ...BOOTHS.map((_, i) => go(t('Aim {0}', i + 1), 'aim' + i))]);
      const lanes = el('div', 'om-picks lanes');
      for (const side of SIDES) for (const [kind, list, title] of [['map', COURSES.map(id => [id, MAPS[id].name]), side === 'west' ? 'Parkour on the left' : 'Parkour on the right'], ['level', Object.entries(LEVELS).map(([id, l]) => [id, l.name]), 'Difficulty']]) {
        const label = el('label', '', t(title)), sel = el('select');
        for (const [id, name] of list) { const o = el('option', '', t(name)); o.value = id; sel.append(o); }
        sel.value = r.lanes[side][kind];
        sel.onchange = () => { soundManager.playUIClick(); g.send({ t: 'lane', side, [kind]: sel.value }); sel.value = r.lanes[side][kind]; };
        label.append(sel);
        lanes.append(label);
      }
      box.append(lanes, el('h3', 'card-title', t('Matches')));
      const votes = (k, id) => r.players.filter(p => p[k] === id).length, mode = MODES[r.mode];
      const picks = el('div', 'om-picks');
      const pick = (title, kind, key, list, cur) => {
        const label = el('label', '', title), sel = el('select');
        for (const [id, name] of list) {
          const n = r.pick === 'vote' ? votes(key, id) : 0, o = el('option', '', t(name) + (n ? `  (${n})` : ''));
          o.value = id;
          sel.append(o);
        }
        sel.value = cur;
        sel.disabled = !can;
        sel.onchange = () => { soundManager.playUIClick(); g.send({ t: 'vote', kind, id: sel.value }); sel.value = cur; }; // the room answers with the result
        label.append(sel);
        picks.append(label);
      };
      pick(t(r.pick === 'vote' ? 'Mode (vote)' : 'Mode'), 'mode', 'vm', Object.entries(MODES).map(([id, m]) => [id, m.name]), r.mode);
      if (mode.versus) pick(t('How many against how many'), 'size', 'vs', SIZES.map(x => [x, x]), r.size);
      if (mode.course) pick(t('Difficulty'), 'level', 'vd', Object.entries(LEVELS).map(([id, l]) => [id, l.name]), r.level);
      if (mode.pvp || r.mode === 'training') {
        if (!mode.versus && !mode.waves) pick(t('Bots'), 'bots', 'vb', BOTS.map(n => [String(n), String(n)]), r.bots);
        pick(t('Bot level'), 'skill', 'vk', Object.entries(SKILLS), r.skill);
      }
      const maps = el('div', 'om-maps');
      for (const m of mapsFor(r.mode)) {
        const n = r.pick === 'vote' ? votes('vp', m.id) : 0, b = button(m.name, { t: 'vote', kind: 'map', id: m.id }, 'om-map');
        b.replaceChildren(el('span', '', t(m.name)));
        b.style.backgroundImage = `url(${mapPicture[m.id]})`;
        b.title = t(m.desc);
        b.disabled = !can;
        b.classList.toggle('on', m.id === r.map);
        b.setAttribute('aria-pressed', m.id === r.map);
        if (n) b.append(el('i', '', String(n)));
        maps.append(b);
      }
      box.append(picks, el('h3', 'card-title', t(r.pick === 'vote' ? 'Map (vote)' : 'Map')), maps);
      if (mode.pvp) {
        section(t('Your place'), [[1, 'Red team'], [2, 'Blue team'], [3, 'Only watch']].filter(([id]) => id === 3 || (mode.teams && !mode.coop)).map(([id, label]) => {
          const b = button(label, { t: 'side', id });
          b.classList.toggle('on', g.me?.side === id);
          return b;
        }));
      }
    }
    const acts = [];
    if (lobby && can) acts.push(button(r.phase === 'starting' && r.pick === 'host' ? 'Cancel start' : r.pick === 'host' ? 'Start match' : g.me?.ready ? 'Not ready' : 'Ready', { t: 'ready' }, 'btn-secondary'));
    if (lobby && g.isHost && r.pick === 'vote' && r.phase === 'lobby') acts.push(button('Start now', { t: 'start' }, 'btn-secondary'));
    if (g.isHost) acts.push(button(r.pick === 'vote' ? 'Let the host pick' : 'Let everyone vote', { t: 'pick', id: r.pick === 'vote' ? 'host' : 'vote' }, 'btn-secondary'));
    if (!lobby) {
      const n = r.players.filter(p => p.vl).length;
      const b = button(g.isHost ? 'Back to the room' : 'Vote: back to the room', { t: 'leavematch' }, 'btn-secondary');
      if (n && !g.isHost) b.textContent += ` (${n})`;
      acts.push(b);
    }
    if (acts.length) { const s = el('div', 'om-row'); s.append(...acts); box.append(s); }
  }
}
