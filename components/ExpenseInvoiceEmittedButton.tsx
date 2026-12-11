'use client';

import {useState} from 'react';

export default function ExpenseInvoiceEmittedButton({action, label = 'Segna fattura emessa', disabled = false}: {action: string; label?: string; disabled?: boolean}) {
  const [submitting, setSubmitting] = useState(false);

  return <form className="expense-invoice-quick-action" action={action} method="post" onSubmit={event => {
    if (submitting || disabled) {
      event.preventDefault();
      return;
    }
    setSubmitting(true);
  }}>
    <input type="hidden" name="_action" value="invoice_emitted"/>
    <button className="btn btn-md btn-default" type="submit" disabled={submitting || disabled}>
      {submitting ? 'Salvataggio…' : <><span className="btn-icon" aria-hidden="true">✓</span> {label}</>}
    </button>
  </form>;
}
