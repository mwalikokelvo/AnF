// Fast-scroll top bar for the workspace.
//
// A fast flick or wheel burst downward tucks the top bar away so the panel
// gets the height; scrolling back up, returning near the top, moving focus
// into the bar, switching view, or using the grab handle brings it back.
// Slow reading scroll never hides it: hiding needs both speed and distance,
// so a deliberate slow scroll through a document keeps search, the Kevo
// pill, the project name and Quick note on screen.
//
// The decision is a pure reducer (unit-tested); the binder below only
// feeds it scroll samples and reflects the result in the DOM. The island
// is a separate non-activating window driven by cursor position and file
// drags, and workspace panels are not draggable, so the grab handle lives
// on the top bar only — a handle that cannot be grabbed would be a lie.

export type TopbarVisibility = 'shown' | 'hidden';

export interface TopbarScrollState {
  visibility: TopbarVisibility;
  lastTop: number | null;
  lastTime: number | null;
  /** Consecutive fast downward distance, in px. A slow segment resets it. */
  fastDown: number;
  /** Consecutive upward distance since the bar hid, in px. */
  up: number;
}

export interface TopbarScrollSample {
  top: number;
  time: number;
  /** Focus is inside the bar, or the Music view owns the layout: never hide. */
  blocked?: boolean;
}

/** Downward speed that counts as a flick, in px per millisecond. */
export const TOPBAR_FAST_VELOCITY = 0.45;
/** Fast downward distance needed before the bar tucks away, in px. */
export const TOPBAR_FAST_DISTANCE = 40;
/** Upward distance that brings the bar back, at any speed, in px. */
export const TOPBAR_SHOW_UP_DISTANCE = 24;
/** At or above this scroll offset the bar is always shown, in px. */
export const TOPBAR_TOP_ZONE = 8;
/** The bar never hides until the panel has scrolled at least this far. */
export const TOPBAR_MIN_HIDE_TOP = 120;
/** A sample older than this is a new baseline, not a velocity. */
export const TOPBAR_STALE_SAMPLE_MS = 1000;

export function initialTopbarScrollState(): TopbarScrollState {
  return { visibility: 'shown', lastTop: null, lastTime: null, fastDown: 0, up: 0 };
}

export function shownTopbarScrollState(top: number, time: number): TopbarScrollState {
  return { visibility: 'shown', lastTop: Math.max(0, top), lastTime: time, fastDown: 0, up: 0 };
}

export function nextTopbarScrollState(
  state: TopbarScrollState,
  sample: TopbarScrollSample,
): TopbarScrollState {
  const top = Math.max(0, sample.top);
  if (sample.blocked || top <= TOPBAR_TOP_ZONE) {
    return shownTopbarScrollState(top, sample.time);
  }
  if (state.lastTop === null || state.lastTime === null) {
    return { ...state, lastTop: top, lastTime: sample.time };
  }
  const delta = top - state.lastTop;
  const dt = sample.time - state.lastTime;
  if (dt < 0 || dt > TOPBAR_STALE_SAMPLE_MS) {
    // Clock skew, a suspended window, or a long pause: the gap says
    // nothing about scroll speed, so a downward jump never hides. But
    // showing depends on distance, not speed: upward movement after a
    // pause still counts, or spaced wheel notches could never restore
    // the bar short of the top zone.
    if (delta < 0 && state.visibility === 'hidden') {
      const up = state.up - delta;
      const show = up >= TOPBAR_SHOW_UP_DISTANCE;
      return {
        visibility: show ? 'shown' : 'hidden',
        lastTop: top,
        lastTime: sample.time,
        fastDown: 0,
        up: show ? 0 : up,
      };
    }
    return { ...state, lastTop: top, lastTime: sample.time, fastDown: 0, up: 0 };
  }
  if (delta === 0) {
    return { ...state, lastTop: top, lastTime: sample.time };
  }
  const velocity = dt > 0 ? delta / dt : delta > 0 ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
  if (delta > 0) {
    const fastDown = velocity >= TOPBAR_FAST_VELOCITY ? state.fastDown + delta : 0;
    const hide =
      state.visibility === 'shown' && top >= TOPBAR_MIN_HIDE_TOP && fastDown >= TOPBAR_FAST_DISTANCE;
    return {
      visibility: hide ? 'hidden' : state.visibility,
      lastTop: top,
      lastTime: sample.time,
      fastDown: hide ? 0 : fastDown,
      up: 0,
    };
  }
  const up = state.up - delta;
  const show = state.visibility === 'hidden' && up >= TOPBAR_SHOW_UP_DISTANCE;
  return {
    visibility: show ? 'shown' : state.visibility,
    lastTop: top,
    lastTime: sample.time,
    fastDown: 0,
    up: show ? 0 : up,
  };
}

export interface TopbarScrollHide {
  show(): void;
  hide(): void;
  toggle(): void;
  detach(): void;
  readonly hidden: boolean;
}

export function attachTopbarScrollHide(options: {
  /** The panel host; the scroller except in narrow windows, where the host scrolls. */
  scroller: HTMLElement;
  /** The top bar element to tuck away. */
  header: HTMLElement;
  /** Workspace column carrying the hidden class; also the scroller in narrow windows. */
  host: HTMLElement;
}): TopbarScrollHide {
  const { scroller, header, host } = options;
  // Narrow windows (nav-rail.css, max-width 767px) make the host the
  // scrolling container and the panel host overflow:visible, with the
  // header scrolling away naturally. Bind to whichever element actually
  // scrolls, and re-check when geometry changes.
  let hostScrolls = false;
  let lastSource: HTMLElement | null = null;
  const activeScroller = () => (hostScrolls ? host : scroller);
  let state = shownTopbarScrollState(scroller.scrollTop, performance.now());

  if (!header.id) header.id = 'workspace-topbar';
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'topbar-grab';
  handle.setAttribute('aria-controls', header.id);

  const musicOwnsLayout = () => document.body.classList.contains('music-view');
  const focusInsideBar = () => header.contains(document.activeElement);
  // A Kevo alert in the bar ("needs you") must never sit hidden.
  const alertInBar = () => header.querySelector('[data-state="alert"]') !== null;
  const blocked = () => musicOwnsLayout() || focusInsideBar() || alertInBar();

  const syncVisibilityDom = () => {
    const hidden = state.visibility === 'hidden';
    host.classList.toggle('topbar-hidden', hidden);
    if (hidden && focusInsideBar()) handle.focus();
    header.inert = hidden;
    if (hidden) header.setAttribute('aria-hidden', 'true');
    else header.removeAttribute('aria-hidden');
    handle.setAttribute('aria-expanded', String(!hidden));
    handle.setAttribute('aria-label', hidden ? 'Show top bar' : 'Hide top bar');
    handle.title = hidden
      ? 'Show top bar (click, or drag down)'
      : 'Hide top bar (click, or drag up). Scrolling up brings it back.';
  };
  const setVar = (el: HTMLElement, name: string, value: string) => {
    if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
  };
  const measure = () => {
    const height = header.offsetHeight;
    if (height > 0) setVar(host, '--topbar-h', `${height}px`);
    const narrow = getComputedStyle(scroller).overflowY === 'visible';
    if (narrow !== hostScrolls) {
      hostScrolls = narrow;
      host.classList.toggle('topbar-host-scroll', narrow);
      // The two scrollers have unrelated offsets: start measuring again
      // from the newly active one, with the bar shown.
      lastSource = null;
      state = shownTopbarScrollState(activeScroller().scrollTop, performance.now());
      syncVisibilityDom();
    }
    // The handle is fixed-positioned from measured geometry instead of
    // making the host a positioned ancestor, which would silently
    // re-anchor every absolutely positioned descendant in the panels.
    const rect = host.getBoundingClientRect();
    setVar(handle, '--topbar-grab-left', `${rect.left + rect.width / 2}px`);
    let top: number;
    if (hostScrolls) {
      // The header scrolls with the content here: follow its bottom
      // edge, pinned to the host top once it has scrolled away, so the
      // reveal affordance is always reachable. A header that has
      // naturally scrolled offscreen counts as needing revelation even
      // when the reducer state is still 'shown'.
      const headerBottom = header.getBoundingClientRect().bottom;
      const effectivelyVisible = state.visibility === 'shown' && headerBottom > rect.top + 1;
      top =
        state.visibility === 'hidden'
          ? rect.top
          : rect.top + Math.max(0, Math.min(Math.max(0, height - 12), headerBottom - rect.top - 12));
      const expanded = String(effectivelyVisible);
      if (handle.getAttribute('aria-expanded') !== expanded) {
        handle.setAttribute('aria-expanded', expanded);
        handle.setAttribute('aria-label', effectivelyVisible ? 'Hide top bar' : 'Show top bar');
      }
    } else if (state.visibility === 'hidden') {
      top = rect.top;
    } else {
      top = rect.top + Math.max(0, height - 12);
    }
    setVar(handle, '--topbar-grab-top', `${top}px`);
  };

  const apply = () => {
    syncVisibilityDom();
    measure();
  };

  // Hiding expands the panel by the bar's height, which lowers the
  // maximum scroll offset: near the bottom the browser clamps scrollTop
  // upward during the transition. Those layout-generated samples are
  // not the user scrolling up, so they must not re-show the bar.
  let layoutClampBudget = 0;
  let layoutClampUntil = 0;
  const setVisibility = (visibility: TopbarVisibility) => {
    if (visibility === 'hidden' && blocked()) return;
    if (visibility === 'hidden' && !hostScrolls) {
      const maxAfter = scroller.scrollHeight - scroller.clientHeight - header.offsetHeight;
      layoutClampBudget = Math.max(0, Math.min(header.offsetHeight, scroller.scrollTop - maxAfter));
      layoutClampUntil = performance.now() + 500;
    }
    state = { ...state, visibility, fastDown: 0, up: 0 };
    apply();
  };

  const onScroll = (event: Event) => {
    const source = event.currentTarget as HTMLElement;
    if (source !== activeScroller()) return;
    if (lastSource !== source) {
      lastSource = source;
      state = shownTopbarScrollState(source.scrollTop, performance.now());
      apply();
      return;
    }
    let top = source.scrollTop;
    if (
      layoutClampBudget > 0 &&
      performance.now() <= layoutClampUntil &&
      state.lastTop !== null &&
      top < state.lastTop
    ) {
      const upward = state.lastTop - top;
      const consumed = Math.min(layoutClampBudget, upward);
      layoutClampBudget -= consumed;
      if (consumed === upward) {
        state = { ...state, lastTop: top, lastTime: performance.now() };
        return;
      }
      top = state.lastTop - (upward - consumed);
    }
    const next = nextTopbarScrollState(state, {
      top,
      time: performance.now(),
      blocked: blocked(),
    });
    const changed = next.visibility !== state.visibility;
    // Baseline is always the real offset, even when the sample fed to
    // the reducer was adjusted for the layout clamp.
    state = { ...next, lastTop: source.scrollTop };
    if (changed) apply();
    else if (hostScrolls) measure();
  };

  const onFocusIn = () => setVisibility('shown');
  const onViewChanged = () => {
    state = shownTopbarScrollState(activeScroller().scrollTop, performance.now());
    apply();
  };
  const onResize = () => measure();

  const revealFromHandle = () => {
    setVisibility('shown');
    // In narrow windows the bar lives at the top of the scroll content:
    // showing it while scrolled away would change nothing on screen, so
    // bring the reader back to it.
    if (hostScrolls && header.getBoundingClientRect().bottom <= host.getBoundingClientRect().top + 1) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      host.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  };

  // Grab handle: click toggles, a vertical drag past the threshold sets
  // the state in the drag direction. A drag must not also fire the click.
  let dragStartY: number | null = null;
  let dragDy = 0;
  let suppressClick = false;
  const endDrag = () => {
    dragStartY = null;
    dragDy = 0;
    handle.style.removeProperty('transform');
  };
  const onPointerDown = (event: PointerEvent) => {
    dragStartY = event.clientY;
    dragDy = 0;
    suppressClick = false;
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      // Pointer already gone; the drag simply will not track.
    }
  };
  const onPointerMove = (event: PointerEvent) => {
    if (dragStartY === null) return;
    dragDy = event.clientY - dragStartY;
    const shift = Math.max(-12, Math.min(12, dragDy));
    handle.style.transform = `translateX(-50%) translateY(${shift}px)`;
  };
  const onPointerUp = () => {
    if (dragStartY === null) return;
    const dy = dragDy;
    endDrag();
    if (Math.abs(dy) > 6) suppressClick = true;
    if (dy >= TOPBAR_SHOW_UP_DISTANCE) revealFromHandle();
    else if (dy <= -TOPBAR_SHOW_UP_DISTANCE) setVisibility('hidden');
  };
  const onClick = () => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const offscreen =
      hostScrolls && header.getBoundingClientRect().bottom <= host.getBoundingClientRect().top + 1;
    if (state.visibility === 'hidden' || offscreen) revealFromHandle();
    else setVisibility('hidden');
  };

  handle.addEventListener('pointerdown', onPointerDown);
  handle.addEventListener('pointermove', onPointerMove);
  handle.addEventListener('pointerup', onPointerUp);
  handle.addEventListener('pointercancel', endDrag);
  handle.addEventListener('click', onClick);
  scroller.addEventListener('scroll', onScroll, { passive: true });
  host.addEventListener('scroll', onScroll, { passive: true });
  header.addEventListener('focusin', onFocusIn);
  document.addEventListener('anf-view-changed', onViewChanged);
  window.addEventListener('resize', onResize);

  const alertObserver =
    typeof MutationObserver !== 'undefined'
      ? new MutationObserver(() => {
          if (alertInBar() && state.visibility === 'hidden') setVisibility('shown');
        })
      : null;
  alertObserver?.observe(header, { attributes: true, subtree: true, attributeFilter: ['data-state'] });
  const sizeObserver =
    typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measure()) : null;
  sizeObserver?.observe(header);
  sizeObserver?.observe(host);

  host.append(handle);
  apply();

  return {
    show: () => setVisibility('shown'),
    hide: () => setVisibility('hidden'),
    toggle: () => setVisibility(state.visibility === 'hidden' ? 'shown' : 'hidden'),
    get hidden() {
      return state.visibility === 'hidden';
    },
    detach() {
      handle.removeEventListener('pointerdown', onPointerDown);
      handle.removeEventListener('pointermove', onPointerMove);
      handle.removeEventListener('pointerup', onPointerUp);
      handle.removeEventListener('pointercancel', endDrag);
      handle.removeEventListener('click', onClick);
      scroller.removeEventListener('scroll', onScroll);
      host.removeEventListener('scroll', onScroll);
      header.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('anf-view-changed', onViewChanged);
      window.removeEventListener('resize', onResize);
      alertObserver?.disconnect();
      sizeObserver?.disconnect();
      handle.remove();
      state = shownTopbarScrollState(scroller.scrollTop, performance.now());
      host.classList.remove('topbar-hidden', 'topbar-host-scroll');
      header.inert = false;
      header.removeAttribute('aria-hidden');
    },
  };
}
