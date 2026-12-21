// Discord Rich Presence over Discord's local IPC pipe (no extra dependency).
// Shows "Playing AimLabs Pro" with the current drill, weapon and elapsed time.
// The name and picture Discord shows come from the Discord application below
// (https://discord.com/developers/applications -> your app -> Application ID).
const net = require('net');

const CLIENT_ID = '';
const ICON = 'https://raw.githubusercontent.com/jeaxwdd/AimLabsPro/main/electron/icon.png';
const REPO = 'https://github.com/jeaxwdd/AimLabsPro';

let sock = null;
let ready = false;
let pending = null;
const opened = Date.now();

function send(op, data) {
  const json = Buffer.from(JSON.stringify(data));
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0);
  head.writeInt32LE(json.length, 4);
  sock.write(Buffer.concat([head, json]));
}

function flush() {
  if (!ready || !pending) return;
  const p = pending;
  send(1, {
    cmd: 'SET_ACTIVITY',
    nonce: String(Date.now()),
    args: {
      pid: process.pid,
      activity: {
        details: p.details,
        state: p.state,
        timestamps: { start: p.start || opened },
        assets: { large_image: ICON, large_text: 'AimLabs Pro' },
        buttons: [{ label: p.button, url: REPO }]
      }
    }
  });
}

function connect(i = 0) {
  if (!CLIENT_ID || sock) return;
  const s = net.createConnection(`\\\\?\\pipe\\discord-ipc-${i}`);
  s.on('connect', () => {
    sock = s;
    send(0, { v: 1, client_id: CLIENT_ID });
  });
  s.on('data', (buf) => {
    // The first frame back from Discord is READY: from then on activities are accepted
    if (!ready && buf.length >= 8 && buf.toString('utf8', 8).includes('"READY"')) {
      ready = true;
      flush();
    }
  });
  s.on('error', () => {
    if (!sock && i < 9) connect(i + 1); // Discord picks the first free pipe 0-9
  });
  s.on('close', () => {
    if (sock !== s) return;
    sock = null; // Discord closed: the 15 s retry below reconnects
    ready = false;
  });
}

// Discord not running yet? Keep trying every 15 s until it is.
function start() {
  if (!CLIENT_ID) return;
  connect();
  setInterval(() => { if (!sock) connect(); }, 15000).unref();
}

function setPresence(p) {
  pending = {
    details: String(p.details || '').slice(0, 120),
    state: String(p.state || '').slice(0, 120),
    button: String(p.button || 'Get AimLabs Pro').slice(0, 32),
    start: Number(p.start) || 0
  };
  flush();
}

module.exports = { start, setPresence };
