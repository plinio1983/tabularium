export type PageTransitionDirection = 'forward' | 'backward';

/** Returning to a parent (including the dashboard) reverses the slide. */
export function pageTransitionDirection(from: string, to: string): PageTransitionDirection {
  return to === '/' || from.startsWith(`${to}?section=`) || from.startsWith(`${to.replace(/\/$/, '')}/`) ? 'backward' : 'forward';
}

export function shouldTransitionPage(from: string, to: string) {
  // Period and mode changes stay within the same report workspace.
  if (/^\/months\/\d+\/\d+$/.test(from) && /^\/months\/\d+\/\d+$/.test(to)) return false;
  return from !== to && !to.startsWith('/api/') && to !== '/logout';
}

/** Settings sections are pages; other query parameters remain local updates. */
export function pageTransitionKey(pathname: string, params: {get: (name: string) => string | null}) {
  const section = params.get('section');
  return pathname === '/settings/payment-credit' && ['banks', 'methods', 'register', 'routing'].includes(section ?? '')
    ? `${pathname}?section=${section}` : pathname;
}

export const pageReturnEvent = 'app-page-return';
/** Prepare the usual backward slide before a programmatic return. */
export function preparePageReturn(href: string) {
  window.dispatchEvent(new CustomEvent(pageReturnEvent, {detail: {href}}));
}

/** The outgoing frame is visual only. Keep it out of focus, forms and accessibility. */
export function transitionSnapshot(content: HTMLElement) {
  const snapshot = content.cloneNode(true) as HTMLElement;
  snapshot.inert = true;
  snapshot.setAttribute('aria-hidden', 'true');
  snapshot.removeAttribute('id');
  snapshot.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
  snapshot.querySelectorAll('script, iframe, video, audio').forEach(node => node.remove());
  return snapshot;
}

export function slidePage(incoming: HTMLElement, outgoing: HTMLElement | null, forward: boolean,
                          options = {duration: 280, easing: 'ease'}) {
  const offset = forward ? 100 : -100;
  const start = outgoing?.style.transform;
  const from = `translateX(${offset}%)`;
  const animations = [incoming.animate([
    {transform: start ? `${from} ${start}` : from}, {transform: 'translateX(0)'}
  ], options)];
  if (outgoing) animations.push(outgoing.animate([
    {transform: start || 'translateX(0)'}, {transform: `translateX(${-offset}%)`}
  ], options));
  return animations;
}
