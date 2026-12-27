#!/usr/bin/env node
// Game Arena LAN server — original, zero dependencies.
// Run on one computer on your Wi-Fi/LAN:  node scripts/games/game-server.mjs [port]
// Then in AnF's Game Arena panel choose "Join via LAN server" and enter
// ws://<this-computer-LAN-IP>:8787 plus the lobby code. The server is the
// authoritative host: it runs the same engine tick and broadcasts state,
// so every client sees the same match and the same winner receipt.
// Needs Node 22.6+ (imports the TypeScript engine with type stripping).
//
// Honest exposure: the server binds 0.0.0.0, so anyone on the LAN who
// learns a lobby code can try to join. Codes are crypto-random, joins
// are throttled per address, connections/lobbies/messages are capped,
// idle clients and orphan lobbies expire, and browser origins outside
// the app/local/LAN are refused. It is a LAN game server, not an
// internet service — do not port-forward it.
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  GameMatch, defaultConfig, makeJoinCode, pushFrame, sanitizeName,
} from '../../shared/domain/game-arena.ts';

export const LIMITS = {
  maxConnections: 64,
  maxLobbies: 16,
  maxPerAddress: 8,
  maxFrameBytes: 65536,
  maxMessageBytes: 65536,
  maxFragments: 64,
  maxBufferedBytes: 262144,
  joinAttemptsPerMinute: 20,
  failedJoinsPerMinute: 6,
  idleMs: 120000,
  lobbyIdleMs: 10 * 60 * 1000,
  lobbyFinishedMs: 5 * 60 * 1000,
  inputsPerSecond: 60,
};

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
function closeFrame(socket, code) {
  try {
    const payload = Buffer.alloc(2);
    payload.writeUInt16BE(code, 0);
    socket.end(Buffer.concat([Buffer.from([0x88, 2]), payload]));
  } catch { socket.destroy(); }
}

// Browser origins allowed to open a socket: the app itself and LAN
// pages. A public website must not drive this server from a visitor's
// browser. Non-browser clients send no Origin and are capped instead.
export function originAllowed(origin) {
  if (!origin) return true;
  let u;
  try { u = new URL(origin); } catch { return false; }
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || host === 'tauri.localhost' || host.endsWith('.local')) return true;
  const v4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  return host === '::1' || host.startsWith('fe8') || host.startsWith('fe9')
    || host.startsWith('fea') || host.startsWith('feb')
    || host.startsWith('fc') || host.startsWith('fd');
}

// Minimal RFC 6455 receiver: masked client frames are required (RFC
// 6455 §5.3), fragmentation is capped, ping/close handled.
function attach(socket, limits, onMessage, onClose, onActivity) {
  let buffer = Buffer.alloc(0), fragments = [], fragmentBytes = 0, closed = false;
  const fail = code => { if (!closed) { closed = true; closeFrame(socket, code); onClose(); } };
  socket.on('data', chunk => {
    onActivity();
    buffer = Buffer.concat([buffer, chunk]);
    if (buffer.length > limits.maxMessageBytes + 16384) return fail(1009);
    for (;;) {
      if (buffer.length < 2) return;
      const fin = (buffer[0] & 0x80) !== 0, opcode = buffer[0] & 0x0f;
      const masked = (buffer[1] & 0x80) !== 0;
      if (!masked) return fail(1002); // client frames must be masked
      let len = buffer[1] & 0x7f, offset = 2;
      if (len === 126) { if (buffer.length < 4) return; len = buffer.readUInt16BE(2); offset = 4; }
      else if (len === 127) { if (buffer.length < 10) return; len = Number(buffer.readBigUInt64BE(2)); offset = 10; }
      if (len > limits.maxFrameBytes) return fail(1009);
      const maskAt = offset; offset += 4;
      if (buffer.length < offset + len) return;
      const mask = buffer.subarray(maskAt, maskAt + 4);
      const payload = Buffer.from(buffer.subarray(offset, offset + len).map((b, i) => b ^ mask[i % 4]));
      buffer = buffer.subarray(offset + len);
      if (opcode === 8) { socket.end(); if (!closed) { closed = true; onClose(); } return; }
      if (opcode === 9) { try { socket.write(Buffer.from([0x8a, 0])); } catch { /* gone */ } continue; }
      if (opcode === 10) continue; // pong: activity already noted
      if (opcode === 1 || opcode === 0) {
        fragments.push(payload);
        fragmentBytes += payload.length;
        if (fragments.length > limits.maxFragments || fragmentBytes > limits.maxMessageBytes) {
          return fail(1009);
        }
        if (fin) {
          const text = Buffer.concat(fragments).toString('utf8');
          fragments = []; fragmentBytes = 0;
          onMessage(text);
        }
      } else {
        return fail(1003); // binary/unknown opcodes are not the protocol
      }
    }
  });
  socket.on('close', () => { if (!closed) { closed = true; onClose(); } });
  socket.on('error', () => { if (!closed) { closed = true; onClose(); } });
}

export function createGameServer(opts = {}) {
  const limits = {...LIMITS, ...opts};
  const lobbies = new Map(); // code -> {match, clients, hostId, timer, frames, createdAt, lastActivityAt, finishedAt}
  const clients = new Set();
  const joinLog = new Map(); // address -> {attempts: number[], failures: number[]}

  function send(client, obj) {
    // Backpressure: a client that cannot keep up is dropped, never
    // allowed to buffer the match into memory.
    if (client.socket.writableLength > limits.maxBufferedBytes) {
      client.socket.destroy();
      return;
    }
    try { client.socket.write(encodeFrame(JSON.stringify(obj))); } catch { /* gone */ }
  }
  function broadcast(lobby, obj) { for (const c of lobby.clients) send(c, obj); }

  function closeLobby(code, reason) {
    const lobby = lobbies.get(code);
    if (!lobby) return;
    clearInterval(lobby.timer);
    lobbies.delete(code);
    for (const c of lobby.clients) {
      send(c, {type: 'error', message: reason});
      c.code = null;
    }
    lobby.clients.clear();
  }

  function startTicking(code, lobby) {
    if (lobby.timer) return;
    lobby.timer = setInterval(() => {
      lobby.match.tick();
      if (lobby.match.state.tick % 2 === 0) pushFrame(lobby.frames, lobby.match.snapshot());
      broadcast(lobby, {type: 'state', state: lobby.match.snapshot(), hash: lobby.match.hash()});
      if (lobby.match.state.phase === 'finished') {
        clearInterval(lobby.timer); lobby.timer = null;
        lobby.finishedAt = Date.now();
        if (lobby.frames[lobby.frames.length - 1]?.tick !== lobby.match.state.tick) {
          pushFrame(lobby.frames, lobby.match.snapshot());
        }
        const receipt = lobby.match.receipt();
        broadcast(lobby, {type: 'receipt', receipt,
          replay: {version: 1, config: lobby.match.config, code, frames: lobby.frames, receipt}});
      }
    }, 50); // authoritative 20 Hz
  }

  function joinLogFor(address) {
    const now = Date.now();
    const log = joinLog.get(address) ?? {attempts: [], failures: []};
    log.attempts = log.attempts.filter(t => now - t < 60000);
    log.failures = log.failures.filter(t => now - t < 60000);
    joinLog.set(address, log);
    return log;
  }
  function joinThrottled(address) {
    const log = joinLogFor(address);
    return log.attempts.length >= limits.joinAttemptsPerMinute
      || log.failures.length >= limits.failedJoinsPerMinute;
  }

  const server = createServer((req, res) => {
    res.writeHead(200, {'content-type': 'text/plain'});
    res.end('Game Arena LAN server. Connect from the AnF Game Arena panel.\n');
  });

  server.on('upgrade', (req, socket) => {
    const address = req.socket.remoteAddress ?? 'unknown';
    const key = req.headers['sec-websocket-key'];
    if (!key || !originAllowed(req.headers.origin)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    const perAddress = [...clients].filter(c => c.address === address).length;
    if (clients.size >= limits.maxConnections || perAddress >= limits.maxPerAddress) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
      socket.destroy();
      return;
    }
    socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade',
      'Sec-WebSocket-Accept: ' + acceptKey(key), '', ''].join('\r\n'));
    const client = {id: randomUUID(), socket, code: null, address,
      lastSeenAt: Date.now(), inputWindowAt: 0, inputCount: 0};
    clients.add(client);

    attach(socket, limits, text => {
      let msg; try { msg = JSON.parse(text); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      try {
        if (msg.type === 'create') {
          if (client.code) return send(client, {type: 'error', message: 'Already in a lobby; leave first.'});
          if (lobbies.size >= limits.maxLobbies) {
            return send(client, {type: 'error', message: 'Server lobby limit reached; try again later.'});
          }
          const config = defaultConfig(msg.config && typeof msg.config === 'object' ? msg.config : {});
          let code = makeJoinCode(); while (lobbies.has(code)) code = makeJoinCode();
          const match = new GameMatch(config, code);
          match.addPlayer(client.id, sanitizeName(msg.name, 'Host'));
          const lobby = {match, clients: new Set([client]), hostId: client.id,
            timer: null, frames: [], createdAt: Date.now(), lastActivityAt: Date.now(), finishedAt: 0};
          lobbies.set(code, lobby); client.code = code;
          send(client, {type: 'created', code, playerId: client.id, config, state: match.snapshot(), hash: match.hash()});
        } else if (msg.type === 'join') {
          if (client.code) return send(client, {type: 'error', message: 'Already in a lobby; leave first.'});
          if (joinThrottled(address)) {
            return send(client, {type: 'error', message: 'Too many join attempts; wait a minute.'});
          }
          joinLogFor(address).attempts.push(Date.now());
          const lobby = lobbies.get(String(msg.code ?? '').toUpperCase().slice(0, 12));
          if (!lobby) {
            joinLogFor(address).failures.push(Date.now());
            return send(client, {type: 'error', message: 'No lobby with that code on this server.'});
          }
          lobby.match.addPlayer(client.id, sanitizeName(msg.name, 'Guest'));
          lobby.clients.add(client); client.code = lobby.match.code;
          lobby.lastActivityAt = Date.now();
          send(client, {type: 'joined', code: client.code, playerId: client.id, config: lobby.match.config, state: lobby.match.snapshot(), hash: lobby.match.hash()});
          broadcast(lobby, {type: 'state', state: lobby.match.snapshot(), hash: lobby.match.hash()});
        } else if (msg.type === 'start' || msg.type === 'rematch') {
          const lobby = lobbies.get(client.code);
          if (!lobby || lobby.hostId !== client.id) {
            return send(client, {type: 'error', message: 'Only the host can start or rematch.'});
          }
          if (msg.type === 'rematch') {
            clearInterval(lobby.timer); lobby.timer = null;
            lobby.frames = []; lobby.finishedAt = 0;
            lobby.match.resetForRematch();
          }
          lobby.lastActivityAt = Date.now();
          lobby.match.start(true); // bots fill empty seats
          lobby.frames = [lobby.match.snapshot()];
          broadcast(lobby, {type: 'state', state: lobby.match.snapshot(), hash: lobby.match.hash()});
          startTicking(client.code, lobby);
        } else if (msg.type === 'input') {
          const now = Date.now();
          if (now - client.inputWindowAt > 1000) { client.inputWindowAt = now; client.inputCount = 0; }
          if (++client.inputCount > limits.inputsPerSecond) return;
          const lobby = lobbies.get(client.code);
          if (lobby) {
            lobby.lastActivityAt = now;
            lobby.match.setInput(client.id,
              Number.isFinite(msg.dx) ? msg.dx : 0,
              Number.isFinite(msg.dy) ? msg.dy : 0);
          }
        } else if (msg.type === 'leave') {
          leaveLobby(client);
          send(client, {type: 'left'});
        }
      } catch (e) { send(client, {type: 'error', message: String(e && e.message || e).slice(0, 200)}); }
    }, () => {
      clients.delete(client);
      leaveLobby(client);
    }, () => { client.lastSeenAt = Date.now(); });
  });

  function leaveLobby(client) {
    const lobby = lobbies.get(client.code);
    const code = client.code;
    client.code = null;
    if (!lobby) return;
    lobby.clients.delete(client);
    if (!lobby.clients.size) { closeLobby(code, 'Lobby closed.'); return; }
    if (lobby.hostId === client.id) {
      // Host disconnect: in the lobby phase the lobby closes; mid-match
      // a bot takes the host seat and the next client becomes host, so
      // the match and its receipt survive.
      if (lobby.match.state.phase === 'lobby') {
        closeLobby(code, 'Host left; lobby closed.');
        return;
      }
      const seat = lobby.match.state.players.find(p => p.id === client.id);
      if (seat) seat.bot = true;
      lobby.hostId = [...lobby.clients][0].id;
      broadcast(lobby, {type: 'host-left',
        message: 'Host left; a bot took their seat and the match continues.'});
      broadcast(lobby, {type: 'state', state: lobby.match.snapshot(), hash: lobby.match.hash()});
    }
  }

  // Idle clients and orphan/expired lobbies are swept, not kept.
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const client of [...clients]) {
      if (now - client.lastSeenAt > limits.idleMs) client.socket.destroy();
    }
    for (const [code, lobby] of [...lobbies]) {
      const expired = lobby.finishedAt
        ? now - lobby.finishedAt > limits.lobbyFinishedMs
        : lobby.match.state.phase === 'lobby' && now - lobby.lastActivityAt > limits.lobbyIdleMs;
      if (expired || !lobby.clients.size) closeLobby(code, 'Lobby expired.');
    }
    for (const [address, log] of [...joinLog]) {
      if (!log.attempts.length && !log.failures.length) joinLog.delete(address);
    }
  }, Math.min(30000, Math.max(250, limits.idleMs / 4)));
  sweep.unref?.();

  return {server, lobbies, clients, limits,
    close: () => { clearInterval(sweep); for (const c of clients) c.socket.destroy(); server.close(); }};
}

if (process.argv[1]?.endsWith('game-server.mjs')
    && process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] || 8787);
  const {server} = createGameServer();
  server.listen(port, '0.0.0.0', () => {
    console.log(`Game Arena LAN server on ws://0.0.0.0:${port} — share ws://<your LAN IP>:${port} + lobby code. LAN only; do not port-forward. Ctrl+C stops.`);
  });
}
