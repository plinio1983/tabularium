export const menuDismissEvent = 'tabularium:menu-dismiss';
const openMenus = '[data-dismiss-menu][open], [data-dismiss-menu-open="true"], [data-bulk-menu][open], .floating-bulk-menu-wrap.is-open';

/** Consume an outside activation before document delegates, keeping native touch scrolling. */
export function installMenuDismissGuard(view: Window, doc: Document) {
  let pending: {menu: HTMLElement; x: number; y: number; moved: boolean} | null = null;
  const activeMenu = () => Array.from(doc.querySelectorAll<HTMLElement>(openMenus))
    .filter(menu => menu.getClientRects().length && view.getComputedStyle(menu).visibility === 'visible'
      && !menu.closest('[inert], [aria-hidden="true"]')).at(-1);
  const inside = (event: Event, menu: HTMLElement) => event.composedPath().includes(menu);
  const stop = (event: Event) => {event.preventDefault(); event.stopImmediatePropagation();};
  function dismiss(menu: HTMLElement) {
    menu.removeAttribute('open');
    menu.classList.remove('is-open');
    const trigger = menu.querySelector<HTMLElement>('summary, [data-menu-trigger], [aria-expanded]');
    if (menu.tagName !== 'DETAILS') trigger?.setAttribute('aria-expanded', 'false');
    menu.dispatchEvent(new CustomEvent(menuDismissEvent));
    if (trigger?.isConnected) trigger.focus({preventScroll: true});
  }
  function pointerDown(event: PointerEvent) {
    pending = null;
    if (event.button !== 0 && event.button !== 1) return;
    const menu = activeMenu();
    if (!menu || inside(event, menu)) return;
    pending = {menu, x: event.clientX, y: event.clientY, moved: false};
    // Propagation can be stopped without cancelling the browser's pan gesture.
    event.stopImmediatePropagation();
  }
  function pointerMove(event: PointerEvent) {
    if (pending && Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > 8) pending.moved = true;
  }
  function pointerCancel() {pending = null;}
  function mouseDown(event: MouseEvent) {
    const menu = pending?.menu ?? activeMenu();
    // Prevent focus changes and backdrop mousedown handlers before the outside click.
    if (menu && !inside(event, menu)) stop(event);
  }
  function click(event: MouseEvent) {
    // Floating actions intentionally forward their chosen action with element.click().
    if (!event.isTrusted) return;
    const menu = pending?.menu ?? activeMenu();
    if (!menu) return;
    const outside = pending !== null || !inside(event, menu);
    const moved = pending?.moved;
    pending = null;
    if (!outside) return;
    stop(event);
    if (!moved) dismiss(menu);
  }
  function escape(event: KeyboardEvent) {
    // A keyboard activation cannot belong to a previous unfinished pointer gesture.
    pending = null;
    if (event.key !== 'Escape') return;
    const menu = activeMenu();
    if (!menu) return;
    pending = null;
    stop(event);
    dismiss(menu);
  }
  view.addEventListener('pointerdown', pointerDown, true);
  view.addEventListener('pointermove', pointerMove, {capture: true, passive: true});
  view.addEventListener('pointercancel', pointerCancel, true);
  view.addEventListener('mousedown', mouseDown, true);
  view.addEventListener('click', click, true);
  view.addEventListener('auxclick', click, true);
  view.addEventListener('keydown', escape, true);
  return () => {
    pending = null;
    view.removeEventListener('pointerdown', pointerDown, true);
    view.removeEventListener('pointermove', pointerMove, true);
    view.removeEventListener('pointercancel', pointerCancel, true);
    view.removeEventListener('mousedown', mouseDown, true);
    view.removeEventListener('click', click, true);
    view.removeEventListener('auxclick', click, true);
    view.removeEventListener('keydown', escape, true);
  };
}
