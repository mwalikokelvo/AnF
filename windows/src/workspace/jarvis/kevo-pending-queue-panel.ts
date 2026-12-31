/**
 * Waiting-requests panel for the pending-message queue: the visible
 * half of the busy-send policy. Lists what is queued in run order with
 * its position, and every control does the real work on the queue —
 * edit rewrites the text that will run, up/down reorder the run order,
 * remove drops it so it never runs. Nothing here is a planner-only
 * surface: if a control is shown, it acts on the queue the desk drains.
 *
 * Steering honesty lives here too: the running turn accepts no
 * injected steering yet, so the panel says so plainly instead of
 * letting a "steer" choice pretend it reached the model.
 */
import type { PendingMessage, PendingQueue } from './kevo-pending-queue';

export interface PendingQueuePanelOptions {
  /** Display text for a queued message (redaction / privacy label) and whether it may be edited in place. */
  labelFor: (message: PendingMessage) => { text: string; editable: boolean };
  /** Called after any queue mutation so the desk can refresh its own state. */
  onChange?: () => void;
}

export interface PendingQueuePanel {
  root: HTMLElement;
  render: () => void;
}

const SOURCE_LABEL: Record<PendingMessage['source'], string> = {
  typed: 'Typed here',
  link: 'From linked device',
  voice: 'Spoken',
};

export function createPendingQueuePanel(queue: PendingQueue, options: PendingQueuePanelOptions): PendingQueuePanel {
  const root = document.createElement('section');
  root.className = 'jarvis-queue-panel';
  root.setAttribute('aria-label', 'Waiting requests');

  const header = document.createElement('div');
  header.className = 'jarvis-queue-header';
  const title = document.createElement('h3');
  title.className = 'jarvis-panel-title';
  const note = document.createElement('p');
  note.className = 'jarvis-queue-note';
  // Honest fallback, in the UI itself: steer cannot reach the running
  // turn yet, so a steer send waits in this queue like any other.
  note.textContent = 'These run next, in this order. Steering the running answer is not available yet — a steer send waits here instead.';
  header.append(title, note);

  const list = document.createElement('ol');
  list.className = 'jarvis-queue-list';
  root.append(header, list);

  let editingId: string | null = null;

  function btn(label: string, aria: string, onClick: () => void, disabled = false): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'jarvis-btn jarvis-queue-btn';
    b.textContent = label;
    b.setAttribute('aria-label', aria);
    b.disabled = disabled;
    b.addEventListener('click', onClick);
    return b;
  }

  function render(): void {
    const items = queue.list();
    root.hidden = items.length === 0;
    title.textContent = `Waiting requests (${items.length})`;
    if (editingId !== null && !items.some((m) => m.id === editingId)) editingId = null;
    list.replaceChildren(...items.map((message, index) => {
      const { text, editable } = options.labelFor(message);
      const row = document.createElement('li');
      row.className = 'jarvis-queue-item';
      row.dataset.queueId = message.id;

      const position = document.createElement('span');
      position.className = 'jarvis-queue-position';
      position.textContent = `${index + 1}`;
      position.setAttribute('aria-label', `Position ${index + 1} of ${items.length}`);

      const source = document.createElement('span');
      source.className = 'jarvis-queue-source';
      source.textContent = SOURCE_LABEL[message.source];

      const controls = document.createElement('span');
      controls.className = 'jarvis-queue-controls';

      if (editingId === message.id) {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'jarvis-queue-edit';
        input.value = message.text;
        input.maxLength = 500;
        input.setAttribute('aria-label', `Edit waiting request ${index + 1}`);
        const save = () => {
          // A refused edit (emptied text) keeps the original queued
          // text; the row re-renders showing what will really run.
          if (queue.edit(message.id, input.value)) editingId = null;
          render();
          options.onChange?.();
        };
        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') { event.preventDefault(); save(); }
          if (event.key === 'Escape') { editingId = null; render(); }
        });
        controls.append(
          btn('Save', `Save waiting request ${index + 1}`, save),
          btn('Cancel', `Cancel editing waiting request ${index + 1}`, () => { editingId = null; render(); }),
        );
        row.append(position, input, source, controls);
        queueMicrotask(() => input.focus());
        return row;
      }

      const body = document.createElement('span');
      body.className = 'jarvis-queue-text';
      body.textContent = text;
      if (editable) {
        controls.append(btn('Edit', `Edit waiting request ${index + 1}`, () => { editingId = message.id; render(); }));
      }
      controls.append(
        btn('Up', `Move waiting request ${index + 1} earlier`, () => {
          if (queue.move(message.id, index - 1)) { render(); options.onChange?.(); }
        }, index === 0),
        btn('Down', `Move waiting request ${index + 1} later`, () => {
          if (queue.move(message.id, index + 1)) { render(); options.onChange?.(); }
        }, index === items.length - 1),
        btn('Remove', `Remove waiting request ${index + 1}`, () => {
          if (queue.remove(message.id)) { render(); options.onChange?.(); }
        }),
      );
      row.append(position, body, source, controls);
      return row;
    }));
  }

  render();
  return { root, render };
}
