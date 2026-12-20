'use client';

import {useLayoutEffect, useRef} from 'react';

const triggers = [
  '.bulk-select-all[data-bulk-target="incomeBulkForm"]',
  '[data-bulk-source="incomeBulkForm"] .floating-bulk-select-all-inline input',
].join(', ');

export default function IncomeSelectAllMenu({orders, receipts}: {orders: number; receipts: number}) {
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const menu = panel.current!;
    function open(event: MouseEvent) {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || !input.matches(triggers)) return;
      // Let the normal checkbox complete or clear an existing selection.
      if (document.querySelector('input[name="ids"][form="incomeBulkForm"]:checked')) return;
      event.preventDefault();
      const rect = input.getBoundingClientRect();
      menu.showPopover();
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 8));
      const top = rect.bottom + menu.offsetHeight + 14 <= window.innerHeight
        ? rect.bottom + 6 : Math.max(8, rect.top - menu.offsetHeight - 6);
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
      menu.querySelector('button')?.focus({preventScroll: true});
    }
    function close() {
      if (menu.matches(':popover-open')) menu.hidePopover();
    }
    document.addEventListener('click', open, true);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close);
    return () => {
      document.removeEventListener('click', open, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close);
    };
  }, []);

  function select(formId: string) {
    panel.current?.hidePopover();
    const source = document.querySelector<HTMLInputElement>(`#${formId} .bulk-select-all`);
    if (!source || source.disabled) return;
    source.checked = true;
    source.dispatchEvent(new Event('change', {bubbles: true}));
  }

  return <div ref={panel} popover="auto" className="income-select-all-menu" role="group" aria-label="Seleziona tutti">
    <button type="button" onClick={() => select('incomeBulkForm')}>Ordini <strong>{orders.toLocaleString('it-IT')}</strong></button>
    <button type="button" onClick={() => select('cashRegisterReceiptBulkForm')}>Scontrini <strong>{receipts.toLocaleString('it-IT')}</strong></button>
  </div>;
}
