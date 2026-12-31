/**
 * Mobile form UX enhancer — one shared pass over every form in the app.
 *
 * Panels are built dynamically all over the codebase, so instead of editing
 * hundreds of call sites this installs once per entry point and watches for
 * new fields:
 *  - persistent visible label for every text-like field that lacks one
 *    (placeholder alone is never the label; the label stays while typing)
 *  - date-of-birth fields become a number-pad mask (MM/DD/YYYY) with an
 *    age echo, never a calendar picker; ISO value lands in dataset.isoValue
 *  - 2-4 radio choices become a segmented toggle (see form-ux.css)
 *  - Save/Submit buttons in forms/panels get pinned to the thumb on mobile
 *  - validation errors render as plain text under the box, not toast/alert
 * Input font-size >= 16px on touch/narrow screens lives in form-ux.css.
 * Enforced by scripts/check-form-ux.mjs.
 */

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const SKIP_TYPES = new Set([
  "hidden", "checkbox", "radio", "file", "range", "color",
  "button", "submit", "image", "reset",
]);
const DOB_RE = /\b(birth|born|dob)\b|date of birth/i;
const SAVE_RE = /^(save|submit|confirm|apply|done)\b/i;

let seq = 0;
let installed = false;

function cleanLabel(raw: string): string {
  return raw
    .replace(/[….]+$/u, "")
    .replace(/\s*\([^)]*\)\s*$/u, "")
    .trim();
}

function labelTextFor(field: Field): string {
  const aria = field.getAttribute("aria-label");
  if (aria) return cleanLabel(aria);
  const placeholder = (field as HTMLInputElement).placeholder;
  if (placeholder && !/^[•\s]+(\(stored\))?$/.test(placeholder)) {
    return cleanLabel(placeholder);
  }
  const name = field.getAttribute("name") || field.id;
  if (name) {
    return name
      .replace(/[-_]+/g, " ")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/^./, (c) => c.toUpperCase());
  }
  return "Field";
}

function hasVisibleLabel(field: Field): boolean {
  const wrapping = field.closest("label");
  if (wrapping && (wrapping.textContent ?? "").trim()) return true;
  if (field.id && document.querySelector(`label[for="${CSS.escape(field.id)}"]`)) {
    return true;
  }
  const labelledBy = field.getAttribute("aria-labelledby");
  if (labelledBy) {
    const el = document.getElementById(labelledBy.split(/\s+/)[0]);
    if (el && (el.textContent ?? "").trim()) return true;
  }
  // A short text sibling right before the field is its visible label
  // (the common row pattern: <label>/<span> text, then the input).
  let prev = field.previousElementSibling;
  while (prev && prev.classList.contains("anf-field-label")) {
    prev = prev.previousElementSibling;
  }
  if (
    prev &&
    ["LABEL", "SPAN", "STRONG", "LEGEND"].includes(prev.tagName) &&
    !prev.querySelector("input, textarea, select, button") &&
    (prev.textContent ?? "").trim().length > 0 &&
    (prev.textContent ?? "").trim().length <= 80
  ) {
    return true;
  }
  return false;
}

export function showFieldError(field: Field, message: string): void {
  clearFieldError(field);
  const error = document.createElement("p");
  error.className = "anf-field-error";
  error.setAttribute("role", "alert");
  error.id = `anf-error-${++seq}`;
  error.textContent = message;
  field.setAttribute("aria-invalid", "true");
  const prior = field.getAttribute("aria-describedby");
  if (prior) field.dataset.anfPriorDescribedBy = prior;
  field.setAttribute("aria-describedby", error.id);
  field.insertAdjacentElement("afterend", error);
}

export function clearFieldError(field: Field): void {
  field.removeAttribute("aria-invalid");
  const describedBy = field.getAttribute("aria-describedby");
  if (describedBy) {
    const el = document.getElementById(describedBy);
    if (el?.classList.contains("anf-field-error")) el.remove();
    const prior = field.dataset.anfPriorDescribedBy;
    if (prior) field.setAttribute("aria-describedby", prior);
    else field.removeAttribute("aria-describedby");
    delete field.dataset.anfPriorDescribedBy;
  }
}

/** Age in whole years for a valid MM/DD/YYYY string, else null. */
export function ageFromDob(value: string, today = new Date()): number | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, mm, dd, yyyy] = match;
  const birth = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  if (
    birth.getFullYear() !== Number(yyyy) ||
    birth.getMonth() !== Number(mm) - 1 ||
    birth.getDate() !== Number(dd) ||
    birth > today
  ) {
    return null;
  }
  let age = today.getFullYear() - birth.getFullYear();
  const beforeBirthday =
    today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate());
  if (beforeBirthday) age -= 1;
  return age;
}

export function maskDob(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function enhanceDob(field: HTMLInputElement): void {
  if (field.dataset.anfDob === "1") return;
  field.dataset.anfDob = "1";
  if (field.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(field.value)) {
    const [y, m, d] = field.value.split("-");
    field.dataset.isoValue = field.value;
    field.value = `${m}/${d}/${y}`;
  }
  field.type = "text";
  field.inputMode = "numeric";
  field.setAttribute("autocomplete", "bday");
  field.placeholder = "MM/DD/YYYY";
  field.maxLength = 10;
  const echo = document.createElement("span");
  echo.className = "anf-age-echo";
  echo.setAttribute("aria-live", "polite");
  field.insertAdjacentElement("afterend", echo);
  const paint = () => {
    field.value = maskDob(field.value);
    const age = ageFromDob(field.value);
    if (age !== null) {
      const [m, d, y] = field.value.split("/");
      field.dataset.isoValue = `${y}-${m}-${d}`;
      echo.textContent = `Age ${age}`;
      clearFieldError(field);
    } else {
      delete field.dataset.isoValue;
      echo.textContent = "";
      if (field.value.length === 10) {
        showFieldError(field, "Enter a real date of birth as MM/DD/YYYY.");
      }
    }
  };
  field.addEventListener("input", paint);
  paint();
}

function enhanceField(field: Field): void {
  if (field.dataset.anfFormUx === "1") return;
  if (field instanceof HTMLInputElement && SKIP_TYPES.has(field.type)) return;
  if (field.closest("[data-no-form-ux]")) return;
  field.dataset.anfFormUx = "1";

  if (!hasVisibleLabel(field) && field.parentElement) {
    if (!field.id) field.id = `anf-field-${++seq}`;
    const label = document.createElement("label");
    label.className = "anf-field-label";
    label.htmlFor = field.id;
    label.textContent = labelTextFor(field);
    field.parentElement.classList.add("anf-has-field-label");
    field.insertAdjacentElement("beforebegin", label);
  }

  field.addEventListener("input", () => clearFieldError(field));
  field.addEventListener("invalid", (event) => {
    event.preventDefault();
    showFieldError(field, field.validationMessage || "Check this field.");
  });

  if (field instanceof HTMLInputElement) {
    const hint = [
      field.getAttribute("aria-label") ?? "",
      field.getAttribute("name") ?? "",
      field.id,
      field.placeholder ?? "",
    ].join(" ");
    if (DOB_RE.test(hint)) enhanceDob(field);
  }
}

function enhanceRadios(root: ParentNode): void {
  const groups = new Map<string, HTMLInputElement[]>();
  root.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach((radio) => {
    const key = radio.name || radio.id;
    if (!key) return;
    groups.set(key, [...(groups.get(key) ?? []), radio]);
  });
  for (const radios of groups.values()) {
    if (radios.length < 2 || radios.length > 4) continue;
    const parent = radios[0].closest("label")?.parentElement ?? radios[0].parentElement;
    if (parent && radios.every((r) => parent.contains(r))) {
      parent.classList.add("anf-segmented");
    }
  }
}

// Thumb test: a bare checkbox/radio (no wrapping label) is a 13-24px target.
// Wrap it in a 48x48 label so the hit area passes while the glyph stays
// small. Segmented radios and labelled controls already have a big target.
function enhanceThumbChecks(root: ParentNode): void {
  root
    .querySelectorAll<HTMLInputElement>('input[type="checkbox"], input[type="radio"]')
    .forEach((input) => {
      if (input.closest("label, button, a, .anf-segmented, [data-no-form-ux]")) return;
      const parent = input.parentElement;
      if (!parent) return;
      const wrap = document.createElement("label");
      wrap.className = "anf-thumb-check";
      parent.insertBefore(wrap, input);
      wrap.appendChild(input);
    });
}

function enhanceSaveButtons(root: ParentNode): void {
  root.querySelectorAll<HTMLButtonElement>("button").forEach((button) => {
    if (button.dataset.anfSave === "1") return;
    const text = (button.textContent ?? "").trim();
    const isSubmit = button.type === "submit";
    if (!isSubmit && !SAVE_RE.test(text)) return;
    if (button.closest("nav, header, [data-no-form-ux]")) return;
    if (!button.closest("form, dialog, section, main, [class*='panel'], [class*='card'], [class*='form'], [class*='settings']")) return;
    button.dataset.anfSave = "1";
    button.classList.add("anf-save-pinned");
  });
}

function scan(root: ParentNode): void {
  root
    .querySelectorAll<Field>("input, textarea, select")
    .forEach((field) => enhanceField(field));
  enhanceRadios(root);
  enhanceThumbChecks(root);
  enhanceSaveButtons(root);
}

function scanAdded(node: Node): void {
  if (!(node instanceof Element)) return;
  if (node.matches("input, textarea, select")) {
    enhanceField(node as Field);
  }
  scan(node);
}

export function installFormUx(): void {
  if (installed || typeof document === "undefined") return;
  installed = true;
  const start = () => {
    scan(document);
    const pending = new Set<Node>();
    let queued = false;
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => pending.add(node));
      }
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        const nodes = [...pending];
        pending.clear();
        nodes.forEach(scanAdded);
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });
}
