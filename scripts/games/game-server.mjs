#!/usr/bin/env node
// Game Arena LAN server — original, zero dependencies.
// Run on one computer on your Wi-Fi/LAN:  node scripts/games/game-server.mjs [port]
// Then in AnF's Game Arena panel choose "Join via LAN server" and enter
// ws://<this-computer-LAN-IP>:8787 plus the lobby code. The server is the
// authoritative host: it runs the same engine tick and broadcasts state,
// so every client sees the same match and the same winner receipt.
// Needs Node 22.6+ (imports the TypeScript engine with type stripping).
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { GameMatch, defaultConfig, makeJoinCode } from '../../shared/domain/game-arena.ts';

const port = Number(process.argv[2] || 8787);
const lobbies = new Map(); // code -> {match, clients:Set, hostId, timer, frames}

function acceptKey(key) {
  return createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
}
function encodeFrame(text) {
  const payload = Buffer.from(text);
  const len = payload.length;
  const head = len < 126 ? Buffer.from([0x81, len])
    : len < 65536 ? Buffer.from([0x81, 126, len >> 8, len & 255])
    : (() => { const b = Buffer.alloc(10); b[0] = 0x81; b[1] = 127; b.writeBigUInt64BE(BigInt(len), 2); return b; })();
  return Buffer.concat([head, payload]);
}
// Minimal RFC 6455 receiver: masked client frames, fragmentation, ping/close.
function attach(socket, onMessage, onClose) {
  let buffer = Buffer.alloc(0), fragments = [];
  socket.on('data', chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      if (buffer.length < 2) return;
      const fin = (buffer[0] & 0x80) !== 0, opcode = buffer[0] & 0x0f;
      const masked = (buffer[1] & 0x80) !== 0;
      let len = buffer[1] & 0x7f, offset = 2;
      if (len === 126) { if (buffer.length < 4) return; len = buffer.readUInt16BE(2); offset = 4; }
      else if (len === 127) { if (buffer.length < 10) return; len = Number(buffer.readBigUInt64BE(2)); offset = 10; }
      if (len > 1_000_000) { socket.destroy(); return; }
      const maskAt = offset; if (masked) offset += 4;
      if (buffer.length < offset + len) return;
      let payload = buffer.subarray(offset, offset + len);
      if (masked) { const mask = buffer.subarray(maskAt, maskAt + 4); payload = Buffer.from(payload.map((b, i) => b ^ mask[i % 4])); }
      buffer = buffer.subarray(offset + len);
      if (opcode === 8) { socket.end(); onClose(); return; }
      if (opcode === 9) { socket.write(Buffer.from([0x8a, 0])); continue; }
      if (opcode === 1 || opcode === 0) {
        fragments.push(payload);
        if (fin) { const text = Buffer.concat(fragments).toString('utf8'); fragments = []; onMessage(text); }
      }
    }
  });
  socket.on('close', onClose);
  socket.on('error', onClose);
}

function send(client, obj) { try { client.socket.write(encodeFrame(JSON.stringify(obj))); } catch { /* gone */ } }
function broadcast(lobby, obj) { for (const c of lobby.clients) send(c, obj); }

function startTicking(code, lobby) {
  if (lobby.timer) return;
  lobby.timer = setInterval(() => {
    lobby.match.tick();
    if (lobby.match.state.tick % 2 === 0) lobby.frames.push(lobby.match.snapshot());
    broadcast(lobby, { type: 'state', state: lobby.match.snapshot(), hash: lobby.match.hash() });
    if (lobby.match.state.phase === 'finished') {
      clearInterval(lobby.timer); lobby.timer = null;
      if (lobby.frames[lobby.frames.length - 1]?.tick !== lobby.match.state.tick) lobby.frames.push(lobby.match.snapshot());
      broadcast(lobby, { type: 'receipt', receipt: lobby.match.receipt(),
        replay: { version: 1, config: lobby.match.config, code, frames: lobby.frames, receipt: lobby.match.receipt() } });
    }
  }, 50); // authoritative 20 Hz
}

const server = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain' });
  res.end('Game Arena LAN server. Connect from the AnF Game Arena panel with ws://<this IP>:' + port + '\n');
});
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade',
    'Sec-WebSocket-Accept: ' + acceptKey(key), '', ''].join('\r\n'));
  const client = { id: randomUUID(), socket, code: null };
  attach(socket, text => {
    let msg; try { msg = JSON.parse(text); } catch { return; }
    try {
      if (msg.type === 'create') {
        const config = defaultConfig(msg.config || {});
        let code = makeJoinCode(); while (lobbies.has(code)) code = makeJoinCode();
        const match = new GameMatch(config, code);
        match.addPlayer(client.id, String(msg.name || 'Host'));
        const lobby = { match, clients: new Set([client]), hostId: client.id, timer: null, frames: [] };
        lobbies.set(code, lobby); client.code = code;
        send(client, { type: 'created', code, playerId: client.id, config, state: match.snapshot(), hash: match.hash() });
      } else if (msg.type === 'join') {
        const lobby = lobbies.get(String(msg.code || '').toUpperCase());
        if (!lobby) return send(client, { type: 'error', message: 'No lobby with that code on this server.' });
        lobby.match.addPlayer(client.id, String(msg.name || 'Guest'));
        lobby.clients.add(client); client.code = lobby.match.code;
        send(client, { type: 'joined', code: client.code, playerId: client.id, config: lobby.match.config, state: lobby.match.snapshot(), hash: lobby.match.hash() });
        broadcast(lobby, { type: 'state', state: lobby.match.snapshot(), hash: lobby.match.hash() });
      } else if (msg.type === 'start') {
        const lobby = lobbies.get(client.code);
        if (!lobby || lobby.hostId !== client.id) return send(client, { type: 'error', message: 'Only the host can start.' });
        lobby.match.start(true); // bots fill empty seats
        broadcast(lobby, { type: 'state', state: lobby.match.snapshot(), hash: lobby.match.hash() });
        startTicking(client.code, lobby);
      } else if (msg.type === 'input') {
        const lobby = lobbies.get(client.code);
        if (lobby) lobby.match.setInput(client.id, Number(msg.dx) || 0, Number(msg.dy) || 0);
      }
    } catch (e) { send(client, { type: 'error', message: String(e && e.message || e) }); }
  }, () => {
    const lobby = lobbies.get(client.code);
    if (lobby) { lobby.clients.delete(client); if (!lobby.clients.size) { clearInterval(lobby.timer); lobbies.delete(client.code); } }
  });
});
server.listen(port, '0.0.0.0', () => {
  console.log(`Game Arena LAN server on ws://0.0.0.0:${port} — share ws://<your LAN IP>:${port} + lobby code. Ctrl+C stops.`);
});
