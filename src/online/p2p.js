// Room codes: players connect straight to the host's PC over WebRTC. Free public Nostr
// relays only introduce them to each other; no game data passes through them.
//
// The library connects everybody in a room with everybody. We only want guest <-> host,
// so a code has a number of separate "doors": the host waits at all of them, a guest
// knocks at a random one. Two guests at the same door ignore each other.
import { joinRoom, getRelaySockets } from 'trystero';

const DOORS = 16;
const config = (passive) => ({ appId: 'aimlabs-pro', identity: 'none', passive, relayConfig: { redundancy: 6, warnOnRelayFailure: false } });
export const isCode = (text) => /^[A-HJ-NP-Z2-9]{6}$/i.test(String(text).trim());

// Two channels: `main` loses nothing; on `fast` a lost packet is skipped instead of holding up the next ones
function channels(room, peerId) {
  const pc = room.getPeers()[peerId]?.connection;
  if (!pc) return null;
  return {
    main: pc.createDataChannel('main', { negotiated: true, id: 100 }),
    fast: pc.createDataChannel('fast', { negotiated: true, id: 101, ordered: false, maxRetransmits: 0 }),
    config: pc.getConfiguration(), pcs: [], lanes: [], turn: 0
  };
}

// Lanes: after a few lost packets a connection goes silent for up to a second, and everybody
// on it stands still. So positions take turns on three connections of their own; one that is
// silent is skipped. The guest offers them over `main` (messages starting with ~). Whoever has
// an older version ignores that, and everything stays on `fast`.
const LANES = 3;
function newLane(ch, receive) {
  const pc = new RTCPeerConnection(ch.config), lane = pc.createDataChannel('lane', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
  lane.onmessage = receive;
  ch.pcs.push(pc);
  ch.lanes.push(lane);
  return pc;
}
// Own description including all addresses
async function describe(pc) {
  await pc.setLocalDescription();
  if (pc.iceGatheringState !== 'complete') await new Promise(done => {
    setTimeout(done, 1500);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') done(); });
  });
  return pc.localDescription.sdp;
}
const closeLanes = (ch) => ch.pcs.splice(0).forEach(pc => pc.close());

// Old positions queueing on a bad connection are what causes lag: skip them
export function sendFast(ch, s) {
  const open = ch.lanes.filter(l => l.readyState === 'open'), all = open.length ? open : [ch.fast];
  let best = null;
  for (let i = 0; i < all.length; i++) {
    const l = all[(ch.turn + i) % all.length];
    if (l.readyState === 'open' && (!best || l.bufferedAmount < best.bufferedAmount)) best = l;
  }
  ch.turn++;
  if (best && best.bufferedAmount < 600) best.send(s);
}

// Many players: their newest positions travel together, at most every 8 ms
export function bundler(send, now = () => performance.now()) {
  const waiting = new Map();
  let sent = -Infinity, timer = 0;
  const flush = () => { timer = 0; sent = now(); send([...waiting.values()].join('\n')); waiting.clear(); };
  return (key, s) => {
    waiting.set(key, s);
    if (timer) return;
    const wait = sent + 8 - now();
    if (wait <= 0) flush(); else timer = setTimeout(flush, wait);
  };
}

// ---------- host: passes messages between the guests and the server on this PC ----------
export function openDoors(code, port) {
  for (let door = 0; door < DOORS; door++) {
    const room = joinRoom(config(true), `${code}-${door}`);
    room.onError(() => {}); // the guest is told
    room.onPeerJoin(({ peerId }) => {
      const ch = channels(room, peerId);
      if (!ch) return;
      let ws = null;
      const waiting = [];
      // Repeated until the guest answers: its side of the channel may not exist yet
      const knock = setInterval(() => { if (ch.main.readyState === 'open') ch.main.send('host'); }, 150);
      const bundle = bundler(s => sendFast(ch, s));
      const answer = async (offer) => {
        if (ch.pcs.length >= LANES) return;
        const pc = newLane(ch, up);
        try {
          await pc.setRemoteDescription({ type: 'offer', sdp: offer.slice(2) });
          ch.main.send(offer.slice(0, 2) + await describe(pc)); // the guest's number for this lane
        } catch { /* stays closed and is never used */ }
      };
      const up = (e) => {
        if (e.data[0] === '~') return answer(e.data);
        if (!ws) {
          clearInterval(knock);
          ws = new WebSocket(`ws://127.0.0.1:${port}`);
          ws.onopen = () => waiting.splice(0).forEach(s => ws.send(s));
          ws.onmessage = ({ data }) => {
            const quick = /^\{"t":"(s|b|pong|shoot)"(?:,"id":(\d+))?/.exec(data);
            if (quick) { if (ch.lanes.length && (quick[1] === 's' || quick[1] === 'b')) bundle(quick[2] || 'b', data); else sendFast(ch, data); }
            else if (ch.main.readyState === 'open') ch.main.send(data);
          };
          ws.onclose = () => ch.main.close();
        }
        if (ws.readyState === 1) ws.send(e.data); else if (ws.readyState === 0) waiting.push(e.data);
      };
      ch.main.onmessage = ch.fast.onmessage = up;
      ch.main.onclose = () => { clearInterval(knock); ws?.close(); closeLanes(ch); };
    });
  }
  // true as soon as one relay is reachable
  return new Promise((resolve) => {
    let tries = 0;
    const timer = setInterval(() => {
      const ok = Object.values(getRelaySockets()).some(s => s.readyState === 1);
      if (ok || ++tries > 80) { clearInterval(timer); resolve(ok); }
    }, 100);
  });
}

// ---------- guest: looks like a WebSocket to the game ----------
export class PeerSocket {
  constructor(code) {
    this.readyState = 0;
    let blocked = false;
    try {
      this.room = joinRoom(config(false), `${code.trim().toUpperCase()}-${Math.floor(Math.random() * DOORS)}`);
    } catch { setTimeout(() => this.end('Room codes do not work here. Use the address instead.')); return; }
    this.timer = setTimeout(() => this.end(blocked
      ? 'Your two networks do not allow a direct connection. Try another internet connection, or the address.'
      : 'No room with this code. Is it still open?'), 25000);
    this.room.onError((e) => { if (e.code === 'peer-connect-failed') blocked = true; });
    this.room.onPeerJoin(({ peerId }) => {
      const ch = channels(this.room, peerId);
      if (!ch) return;
      ch.main.onmessage = ({ data }) => {
        if (data[0] === '~') { ch.pcs[+data[1]]?.setRemoteDescription({ type: 'answer', sdp: data.slice(2) }).catch(() => {}); return; }
        if (data !== 'host') { if (this.ch === ch) this.onmessage?.({ data }); return; }
        if (this.ch) return;
        this.ch = ch;
        clearTimeout(this.timer);
        ch.fast.onmessage = (e) => this.onmessage?.(e);
        ch.main.onclose = () => this.end();
        this.readyState = 1;
        this.onopen?.();
        this.openLanes(ch);
      };
    });
  }
  openLanes(ch) {
    for (let i = 0; i < LANES; i++) {
      describe(newLane(ch, ({ data }) => { for (const s of data.split('\n')) this.onmessage?.({ data: s }); })).then((offer) => {
        // an older host would hang up on a very long message
        if (offer.length < 3500 && ch.main.readyState === 'open') ch.main.send(`~${i}${offer}`);
      }).catch(() => {}); // `fast` does the work
    }
  }
  send(s, quick = false) {
    if (quick) sendFast(this.ch, s);
    else if (this.ch.main.readyState === 'open') this.ch.main.send(s);
  }
  end(reason = '') {
    if (this.readyState === 3) return;
    this.readyState = 3;
    clearTimeout(this.timer);
    // leave a moment for the last message to go out
    setTimeout(() => this.room?.leave().catch(() => {}), 300);
    this.ch?.main.close();
    if (this.ch) closeLanes(this.ch);
    this.onclose?.({ reason });
  }
  close() { this.end(); }
}
