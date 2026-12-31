'use client';

import {useTranslations} from 'next-intl';
import {slidePage, transitionSnapshot} from '@/lib/page-transition';
import {createContext, useCallback, useLayoutEffect, useRef, useState, type ReactNode} from 'react';

export const titles = {
  summary: 'financialSummary',
  movements: 'vatAndTransactionBreakdown',
  indicators: 'taxIndicators',
  comparison: 'monthComparison',
  composition: 'expenseBreakdownAndImpact',
  fiscal: 'taxAndNonTaxOverview',
  results: 'monthlyTrendAndReport',
  suppliers: 'financialImpactSuppliers',
  customers: 'financialImpactCustomers',
  employees: 'financialImpactEmployees',
  vatSummary: 'vatPosition',
  vatBalance: 'vatBalanceBreakdown',
  vatDetails: 'vatDetailsByPeriod',
  vatReconciliation: 'vatReconciliations',
  margin: 'incomeExpensesAndMonthlyResult',
  channels: 'incomeBySalesChannel',
  receipts: 'receiptTrends',
  expenses: 'expensesByCategoryTitle',
  monthlyIncome: 'incomeBySalesChannel',
  monthlyExpense: 'expensesByCategoryTitle',
} as const;

export type ChartKind = keyof typeof titles;
type Chart = {kind: ChartKind; section: HTMLElement};
type Viewer = {
  register: (chart: Chart) => () => void;
  open: (kind: ChartKind) => void;
  present?: (button: HTMLButtonElement) => void;
  active?: ChartKind;
  target: HTMLDialogElement | null;
};

export const ChartViewer = createContext<Viewer | null>(null);

// Use the initial scroll position so reaching a chart edge never skips a section.
function swipeOrigin(event: TouchEvent, dialog: HTMLDialogElement) {
  const target = event.target;
  if (event.touches.length !== 1 || !(target instanceof Element) ||
      target.closest('input,select,textarea,[contenteditable="true"]')) return;
  let previous = true;
  let next = true;
  for (let node: Element | null = target; node && node !== dialog; node = node.parentElement) {
    const range = node.scrollWidth - node.clientWidth;
    if (range <= 1 || !['scroll', 'auto'].includes(getComputedStyle(node).overflowX)) continue;
    if (node.scrollLeft > 1) previous = false;
    if (node.scrollLeft < range - 1) next = false;
  }
  return {
    touch: event.touches[0], previous, next,
    portrait: matchMedia('(orientation: portrait)').matches,
    slider: !!target.closest('[role="slider"]'), time: event.timeStamp,
  };
}

function motionEnabled() {
  return !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function animateDialog(dialog: HTMLDialogElement) {
  return dialog.animate([
    {opacity: 0, transform: 'var(--report-orientation) translate(5%, 10%) scale(.9)'},
    {opacity: 1, transform: 'var(--report-orientation) translate(0, 0) scale(1)'},
  ], {duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards'});
}

// Keep scrolled charts and lists at their current position while they slide out.
function captureSlide(slide: HTMLElement) {
  const copy = transitionSnapshot(slide);
  const copies = copy.querySelectorAll('*');
  const offsets = [slide, ...slide.querySelectorAll('*')].flatMap((node, i) =>
    node.scrollTop || node.scrollLeft ? [{node: i ? copies[i - 1] : copy, top: node.scrollTop, left: node.scrollLeft}] : []);
  slide.after(copy);
  for (const {node, top, left} of offsets) node?.scrollTo({top, left, behavior: 'instant'});
  return copy;
}

export default function ReportChartViewer({children, label}: {children: ReactNode; label: string}) {
  const t = useTranslations('analytics');
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const [charts, setCharts] = useState<Chart[]>([]);
  const [active, setActive] = useState<ChartKind>();
  const [indexOpen, setIndexOpen] = useState(false);
  const indexButton = useRef<HTMLButtonElement>(null);
  const origin = useRef<{button: HTMLButtonElement; top: number} | null>(null);
  const previous = useRef<Chart | undefined>(undefined);
  const outgoing = useRef<HTMLElement | null>(null);
  const entrance = useRef<Animation | null>(null);
  const closing = useRef(false);
  const position = charts.findIndex(chart => chart.kind === active);
  const current = charts[position];
  const register = useCallback((chart: Chart) => {
    setCharts(list => [...list, chart].sort((a, b) =>
      a.section === b.section ? 0 : a.section.compareDocumentPosition(b.section) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    return () => setCharts(list => list.filter(item => item !== chart));
  }, []);

  const open = useCallback((kind: ChartKind) => {
    if (closing.current) return;
    if (dialog?.open && kind !== previous.current?.kind && motionEnabled()) {
      const slide = dialog.querySelector<HTMLElement>('.report-chart-slide:not([inert])');
      if (slide && !dialog.querySelector(':scope > nav')) outgoing.current = captureSlide(slide);
    }
    setIndexOpen(false);
    setActive(kind);
  }, [dialog]);

  function close() {
    if (!dialog?.open || closing.current) return;
    const animation = entrance.current;
    if (!animation || !motionEnabled()) return dialog.close();
    closing.current = true;
    animation.playbackRate = -1.35;
    animation.play();
    const finish = () => {
      if (entrance.current === animation) dialog.close();
    };
    void animation.finished.then(finish, finish);
  }

  function present(button: HTMLButtonElement) {
    origin.current = {button, top: window.scrollY};
    open(charts[0].kind);
  }

  useLayoutEffect(() => {
    if (!dialog) return;
    const last = previous.current;
    previous.current = current;
    if (!current) {
      if (dialog.open) dialog.close();
      if (origin.current) {
        const {button, top} = origin.current;
        origin.current = null;
        button.focus({preventScroll: true});
        window.scrollTo({top, behavior: 'instant'});
      } else if (last?.section.isConnected) {
        const section = last.section.getClientRects().length ? last.section :
          last.section.closest<HTMLElement>('#iva') ?? last.section.previousElementSibling;
        const focus = section?.querySelector<HTMLElement>('.chart-expand-action') ?? section;
        if (focus instanceof HTMLElement) {
          if (!focus.hasAttribute('tabindex') && focus.tagName !== 'BUTTON') focus.tabIndex = -1;
          focus.focus({preventScroll: true});
        }
        section?.scrollIntoView({block: 'center', behavior: 'instant'});
      }
      return;
    }
    if (!dialog.open) {
      dialog.showModal();
      if (motionEnabled()) entrance.current = animateDialog(dialog);
    } else if (last && last !== current) {
      if (!dialog.contains(document.activeElement) || document.activeElement?.matches(':disabled')) {
        indexButton.current?.focus({preventScroll: true});
      }
      const snapshot = outgoing.current;
      outgoing.current = null;
      const slide = dialog.querySelector<HTMLElement>('.report-chart-slide:not([inert])');
      if (slide && motionEnabled()) {
        const animations = slidePage(slide, snapshot, charts.indexOf(last) < position, {
          duration: 175, easing: 'cubic-bezier(.16, .7, .3, 1)',
        });
        const clear = () => snapshot?.remove();
        void animations[0].finished.then(clear, clear);
        return () => {
          animations.forEach(animation => animation.cancel());
          clear();
        };
      }
      snapshot?.remove();
    }
  }, [dialog, current, charts, position]);

  useLayoutEffect(() => {
    if (!dialog || !current || indexOpen) return;
    const slide = dialog.querySelector<HTMLElement>('.report-chart-slide:not([inert])');
    if (!slide) return;
    let start: ReturnType<typeof swipeOrigin>;
    let feedback: Animation | undefined;
    const move = (step: number) => {
      if (closing.current) return;
      const chart = charts[position + step];
      if (chart) return open(chart.kind);
      feedback?.cancel();
      feedback = motionEnabled()
        ? slide.animate([
            {transform: 'translateX(0)'}, {transform: `translateX(${-step * 6}%)`, offset: .32}, {transform: 'translateX(0)'},
          ], {duration: 320, easing: 'ease-out'})
        : dialog?.querySelector('.chart-dialog-actions strong')?.animate(
            [{opacity: 1}, {opacity: .55}, {opacity: 1}], {duration: 320});
    };
    function key(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented ||
          (event.target instanceof Element && event.target.closest('input,select,[role="slider"]'))) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        move(event.key === 'ArrowRight' ? 1 : -1);
      }
    }
    const reset = () => {
      start = undefined;
      slide.style.transform = '';
    };
    const begin = (event: TouchEvent) => {
      reset();
      feedback?.cancel();
      start = swipeOrigin(event, dialog);
    };
    const swipe = (event: TouchEvent) => {
      if (!start) return;
      const {touch, portrait, slider, time, previous, next} = start;
      const point = event.changedTouches[0];
      if (point.identifier !== touch.identifier) return reset();
      const dx = point.clientX - touch.clientX;
      const dy = point.clientY - touch.clientY;
      const [along, across] = portrait ? [dy, dx] : [dx, dy];
      const distance = Math.abs(along);
      const step = along < 0 ? 1 : -1;
      const end = event.type === 'touchend';
      if (distance < 6 && Math.abs(across) < 6) {
        if (end || slide.style.transform) reset();
        return;
      }
      // Leave scrolling lists, overflowing charts and deliberate slider drags alone.
      if (distance < Math.abs(across) * 1.1 || !(step > 0 ? next : previous) ||
          (slider && event.timeStamp - time > 220)) return reset();
      if (event.cancelable) event.preventDefault();
      const edge = !charts[position + step];
      if (!end && motionEnabled()) {
        // Increase resistance at either boundary and hold the offset until release.
        const shift = edge ? along * 65 / (90 + distance) : along;
        slide.style.transform = `translateX(${shift}px)`;
      }
      if (!edge && distance >= (end ? 14 : 20)) {
        move(step);
        reset();
      } else if (end) {
        const transform = slide.style.transform;
        reset();
        if (transform) {
          feedback = slide.animate([{transform}, {transform: 'translateX(0)'}],
            {duration: 230, easing: 'cubic-bezier(.2, 1.5, .45, 1)'});
        } else if (edge) move(step);
      }
    };
    dialog.addEventListener('keydown', key);
    dialog.addEventListener('touchstart', begin, {passive: true});
    dialog.addEventListener('touchmove', swipe, {passive: false});
    dialog.addEventListener('touchend', swipe);
    dialog.addEventListener('touchcancel', reset);
    return () => {
      reset();
      feedback?.cancel();
      dialog.removeEventListener('keydown', key);
      dialog.removeEventListener('touchstart', begin);
      dialog.removeEventListener('touchmove', swipe);
      dialog.removeEventListener('touchend', swipe);
      dialog.removeEventListener('touchcancel', reset);
    };
  }, [dialog, current, charts, position, indexOpen, open]);

  useLayoutEffect(() => {
    if (indexOpen) dialog?.querySelector<HTMLElement>('nav [aria-current]')?.focus();
  }, [indexOpen, dialog]);

  function closeIndex() {
    setIndexOpen(false);
    indexButton.current?.focus();
  }

  return <ChartViewer.Provider value={{register, active, open, present: charts.length ? present : undefined, target: dialog}}>
    {children}
    <dialog ref={setDialog} className="report-chart-dialog" aria-label={label}
      onCancel={event => { event.preventDefault(); if (indexOpen) closeIndex(); else close(); }}
      onClose={() => {
        entrance.current?.cancel();
        entrance.current = null;
        closing.current = false;
        setActive(undefined);
        setIndexOpen(false);
      }}>
      {current && <div className="chart-dialog-actions">
        <button type="button" className="btn btn-neutral btn-icon-only" aria-label={t('previousSection')}
          disabled={position === 0} onClick={() => open(charts[position - 1].kind)}>‹</button>
        <strong aria-live="polite" aria-atomic="true">{position + 1} / {charts.length}
          <span className="sr-only"> {t(titles[current.kind])}</span>
        </strong>
        <button type="button" ref={indexButton} className="btn btn-lg btn-default" aria-expanded={indexOpen}
          onClick={() => setIndexOpen(!indexOpen)}>{t('contents')}</button>
        <span>{label}</span>
        <button type="button" className="btn btn-neutral btn-icon-only" aria-label={t('nextSection')}
          disabled={position === charts.length - 1} onClick={() => open(charts[position + 1].kind)}>›</button>
        <button type="button" className="btn btn-neutral btn-icon-only modal-close-button" aria-label={t('close')}
          onClick={close}><span className="btn-icon" aria-hidden="true">×</span></button>
      </div>}
      {indexOpen && <nav aria-label={t('reportContents')}>
        {charts.map(({kind}, i) => <button key={kind} type="button" className="btn btn-lg btn-default"
          aria-current={kind === active ? 'step' : undefined} onClick={() => {closeIndex(); open(kind);}}>
          {i + 1}. {t(titles[kind])}
        </button>)}
      </nav>}
    </dialog>
  </ChartViewer.Provider>;
}
