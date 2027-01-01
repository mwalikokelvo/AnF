/**
 * Progressive disclosure — primary journey first, secondary material
 * collapsed into labelled sections. Nothing is deleted: every node keeps
 * its id, handlers and storage; it only gains a <details> wrapper the
 * user opens when they want it.
 *
 * Two tools:
 *  - deskGroup(): Home's secondary desk panels, grouped by theme behind
 *    one labelled summary each instead of dozens of full-length panels
 *    (and summary rows) stacked under the day's primary cards.
 *  - foldGuidance(): long explanatory copy in any workspace panel folds
 *    into "About this view" (direct panel copy) or an in-place
 *    "More detail" (nested copy), so controls come first.
 * Status, live regions, id-bearing nodes (other code looks them up or
 * rewrites them) and anything already inside a disclosure, dialog, form
 * or the chat composer are never folded.
 */

import { h } from "../views/dom";

/** Nested copy at least this long is guidance, not a label or status. */
export const SECONDARY_COPY_MIN_CHARS = 140;

export interface CopyFacts {
  text: string;
  role?: string | null;
  live?: string | null;
  id?: string;
  /** Already inside <details>, a dialog, form, label, button, link,
   *  message or composer — folding it would hide primary content. */
  sheltered?: boolean;
  interactive?: boolean;
}

export function shouldFoldCopy(facts: CopyFacts): boolean {
  if (facts.sheltered || facts.interactive) return false;
  if (facts.role || facts.live || facts.id) return false;
  return facts.text.trim().length >= SECONDARY_COPY_MIN_CHARS;
}

/** One labelled, collapsed group of secondary panels. Closed by default;
 *  every panel inside stays mounted and fully functioning. */
export function deskGroup(
  label: string,
  blurb: string,
  ...panels: Node[]
): HTMLElement {
  return h(
    "details",
    { class: "desk-group", "aria-label": label },
    h(
      "summary",
      { class: "desk-group-summary" },
      h("span", { class: "desk-group-label", text: label }),
      h("span", {
        class: "desk-group-count",
        text: `${panels.length} ${panels.length === 1 ? "tool" : "tools"}`,
      }),
    ),
    h("p", { class: "hint desk-group-blurb", text: blurb }),
    ...panels,
  );
}

const SHELTER =
  "details, dialog, form, label, button, a, .view-help, .message, .composer, nav";

function copyFacts(el: HTMLElement): CopyFacts {
  return {
    text: el.textContent ?? "",
    role: el.getAttribute("role"),
    live: el.getAttribute("aria-live"),
    id: el.id || undefined,
    sheltered: !!el.closest(SHELTER),
    interactive: !!el.querySelector("button, a, input, select, textarea"),
  };
}

export function foldGuidance(root: HTMLElement): void {
  const panels = Array.from(
    root.querySelectorAll<HTMLElement>(".workspace-panel, .panel"),
  );
  if (root.matches(".workspace-panel, .panel")) panels.unshift(root);
  for (const panel of panels) {
    // Direct panel copy: one "About this view" right after the heading,
    // so the label is findable and the controls follow immediately.
    const direct = Array.from(
      panel.querySelectorAll<HTMLElement>(":scope > p.hint, :scope > p.muted"),
    ).filter((p) => !p.getAttribute("role") && !p.getAttribute("aria-live") && !p.id);
    if (direct.length && !panel.querySelector(":scope > .view-help")) {
      const help = h(
        "details",
        { class: "view-help" },
        h("summary", { text: "About this view" }),
        ...direct,
      );
      const heading = panel.querySelector(
        ":scope > h1, :scope > h2, :scope > .section-heading",
      );
      if (heading) heading.insertAdjacentElement("afterend", help);
      else panel.prepend(help);
    }
    // Nested long guidance: fold in place, keeping its context. Short
    // hints, statuses and anything sheltered stay exactly where they are.
    for (const copy of Array.from(
      panel.querySelectorAll<HTMLElement>("p.hint, p.muted"),
    )) {
      if (copy.parentElement === panel) continue;
      if (!shouldFoldCopy(copyFacts(copy))) continue;
      const wrap = h(
        "details",
        { class: "view-help view-help-inline" },
        h("summary", { text: "More detail" }),
      );
      copy.replaceWith(wrap);
      wrap.append(copy);
    }
  }
}
