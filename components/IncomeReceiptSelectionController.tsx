'use client';

import {useTranslations} from 'next-intl';
import {useLayoutEffect, useState} from 'react';
import FloatingFeedback from '@/components/FloatingFeedback';
import ReceiptBulkEditModal from '@/components/ReceiptBulkEditModal';
import CashRegisterReceiptDetailModal from '@/components/CashRegisterReceiptDetailModal';
import CashRegisterReceiptEditModal from '@/components/CashRegisterReceiptEditModal';

export default function IncomeReceiptSelectionController({returnTo, receiptsOnly = false}: {returnTo: string; receiptsOnly?: boolean}) {
  const tr = useTranslations('records');
  const [view, setView] = useState<{id: number; mode: 'detail' | 'edit'} | {mode: 'bulk'; ids: number[]} | {mode: 'saved'; count: number} | null>(null);
  useLayoutEffect(() => {
    const inputs = () => Array.from(document.querySelectorAll<HTMLInputElement>('input[name="ids"][form="incomeBulkForm"], input[name="ids"][form="cashRegisterReceiptBulkForm"]'));
    function sync() {
      const all = inputs();
      const receiptSelected = all.some(input => input.form?.id === 'cashRegisterReceiptBulkForm' && input.checked);
      const incomeSelected = all.some(input => input.form?.id === 'incomeBulkForm' && input.checked);
      const hasOrders = all.some(input => input.form?.id === 'incomeBulkForm');
      const hasReceipts = all.some(input => input.form?.id === 'cashRegisterReceiptBulkForm');
      const showReceipts = receiptsOnly || receiptSelected || (!hasOrders && hasReceipts);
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
      if (incomeBar) {incomeBar.hidden = showReceipts; incomeBar.inert = showReceipts;}
      if (receiptBar) {receiptBar.hidden = !showReceipts; receiptBar.inert = !showReceipts;}
      document.querySelectorAll<HTMLInputElement>('.bulk-select-all[data-bulk-target="incomeBulkForm"], .bulk-select-all[data-bulk-target="cashRegisterReceiptBulkForm"]').forEach(input => {
        if (input.dataset.incomeListHeader !== undefined) {
          input.dataset.bulkTarget = showReceipts ? 'cashRegisterReceiptBulkForm' : 'incomeBulkForm';
          input.setAttribute('aria-label', showReceipts ? tr('selectAllReceipts')
            : hasReceipts && !incomeSelected ? tr('selectAllOrdersOrReceipts') : tr('selectAllOrders'));
        }
        input.disabled = input.dataset.bulkTarget === 'incomeBulkForm' ? !hasOrders || receiptSelected : !hasReceipts || incomeSelected;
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
    const detail = (event: Event) => {const id = Number((event as CustomEvent<number>).detail); if (Number.isInteger(id) && id > 0) setView({id, mode: 'detail'});};
    const edit = (event: Event) => {const id = Number((event as CustomEvent<number>).detail); if (Number.isInteger(id) && id > 0) setView({id, mode: 'edit'});};
    const bulkEdit = (event: Event) => {
      const {formId} = (event as CustomEvent<{formId: string}>).detail;
      if (formId !== 'cashRegisterReceiptBulkForm') return;
      const ids = [...new Set(inputs().filter(input => input.form?.id === formId && input.checked && !input.disabled)
        .map(input => Number(input.value)))];
      if (ids.length > 1) setView({mode: 'bulk', ids});
    };
    const clickEdit = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const trigger = target?.closest<HTMLElement>('[data-receipt-edit-id]');
      if (!trigger || trigger.getAttribute('aria-disabled') === 'true') return;
      const id = Number(trigger.dataset.receiptEditId);
      if (!Number.isInteger(id) || id <= 0) return;
      event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
      setView({id, mode: 'edit'});
    };
    const clickReceipt = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || target.closest('a, button, input, label, select, textarea')) return;
      const row = target.closest<HTMLElement>('[data-income-receipt-id]');
      if (row) setView({id: Number(row.dataset.incomeReceiptId), mode: 'detail'});
    };
    const keyReceipt = (event: KeyboardEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.matches('[data-income-receipt-id]') || !['Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      setView({id: Number(target.dataset.incomeReceiptId), mode: 'detail'});
    };
    document.addEventListener('bulk-edit-request', bulkEdit);
    document.addEventListener('change', change, true);
    document.addEventListener('income-receipts:detail', detail);
    document.addEventListener('cash-register-receipt:edit', edit);
    document.addEventListener('click', clickEdit, true);
    document.addEventListener('click', clickReceipt);
    document.addEventListener('keydown', keyReceipt);
    sync();
    return () => {document.removeEventListener('bulk-edit-request', bulkEdit); document.removeEventListener('change', change, true); document.removeEventListener('income-receipts:detail', detail); document.removeEventListener('cash-register-receipt:edit', edit); document.removeEventListener('click', clickEdit, true); document.removeEventListener('click', clickReceipt); document.removeEventListener('keydown', keyReceipt);};
  }, [returnTo, receiptsOnly]);
  useLayoutEffect(() => {
    if (view?.mode !== 'saved') return;
    const timeout = window.setTimeout(() => setView(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [view]);
  if (!view) return null;
  if (view.mode === 'saved') return <FloatingFeedback onClose={() => setView(null)}>{view.count === 1 ? tr('label1ReceiptUpdated') : view.count + tr('receiptsUpdated')}</FloatingFeedback>;
  if (view.mode === 'bulk') return <ReceiptBulkEditModal ids={view.ids} onClose={() => setView(null)}
    onSaved={count => setView({mode: 'saved', count})}/>;
  return view.mode === 'edit'
    ? <CashRegisterReceiptEditModal receiptId={view.id} onClose={() => setView(null)}/>
    : <CashRegisterReceiptDetailModal receiptId={view.id} returnTo={returnTo} onClose={() => setView(null)} onEdit={() => setView({id: view.id, mode: 'edit'})}/>;
}
