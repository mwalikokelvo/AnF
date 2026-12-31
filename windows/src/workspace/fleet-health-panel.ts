import { h } from '../views/dom';
import {
  checkFleetHealth, fleetReceiptToMarkdown, parseFleetRoster,
  syntheticFleetRoster, type FleetReceipt,
} from '../../../shared/domain/fleet-health';

// Dashboard panel: paste a bot roster JSON snapshot, get verdicts and an
// exportable receipt. Local only — nothing is fetched, no fleet or account
// is contacted, and unknown fields in the paste are dropped by the parser.
export function createFleetHealthPanel(
  capture: (md: string) => Promise<void>, notify: (text: string) => void,
) {
  const input = h('textarea', {
    'aria-label': 'Bot roster JSON', rows: 6, maxlength: 200000,
    placeholder: 'Paste roster JSON: [{"name":"Master","model":"auto:mausbot","workspacePath":"bots/master","promptChars":4200,"skillsCount":0,"briefAck":true,"appsLocked":true,"routine":{"cron":"48 6 * * *","tz":"America/Chicago","nextRun":"…"},"lastRunStatus":"completed"}]',
  });
  const output = h('div', { class: 'fleet-health-output', role: 'status' });
  let receipt: FleetReceipt | null = null;
  let checkedText: string | null = null;
  const clearReceipt = () => {
    receipt = null;
    checkedText = null;
    exportBtn.disabled = true;
    saveBtn.disabled = true;
  };

  const render = (r: FleetReceipt) => {
    output.replaceChildren(
      h('p', { text: r.summary }),
      ...r.bots.map((b) => h('p', { class: 'hint', text:
        `${b.name} · ${b.verdict} · ${b.model} · ACK ${b.briefAck ? 'yes' : 'NO'} · ` +
        `skills ${b.skillsCount} · apps ${b.appsLocked ? 'locked' : 'UNLOCKED'} · ` +
        `last run ${b.lastRunStatus}` +
        (b.routine ? ` · ${b.routine.cron} ${b.routine.tz} next ${b.routine.paused ? 'paused' : (b.routine.nextRun ?? 'none')}` : ' · no routine') +
        (b.issues.length ? ` — ${b.issues.join('; ')}` : ''),
      })),
    );
  };
  const check = (text: string) => {
    try {
      receipt = checkFleetHealth(parseFleetRoster(text),
        { now: new Date().toISOString() });
      render(receipt);
      checkedText = text;
      exportBtn.disabled = false;
      saveBtn.disabled = false;
    } catch (e) {
      clearReceipt();
      output.replaceChildren(h('p', { text: String(e).replace(/^Error: /, '') }));
    }
  };

  const sampleBtn = h('button', { type: 'button', text: 'Load synthetic 14-bot roster' });
  sampleBtn.addEventListener('click', () => {
    const roster = syntheticFleetRoster(new Date().toISOString());
    input.value = JSON.stringify(roster, null, 2);
    check(input.value);
  });
  const checkBtn = h('button', { type: 'button', text: 'Check fleet health' });
  checkBtn.addEventListener('click', () => check(input.value));
  const exportBtn = h('button', { type: 'button', text: 'Export receipt (.md)', disabled: true });
  exportBtn.addEventListener('click', () => {
    if (!receipt || checkedText !== input.value) { notify('Check the current snapshot first — no current receipt.'); return; }
    const blob = new Blob([fleetReceiptToMarkdown(receipt)],
      { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    h('a', { href: url, download: 'fleet-health-receipt.md' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    notify('Fleet health receipt exported.');
  });
  const saveBtn = h('button', { type: 'button', text: "Save receipt to today's log", disabled: true });
  saveBtn.addEventListener('click', () => {
    if (!receipt || checkedText !== input.value) { notify('Check the current snapshot first — no current receipt.'); return; }
    void capture('\n\n' + fleetReceiptToMarkdown(receipt))
      .then(() => notify("Fleet health receipt saved to today's log."))
      .catch((e) => notify(String(e)));
  });

  input.addEventListener('input', () => {
    clearReceipt();
    output.replaceChildren(h('p', { text: 'Snapshot changed — check again for a current receipt.' }));
  });

  return h('details', { class: 'fleet-health-panel' },
    h('summary', { text: 'Bot fleet health receipt' }),
    h('p', { class: 'hint fleet-health-limits', text:
      'Snapshot only: paste a roster JSON and AnF judges that paste locally — ' +
      'no live fleet, network, or account is contacted, and fields outside the ' +
      'roster shape (tokens, keys, webhook URLs) are dropped, never kept. ' +
      'Snapshot labels are not verified: missing numeric or yes/no fields may display as 0 or no. ' +
      'Unknown entries cannot establish current health. ' +
      'Verdicts: healthy, stale-path, wrong-tz (expects America/Chicago), ' +
      'no-ACK, oversized-prompt, needs-attention.' }),
    input,
    h('div', { class: 'row' }, sampleBtn, checkBtn, exportBtn, saveBtn),
    output,
  );
}
