'use client';

import {useLayoutEffect, useState} from 'react';
import CashRegisterReceiptDetailModal from '@/components/CashRegisterReceiptDetailModal';

export default function IncomeReceiptSelectionController({returnTo}: {returnTo: string}) {
  const [detailId, setDetailId] = useState<number | null>(null);
  useLayoutEffect(() => {
    const inputs = () => Array.from(document.querySelectorAll<HTMLInputElement>('input[name="ids"][form="incomeBulkForm"], input[name="ids"][form="cashRegisterReceiptBulkForm"]'));
    function sync() {
      const all = inputs();
      const receiptSelected = all.some(input => input.form?.id === 'cashRegisterReceiptBulkForm' && input.checked);
      const incomeSelected = all.some(input => input.form?.id === 'incomeBulkForm' && input.checked);
      all.forEach(input => {input.disabled = input.form?.id === 'incomeBulkForm' ? receiptSelected : incomeSelected;});
      const selectedReceiptIds = new Set(all.filter(item => item.form?.id === 'cashRegisterReceiptBulkForm' && item.checked).map(item => item.value));
      document.querySelectorAll<HTMLInputElement>('[data-receipt-group-ids]').forEach(input => {
        const ids = (input.dataset.receiptGroupIds || '').split(',');
        const count = ids.filter(id => selectedReceiptIds.has(id)).length;
        input.checked = count === ids.length && count > 0;
        input.indeterminate = count > 0 && count < ids.length;
        input.disabled = incomeSelected;
      });
      const incomeBar = document.getElementById('incomeBulkForm');
      const receiptBar = document.getElementById('cashRegisterReceiptBulkForm');
      if (incomeBar) {incomeBar.hidden = receiptSelected; incomeBar.inert = receiptSelected;}
      if (receiptBar) {receiptBar.hidden = !receiptSelected; receiptBar.inert = !receiptSelected;}
      document.querySelectorAll<HTMLInputElement>('.bulk-select-all[data-bulk-target="incomeBulkForm"], .bulk-select-all[data-bulk-target="cashRegisterReceiptBulkForm"]').forEach(input => {
        input.disabled = input.dataset.bulkTarget === 'incomeBulkForm' ? receiptSelected : incomeSelected;
      });
    }
    function change(event: Event) {
      const target = event.target;
      if (!(target instanceof HTMLInputElement)) return;
      const all = inputs();
      if (target.dataset.receiptGroupIds !== undefined) {
        const ids = target.dataset.receiptGroupIds.split(',');
        all.filter(input => input.form?.id === 'cashRegisterReceiptBulkForm' && ids.includes(input.value) && !input.disabled).forEach(input => {input.checked = target.checked;});
      } else if (target.matches('input[name="ids"]')) {
        all.filter(input => input.form === target.form && input.value === target.value).forEach(input => {input.checked = target.checked;});
      } else if (target.classList.contains('bulk-select-all')) {
        all.filter(input => input.form?.id === target.dataset.bulkTarget && !input.disabled).forEach(input => {input.checked = target.checked;});
      } else return;
      sync();
      // Notify the existing bulk controller also when the source is a group checkbox.
      document.dispatchEvent(new Event('bulk-selection-change'));
    }
    const detail = (event: Event) => setDetailId((event as CustomEvent<number>).detail);
    const clickReceipt = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || target.closest('a, button, input, label, select, textarea')) return;
      const row = target.closest<HTMLElement>('[data-income-receipt-id]');
      if (row) setDetailId(Number(row.dataset.incomeReceiptId));
    };
    const keyReceipt = (event: KeyboardEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.matches('[data-income-receipt-id]') || !['Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      setDetailId(Number(target.dataset.incomeReceiptId));
    };
    document.addEventListener('change', change, true);
    document.addEventListener('income-receipts:detail', detail);
    document.addEventListener('click', clickReceipt);
    document.addEventListener('keydown', keyReceipt);
    sync();
    return () => {document.removeEventListener('change', change, true); document.removeEventListener('income-receipts:detail', detail); document.removeEventListener('click', clickReceipt); document.removeEventListener('keydown', keyReceipt);};
  }, [returnTo]);
  return detailId === null ? null : <CashRegisterReceiptDetailModal receiptId={detailId} returnTo={returnTo} onClose={() => setDetailId(null)}/>;
}
