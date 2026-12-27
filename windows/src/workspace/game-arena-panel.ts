import {h} from '../views/dom';
import {
  GameMatch, THEMES, applyLevelCommand, applyReceiptToLeaderboard, levelFromJson,
  levelToJson, makeJoinCode, parseGameCommand, receiptMarkdown, replayFromJson,
  replayToJson, stateHash,
  type GameConfig, type GameState, type LeaderRow, type MatchReceipt, type Replay,
} from '../../../shared/domain/game-arena';

// Game Arena: say what game you want, it builds from original templates
// (collect / dodge / arena), bots fill empty seats, and friends can join.
// Honest transports: hosting "on this device" uses BroadcastChannel, so
// joiners must be another window/tab of AnF on the same device/browser.
// Real LAN play uses the zero-dependency server in scripts/games/
// game-server.mjs on one computer on the Wi-Fi — enter its ws:// address.
// There is no internet multiplayer and none is claimed. The host (or the
// LAN server) runs the authoritative tick; guests send inputs and render
// the host's snapshots, so the winner receipt is the same everywhere.
export function createGameArenaPanel(capture: (md: string) => Promise<void>, notify: (t: string) => void) {
  const status = h('p', {class: 'hint game-status', role: 'status', text: 'Describe a game, then host it. Example: "make a 4 player space collect game to 10 with 4 walls".'});
  const command = h('input', {class: 'game-command', 'aria-label': 'Describe your game', placeholder: 'make a 4 player space collect game to 10', style: 'flex:1;min-width:200px'});
  const nameInput = h('input', {class: 'game-name', 'aria-label': 'Your player name', value: 'You', maxlength: 24, style: 'width:110px'});
  const codeInput = h('input', {class: 'game-code', 'aria-label': 'Lobby join code', placeholder: 'CODE', maxlength: 5, style: 'width:90px;text-transform:uppercase'});
  const serverInput = h('input', {class: 'game-server', 'aria-label': 'LAN server address', placeholder: 'ws://192.168.1.20:8787', style: 'flex:1;min-width:170px'});
  const canvas = h('canvas', {class: 'game-canvas', width: 640, height: 400, tabindex: 0,
    'aria-label': 'Game arena. Use arrow keys or W A S D to move.',
    style: 'width:100%;max-width:720px;height:auto;border-radius:12px;display:block;background:#12351f;touch-action:none'});
  const scoreboard = h('div', {class: 'game-scores', 'aria-label': 'Scores'});
  const receiptOut = h('pre', {class: 'game-receipt', hidden: true, style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  const leaderOut = h('div', {class: 'game-leaderboard', 'aria-label': 'Leaderboard'});
  const levelBox = h('textarea', {class: 'game-level-json', 'aria-label': 'Level JSON', rows: 4, style: 'width:100%', placeholder: 'Level JSON — export, edit, import. Or use the editor command below.'});
  const editCommand = h('input', {class: 'game-edit-command', 'aria-label': 'Level editor command', placeholder: 'add 4 walls, 12 orbs, bigger…', style: 'flex:1;min-width:180px'});

  let config: GameConfig = parseGameCommand('collect').config;
  let match: GameMatch | null = null;          // set when this window is host
  let view: GameState | null = null;           // latest state to render
  let myId = '';
  let code = '';
  let channel: BroadcastChannel | null = null; // same-device transport
  let socket: WebSocket | null = null;         // LAN transport
  let timer: ReturnType<typeof setInterval> | undefined;
  let frames: GameState[] = [];
  let lastReceipt: MatchReceipt | null = null;
  let lastReplay: Replay | null = null;
  let editMode = false;
  const keys = new Set<string>();
  let touchDir = {dx: 0, dy: 0};

  // --- Sound: WebAudio bleeps + soft ambient, on by default once the
  // player taps something (browsers require a gesture), mute always here.
  let audio: AudioContext | null = null, ambient: OscillatorNode | null = null, muted = false;
  const muteBtn = h('button', {type: 'button', class: 'game-mute', text: 'Sound: on', onclick: () => {
    muted = !muted; muteBtn.textContent = muted ? 'Sound: muted' : 'Sound: on';
    if (ambient) ambient.frequency.value = muted ? 0 : 110;
  }});
  function ensureAudio() {
    if (audio) { void audio.resume(); return; }
    try {
      audio = new AudioContext();
      ambient = audio.createOscillator(); ambient.type = 'sine'; ambient.frequency.value = muted ? 0 : 110;
      const gain = audio.createGain(); gain.gain.value = 0.015;
      ambient.connect(gain).connect(audio.destination); ambient.start();
    } catch { audio = null; }
  }
  function bleep(freq: number, dest?: AudioNode) {
    if (!audio || (muted && !dest)) return;
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = 'triangle'; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.12, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.18);
    osc.connect(gain).connect(dest ?? audio.destination);
    osc.start(); osc.stop(audio.currentTime + 0.2);
  }
  const eventFreq = (kind: string) => kind === 'orb' ? 880 : kind === 'tag' ? 520 : kind === 'hit' ? 180 : kind === 'win' ? 1320 : 440;

  // --- Leaderboard (this device only, labelled as such) ---
  const loadBoard = (): LeaderRow[] => { try { return JSON.parse(localStorage.getItem('anf-game-leaderboard') || '[]') as LeaderRow[]; } catch { return []; } };
  function renderBoard() {
    const rows = loadBoard();
    leaderOut.replaceChildren(h('h4', {text: 'Leaderboard (this device)'}),
      ...(rows.length ? rows.map((r, i) => h('p', {class: 'hint', text: `${i + 1}. ${r.name} — ${r.wins} wins / ${r.games} games · best ${r.bestScore}`}))
        : [h('p', {class: 'hint', text: 'No finished matches yet on this device.'})]));
  }

  function draw(state: GameState | null) {
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    if (canvas.width !== config.width) { canvas.width = config.width; canvas.height = config.height; }
    const theme = THEMES[config.theme];
    ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, config.width, config.height);
    ctx.fillStyle = theme.floor;
    for (let x = 0; x < config.width; x += 40) for (let y = 0; y < config.height; y += 40)
      if ((x + y) / 40 % 2 === 0) ctx.fillRect(x, y, 40, 40);
    ctx.fillStyle = theme.accent;
    for (const w of config.walls) ctx.fillRect(w.x, w.y, w.w, w.h);
    if (!state) {
      ctx.fillStyle = '#ffffff'; ctx.font = '600 20px system-ui';
      ctx.fillText(`${theme.label} ${config.template} — host or join to play`, 24, 44);
      return;
    }
    for (const orb of state.orbs) {
      ctx.fillStyle = theme.orb; ctx.beginPath(); ctx.arc(orb.x, orb.y, 9, 0, Math.PI * 2); ctx.fill();
    }
    for (const hz of state.hazards) {
      ctx.fillStyle = theme.hazard; ctx.beginPath();
      ctx.moveTo(hz.x, hz.y - 13); ctx.lineTo(hz.x + 12, hz.y + 10); ctx.lineTo(hz.x - 12, hz.y + 10);
      ctx.closePath(); ctx.fill();
    }
    for (const p of state.players) {
      ctx.globalAlpha = p.alive ? 1 : 0.3;
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, 14, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = p.id === myId ? '#ffffff' : 'rgba(0,0,0,.4)'; ctx.lineWidth = p.id === myId ? 3 : 1; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = '600 12px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(`${p.name} ${p.score}`, p.x, p.y - 20); ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }
    if (state.phase === 'finished') {
      const w = state.players.find(p => p.id === state.winnerId);
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, config.height / 2 - 44, config.width, 88);
      ctx.fillStyle = '#ffffff'; ctx.font = '700 30px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(`${w?.name ?? '—'} wins!`, config.width / 2, config.height / 2 + 10); ctx.textAlign = 'left';
    }
  }
  function renderScores(state: GameState) {
    scoreboard.replaceChildren(...[...state.players].sort((a, b) => b.score - a.score)
      .map(p => h('span', {class: 'game-score-chip', style: `margin-right:10px;color:${p.color}`,
        text: `${p.name}: ${p.score}${p.alive ? '' : ' (out)'}`})),
      h('span', {class: 'hint', text: ` · tick ${state.tick} · state ${stateHash(state)}`}));
  }
  let seenEvents = 0;
  function acceptState(state: GameState) {
    view = state; draw(state); renderScores(state);
    for (const e of state.events.slice(seenEvents)) bleep(eventFreq(e.kind));
    seenEvents = state.events.length;
    if (state.phase === 'finished' && match && !lastReceipt) finishAsHost();
  }
  function showReceipt(receipt: MatchReceipt, countOnBoard = true) {
    lastReceipt = receipt;
    receiptOut.hidden = false;
    receiptOut.textContent = receiptMarkdown(receipt);
    try { if (countOnBoard) localStorage.setItem('anf-game-leaderboard', JSON.stringify(applyReceiptToLeaderboard(loadBoard(), receipt))); } catch { /* storage full */ }
    renderBoard();
    status.textContent = `Match finished — ${receipt.winner} wins. Receipt below; replay and clip export are ready.`;
  }
  function finishAsHost() {
    if (!match) return;
    stopTimer();
    if (frames[frames.length - 1]?.tick !== match.state.tick) frames.push(match.snapshot());
    const receipt = match.receipt();
    lastReplay = {version: 1, config, code, frames, receipt};
    channel?.postMessage({type: 'receipt', receipt, replay: lastReplay});
    showReceipt(receipt);
  }
  function stopTimer() { if (timer) { clearInterval(timer); timer = undefined; } }

  function myDirection() {
    let dx = touchDir.dx, dy = touchDir.dy;
    if (keys.has('arrowleft') || keys.has('a')) dx -= 1;
    if (keys.has('arrowright') || keys.has('d')) dx += 1;
    if (keys.has('arrowup') || keys.has('w')) dy -= 1;
    if (keys.has('arrowdown') || keys.has('s')) dy += 1;
    return {dx, dy};
  }
  function sendInput() {
    const {dx, dy} = myDirection();
    if (match) match.setInput(myId, dx, dy);
    else if (channel) channel.postMessage({type: 'input', from: myId, dx, dy});
    else if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({type: 'input', dx, dy}));
  }

  function resetMatch() {
    stopTimer(); match = null; view = null; frames = []; lastReceipt = null; seenEvents = 0;
    receiptOut.hidden = true;
    channel?.close(); channel = null; socket?.close(); socket = null;
  }
  function hostOnDevice() {
    ensureAudio(); resetMatch();
    code = makeJoinCode(); myId = 'host-' + code;
    match = new GameMatch(config, code);
    match.addPlayer(myId, nameInput.value || 'Host');
    channel = new BroadcastChannel('anf-game-' + code);
    channel.onmessage = ev => {
      const msg = ev.data as {type: string; from?: string; name?: string; dx?: number; dy?: number};
      if (!match) return;
      if (msg.type === 'join' && msg.from) {
        try { match.addPlayer(msg.from, msg.name || 'Guest'); } catch (e) { channel?.postMessage({type: 'error', to: msg.from, message: String(e)}); return; }
        channel?.postMessage({type: 'joined', to: msg.from, config, state: match.snapshot()});
        acceptState(match.snapshot());
      } else if (msg.type === 'input' && msg.from) match.setInput(msg.from, msg.dx ?? 0, msg.dy ?? 0);
    };
    acceptState(match.snapshot());
    status.textContent = `Hosting on this device — lobby code ${code}. Friends open AnF in another window/tab on this same device and join with the code. For other devices on your Wi-Fi, use the LAN server below. Then tap Start match (bots fill empty seats).`;
    notify(`Game lobby ${code} open on this device.`);
  }
  function joinOnDevice() {
    ensureAudio(); resetMatch();
    code = codeInput.value.trim().toUpperCase();
    if (!code) { status.textContent = 'Type the lobby code first.'; return; }
    myId = 'guest-' + Math.random().toString(36).slice(2, 8);
    channel = new BroadcastChannel('anf-game-' + code);
    channel.onmessage = ev => {
      const msg = ev.data as {type: string; to?: string; config?: GameConfig; state?: GameState; receipt?: MatchReceipt; replay?: Replay; message?: string};
      if (msg.type === 'joined' && msg.to === myId && msg.config && msg.state) {
        config = msg.config; acceptState(msg.state);
        status.textContent = `Joined lobby ${code}. Waiting for the host to start — move with arrow keys / WASD or the touch pad.`;
      } else if (msg.type === 'state' && msg.state) acceptState(msg.state);
      else if (msg.type === 'receipt' && msg.receipt) { lastReplay = msg.replay ?? null; showReceipt(msg.receipt); }
      else if (msg.type === 'error' && msg.to === myId) status.textContent = msg.message ?? 'Could not join.';
    };
    channel.postMessage({type: 'join', from: myId, name: nameInput.value || 'Guest'});
    status.textContent = `Joining lobby ${code} on this device… if nothing happens, the host window must be open on this same device/browser.`;
  }
  function connectLan(create: boolean) {
    ensureAudio(); resetMatch();
    const url = serverInput.value.trim();
    if (!/^ws:\/\/[^/]+:8787\/?$/.test(url)) { status.textContent = 'Enter the LAN server address on port 8787, like ws://192.168.1.20:8787 (run scripts/games/game-server.mjs on one computer on your Wi-Fi; the app only allows that one LAN port out).'; return; }
    if (!create) code = codeInput.value.trim().toUpperCase();
    socket = new WebSocket(url);
    socket.onopen = () => socket?.send(JSON.stringify(create
      ? {type: 'create', config, name: nameInput.value || 'Host'}
      : {type: 'join', code, name: nameInput.value || 'Guest'}));
    socket.onmessage = ev => {
      const msg = JSON.parse(String(ev.data)) as {type: string; code?: string; playerId?: string; config?: GameConfig; state?: GameState; receipt?: MatchReceipt; replay?: Replay; message?: string};
      if (msg.type === 'created' || msg.type === 'joined') {
        code = msg.code ?? code; myId = msg.playerId ?? myId;
        if (msg.config) config = msg.config;
        if (msg.state) acceptState(msg.state);
        status.textContent = msg.type === 'created'
          ? `LAN lobby ${code} created on ${url}. Friends on the same Wi-Fi join with that server address + code. Tap Start match when ready (bots fill empty seats).`
          : `Joined LAN lobby ${code}. Waiting for the host to start.`;
      } else if (msg.type === 'state' && msg.state) acceptState(msg.state);
      else if (msg.type === 'receipt' && msg.receipt) { lastReplay = msg.replay ?? null; showReceipt(msg.receipt); }
      else if (msg.type === 'error') status.textContent = msg.message ?? 'Server error.';
    };
    socket.onerror = () => { status.textContent = `Could not reach ${url}. Is the LAN server running on that computer, same Wi-Fi?`; };
  }
  function startMatch() {
    ensureAudio();
    if (socket?.readyState === WebSocket.OPEN) { socket.send(JSON.stringify({type: 'start'})); return; }
    if (!match) { status.textContent = 'Host a lobby first (or join one — only the host starts).'; return; }
    match.start(true);
    frames = [match.snapshot()];
    acceptState(match.snapshot());
    channel?.postMessage({type: 'state', state: match.snapshot()});
    status.textContent = 'Match running — move with arrow keys / WASD or the touch pad. First to the target, or highest when time ends.';
    canvas.focus();
    stopTimer();
    timer = setInterval(() => {
      if (!match) return;
      sendInput();
      match.tick();
      if (match.state.tick % 2 === 0) frames.push(match.snapshot());
      acceptState(match.snapshot());
      channel?.postMessage({type: 'state', state: match.snapshot()});
    }, 50);
  }

  // --- Replay + clip export (clip always carries a sound track) ---
  function playReplay(onFrame?: (s: GameState) => void, done?: () => void) {
    if (!lastReplay) { status.textContent = 'Finish a match first — then its replay can play and export.'; return; }
    config = lastReplay.config;
    let i = 0, seen = 0;
    const step = () => {
      if (!lastReplay || i >= lastReplay.frames.length) { done?.(); return; }
      const frame = lastReplay.frames[i++];
      draw(frame); renderScores(frame); onFrame?.(frame);
      for (const e of frame.events.slice(seen)) bleep(eventFreq(e.kind));
      seen = frame.events.length;
      setTimeout(step, 100);
    };
    step();
  }
  function exportClip() {
    ensureAudio();
    if (!lastReplay || !audio) { status.textContent = 'Finish a match first — the clip exports its replay with sound.'; return; }
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      status.textContent = 'This browser cannot record a clip (no MediaRecorder). The replay JSON export below still works.';
      return;
    }
    const audioDest = audio.createMediaStreamDestination();
    const stream = new MediaStream([...canvas.captureStream(10).getVideoTracks(), ...audioDest.stream.getAudioTracks()]);
    const recorder = new MediaRecorder(stream, {mimeType: MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : undefined});
    const chunks: Blob[] = [];
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      const url = URL.createObjectURL(new Blob(chunks, {type: 'video/webm'}));
      const link = h('a', {href: url, download: `game-arena-${code || 'match'}.webm`, text: 'Download the clip (WebM, with sound)'});
      receiptOut.hidden = false; receiptOut.replaceChildren(link);
      status.textContent = 'Clip ready below — WebM with the game sound track included, never silent.';
    };
    recorder.start();
    status.textContent = 'Recording the replay with sound…';
    // Bleep into the recording as replay events pass, even if muted live:
    // an exported clip is never silent.
    let seen = 0;
    playReplay(frame => {
      for (const e of frame.events.slice(seen)) bleep(eventFreq(e.kind), audioDest);
      seen = frame.events.length;
    }, () => setTimeout(() => recorder.stop(), 250));
  }
  function download(name: string, text: string) {
    const url = URL.createObjectURL(new Blob([text], {type: 'application/json'}));
    const a = h('a', {href: url, download: name}); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  const btn = (label: string, action: () => void, cls = '') =>
    h('button', {type: 'button', class: cls, text: label, onclick: action});
  const pad = (label: string, dx: number, dy: number) => {
    const b = h('button', {type: 'button', class: 'game-pad', text: label, 'aria-label': `Move ${label}`,
      style: 'min-width:52px;min-height:52px;font-size:18px'});
    const on = (e: Event) => { e.preventDefault(); ensureAudio(); touchDir = {dx, dy}; sendInput(); };
    const off = () => { if (touchDir.dx === dx && touchDir.dy === dy) { touchDir = {dx: 0, dy: 0}; sendInput(); } };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off);
    return b;
  };
  canvas.addEventListener('click', ev => {
    if (!editMode) { canvas.focus(); return; }
    const rect = canvas.getBoundingClientRect();
    const x = Math.round((ev.clientX - rect.left) / rect.width * config.width) - 40;
    const y = Math.round((ev.clientY - rect.top) / rect.height * config.height) - 7;
    config = {...config, walls: [...config.walls, {x, y, w: 80, h: 14}]};
    draw(view);
    status.textContent = `Wall added (${config.walls.length} total). Host a new lobby to play this level.`;
  });
  document.addEventListener('keydown', e => {
    const target = e.target as HTMLElement | null;
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
    const key = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd'].includes(key) && view?.phase === 'playing') {
      keys.add(key); sendInput(); e.preventDefault();
    }
  });
  document.addEventListener('keyup', e => { keys.delete(e.key.toLowerCase()); sendInput(); });
  // Guests on either transport push input steadily so held keys keep moving.
  setInterval(() => { if (!match && view?.phase === 'playing') sendInput(); }, 100);

  const panel = h('details', {class: 'game-arena-panel'},
    h('summary', {text: 'Game Arena — make a multiplayer game by command'}),
    h('p', {class: 'hint', text: 'Templates: collect orbs, dodge hazards, arena tag. Themes: meadow, space, ocean, neon. Bots fill empty seats. Same-device hosting joins other AnF windows on this device; LAN play needs the game server script on one computer on your Wi-Fi. No internet multiplayer.'}),
    h('div', {class: 'row'}, command, btn('Build game', () => {
      ensureAudio();
      const built = parseGameCommand(command.value || 'collect');
      config = built.config; resetMatch(); draw(null);
      status.textContent = `Built: ${built.summary}. Now host it or join a lobby.`;
    }, 'game-build')),
    h('div', {class: 'row'}, h('label', {text: 'Name '}, nameInput),
      btn('Host on this device', hostOnDevice, 'game-host'),
      codeInput, btn('Join code', joinOnDevice, 'game-join'),
      btn('Start match', startMatch, 'game-start'), muteBtn),
    h('div', {class: 'row'}, serverInput,
      btn('Create on LAN server', () => connectLan(true), 'game-lan-create'),
      btn('Join via LAN server', () => connectLan(false), 'game-lan-join')),
    canvas, scoreboard, status,
    h('div', {class: 'row', 'aria-label': 'Touch pad'}, pad('◀', -1, 0), pad('▲', 0, -1), pad('▼', 0, 1), pad('▶', 1, 0)),
    receiptOut,
    h('div', {class: 'row'},
      btn('Save receipt to log', () => { if (lastReceipt) void capture(receiptMarkdown(lastReceipt)).then(() => notify('Game receipt saved to today’s log.')); else status.textContent = 'Finish a match first.'; }),
      btn('Watch replay', () => { ensureAudio(); playReplay(); }, 'game-replay'),
      btn('Export clip with sound', exportClip, 'game-clip'),
      btn('Export replay JSON', () => { if (lastReplay) download(`game-arena-replay-${code || 'match'}.json`, replayToJson(lastReplay)); else status.textContent = 'Finish a match first.'; }),
      btn('Import replay', () => {
        try { lastReplay = replayFromJson(levelBox.value); config = lastReplay.config; showReceipt(lastReplay.receipt, false); draw(lastReplay.frames[lastReplay.frames.length - 1]); status.textContent = 'Replay imported — Watch replay or Export clip.'; }
        catch (e) { status.textContent = `Replay import failed: ${String(e)} (paste replay JSON in the box below).`; }
      })),
    leaderOut,
    h('h4', {text: 'Level editor'}),
    h('div', {class: 'row'}, editCommand, btn('Apply edit', () => {
      const edited = applyLevelCommand(config, editCommand.value);
      config = edited.config; resetMatch(); draw(null);
      status.textContent = `Level edited: ${edited.note}. Host a new lobby to play it.`;
    }, 'game-edit-apply'),
    btn('Tap-to-place walls: off', function (this: HTMLButtonElement) {
      editMode = !editMode; this.textContent = `Tap-to-place walls: ${editMode ? 'on — tap the arena' : 'off'}`;
    }, 'game-edit-mode')),
    levelBox,
    h('div', {class: 'row'},
      btn('Export level JSON', () => { levelBox.value = levelToJson(config); }),
      btn('Import level JSON', () => {
        try { config = levelFromJson(levelBox.value); resetMatch(); draw(null); status.textContent = 'Level imported. Host a lobby to play it.'; }
        catch (e) { status.textContent = `Level import failed: ${String(e)}`; }
      })));
  draw(null); renderBoard();
  return panel;
}
