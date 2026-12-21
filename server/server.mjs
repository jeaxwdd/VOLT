// AimLabs Pro game server: one server = one room. The desktop app starts it when
// you create a room; `npm run server` runs it on its own.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room, PROTOCOL } from './room.mjs';
import { runBots } from './bots.mjs';
import { MODES } from '../shared/maps.mjs';

export { PROTOCOL };
export const DEFAULT_PORT = 27900;

export async function startServer({ port = DEFAULT_PORT, page = null, ...opts } = {}) {
  const room = new Room(opts);
  const server = http.createServer(async (req, res) => {
    const url = req.url.split('?')[0];
    if (url === '/info') { // shows whether a room is open here
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({
        game: 'aimlabs-pro', v: PROTOCOL, name: room.name, players: room.humans().length, max: room.max, locked: !!room.password,
        mode: MODES[room.mode].name, phase: room.phase
      }));
    }
    // Friends without the .exe can open http://<ip>:<port> in a browser and play
    if (url === '/' && page) {
      try {
        const html = await readFile(page);
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(html);
      } catch { /* no build next to the server: 404 below */ }
    }
    res.writeHead(404);
    res.end();
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
  server.on('upgrade', (req, socket, head) => {
    // Only the game itself may connect, not some random website open in a browser
    const origin = req.headers.origin || 'null';
    const ok = origin === 'null' || origin === 'file://' || origin === `http://${req.headers.host}` || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
    if (!ok) return socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.setNoDelay(true); // send every packet right away
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
  });

  wss.on('connection', (ws) => {
    let player = null, count = 0, since = Date.now();
    const hello = setTimeout(() => { if (!player) ws.terminate(); }, 5000);
    ws.on('message', (raw) => {
      const now = Date.now();
      if (now - since > 1000) { since = now; count = 0; }
      if (++count > 400) return ws.terminate();
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (player) { if (room.players.get(player.id) === player) room.message(player, m); }
      else if (m.t === 'hello') player = room.join(ws, m);
    });
    ws.on('error', () => {}); // 'close' always follows
    ws.on('close', () => { clearTimeout(hello); if (player) room.leave(player); });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', resolve);
  });
  const timer = setInterval(() => room.tick(), 50), bots = setInterval(() => runBots(room, room.now()), 15);
  return {
    room,
    port: server.address().port,
    close() {
      clearInterval(timer);
      clearInterval(bots);
      for (const c of wss.clients) c.terminate();
      server.closeAllConnections();
      return new Promise(r => server.close(r));
    }
  };
}

// node server/server.mjs [port] [room name] [password]
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , port, name, password] = process.argv;
  const s = await startServer({
    port: +port || DEFAULT_PORT, name: name || 'AimLabs room', password, maxPlayers: 12,
    page: new URL('../dist/index.html', import.meta.url)
  });
  console.log(`Room open on port ${s.port}. Join with <this PC's address>:${s.port}`);
}
