'use client';

import {createContext, useCallback, useLayoutEffect, useRef, useState, type ReactNode} from 'react';

export const titles = {
  summary: 'Riepilogo economico',
  movements: 'IVA e composizione dei movimenti',
  indicators: 'Indicatori fiscali',
  comparison: 'Confronto mesi',
  composition: 'Composizione e impatto delle spese',
  fiscal: 'Panoramica fiscale e non fiscale',
  results: 'Andamento e report mensile',
  suppliers: 'Incidenza economica · Fornitori',
  customers: 'Incidenza economica · Clienti',
  employees: 'Incidenza economica · Dipendenti',
  vatSummary: 'Situazione IVA',
  vatBalance: 'Composizione del saldo IVA',
  vatDetails: 'Dettaglio IVA per periodo',
  vatReconciliation: 'Riconciliazioni IVA',
  margin: 'Entrate, spese e risultato mensile',
  channels: 'Entrate per canale di vendita',
  receipts: 'Andamento scontrini',
  expenses: 'Spese per categoria',
  monthlyIncome: 'Entrate per canale di vendita',
  monthlyExpense: 'Spese per categoria',
};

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

// The dialog is rotated in portrait. Ignore gestures owned by the chart or
// a horizontal scroll area, including overflowing legends.
function swipeOrigin(target: EventTarget | null, dialog: HTMLDialogElement) {
  if (!(target instanceof Element) || target.closest('a,button:not(.impact-entry > button, .impact-other),input,select,summary,[role="slider"],[role="button"]')) return false;
  for (let node: Element | null = target; node && node !== dialog; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth + 1 && ['scroll', 'auto'].includes(getComputedStyle(node).overflowX)) return false;
  }
  return true;
}

export default function ReportChartViewer({children, label}: {children: ReactNode; label: string}) {
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const [charts, setCharts] = useState<Chart[]>([]);
  const [active, setActive] = useState<ChartKind>();
  const [indexOpen, setIndexOpen] = useState(false);
  const indexButton = useRef<HTMLButtonElement>(null);
  const origin = useRef<{button: HTMLButtonElement; top: number} | null>(null);
  const previous = useRef<Chart | undefined>(undefined);
  const position = charts.findIndex(chart => chart.kind === active);
  const current = charts[position];
  const register = useCallback((chart: Chart) => {
    setCharts(list => [...list, chart].sort((a, b) =>
      a.section === b.section ? 0 : a.section.compareDocumentPosition(b.section) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    return () => setCharts(list => list.filter(item => item !== chart));
  }, []);

  const open = useCallback((kind: ChartKind) => {
    setIndexOpen(false);
    setActive(kind);
  }, []);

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
    if (!dialog.open) dialog.showModal();
    else if (last && last !== current) {
      if (!dialog.contains(document.activeElement) || document.activeElement?.matches(':disabled')) {
        indexButton.current?.focus({preventScroll: true});
      }
      const forward = charts.indexOf(last) < position;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        dialog.querySelector('.report-chart-slide')?.animate([
          {transform: `translateX(${forward ? 10 : -10}%)`, opacity: .35},
          {transform: 'translateX(0)', opacity: 1},
        ], {duration: 210, easing: 'ease-out'});
      }
    }
  }, [dialog, current, charts, position]);

  useLayoutEffect(() => {
    if (!dialog || !current || indexOpen) return;
    let start: Touch | undefined;
    function move(step: number) {
      const chart = charts[position + step];
      if (chart) open(chart.kind);
    }
    function key(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented ||
          (event.target instanceof Element && event.target.closest('input,select,[role="slider"]'))) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        move(event.key === 'ArrowRight' ? 1 : -1);
      }
    }
    const begin = (event: TouchEvent) => {
      start = event.touches.length === 1 && swipeOrigin(event.target, dialog) ? event.touches[0] : undefined;
    };
    function end(event: TouchEvent) {
      if (!start) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      start = undefined;
      const [along, across] = matchMedia('(orientation: portrait)').matches ? [dy, dx] : [dx, dy];
      if (Math.abs(along) >= 55 && Math.abs(along) > Math.abs(across) * 1.5) move(along < 0 ? 1 : -1);
    }
    dialog.addEventListener('keydown', key);
    dialog.addEventListener('touchstart', begin, {passive: true});
    dialog.addEventListener('touchend', end);
    return () => {
      dialog.removeEventListener('keydown', key);
      dialog.removeEventListener('touchstart', begin);
      dialog.removeEventListener('touchend', end);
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
      onCancel={event => { if (indexOpen) { event.preventDefault(); closeIndex(); } }}
      onClose={() => {setActive(undefined); setIndexOpen(false);}}>
      {current && <div className="chart-dialog-actions">
        <button type="button" className="btn btn-neutral btn-icon-only" aria-label="Sezione precedente"
          disabled={position === 0} onClick={() => open(charts[position - 1].kind)}>‹</button>
        <strong aria-live="polite" aria-atomic="true">{position + 1} / {charts.length}
          <span className="sr-only"> {titles[current.kind]}</span>
        </strong>
        <button type="button" className="btn btn-neutral btn-icon-only" aria-label="Sezione successiva"
          disabled={position === charts.length - 1} onClick={() => open(charts[position + 1].kind)}>›</button>
        <span>{label}</span>
        <button type="button" ref={indexButton} className="btn btn-lg btn-default" aria-expanded={indexOpen}
          onClick={() => setIndexOpen(!indexOpen)}>Indice</button>
        <button type="button" className="btn btn-neutral btn-icon-only modal-close-button" aria-label="Chiudi"
          onClick={() => dialog?.close()}><span className="btn-icon" aria-hidden="true">×</span></button>
      </div>}
      {indexOpen && <nav aria-label="Indice del report">
        {charts.map(({kind}, i) => <button key={kind} type="button" className="btn btn-lg btn-default"
          aria-current={kind === active ? 'step' : undefined} onClick={() => {closeIndex(); open(kind);}}>
          {i + 1}. {titles[kind]}
        </button>)}
      </nav>}
    </dialog>
  </ChartViewer.Provider>;
}
