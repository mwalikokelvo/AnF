/**
 * Offer & connector truth check (dashboard, Home on phone + desktop).
 * The user types their own open-source numbers, optionally pastes an
 * MCP connector address and a one-prompt multi-app chain, and gets a
 * plain verdict plus a receipt for today's log. Nothing is submitted,
 * connected, called, sent or spent; no credential is stored.
 */
import { h } from '../views/dom';
import {
  OFFER_CLAIMS, assessOssOffer, checkConnectorUrl, offerReceipt,
  planChain, type ChainStep, type ConnectorCheck, type OssProfile,
} from './offer-connector-truth';

export function createOfferConnectorPanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
) {
  const out = h('pre', { class: 'review-output offer-connector-output', hidden: true });
  const status = h('p', { role: 'status', class: 'hint' });
  let lastReceipt = '';
  let saving = false;

  const numField = (label: string) => {
    const input = h('input', {
      type: 'number', min: 0, step: 'any', class: 'review-input',
      'aria-label': label, placeholder: '0',
    });
    return { input, row: h('label', {}, label + ' ', input) };
  };
  const checkField = (label: string) => {
    const input = h('input', { type: 'checkbox', 'aria-label': label });
    return { input, row: h('label', {}, input, ' ' + label) };
  };

  const dependents = numField('Dependent repositories (all maintained projects)');
  const packages = numField('Dependent packages');
  const downloads = numField('Monthly downloads (all registries)');
  const externalPrs = numField('PRs merged into repos you do not own, last 12 months');
  const contributors = numField('Unique external contributors merged on one repo, 12 months');
  const openssf = numField('OpenSSF criticality score (0 if unknown)');
  const accountYears = numField('GitHub account age, years');
  const foundation = checkField('Listed committer/maintainer of a recognised foundation or language project');
  const active = checkField('Public open-source activity in the last 90 days');
  const osi = checkField('Maintain/contribute to an OSI-licensed project (MIT, Apache 2.0, …)');
  const ecosystem = checkField('Maintain something the ecosystem depends on, below the numeric bars');

  const connectorUrl = h('input', {
    type: 'url', class: 'review-input',
    'aria-label': 'MCP connector address to check (checked locally, never called)',
    placeholder: 'Optional: paste an MCP connector address to check it',
  });
  const chain = h('input', {
    type: 'text', class: 'review-input',
    'aria-label': 'One-prompt multi-app chain to split into proposed steps',
    placeholder: 'Optional: post my reel, email my list, boost it with ads',
  });

  const value = (f: { input: HTMLInputElement }) => {
    const n = Number(f.input.value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  const runCheck = () => {
    const profile: OssProfile = {
      dependentRepos: value(dependents),
      dependentPackages: value(packages),
      monthlyDownloads: value(downloads),
      foundationCommitter: foundation.input.checked,
      mergedExternalPrs: value(externalPrs),
      externalContributors: value(contributors),
      openssfScore: value(openssf),
      githubAccountYears: value(accountYears),
      activeLast90Days: active.input.checked,
      osiLicensedProject: osi.input.checked,
      ecosystemImpact: ecosystem.input.checked,
    };
    const assessment = assessOssOffer(profile);
    const connector: ConnectorCheck | null = connectorUrl.value.trim()
      ? checkConnectorUrl(connectorUrl.value)
      : null;
    const steps: ChainStep[] = chain.value.trim() ? planChain(chain.value) : [];
    // A pasted credential must not sit in the field or reach the
    // receipt: planChain refused the whole chain; clear the raw
    // inputs too and say so.
    const chainRedacted = steps.some((s) => s.credentialRedacted);
    if (chainRedacted) chain.value = '';
    if (connector && !connector.ok &&
        /credential|token|secret|password|fragment|exposed/i.test(connector.problems.join(' '))) {
      connectorUrl.value = '';
    }
    lastReceipt = offerReceipt(
      assessment, connector, steps,
      new Date().toLocaleDateString('en-CA'),
    );
    out.textContent = lastReceipt;
    out.hidden = false;
    status.textContent =
      (assessment.verdict === 'may-apply'
        ? 'You may apply — approval is still discretionary. Receipt ready to save.'
        : assessment.verdict === 'discretionary-only'
          ? 'Discretionary track only on these numbers. Receipt ready to save.'
          : 'Not yet eligible on these numbers — nearest bar named below.') +
      (chainRedacted
        ? ' The whole chain was withheld and the field cleared because credential-shaped or private recipient text was detected — no raw chain was previewed or saved. If a real secret was pasted, rotate it.'
        : '');
    notify(status.textContent);
  };

  const checkBtn = h('button', { type: 'button', class: 'primary' }, 'Check my numbers');
  checkBtn.addEventListener('click', runCheck);
  const saveBtn = h('button', { type: 'button' }, 'Save receipt to today’s log');
  saveBtn.addEventListener('click', () => {
    if (!lastReceipt) { notify('Run the check first — there is no receipt yet.'); return; }
    if (saving) return;
    saving = true;
    void save(lastReceipt)
      .then(() => notify('Receipt saved to today’s log. Nothing was submitted or connected.'))
      .catch((e) => notify('Could not save the receipt: ' + String(e).replace(/^Error: /, '')))
      .finally(() => { saving = false; });
  });

  const claims = h('div', { class: 'offer-claims' },
    ...OFFER_CLAIMS.map((c) => h('p', {},
      h('strong', { text: c.claim + ' ' }),
      h('span', { text: c.truth }),
    )));

  return h('details', { class: 'dashboard-task-drawer review-panel offer-connector-panel' },
    h('summary', { text: 'Offer & connector truth check — “free top plan + 1,000 apps”' }),
    h('p', { class: 'hint', text: 'Short videos promise a free $200 plan and one prompt that runs every app. The programme and the connectors are real; the gate is what gets dropped. Check your own numbers here — local only, nothing submitted, connected or spent.' }),
    claims,
    dependents.row, packages.row, downloads.row, externalPrs.row,
    contributors.row, openssf.row, accountYears.row,
    foundation.row, active.row, osi.row, ecosystem.row,
    h('label', {}, 'MCP connector address (optional) ', connectorUrl),
    h('label', {}, 'One-prompt chain (optional) ', chain),
    h('div', { class: 'row' }, checkBtn, saveBtn),
    status,
    out,
  );
}
