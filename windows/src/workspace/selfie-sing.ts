/**
 * Selfie Sing: record yourself singing along with the playing track.
 * Camera + microphone stay on this device; the clip is shared through the
 * OS share sheet or downloaded — never uploaded by AnF. Original slice.
 */
import { h } from '../views/dom';

export function openSelfieSing(trackTitle: string, report: (text: string) => void): void {
  const dialog = h('dialog', { class: 'music-dialog', 'aria-label': 'Selfie Sing' });
  const status = h('p', { role: 'status', text: 'Camera is off until you press Start camera.' });
  const video = h('video', { autoplay: true, muted: true, playsInline: true, style: 'width:100%;max-width:480px;border-radius:12px;background:#111' }) as HTMLVideoElement;
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let closed = false;
  let wantShare = false;
  const chunks: Blob[] = [];

  const stopTracks = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; };
  const close = () => { closed = true; wantShare = false; chunks.length = 0; if (recorder && recorder.state !== 'inactive') recorder.stop(); stopTracks(); dialog.close(); dialog.remove(); };

  const startBtn = h('button', { text: 'Start camera', type: 'button', onclick: () => void (async () => {
    if (!navigator.mediaDevices?.getUserMedia) { status.textContent = 'This device does not offer a camera to AnF.'; return; }
    startBtn.disabled = true;
    try {
      const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true });
      if (closed) { got.getTracks().forEach((t) => t.stop()); return; }
      stream = got;
      video.srcObject = stream;
      status.textContent = 'Camera on. Press Record, sing along' + (trackTitle ? ' with “' + trackTitle + '”' : '') + ', then Stop & share.';
      startBtn.disabled = true; recordBtn.disabled = false;
    } catch { if (!closed) { startBtn.disabled = false; status.textContent = 'Camera or microphone permission was refused — nothing was recorded.'; } }
  })() });
  const recordBtn = h('button', { text: 'Record', type: 'button', disabled: true, onclick: () => {
    if (!stream || typeof MediaRecorder === 'undefined') { status.textContent = 'Recording is not available on this device.'; return; }
    chunks.length = 0;
    const mime = ['video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'].find((m) => MediaRecorder.isTypeSupported(m));
    recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => { if (wantShare && !closed) void shareClip(); else chunks.length = 0; };
    recorder.start();
    status.textContent = 'Recording… sing! Press Stop & share when done.';
    recordBtn.disabled = true; stopBtn.disabled = false;
  } });
  const stopBtn = h('button', { text: 'Stop & share', type: 'button', disabled: true, onclick: () => {
    stopBtn.disabled = true; wantShare = true;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  } });

  async function shareClip(): Promise<void> {
    stopTracks();
    if (!chunks.length) { status.textContent = 'Nothing was recorded.'; return; }
    const type = chunks[0].type || 'video/webm';
    const ext = type.includes('mp4') ? 'mp4' : 'webm';
    const file = new File([new Blob(chunks, { type })], 'selfie-sing.' + ext, { type });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    try {
      if (nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: 'Selfie Sing' });
        status.textContent = 'Clip shared. It was recorded and kept on this device until you shared it.';
        report('Selfie Sing clip shared.');
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url; a.download = file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        status.textContent = 'No share sheet here, so the clip downloaded as ' + file.name + '. Share it from your files.';
        report('Selfie Sing clip downloaded.');
      }
    } catch { status.textContent = 'Sharing was cancelled — the clip was not sent anywhere.'; }
  }

  dialog.append(
    h('h3', { text: 'Selfie Sing' }),
    h('p', { text: 'Record a selfie video singing along. It stays on this device until you share or download it.' }),
    video, status,
    h('div', { class: 'row', style: 'gap:8px;margin-top:12px' }, startBtn, recordBtn, stopBtn,
      h('button', { text: 'Close', type: 'button', onclick: close })),
  );
  dialog.addEventListener('cancel', close);
  document.body.append(dialog);
  dialog.showModal();
}
