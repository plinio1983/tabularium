"use client";

import {useTranslations} from 'next-intl';
import {useEffect, useState} from "react";
import {createPortal} from "react-dom";

function selectedIdsForForm(formId: string) {
  return [...new Set(Array.from(document.querySelectorAll<HTMLInputElement>(
    `input[name="ids"][form="${formId}"]:checked, form#${formId} input[name="ids"]:checked`,
  )).map(input => input.value))];
}

export default function BulkCopyIncomesModal({formId, action}: {formId: string; action: string}) {
  const tr = useTranslations('records');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const open = (event: Event) => {
      const detail = (event as CustomEvent<{formId?: string}>).detail;
      if (detail?.formId !== formId) return;
      const ids = selectedIdsForForm(formId);
      if (ids.length < 2) return;
      setSelectedIds(ids);
      setIsOpen(true);
    };
    document.addEventListener("income-bulk-copy-request", open);
    return () => document.removeEventListener("income-bulk-copy-request", open);
  }, [formId]);

  if (!isOpen) return null;
  return createPortal(<div className="app-form-modal-backdrop bulk-category-modal-backdrop bulk-copy-expenses-backdrop" role="presentation" onMouseDown={event => {
    if (event.target === event.currentTarget) setIsOpen(false);
  }}>
    <div className="app-form-modal bulk-category-modal bulk-copy-expenses-modal" role="dialog" aria-modal="true" aria-labelledby={`${formId}-copy-modal-title`}>
      <div className="modal-toolbar-card toolbar-card"><div><h2 id={`${formId}-copy-modal-title`}>{tr('copyIncome2')}</h2><p className="muted">{tr('selectedIncomeEntries')} <strong>{selectedIds.length}</strong></p></div><button className="btn btn-neutral btn-icon-only modal-close-button" type="button" aria-label={tr('close')} onClick={() => setIsOpen(false)}><span className="btn-icon">×</span></button></div>
      <form action={action} method="post" className="form bulk-category-modal-form bulk-copy-expenses-form">
        <input type="hidden" name="bulkAction" value="copy"/>{selectedIds.map(id => <input key={id} type="hidden" name="ids" value={id}/>)}
        <fieldset><legend>{tr('orderAndDueDates')}</legend>
          <label className="bulk-copy-option"><input type="radio" name="dateMode" value="ORIGINAL"/><span><strong>{tr('keepOriginalDates')}</strong><small>{tr('copiesRetainTheOrderDateDueDate')}</small></span></label>
          <label className="bulk-copy-option"><input type="radio" name="dateMode" value="CURRENT_MONTH_SAME_DAY" defaultChecked/><span><strong>{tr('recalculateKeepingTheDayOfTheMonth')}</strong><small>{tr('shiftDatesAndAccountingPeriodToThe')}</small></span></label>
          <label className="bulk-copy-option"><input type="radio" name="dateMode" value="FROM_TODAY"/><span><strong>{tr('recalculateFromToday')}</strong><small>{tr('setTheOrderDateToTodayAnd')}</small></span></label>
        </fieldset>
        <fieldset><legend>{tr('incomingPayments')}</legend>
          <label className="bulk-copy-option"><input type="radio" name="creditMode" value="NONE" defaultChecked/><span><strong>{tr('doNotCopyIncomingPayments')}</strong><small>{tr('newIncomeWillBeOutstanding')}</small></span></label>
          <label className="bulk-copy-option"><input type="radio" name="creditMode" value="ORIGINAL"/><span><strong>{tr('copyIncomingPaymentsAndDates')}</strong><small>{tr('keepTheOriginalReceiptDates')}</small></span></label>
          <label className="bulk-copy-option"><input type="radio" name="creditMode" value="TODAY"/><span><strong>{tr('copyPaymentsReceivedWithTodaySDate')}</strong><small>{tr('setAllReceiptDatesToToday')}</small></span></label>
          <label className="bulk-copy-option"><input type="radio" name="creditMode" value="RELATIVE_TO_ORDER"/><span><strong>{tr('recalculateFromOrderDate')}</strong><small>{tr('keepEachIncomingPaymentSOriginalOffset')}</small></span></label>
        </fieldset>
        <div className="actions-row form-actions-row"><button type="button" className="btn btn-lg btn-default" onClick={() => setIsOpen(false)}><span className="btn-icon">×</span> {tr('cancel')}</button><button type="submit" className="btn btn-lg btn-primary"><span className="btn-icon">⧉</span> {tr('copyIncome2')}</button></div>
      </form>
    </div>
  </div>, document.body);
}
