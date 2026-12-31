'use client';

import {useTranslations} from 'next-intl';
import {useState} from 'react';

export default function ExpenseInvoiceEmittedButton({action, expenseId, label: providedLabel, disabled = false}: {action: string; expenseId: number; label?: string; disabled?: boolean}) {
  const tr = useTranslations('records');
  const label = providedLabel ?? tr('markInvoiceAsIssued');
  const [submitting, setSubmitting] = useState(false);

  return <form className="expense-invoice-quick-action" action={action} method="post" onSubmit={event => {
    if (submitting || disabled) {
      event.preventDefault();
      return;
    }
    setSubmitting(true);
  }}>
    <input type="hidden" name="_action" value="invoice_emitted"/>
    <button className="btn btn-lg btn-default" type="submit" data-expense-accounting-id={expenseId} disabled={submitting || disabled}>
      {submitting ? tr('saving') : <><span className="btn-icon" aria-hidden="true">✓</span> {label}</>}
    </button>
  </form>;
}
