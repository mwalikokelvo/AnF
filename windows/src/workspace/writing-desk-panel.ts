import {h} from '../views/dom';
import {
  MAX_TEXT, PERSONAL_PROMPTS, REWRITE_MODES, WRITING_DISCLAIMER,
  applyReplacements, buildPrompt, courseworkFlag, detectPhrases,
  diffWords, factCheck, readability, rhythm, writingReceipt,
} from '../../../shared/domain/writing-desk';

// Writing Desk panel. Functioning on-device: generic-phrase detector
// with replacements (correction -> check), mechanical cleanup,
// sentence-rhythm chart, readability, fact-preservation check,
// word diff, 7-mode prompt pack with true-details-only personal
// touch. Rewrite routes: local Ollama (text stays on this machine)
// or BYOK OpenRouter (key memory-only, text leaves device, explicit
// tap + disclosure). Writing quality only — not detector evasion,
// never barred coursework (banner first line, test-pinned).
export function createWritingDeskPanel() {
  const btn = (text: string, fn: () => void) => {
    const b = h('button', {type: 'button', text,
      style: 'min-height:44px;padding:8px 14px;margin:4px 4px 4px 0'});
    b.addEventListener('click', fn);
    return b;
  };
  const pre = () => h('pre', {style: 'white-space:pre-wrap;' +
    'overflow-wrap:anywhere', 'aria-live': 'polite'});
  const area = (label: string, rows: number, ph: string) =>
    h('textarea', {'aria-label': label, rows, maxlength: MAX_TEXT,
      placeholder: ph, style: 'width:100%;box-sizing:border-box'});

  const input = area('Your text', 7,
    'Paste your own text. Analysis stays on this device.');
  const details = area('My true details', 3,
    PERSONAL_PROMPTS.join('\n'));
  const output = area('Rewritten text', 7,
    'Rewrite result lands here — or paste a rewrite to fact-check it.');
  const analysis = pre();
  const chart = h('div', {'aria-label': 'Sentence length chart',
    style: 'display:flex;align-items:flex-end;gap:2px;height:64px;' +
      'margin:6px 0'});
  const diffOut = h('div', {'aria-label': 'Word diff',
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  const warn = h('p', {class: 'hint', role: 'alert'});

  const modeSel = h('select', {'aria-label': 'Rewrite mode',
    style: 'min-height:44px'});
  for (const m of REWRITE_MODES)
    modeSel.append(h('option', {value: m.id, text: `${m.title} — ${m.aim}`}));
  const routeSel = h('select', {'aria-label': 'Rewrite route',
    style: 'min-height:44px'});
  routeSel.append(
    h('option', {value: 'local',
      text: 'Local model (Ollama, text stays on this machine)'}),
    h('option', {value: 'byok',
      text: 'BYOK OpenRouter (text leaves this device)'}),
    h('option', {value: 'prompt',
      text: 'Prompt pack only (copy, use anywhere yourself)'}));
  const model = h('input', {type: 'text', value: 'qwen3.5:4b',
    'aria-label': 'Model name', style: 'min-height:44px'});
  const key = h('input', {type: 'password', autocomplete: 'off',
    'aria-label': 'OpenRouter API key, memory only',
    placeholder: 'BYOK key — memory only, never stored',
    style: 'min-height:44px'});

  function analyze() {
    const text = input.value;
    warn.textContent = courseworkFlag(text) ?? '';
    if (!text.trim()) {
      analysis.textContent = 'Paste text to analyse.';
      chart.replaceChildren(); return;
    }
    const hits = detectPhrases(text);
    const r = rhythm(text);
    const read = readability(text);
    analysis.textContent = [
      `Generic phrases: ${hits.reduce((a, x) => a + x.count, 0)} hit(s)`,
      ...hits.map((x) => `  "${x.phrase}" x${x.count} -> ` +
        `"${x.replacement || '(delete)'}" — ${x.why}`),
      `Rhythm: ${r.lengths.length} sentences, mean ${r.mean} words, ` +
        `stdev ${r.stdev}, variance ${r.variance}, CV ${r.cv}, ` +
        `range ${r.min}-${r.max}. ${r.verdict}`,
      `Readability: Flesch ${read.flesch}, grade ${read.grade}, ` +
        `${read.words} words. ${read.label}`,
    ].join('\n');
    const max = Math.max(1, r.max);
    chart.replaceChildren(...r.lengths.slice(0, 200).map((n) => h('div', {
      title: `${n} words`,
      style: `flex:1;min-width:3px;background:var(--accent,#c9a227);` +
        `height:${Math.max(6, Math.round(64 * n / max))}px`})));
  }
  let debounce: ReturnType<typeof setTimeout> | undefined;
  const later = (fn: () => void) => () => {
    clearTimeout(debounce); debounce = setTimeout(fn, 250);
  };
  input.addEventListener('input', later(analyze));

  function showDiffAndFacts() {
    if (!input.value.trim() || !output.value.trim()) return;
    const fc = factCheck(input.value, output.value);
    diffOut.replaceChildren(
      h('p', {class: 'hint', text: `Fact check: ${fc.verdict}` +
        (fc.missing.length ? ` Missing: ${fc.missing.join('; ')}.` : '') +
        (fc.added.length ? ` Added: ${fc.added.join('; ')}.` : '')}),
      ...diffWords(input.value, output.value).map((p) =>
        p.type === 'same' ? document.createTextNode(p.text)
          : h(p.type === 'add' ? 'ins' : 'del', {text: p.text,
              style: p.type === 'add'
                ? 'background:rgba(46,160,67,.25);text-decoration:none'
                : 'background:rgba(248,81,73,.25)'})));
  }
  output.addEventListener('input', later(showDiffAndFacts));

  const blocked = () => {
    const flag = courseworkFlag(input.value);
    if (flag) { warn.textContent = flag; status.textContent = flag; }
    return !!flag;
  };
  const cleanup = btn('Mechanical cleanup (on-device, phrase swaps)', () => {
    if (blocked()) return;
    const r = applyReplacements(input.value);
    output.value = r.text;
    analysis.textContent += `\nCleanup applied: ${r.swaps} swap(s). ` +
      'Mechanical only — read it over; it is not a human rewrite.';
    showDiffAndFacts();
  });

  const copyPrompt = btn('Copy mode prompt', async () => {
    if (blocked()) return;
    const prompt = buildPrompt(modeSel.value, input.value, details.value);
    try {
      await navigator.clipboard.writeText(prompt);
      analysis.textContent += '\nPrompt copied (facts + no-invented-' +
        'experience rules included).';
    } catch {
      output.value = prompt;
      analysis.textContent += '\nClipboard unavailable — prompt placed ' +
        'in the rewrite box to copy manually.';
    }
  });

  routeSel.addEventListener('change', () => {
    if (routeSel.value === 'byok' && model.value === 'qwen3.5:4b')
      model.value = 'openai/gpt-4o-mini';
    if (routeSel.value === 'local' && model.value === 'openai/gpt-4o-mini')
      model.value = 'qwen3.5:4b';
  });
  const status = pre();
  const rewrite = btn('Rewrite with selected route', async () => {
    const text = input.value.trim();
    if (!text) { status.textContent = 'Paste text first.'; return; }
    const flag = courseworkFlag(text);
    if (flag) { status.textContent = flag; return; }
    const prompt = buildPrompt(modeSel.value, text, details.value);
    if (routeSel.value === 'prompt') {
      output.value = prompt;
      status.textContent = 'Prompt pack placed in the rewrite box — ' +
        'run it wherever you choose; nothing was sent.';
      return;
    }
    try {
      status.textContent = 'Rewriting…';
      let result = '';
      if (routeSel.value === 'local') {
        const res = await fetch('http://127.0.0.1:11434/api/generate', {
          signal: AbortSignal.timeout(120_000),
          method: 'POST', headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({model: model.value.trim() || 'qwen3.5:4b',
            prompt, stream: false})});
        if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
        result = (await res.json()).response ?? '';
      } else {
        if (!key.value.trim())
          throw new Error('BYOK route needs your OpenRouter key ' +
            '(memory only). Your text will leave this device.');
        const res = await fetch(
          'https://openrouter.ai/api/v1/chat/completions', {
            signal: AbortSignal.timeout(120_000),
            method: 'POST',
            headers: {'Content-Type': 'application/json',
              Authorization: `Bearer ${key.value.trim()}`},
            body: JSON.stringify({
              model: model.value.trim() || 'openai/gpt-4o-mini',
              provider: {data_collection: 'deny'},
              messages: [{role: 'user', content: prompt}]})});
        if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}`);
        result = (await res.json())
          .choices?.[0]?.message?.content ?? '';
      }
      key.value = ''; // key never lingers after a BYOK call
      if (!result.trim()) throw new Error('Empty reply from model.');
      output.value = result.trim();
      status.textContent = 'Rewrite done — fact check + diff below. ' +
        'Read it over before use.';
      showDiffAndFacts();
    } catch (e) {
      status.textContent = `Rewrite failed: ${(e as Error).message} ` +
        'Nothing was stored; the prompt-pack route still works.';
    }
  });

  const receipt = btn('Download receipt', () => {
    const url = URL.createObjectURL(new Blob(
      [writingReceipt(input.value, output.value || input.value)],
      {type: 'text/plain'}));
    const a = h('a', {href: url, download: 'writing-desk-receipt.txt'});
    document.body.append(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  });

  analyze();
  return h('section', {class: 'writing-desk-panel'},
    h('h3', {text: 'Writing Desk — plain, natural, faithful'}),
    h('p', {class: 'hint', text: WRITING_DISCLAIMER}),
    h('p', {class: 'hint', text:
      'Functioning on-device: generic-phrase detector with ' +
      'replacements, mechanical cleanup, sentence-rhythm chart, ' +
      'readability, fact-preservation check (numbers/dates/names/' +
      'quotes/links), word diff, receipt. Rewrite routes: local ' +
      'Ollama keeps text on this machine; BYOK OpenRouter sends text ' +
      'off-device on your tap, key memory-only; prompt pack sends ' +
      'nothing. Personal touch uses only true details you supply — ' +
      'never invented experience.'}),
    warn, input, analysis, chart,
    h('p', {class: 'hint', text: 'Personal touch — your true details ' +
      'only. ' + PERSONAL_PROMPTS.join(' ')}),
    details,
    h('div', {}, modeSel, routeSel, model, key),
    h('div', {}, cleanup, copyPrompt, rewrite, receipt),
    status, output, diffOut);
}
