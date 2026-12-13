export type ReceiptLayout = Map<HTMLElement, {top: number}>;

/** Measure the visible records before React switches a group representation. */
export function captureReceiptLayout(container: HTMLElement | null): ReceiptLayout | null {
  if (!container) return null;
  const layout: ReceiptLayout = new Map();
  container.querySelectorAll<HTMLElement>('tr, .mobile-record-item').forEach(record => {
    if (record.getClientRects().length) layout.set(record, {top: record.getBoundingClientRect().top});
    record.getAnimations?.().forEach(animation => animation.cancel());
  });
  return layout;
}

/** Animate positions rather than cell sizes, padding or margins. */
export function animateReceiptLayout(container: HTMLElement | null, before: ReceiptLayout | null) {
  if (!container || !before || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  container.querySelectorAll<HTMLElement>('tr, .mobile-record-item').forEach(record => {
    if (!record.getClientRects().length || !record.animate) return;
    const previous = before.get(record);
    if (previous) {
      const offset = previous.top - record.getBoundingClientRect().top;
      if (Math.abs(offset) > .5) record.animate([
        {transform: `translateY(${offset}px)`}, {transform: 'translateY(0)'},
      ], {duration: 240, easing: 'cubic-bezier(.22, 1, .36, 1)'});
    } else {
      record.animate([
        {opacity: 0, transform: 'translateY(-6px)'}, {opacity: 1, transform: 'translateY(0)'},
      ], {duration: 200, easing: 'ease-out'});
    }
  });
}
