import { h } from "../views/dom";

const MAX_STEPS = 12;
const MAX_STEP_LENGTH = 180;
const MAX_DRAFT_LENGTH = 2400;

export function createMorningRoutine(): HTMLElement {
  const details = h("details", { class: "morning-routine" });
  const summary = h("summary", { text: "Teach my morning" });
  const note = h("p", { class: "hint", text: "Write your own steps, preview them, then try them yourself. Nothing is saved or run by Kevo. Close this panel or reload to clear it; hiding Settings may keep this session." });
  const label = h("label", { for: "morning-steps", text: "Morning steps (one per line)" });
  const input = h("textarea", { id: "morning-steps", rows: 5, maxlength: MAX_DRAFT_LENGTH, autocomplete: "off", spellcheck: "false", "aria-label": "Morning steps", placeholder: "Open calendar\nReview my list" });
  const status = h("p", { class: "hint", role: "status", "aria-live": "polite" });
  const edit = h("div", { class: "morning-routine-flow" });
  const preview = h("div", { class: "morning-routine-flow" });
  preview.hidden = true;
  const previewButton = h("button", { type: "button", text: "Preview my steps" });
  const resetButton = h("button", { type: "button", text: "Clear draft" });
  const list = h("ol");
  const heading = h("h3", { text: "Your morning plan", tabindex: "-1" });
  const rehearse = h("button", { type: "button", text: "Try the checklist myself" });
  const back = h("button", { type: "button", text: "Edit steps" });
  const clearPreview = h("button", { type: "button", text: "Clear draft" });
  let steps: string[] = [];
  let generation = 0;

  function showEdit(focus = true) {
    generation++;
    preview.hidden = true;
    list.replaceChildren();
    edit.hidden = false;
    rehearse.hidden = false;
    heading.textContent = "Your morning plan";
    status.textContent = "";
    steps = [];
    if (focus) input.focus();
  }

  function clearDraft() {
    input.value = "";
    showEdit(false);
  }

  function previewSteps() {
    if (!details.open || !details.isConnected || edit.hidden) return;
    const lines = input.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (!lines.length || lines.length > MAX_STEPS || lines.some(line => line.length > MAX_STEP_LENGTH)
      || input.value.length > MAX_DRAFT_LENGTH) {
      status.textContent = "Enter 1–12 steps, at most 180 characters each.";
      input.focus();
      return;
    }
    steps = lines;
    generation++;
    list.replaceChildren(...steps.map(step => h("li", { text: step })));
    edit.hidden = true;
    preview.hidden = false;
    rehearse.hidden = false;
    heading.textContent = "Your morning plan";
    status.textContent = "Preview only — no actions run.";
    heading.focus();
  }

  function trySteps() {
    if (!details.open || !details.isConnected || preview.hidden || rehearse.hidden || !steps.length) return;
    const current = ++generation;
    const checks = steps.map(step => {
      const check = h("input", { type: "checkbox" });
      return { check, item: h("li", {}, h("label", {}, check, h("span", { text: step }))) };
    });
    const update = () => {
      if (!details.open || !details.isConnected || generation !== current) return;
      const done = checks.filter(({ check }) => check.checked).length;
      status.textContent = `${done} of ${checks.length} steps marked by you. Kevo ran nothing.`;
    };
    for (const { check } of checks) check.addEventListener("change", update);
    list.replaceChildren(...checks.map(({ item }) => item));
    heading.textContent = "Try your morning yourself";
    rehearse.hidden = true;
    update();
    checks[0].check.focus();
  }

  previewButton.addEventListener("click", previewSteps);
  rehearse.addEventListener("click", trySteps);
  back.addEventListener("click", () => { if (details.open && details.isConnected && !preview.hidden) showEdit(); });
  const reset = () => { if (details.open && details.isConnected) { clearDraft(); input.focus(); } };
  resetButton.addEventListener("click", reset);
  clearPreview.addEventListener("click", reset);
  input.addEventListener("input", () => { status.textContent = ""; });
  // An open→closed→open sequence can coalesce into a single toggle event.
  const observer = new MutationObserver(records => {
    if (records.some(record => record.oldValue !== null)) clearDraft();
  });
  observer.observe(details, { attributes: true, attributeFilter: ["open"], attributeOldValue: true });
  details.addEventListener("toggle", () => { if (!details.open) clearDraft(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) clearDraft(); });
  // Pagehide also clears the draft when the browser retains a page in history.
  window.addEventListener("pagehide", clearDraft);
  edit.append(label, input, h("div", { class: "row" }, previewButton, resetButton));
  preview.append(heading, list, h("div", { class: "row" }, rehearse, back, clearPreview));
  details.append(summary, note, edit, preview, status);
  return details;
}
