import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GameMatch, applyLevelCommand, applyReceiptToLeaderboard, levelFromJson,
  levelToJson, makeJoinCode, parseGameCommand, receiptMarkdown,
  replayFromJson, replayToJson, stateHash,
} from '../../shared/domain/game-arena.js';

test('command chooses template, theme, seats, target and walls', () => {
  const {config, summary} = parseGameCommand('make a 4 player space collect game to 10 with 4 walls');
  assert.equal(config.template, 'collect');
  assert.equal(config.theme, 'space');
  assert.equal(config.seats, 4);
  assert.equal(config.targetScore, 10);
  assert.equal(config.walls.length, 4);
  assert.match(summary, /Space collect/);
  assert.equal(parseGameCommand('ocean dodge survive 60 seconds').config.template, 'dodge');
  assert.equal(parseGameCommand('neon arena tag battle, 2 players, first to 5').config.template, 'arena');
  assert.equal(parseGameCommand('neon arena tag battle, 2 players, first to 5').config.theme, 'neon');
});

test('level editor by command and JSON round-trip', () => {
  const base = parseGameCommand('collect').config;
  const edited = applyLevelCommand(base, 'add 4 walls, 12 orbs, 2 hazards, bigger');
  assert.equal(edited.config.walls.length, base.walls.length + 4);
  assert.equal(edited.config.orbCount, 12);
  assert.equal(edited.config.hazardCount, 2);
  assert.ok(edited.config.width > base.width);
  assert.deepEqual(levelFromJson(levelToJson(edited.config)), edited.config);
  assert.throws(() => levelFromJson('42'));
});

test('two synthetic clients + bots play a scripted match to a winner receipt; guest replica hash matches host', () => {
  const {config} = parseGameCommand('make a 4 player meadow collect game to 3');
  const host = new GameMatch({...config, durationTicks: 20 * 120}, 'TEST1');
  host.addPlayer('client-a', 'Ada');
  host.addPlayer('client-b', 'Ben');
  host.start(true); // bots fill the other 2 seats
  assert.equal(host.state.players.length, 4);
  assert.equal(host.state.players.filter(p => p.bot).length, 2);
  const frames = [host.snapshot()];
  let guestHash = '';
  for (let t = 0; t < 20 * 120 && host.state.phase === 'playing'; t++) {
    // Scripted clients steer at their nearest orb, like a player would.
    for (const id of ['client-a', 'client-b']) {
      const me = host.state.players.find(p => p.id === id)!;
      const orb = [...host.state.orbs].sort((a, b) =>
        ((a.x - me.x) ** 2 + (a.y - me.y) ** 2) - ((b.x - me.x) ** 2 + (b.y - me.y) ** 2))[0];
      if (orb) host.setInput(id, orb.x - me.x, orb.y - me.y);
    }
    host.tick();
    if (host.state.tick % 2 === 0) frames.push(host.snapshot());
    // Guest replica: renders only the snapshot the host broadcast.
    const wire = JSON.parse(JSON.stringify(host.snapshot()));
    guestHash = stateHash(wire);
    assert.equal(guestHash, host.hash(), `state sync at tick ${host.state.tick}`);
  }
  assert.equal(host.state.phase, 'finished');
  frames.push(host.snapshot()); // host records the final frame for replay
  const receipt = host.receipt();
  assert.ok(receipt.winner && receipt.winner !== '—');
  assert.equal(receipt.scores.length, 4);
  assert.equal(receipt.stateHash, guestHash);
  assert.match(receiptMarkdown(receipt), /Winner:/);
  // Replay round-trips and ends on the same hash.
  const replay = replayFromJson(replayToJson({version: 1, config: host.config, code: 'TEST1', frames, receipt}));
  assert.equal(stateHash(replay.frames[replay.frames.length - 1]), receipt.stateHash);
  // Leaderboard counts humans only.
  const board = applyReceiptToLeaderboard([], receipt);
  assert.equal(board.length, 2);
  assert.equal(board.reduce((a, r) => a + r.wins, 0), receipt.winner === 'Ada' || receipt.winner === 'Ben' ? 1 : 0);
});

test('dodge and arena templates also finish with a winner', () => {
  for (const cmd of ['dodge hazards 30 seconds 3 players', 'arena tag first to 2, 3 players']) {
    const {config} = parseGameCommand(cmd);
    const match = new GameMatch(config, 'TEST2');
    match.addPlayer('solo', 'Solo');
    match.start(true);
    for (let t = 0; t < config.durationTicks + 5 && match.state.phase === 'playing'; t++) {
      match.setInput('solo', Math.sin(t / 9), Math.cos(t / 9));
      match.tick();
    }
    assert.equal(match.state.phase, 'finished', cmd);
    assert.ok(match.receipt().winner !== '—', cmd);
  }
});

test('join codes and lobby limits are honest', () => {
  assert.match(makeJoinCode(() => 0.5), /^[A-Z2-9]{5}$/);
  const match = new GameMatch(parseGameCommand('2 player collect').config, 'FULL1');
  match.addPlayer('a', 'A'); match.addPlayer('b', 'B');
  assert.throws(() => match.addPlayer('c', 'C'), /full/);
});

import {
  defaultConfig, isPrivateLanGameUrl, pushFrame, receiptKey, replayHasEvents,
  sanitizeName, validateLeaderboard, validateReceipt, validateState,
  MAX_REPLAY_FRAMES,
} from '../../shared/domain/game-arena.js';

test('config validation: enums, null, Infinity, wall caps', () => {
  assert.equal(defaultConfig(null).template, 'collect');
  assert.equal(defaultConfig({template: 'bogus' as never}).template, 'collect');
  assert.equal(defaultConfig({theme: 'bogus' as never}).theme, 'meadow');
  assert.equal(defaultConfig({seats: Infinity}).seats, 4);
  assert.equal(defaultConfig({width: NaN}).width, 640);
  const walls = Array.from({length: 200}, () => ({x: 1, y: 1, w: 10, h: 10}));
  assert.equal(defaultConfig({walls}).walls.length, 60);
  assert.equal(defaultConfig({walls: [{x: Infinity, y: 0, w: 1, h: 1}]}).walls.length, 0);
  assert.throws(() => levelFromJson('not json'));
  assert.throws(() => levelFromJson('[]'));
});

test('names sanitised for markdown receipt', () => {
  assert.equal(sanitizeName('**Evil** [x](y)\n# hi'), 'Evil xy hi');
  const md = receiptMarkdown({code: 'ABC12', template: 'collect', theme: 'meadow',
    winner: '**Evil**', scores: [{name: '[click](x)', score: 3, bot: false}],
    ticks: 10, stateHash: 'abcd1234', finishedAt: ''});
  assert.ok(md.includes('Winner: **Evil**') && !md.includes('[click]') && !md.includes('(x)'));
});

test('state/receipt/leaderboard validation caps and cleans', () => {
  const match = new GameMatch(parseGameCommand('2 player collect').config, 'VAL1');
  match.addPlayer('a', 'Ada'); match.start(true);
  const good = validateState(JSON.parse(JSON.stringify(match.snapshot())));
  assert.ok(good);
  assert.equal(validateState({phase: 'playing', tick: 1, players: Array(99).fill({}),
    orbs: [], hazards: [], events: []}), null);
  assert.equal(validateState({...match.snapshot(), phase: 'bogus'}), null);
  const evil = JSON.parse(JSON.stringify(match.snapshot()));
  evil.players[0].color = 'red; background:url(x)';
  evil.players[0].x = Infinity;
  assert.equal(validateState(evil), null); // non-finite rejects frame
  evil.players[0].x = 10;
  assert.equal(validateState(evil)?.players[0].color, '#ffffff');
  assert.equal(validateReceipt({scores: 'nope'}), null);
  assert.deepEqual(validateLeaderboard('nope'), []);
  assert.equal(validateLeaderboard([{name: '**A**', wins: 'x'}])[0].name, 'A');
});

test('events bounded, snapshot is a delta, replay frames thinned', () => {
  const {config} = parseGameCommand('2 player collect game to 99');
  const match = new GameMatch({...config, durationTicks: 20 * 600}, 'EVT1');
  match.addPlayer('a', 'Ada'); match.start(true);
  for (let t = 0; t < 4000 && match.state.phase === 'playing'; t++) match.tick();
  assert.ok(match.state.events.length <= 200);
  assert.ok(match.snapshot().events.length <= 50);
  const frames: ReturnType<GameMatch['snapshot']>[] = [];
  for (let i = 0; i < MAX_REPLAY_FRAMES + 500; i++) pushFrame(frames, match.snapshot());
  assert.ok(frames.length <= MAX_REPLAY_FRAMES);
  assert.equal(replayHasEvents({version: 1, config, code: 'X',
    frames: [{...match.snapshot(), events: []}],
    receipt: match.receipt()}), false);
  assert.throws(() => replayFromJson('{"version":1,"frames":"x"}'));
  assert.throws(() => replayFromJson('x'.repeat(8_000_001)));
});

test('rematch resets, Infinity input ignored, LAN url check', () => {
  const match = new GameMatch(parseGameCommand('2 player collect game to 2').config, 'REM1');
  match.addPlayer('a', 'Ada'); match.start(true);
  match.setInput('a', Infinity, NaN);
  for (let t = 0; t < 200 && match.state.phase === 'playing'; t++) match.tick();
  match.resetForRematch();
  assert.equal(match.state.phase, 'lobby');
  assert.equal(match.state.tick, 0);
  assert.ok(match.state.players.every(p => p.score === 0 && p.alive));
  assert.equal(match.state.events.length, 0);
  match.start(true);
  assert.equal(match.state.phase, 'playing');
  assert.ok(isPrivateLanGameUrl('ws://192.168.1.20:8787'));
  assert.ok(isPrivateLanGameUrl('ws://10.0.0.5:8787'));
  assert.ok(isPrivateLanGameUrl('ws://localhost:8787'));
  assert.ok(!isPrivateLanGameUrl('ws://8.8.8.8:8787'));
  assert.ok(!isPrivateLanGameUrl('ws://192.168.1.20:9999'));
  assert.ok(!isPrivateLanGameUrl('wss://192.168.1.20:8787'));
  assert.ok(!isPrivateLanGameUrl('ws://evil.example.com:8787'));
  // Strict parsed-IP check: DNS names never pass, even prefix
  // lookalikes of fc00::/7 / fe80::/10 or '.local' mDNS names.
  for (const bad of ['ws://fc-example.invalid:8787', 'ws://fe8-example.invalid:8787',
      'ws://fd-example.invalid:8787', 'ws://my-pc.local:8787',
      'ws://172.32.0.1:8787', 'ws://172.15.0.1:8787', 'ws://192.169.1.1:8787',
      'ws://[2606:4700:4700::1111]:8787', 'ws://[::ffff:8.8.8.8]:8787',
      'ws://[fe80::1%25eth0]:8787', 'ws://[fd00::g]:8787']) {
    assert.ok(!isPrivateLanGameUrl(bad), bad);
  }
  // Private/loopback/link-local literals pass, bracketed IPv6 included.
  for (const good of ['ws://172.16.0.1:8787', 'ws://172.31.255.254:8787',
      'ws://127.0.0.1:8787', 'ws://169.254.1.1:8787',
      'ws://[fd00::1]:8787', 'ws://[fc12:3456::1]:8787', 'ws://[::1]:8787',
      'ws://[fe80::1]:8787', 'ws://[febf::1]:8787',
      'ws://[::ffff:192.168.1.1]:8787']) {
    assert.ok(isPrivateLanGameUrl(good), good);
  }
  const r = match.receipt();
  assert.equal(receiptKey(r), receiptKey({...r}));
  // Same broadcast receipt dedupes; an identical rematch result at a
  // later finish time is a different match and counts again.
  assert.notEqual(receiptKey(r),
    receiptKey({...r, finishedAt: '2999-01-01T00:00:00.000Z'}));
});

test('spawns and respawns never land inside a wall', () => {
  // Walls over every ring spawn point, centre, and most of the arena.
  const walls = [];
  for (let x = 0; x < 640; x += 80) walls.push({x, y: 180, w: 70, h: 40});
  walls.push({x: 280, y: 160, w: 80, h: 80});
  const config = {...parseGameCommand('4 player collect').config, walls};
  const inWall = (x: number, y: number) => walls.some(w =>
    x > w.x - 12 && x < w.x + w.w + 12 && y > w.y - 12 && y < w.y + w.h + 12);
  const match = new GameMatch(config, 'WALL1');
  match.addPlayer('a', 'Ada');
  match.start(true);
  for (const p of match.state.players) assert.ok(!inWall(p.x, p.y), `player ${p.id} in wall`);
  for (const o of match.state.orbs) assert.ok(!inWall(o.x, o.y), 'orb in wall');
  for (const hz of match.state.hazards) assert.ok(!inWall(hz.x, hz.y), 'hazard in wall');
  match.resetForRematch();
  for (const p of match.state.players) assert.ok(!inWall(p.x, p.y), `rematch ${p.id} in wall`);
});
