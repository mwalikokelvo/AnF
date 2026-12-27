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
