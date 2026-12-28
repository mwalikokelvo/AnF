import assert from 'node:assert/strict';
import test from 'node:test';
import net from 'node:net';
import {createHash, randomBytes} from 'node:crypto';
// @ts-expect-error zero-dependency server script, no type declarations
import {createGameServer, originAllowed} from '../../scripts/games/game-server.mjs';

// Raw WebSocket client: masked frames, like a browser sends.
function frame(text: string, masked = true, fin = true): Buffer {
  const payload = Buffer.from(text);
  const mask = randomBytes(4);
  const head = payload.length < 126
    ? Buffer.from([(fin ? 0x80 : 0) | 0x1, (masked ? 0x80 : 0) | payload.length])
    : Buffer.from([(fin ? 0x80 : 0) | 0x1, (masked ? 0x80 : 0) | 126,
        payload.length >> 8, payload.length & 255]);
  if (!masked) return Buffer.concat([head, payload]);
  const maskedPayload = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
  return Buffer.concat([head, mask, maskedPayload]);
}

interface Client {
  socket: net.Socket;
  messages: Record<string, unknown>[];
  send(obj: unknown): void;
  sendRaw(buf: Buffer): void;
  waitFor(type: string, ms?: number): Promise<Record<string, unknown>>;
  closed: Promise<void>;
}

async function connect(port: number, origin?: string): Promise<Client> {
  const socket = net.connect(port, '127.0.0.1');
  const key = randomBytes(16).toString('base64');
  const messages: Record<string, unknown>[] = [];
  let buffer = Buffer.alloc(0);
  let upgraded = false;
  let resolveClosed!: () => void;
  const closed = new Promise<void>(r => { resolveClosed = r; });
  socket.on('close', () => resolveClosed());
  socket.on('error', () => resolveClosed());
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => {
      socket.write([
        'GET / HTTP/1.1', 'Host: 127.0.0.1', 'Upgrade: websocket',
        'Connection: Upgrade', `Sec-WebSocket-Key: ${key}`,
        'Sec-WebSocket-Version: 13',
        ...(origin ? [`Origin: ${origin}`] : []), '', '',
      ].join('\r\n'));
    });
    socket.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!upgraded) {
        const at = buffer.indexOf('\r\n\r\n');
        if (at < 0) return;
        const head = buffer.subarray(0, at).toString();
        buffer = buffer.subarray(at + 4);
        if (!head.includes('101')) return reject(new Error(head.split('\r\n')[0]));
        upgraded = true;
        resolve();
      }
      for (;;) {
        if (buffer.length < 2) return;
        let len = buffer[1] & 0x7f, offset = 2;
        if (len === 126) { if (buffer.length < 4) return; len = buffer.readUInt16BE(2); offset = 4; }
        else if (len === 127) { if (buffer.length < 10) return; len = Number(buffer.readBigUInt64BE(2)); offset = 10; }
        if (buffer.length < offset + len) return;
        const opcode = buffer[0] & 0x0f;
        const payload = buffer.subarray(offset, offset + len).toString();
        buffer = buffer.subarray(offset + len);
        if (opcode === 1) { try { messages.push(JSON.parse(payload)); } catch { /* ignore */ } }
        if (opcode === 8) messages.push({type: '__close'});
      }
    });
    socket.once('error', reject);
  });
  return {
    socket, messages, closed,
    send: obj => socket.write(frame(JSON.stringify(obj))),
    sendRaw: buf => socket.write(buf),
    async waitFor(type, ms = 4000) {
      const start = Date.now();
      for (;;) {
        const found = messages.find(m => m.type === type);
        if (found) return found;
        if (Date.now() - start > ms) throw new Error(`no ${type}; got ${JSON.stringify(messages.map(m => m.type))}`);
        await new Promise(r => setTimeout(r, 20));
      }
    },
  };
}

async function withServer(opts: Record<string, number>,
    fn: (port: number, srv: ReturnType<typeof createGameServer>) => Promise<void>) {
  const srv = createGameServer(opts);
  await new Promise<void>(r => srv.server.listen(0, '127.0.0.1', r));
  const port = (srv.server.address() as net.AddressInfo).port;
  try { await fn(port, srv); } finally { srv.close(); }
}

test('origin check: app/LAN allowed, public web refused', () => {
  assert.ok(originAllowed(undefined));
  assert.ok(originAllowed('http://tauri.localhost'));
  assert.ok(originAllowed('http://192.168.1.5:1420'));
  assert.ok(!originAllowed('https://evil.example.com'));
  assert.ok(!originAllowed('not a url'));
  // Strict parsed-IP check, same rule as the panel URL gate: DNS
  // lookalikes and '.local' names are refused, public IPs too.
  for (const bad of ['http://fc-example.invalid', 'http://fe8-example.invalid',
      'http://my-pc.local', 'http://172.32.0.1:1420', 'http://8.8.8.8',
      'http://[2606:4700:4700::1111]', 'http://[::ffff:8.8.8.8]']) {
    assert.ok(!originAllowed(bad), bad);
  }
  for (const good of ['http://localhost:1420', 'http://10.0.0.5:1420',
      'http://172.16.0.1:1420', 'http://172.31.0.1:1420',
      'http://[fd00::1]:1420', 'http://[::1]:1420', 'http://[fe80::1]:1420']) {
    assert.ok(originAllowed(good), good);
  }
});

test('create/join/start flow, host disconnect mid-match continues', async () => {
  await withServer({}, async port => {
    const host = await connect(port);
    host.send({type: 'create', name: '**Host**', config: {seats: 2, targetScore: 99, durationTicks: 400}});
    const created = await host.waitFor('created');
    assert.match(String(created.code), /^[A-Z2-9]{5}$/);
    const guest = await connect(port);
    guest.send({type: 'join', code: created.code, name: 'Guest'});
    await guest.waitFor('joined');
    host.send({type: 'start'});
    await guest.waitFor('state');
    host.socket.destroy(); // host vanishes mid-match
    const note = await guest.waitFor('host-left');
    assert.match(String(note.message), /bot took their seat/);
    guest.socket.destroy();
  });
});

test('unmasked frames and oversized fragments are refused', async () => {
  await withServer({}, async port => {
    const bad = await connect(port);
    bad.sendRaw(frame('{"type":"create"}', false));
    await Promise.race([bad.closed, bad.waitFor('__close')]);
    const frag = await connect(port);
    // Many fragments, never finished, over the message cap.
    for (let i = 0; i < 80; i++) frag.sendRaw(frame('x'.repeat(1000), true, false));
    await Promise.race([frag.closed, frag.waitFor('__close')]);
  });
});

test('caps: lobbies, connections, join throttling, idle expiry', async () => {
  await withServer({maxLobbies: 1, maxConnections: 3, maxPerAddress: 3,
    failedJoinsPerMinute: 2, idleMs: 600}, async port => {
    const a = await connect(port);
    a.send({type: 'create', name: 'A', config: {seats: 2}});
    await a.waitFor('created');
    const b = await connect(port);
    b.send({type: 'create', name: 'B', config: {seats: 2}});
    const err = await b.waitFor('error');
    assert.match(String(err.message), /lobby limit/);
    // Failed joins throttle.
    for (let i = 0; i < 3; i++) b.send({type: 'join', code: 'ZZZZZ', name: 'B'});
    await new Promise(r => setTimeout(r, 300));
    const errors = b.messages.filter(m => m.type === 'error').map(m => String(m.message));
    assert.ok(errors.some(m => /Too many join attempts/.test(m)), errors.join(' | '));
    // Idle clients are swept (a/b send nothing more).
    await Promise.race([a.closed, new Promise((_, rej) =>
      setTimeout(() => rej(new Error('idle client not swept')), 4000))]);
    b.socket.destroy();
  });
});

test('public origin upgrade is refused', async () => {
  await withServer({}, async port => {
    await assert.rejects(connect(port, 'https://evil.example.com'), /403/);
    const ok = await connect(port, 'http://tauri.localhost');
    ok.socket.destroy();
  });
});
