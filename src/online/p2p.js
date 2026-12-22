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
    fast: pc.createDataChannel('fast', { negotiated: true, id: 101, ordered: false, maxRetransmits: 0 })
  };
}
// Old positions queueing on a bad connection are what causes lag: skip them
const sendFast = (ch, s) => { if (ch.readyState === 'open' && ch.bufferedAmount < 16384) ch.send(s); };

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
      const up = (e) => {
        if (!ws) {
          clearInterval(knock);
          ws = new WebSocket(`ws://127.0.0.1:${port}`);
          ws.onopen = () => waiting.splice(0).forEach(s => ws.send(s));
          ws.onmessage = ({ data }) => {
            if (/^\{"t":"(s|b|pong)"/.test(data)) sendFast(ch.fast, data);
            else if (ch.main.readyState === 'open') ch.main.send(data);
          };
          ws.onclose = () => ch.main.close();
        }
        if (ws.readyState === 1) ws.send(e.data); else if (ws.readyState === 0) waiting.push(e.data);
      };
      ch.main.onmessage = ch.fast.onmessage = up;
      ch.main.onclose = () => { clearInterval(knock); ws?.close(); };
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
        if (data !== 'host') { if (this.ch === ch) this.onmessage?.({ data }); return; }
        if (this.ch) return;
        this.ch = ch;
        clearTimeout(this.timer);
        ch.fast.onmessage = (e) => this.onmessage?.(e);
        ch.main.onclose = () => this.end();
        this.readyState = 1;
        this.onopen?.();
      };
    });
  }
  send(s, quick = false) {
    if (quick) sendFast(this.ch.fast, s);
    else if (this.ch.main.readyState === 'open') this.ch.main.send(s);
  }
  end(reason = '') {
    if (this.readyState === 3) return;
    this.readyState = 3;
    clearTimeout(this.timer);
    // leave a moment for the last message to go out
    setTimeout(() => this.room?.leave().catch(() => {}), 300);
    this.ch?.main.close();
    this.onclose?.({ reason });
  }
  close() { this.end(); }
}
