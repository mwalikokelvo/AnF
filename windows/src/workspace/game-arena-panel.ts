import {h} from '../views/dom';
import {
  GameMatch, THEMES, applyLevelCommand, applyReceiptToLeaderboard,
  defaultConfig, isPrivateLanGameUrl, levelFromJson, levelToJson,
  makeJoinCode, parseGameCommand, pushFrame, receiptKey, receiptMarkdown,
  replayFromJson, replayHasEvents, replayToJson, stateHash, validateLeaderboard,
  validateReceipt, validateState,
  type GameConfig, type GameState, type LeaderRow, type MatchReceipt, type Replay,
} from '../../../shared/domain/game-arena';

// Game Arena: say what game you want, it builds from original templates
// (collect / dodge / arena), bots fill empty seats, and friends can join.
// Honest transports: hosting "on this device" uses BroadcastChannel, so
// joiners must be another window/tab of AnF on the same device/browser.
// Real LAN play uses the zero-dependency server in scripts/games/
// game-server.mjs on one computer on the Wi-Fi — enter its ws:// address.
// There is no internet multiplayer and none is claimed: the panel only
// connects to private/LAN addresses on the game port (checked before
// connecting; CSP scopes the port, this check scopes the address).
// CSP note: connect-src carries ws://*:8787 because LAN join needs a
// user-entered private IP and CSP host-sources cannot express private
// CIDR ranges (10/8, 172.16/12, 192.168/16, fc00::/7, fe80::/10) —
// the wildcard is narrowed as far as the platform allows (ws scheme,
// game port only, connect-src only), and the strict parsed-private-IP
// check in isPrivateLanGameUrl gates every connect before the socket
// is created. No other code path opens a WebSocket.
// The host (or the LAN server) runs the authoritative tick; guests send
// inputs and render the host's snapshots, so the winner receipt is the
// same everywhere. Server/peer state is validated before it renders.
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
  let hostTickWanted = false; // host tick runs only while visible
  let frames: GameState[] = [];
  let lastReceipt: MatchReceipt | null = null;
  let countedReceiptKey = '';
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
  const loadBoard = (): LeaderRow[] => {
    try { return validateLeaderboard(JSON.parse(localStorage.getItem('anf-game-leaderboard') || '[]')); }
    catch { return []; }
  };
  function renderBoard() {
    const rows = loadBoard();
    leaderOut.replaceChildren(h('h4', {text: 'Leaderboard (this device)'}),
      ...(rows.length ? rows.map((r, i) => h('p', {class: 'hint', text: `${i + 1}. ${r.name} — ${r.wins} wins / ${r.games} games · best ${r.bestScore}`}))
        : [h('p', {class: 'hint', text: 'No finished matches yet on this device.'})]));
  }

  // cfg defaults to the player's built level; replay passes the
  // replay's own config so watching/importing never overwrites it.
  function draw(state: GameState | null, cfg: GameConfig = config) {
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    if (canvas.width !== cfg.width) { canvas.width = cfg.width; canvas.height = cfg.height; }
    const theme = THEMES[cfg.theme];
    ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, cfg.width, cfg.height);
    ctx.fillStyle = theme.floor;
    for (let x = 0; x < cfg.width; x += 40) for (let y = 0; y < cfg.height; y += 40)
      if ((x + y) / 40 % 2 === 0) ctx.fillRect(x, y, 40, 40);
    ctx.fillStyle = theme.accent;
    for (const w of cfg.walls) ctx.fillRect(w.x, w.y, w.w, w.h);
    if (!state) {
      ctx.fillStyle = '#ffffff'; ctx.font = '600 20px system-ui';
      ctx.fillText(`${theme.label} ${cfg.template} — host or join to play`, 24, 44);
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
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, cfg.height / 2 - 44, cfg.width, 88);
      ctx.fillStyle = '#ffffff'; ctx.font = '700 30px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(`${w?.name ?? '—'} wins!`, cfg.width / 2, cfg.height / 2 + 10); ctx.textAlign = 'left';
    }
  }
  function renderScores(state: GameState) {
    scoreboard.replaceChildren(...[...state.players].sort((a, b) => b.score - a.score)
      .map(p => h('span', {class: 'game-score-chip', style: `margin-right:10px;color:${p.color}`,
        text: `${p.name}: ${p.score}${p.alive ? '' : ' (out)'}`})),
      h('span', {class: 'hint', text: ` · tick ${state.tick} · state ${stateHash(state)}`}));
  }
  let seenEventSeq = 0;
  function acceptState(state: GameState) {
    view = state; draw(state); renderScores(state); syncInputTimer();
    for (const e of state.events) if (e.seq > seenEventSeq) bleep(eventFreq(e.kind));
    seenEventSeq = Math.max(seenEventSeq, ...state.events.map(e => e.seq), 0);
    if (state.phase === 'finished' && match && !lastReceipt) finishAsHost();
  }
  // Untrusted state (LAN server / peer window) is validated first.
  function acceptWireState(raw: unknown): boolean {
    const state = validateState(raw);
    if (!state) { status.textContent = 'Ignored an invalid game state from the host/server.'; return false; }
    acceptState(state);
    return true;
  }
  function showReceipt(receipt: MatchReceipt, countOnBoard = true) {
    // The same receipt arriving twice (host + server, replay import,
    // or another AnF window on this device sharing localStorage) is
    // counted once on this device's leaderboard: counted keys persist
    // in localStorage, checked and recorded in the same synchronous
    // step as the board update, so a second window sees the key.
    let count = countOnBoard;
    if (count && receiptKey(receipt) === countedReceiptKey) count = false;
    if (count) {
      countedReceiptKey = receiptKey(receipt);
      try {
        const counted: string[] = JSON.parse(
          localStorage.getItem('anf-game-counted-receipts') || '[]');
        if (Array.isArray(counted) && counted.includes(countedReceiptKey)) {
          count = false;
        } else {
          const next = [...(Array.isArray(counted) ? counted : []),
            countedReceiptKey].slice(-50);
          localStorage.setItem('anf-game-counted-receipts', JSON.stringify(next));
          localStorage.setItem('anf-game-leaderboard',
            JSON.stringify(applyReceiptToLeaderboard(loadBoard(), receipt)));
        }
      } catch { /* storage full/blocked: shown, not counted */ }
    }
    lastReceipt = receipt;
    receiptOut.hidden = false;
    receiptOut.textContent = receiptMarkdown(receipt);
    renderBoard();
    status.textContent = `Match finished — ${receipt.winner} wins. Receipt below; replay and clip export are ready.`;
  }
  function validReplay(raw: unknown): Replay | null {
    try { return raw ? replayFromJson(JSON.stringify(raw)) : null; } catch { return null; }
  }
  function finishAsHost() {
    if (!match) return;
    hostTickWanted = false;
    stopTimer();
    if (frames[frames.length - 1]?.tick !== match.state.tick) pushFrame(frames, match.snapshot());
    const receipt = match.receipt();
    lastReplay = {version: 1, config, code, frames, receipt};
    channel?.postMessage({type: 'receipt', receipt, replay: lastReplay});
    showReceipt(receipt);
  }
  function stopTimer() { if (timer) { clearInterval(timer); timer = undefined; } }
  // Host tick (50 ms): runs only while the panel is visible. Hiding the
  // window pauses the match clock instead of ticking unseen; showing it
  // resumes the same match (no catch-up burst).
  function startHostTimer() {
    stopTimer();
    if (!hostTickWanted || document.hidden || !panel.open) return;
    timer = setInterval(() => {
      if (!match) return;
      sendInput();
      match.tick();
      if (match.state.tick % 2 === 0) pushFrame(frames, match.snapshot());
      acceptState(match.snapshot());
      channel?.postMessage({type: 'state', state: match.snapshot()});
    }, 50);
  }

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
    hostTickWanted = false;
    stopTimer(); match = null; view = null; frames = []; lastReceipt = null; seenEventSeq = 0;
    keys.clear(); syncInputTimer();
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
      if (msg.type === 'join' && typeof msg.from === 'string') {
        try { match.addPlayer(msg.from.slice(0, 64), String(msg.name ?? 'Guest')); } catch (e) { channel?.postMessage({type: 'error', to: msg.from, message: String(e)}); return; }
        channel?.postMessage({type: 'joined', to: msg.from, config, state: match.snapshot()});
        acceptState(match.snapshot());
      } else if (msg.type === 'input' && typeof msg.from === 'string'
          && match.state.players.some(p => p.id === msg.from)) {
        match.setInput(msg.from, Number.isFinite(msg.dx) ? msg.dx! : 0, Number.isFinite(msg.dy) ? msg.dy! : 0);
      } else if (msg.type === 'leave' && typeof msg.from === 'string') {
        const seat = match.state.players.find(p => p.id === msg.from);
        if (seat && match.state.phase === 'playing') seat.bot = true; // bot takes the seat
        status.textContent = 'A guest left; a bot took their seat.';
      }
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
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'joined' && msg.to === myId && msg.state) {
        config = defaultConfig(msg.config);
        if (acceptWireState(msg.state)) {
          canvas.focus();
          status.textContent = `Joined lobby ${code}. Waiting for the host to start — move with arrow keys / WASD or the touch pad.`;
        }
      } else if (msg.type === 'state') acceptWireState(msg.state);
      else if (msg.type === 'receipt') {
        const receipt = validateReceipt(msg.receipt);
        if (receipt) { lastReplay = validReplay(msg.replay); showReceipt(receipt); }
      } else if (msg.type === 'error' && msg.to === myId) status.textContent = String(msg.message ?? 'Could not join.').slice(0, 200);
    };
    channel.postMessage({type: 'join', from: myId, name: nameInput.value || 'Guest'});
    status.textContent = `Joining lobby ${code} on this device… if nothing happens, the host window must be open on this same device/browser.`;
  }
  function connectLan(create: boolean) {
    ensureAudio(); resetMatch();
    const url = serverInput.value.trim();
    if (!isPrivateLanGameUrl(url)) { status.textContent = 'Enter a private/LAN server address on port 8787, like ws://192.168.1.20:8787 (run scripts/games/game-server.mjs on one computer on your Wi-Fi). Public internet addresses are refused.'; return; }
    if (!create) code = codeInput.value.trim().toUpperCase();
    socket = new WebSocket(url);
    socket.onopen = () => socket?.send(JSON.stringify(create
      ? {type: 'create', config, name: nameInput.value || 'Host'}
      : {type: 'join', code, name: nameInput.value || 'Guest'}));
    socket.onmessage = ev => {
      let msg: {type: string; code?: string; playerId?: string; config?: GameConfig; state?: GameState; receipt?: MatchReceipt; replay?: Replay; message?: string};
      try { msg = JSON.parse(String(ev.data)); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'created' || msg.type === 'joined') {
        code = String(msg.code ?? code).slice(0, 12); myId = String(msg.playerId ?? myId).slice(0, 64);
        config = defaultConfig(msg.config);
        if (msg.state) acceptWireState(msg.state);
        canvas.focus();
        status.textContent = msg.type === 'created'
          ? `LAN lobby ${code} created on ${url}. Friends on the same Wi-Fi join with that server address + code. Tap Start match when ready (bots fill empty seats).`
          : `Joined LAN lobby ${code}. Waiting for the host to start.`;
      } else if (msg.type === 'state') acceptWireState(msg.state);
      else if (msg.type === 'receipt') {
        const receipt = validateReceipt(msg.receipt);
        if (receipt) { lastReplay = validReplay(msg.replay); showReceipt(receipt); }
      } else if (msg.type === 'host-left') status.textContent = String(msg.message ?? 'Host left.').slice(0, 200);
      else if (msg.type === 'left') status.textContent = 'Left the lobby.';
      else if (msg.type === 'error') status.textContent = String(msg.message ?? 'Server error.').slice(0, 200);
    };
    socket.onerror = () => { status.textContent = `Could not reach ${url}. Is the LAN server running on that computer, same Wi-Fi?`; };
    socket.onclose = ev => {
      if (socket) status.textContent = `LAN connection closed${ev.code ? ` (code ${ev.code})` : ''}. Host or join again to keep playing.`;
      socket = null;
    };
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
    hostTickWanted = true;
    startHostTimer();
  }

  function rematch() {
    ensureAudio();
    if (socket?.readyState === WebSocket.OPEN) { socket.send(JSON.stringify({type: 'rematch'})); status.textContent = 'Rematch requested — only the host can start it.'; return; }
    if (!match) { status.textContent = 'Only the host can start a rematch.'; return; }
    stopTimer();
    match.resetForRematch();
    frames = []; lastReceipt = null; seenEventSeq = 0; receiptOut.hidden = true;
    channel?.postMessage({type: 'state', state: match.snapshot()});
    startMatch();
  }
  function leave() {
    if (channel && !match) channel.postMessage({type: 'leave', from: myId});
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({type: 'leave'}));
    const wasHost = !!match;
    resetMatch(); draw(null); renderBoard();
    status.textContent = wasHost
      ? 'Lobby stopped. Host a new one any time.'
      : 'Left the lobby. Join again with a code any time.';
  }

  // --- Replay + clip export (clip always carries a sound track) ---
  function playReplay(onFrame?: (s: GameState) => void, done?: () => void) {
    if (!lastReplay) { status.textContent = 'Finish a match first — then its replay can play and export.'; return; }
    // Draw with the replay's config; the built level stays untouched.
    const replayConfig = lastReplay.config;
    if (!replayHasEvents(lastReplay)) {
      status.textContent = 'Eventless replay (no events were recorded) — frames play without event sounds.';
    }
    let i = 0, seen = 0;
    const step = () => {
      if (!lastReplay || i >= lastReplay.frames.length) { done?.(); return; }
      const frame = lastReplay.frames[i++];
      draw(frame, replayConfig); renderScores(frame); onFrame?.(frame);
      for (const e of frame.events) if (e.seq > seen) bleep(eventFreq(e.kind));
      seen = Math.max(seen, ...frame.events.map(e => e.seq), 0);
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
      for (const e of frame.events) if (e.seq > seen) bleep(eventFreq(e.kind), audioDest);
      seen = Math.max(seen, ...frame.events.map(e => e.seq), 0);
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
    if (config.walls.length >= 60) { status.textContent = 'Wall limit reached (60). Clear walls in the editor to add more.'; return; }
    config = defaultConfig({...config, walls: [...config.walls, {x, y, w: 80, h: 14}]});
    draw(view);
    status.textContent = `Wall added (${config.walls.length} total). Host a new lobby to play this level.`;
  });
  const keyAbort = new AbortController();
  // Movement keys are intercepted only while this panel is open and
  // on screen and focus is inside it — a collapsed/hidden panel or
  // typing elsewhere in the app must never lose WASD/arrows to a game.
  const panelActive = () => panel.isConnected && panel.open && !document.hidden
    && panel.contains(document.activeElement);
  document.addEventListener('keydown', e => {
    const target = e.target as HTMLElement | null;
    if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
        || target.isContentEditable)) return;
    const key = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd'].includes(key)
        && view?.phase === 'playing' && panelActive()) {
      keys.add(key); sendInput(); e.preventDefault();
    }
  }, {signal: keyAbort.signal});
  document.addEventListener('keyup', e => {
    if (keys.delete(e.key.toLowerCase())) sendInput();
  }, {signal: keyAbort.signal});
  // Guests on either transport push input steadily so held keys keep
  // moving — but the timer exists only while a guest match is actually
  // playing in a visible, open panel; it is created/stopped by
  // syncInputTimer on every state change, never left running in the
  // lobby, after leave/finish, or while hidden/collapsed.
  let inputTimer: ReturnType<typeof setInterval> | undefined;
  function syncInputTimer() {
    const wanted = !match && view?.phase === 'playing' && !document.hidden
      && panel.isConnected && panel.open;
    if (!wanted) {
      if (inputTimer) { clearInterval(inputTimer); inputTimer = undefined; }
      return;
    }
    if (!inputTimer) inputTimer = setInterval(sendInput, 100);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopTimer(); keys.clear(); }
    else startHostTimer();
    syncInputTimer();
  }, {signal: keyAbort.signal});

  const panel = h('details', {class: 'game-arena-panel'},
    h('summary', {text: 'Game Arena — make a multiplayer game by command'}),
    h('p', {class: 'hint', text: 'Templates: collect orbs, dodge hazards, arena tag. Themes: meadow, space, ocean, neon. Bots fill empty seats. Same-device hosting joins other AnF windows on this device; LAN play needs the game server script on one computer on your Wi-Fi; the panel only connects to private/LAN addresses on the game port. No internet multiplayer.'}),
    h('div', {class: 'row'}, command, btn('Build game', () => {
      ensureAudio();
      const built = parseGameCommand(command.value || 'collect');
      config = built.config; resetMatch(); draw(null);
      status.textContent = `Built: ${built.summary}. Now host it or join a lobby.`;
    }, 'game-build')),
    h('div', {class: 'row'}, h('label', {text: 'Name '}, nameInput),
      btn('Host on this device', hostOnDevice, 'game-host'),
      codeInput, btn('Join code', joinOnDevice, 'game-join'),
      btn('Start match', startMatch, 'game-start'),
      btn('Rematch', rematch, 'game-rematch'),
      btn('Leave / stop', leave, 'game-leave'), muteBtn),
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
        try { lastReplay = replayFromJson(levelBox.value); showReceipt(lastReplay.receipt, false); draw(lastReplay.frames[lastReplay.frames.length - 1], lastReplay.config); status.textContent = 'Replay imported — Watch replay or Export clip. Your built level is unchanged.'; }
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
  panel.addEventListener('toggle', () => {
    if (!panel.open) { keys.clear(); stopTimer(); }
    else startHostTimer();
    syncInputTimer();
  });
  draw(null); renderBoard();
  // Remove global listeners/timers when the panel leaves the page.
  new MutationObserver((_, observer) => {
    if (!panel.isConnected) {
      keyAbort.abort();
      clearInterval(inputTimer); inputTimer = undefined; keys.clear();
      stopTimer();
      channel?.close(); socket?.close();
      observer.disconnect();
    }
  }).observe(document.body, {childList: true, subtree: true});
  return panel;
}
