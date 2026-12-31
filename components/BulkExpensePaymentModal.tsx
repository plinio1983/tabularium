"use client";
import {useTranslations, useLocale} from 'next-intl';
import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {DateField} from '@/components/FormControls';
import {CurrencyInput} from '@/components/CurrencyInput';
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {dateInputInTimeZone} from '@/lib/company-time';
import {allocateBulkPayment, paymentCents, type bulkPaymentRows} from '@/lib/expense-bulk-payment';
type Option = {id: number; name: string; icon?: string | null; isFallback?: boolean | null; systemRole?: string | null};
type Rows = ReturnType<typeof bulkPaymentRows>;

export default function BulkExpensePaymentModal({ids, banks, methods, onClose, onSaved}: {ids: number[]; banks: Option[]; methods: Option[]; onClose: () => void; onSaved: () => void}) {
  const tr = useTranslations('records');
  const locale = useLocale();
  const money = (cents: number) => (cents / 100).toLocaleString(locale, {style: 'currency', currency: 'EUR'});
  const timeZone = useCompanyTimeZone();
  const [rows, setRows] = useState<Rows | null>(null);
  const [error, setError] = useState('');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [paymentDate, setPaymentDate] = useState(() => dateInputInTimeZone(timeZone));
  const [methodId, setMethodId] = useState('');
  const [bankId, setBankId] = useState('');
  const lock = useRef(false);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 900px)');
    const update = () => setMobile(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const content = dialog.current?.querySelector<HTMLElement>('.bulk-payment-content');
    if (content) content.scrollTop = 0;
    if (mobile) dialog.current?.querySelector<HTMLElement>('#bulk-payment-title')?.focus();
  }, [step, mobile]);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/expenses/bulk-payment?${new URLSearchParams(ids.map(id => ['ids', String(id)]))}`, {cache: 'no-store', signal: controller.signal})
      .then(async response => {const data = await response.json(); if (!response.ok) throw new Error(data.error); setRows(data.rows); setAmount((data.rows.reduce((sum: number, row: Rows[number]) => sum + row.residualCents, 0) / 100).toFixed(2));})
      .catch(err => {if (err.name !== 'AbortError') setError(err.message);});
    return () => controller.abort();
  }, [ids]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    document.body.classList.add('bulk-attachments-modal-open');
    dialog.current?.querySelector<HTMLElement>('button')?.focus();
    return () => {document.body.classList.remove('bulk-attachments-modal-open'); previous?.focus();};
  }, []);
  const total = rows?.reduce((sum, row) => sum + row.residualCents, 0) ?? 0;
  let allocation: ReturnType<typeof allocateBulkPayment> = [];
  let validation = '';
  if (rows) {try {allocation = allocateBulkPayment(rows, paymentCents(amount));} catch (err) {validation = (err as Error).message;}}
  const summaryRows = (allocation.length ? allocation : (rows ?? []).map(row => ({...row, allocatedCents: 0}))).map(row => {
    const balance = row.residualCents - row.allocatedCents;
    const status = row.residualCents === 0 ? {label: tr('alreadyPaid'), tone: 'tone-muted'}
      : !row.allocatedCents ? {label: tr('unchanged'), tone: 'tone-waiting'}
      : balance === 0 ? {label: tr('paid3'), tone: 'tone-paid'} : {label: tr('partialCoverage'), tone: 'tone-partial'};
    return {...row, balance, status};
  });
  const allocatedTotal = summaryRows.reduce((sum, row) => sum + row.allocatedCents, 0);
  const vat = rows?.[0]?.expenseType === 'VAT_SETTLEMENT';
  const allowedMethods = methods.filter(m => !vat || (m.systemRole !== 'CASH' && m.name.trim().toLowerCase() !== 'cash'));
  const cashMethod = methods.find(method => String(method.id) === methodId);
  const cash = cashMethod?.systemRole === 'CASH' || cashMethod?.name.trim().toLowerCase() === 'cash';
  const cashBank = banks.find(bank => bank.name.toLowerCase() === 'cassa') ?? banks.find(bank => bank.isFallback) ?? banks[0];
  const effectiveBankId = cash && cashBank ? String(cashBank.id) : bankId;
  return createPortal(<div className="app-form-modal-backdrop bulk-category-modal-backdrop" role="presentation" onMouseDown={e => {if (e.target === e.currentTarget && !lock.current) onClose();}}>
    <div ref={dialog} className="bulk-category-modal bulk-edit-fields-modal bulk-expense-payment-modal" role="dialog" aria-modal="true" aria-labelledby="bulk-payment-title" onKeyDown={e => {
      if (e.key === 'Escape' && !lock.current) onClose();
      if (e.key === 'Tab') {
        const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled):not([type=hidden]), select:not(:disabled), [tabindex="0"]') ?? []);
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {e.preventDefault(); last?.focus();}
        else if (!e.shiftKey && document.activeElement === last) {e.preventDefault(); first?.focus();}
      }
    }}>
      <div className="modal-toolbar-card toolbar-card">
        <div className="bulk-edit-toolbar-copy"><span className="bulk-edit-toolbar-kicker">{mobile ? tr('bulkPaymentOf2', {v0: step}) : tr('bulkPayment')}</span><h2 id="bulk-payment-title" tabIndex={-1}>{mobile && step === 2 ? tr('paymentAllocation') : tr('enterPayment')}</h2><p className="muted"><strong>{ids.length}</strong> {tr('selectedRecords2')}</p></div>
        <button type="button" className="btn btn-neutral btn-icon-only modal-close-button bulk-edit-close-button" disabled={saving} onClick={onClose} aria-label={tr('close')}><span className="btn-icon" aria-hidden="true">×</span></button>
      </div>
      <div className="bulk-edit-step bulk-edit-step-forward">
      {!rows && <div className="bulk-edit-form"><div className="bulk-edit-accounting-content">{error ? <p className="inline-warning" role="alert">{error}</p> : <p className="muted" role="status">{tr('loadingExpenses')}</p>}</div><div className="bulk-edit-actions"><button type="button" className="btn btn-lg btn-default" onClick={onClose}>{tr('cancel')}</button></div></div>}
      {rows && <form className="bulk-edit-form" onSubmit={async e => {
        e.preventDefault(); if (lock.current || validation || !paymentDate || !methodId) return;
        if (mobile && step === 1) {setStep(2); return;}
        lock.current = true; setSaving(true); setError('');
        try {
          const response = await fetch('/api/expenses/bulk-payment', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ids, preview: rows, amount: Number(amount), paymentDate, paymentMethodId: Number(methodId), bankId: effectiveBankId ? Number(effectiveBankId) : null})});
          const data = await response.json(); if (!response.ok) throw new Error(data.error);
          onSaved();
        } catch (err) {setError((err as Error).message);} finally {lock.current = false; setSaving(false);}
      }}>
        <div className="bulk-edit-accounting-content app-record-form app-form-wizard bulk-payment-content">
        {error && <p className="inline-warning" role="alert">{error}</p>}
        {(!mobile || step === 1) && <>
        <div className="form-summary full"><div><span className="muted">{tr('totalOutstanding')}</span><strong className={total > 0 ? 'text-critical' : 'text-ok'}>{money(total)}</strong></div><div><span className="muted">{tr('payment')}</span><strong>{money(paymentCents(amount))}</strong></div></div>
        <div className="payment-row">
          <DateField className="payment-date-field" label={tr('paymentDate')} name="paymentDate" required value={paymentDate} onChange={value => {if (!saving) setPaymentDate(value);}}/>
          <label className="payment-amount-field">
            <div className="switch-toggle-field-label app-form-field-label"><span className="app-form-field-icon">€</span><span>{tr('paymentAmount2')}</span></div>
            <div className="money-input"><span>€</span><CurrencyInput clearable required disabled={saving} value={amount} onValueChange={value => setAmount(value.replace(',', '.'))}/></div>
            <span className="payment-amount-shortcuts" aria-label={tr('quickPaymentAmount')}>{[25, 50, 75, 100].map(percentage => {
              const suggested = Math.round(total * percentage / 100);
              const selected = suggested > 0 && paymentCents(amount) === suggested;
              return <button key={percentage} type="button" disabled={saving} className={selected ? 'is-selected' : ''} aria-pressed={selected} onClick={() => setAmount((suggested / 100).toFixed(2))}>{percentage}%</button>;
            })}</span>
          </label>
          <label className="payment-select-field"><span className="payment-select-label"><i aria-hidden="true">▣</i> {tr('paymentChannel')}</span><div className="payment-select-control"><select required disabled={saving} value={methodId} onChange={event => setMethodId(event.target.value)}><option value="">{tr('selectMethod')}</option>{allowedMethods.map(method => <option key={method.id} value={method.id}>{method.icon ?? '•'} {method.name}</option>)}</select><span className="payment-select-caret" aria-hidden="true">⌄</span></div></label>
          <label className="payment-select-field"><span className="payment-select-label"><i aria-hidden="true">▥</i> {tr('paymentBank')}</span><div className="payment-select-control"><select disabled={saving || !!(cash && cashBank)} value={effectiveBankId} onChange={event => setBankId(event.target.value)}><option value="">-</option>{banks.map(bank => <option key={bank.id} value={bank.id}>{bank.icon ?? '•'} {bank.name}</option>)}</select><span className="payment-select-caret" aria-hidden="true">⌄</span></div></label>
        </div>
        </>}
        {(!mobile || step === 2) && <p className="muted">{tr('oldestDueDatesFirstThenExpenseDate')}</p>}
        {validation && <p className="inline-warning" role="alert">{validation}</p>}
        {(!mobile || step === 2) && <section className="bulk-payment-summary" aria-labelledby="bulk-payment-summary-title">
          <div className="bulk-payment-summary-heading">
            <div><span className="record-review-kicker">{tr('preview')}</span><h3 id="bulk-payment-summary-title">{tr('paymentAllocation')}</h3><p>{tr('theBalanceUpdatesAsYouEditThe')}</p></div>
            <div className="bulk-payment-summary-total"><span>{tr('totalAllocated')}</span><strong>{money(allocatedTotal)}</strong></div>
          </div>
          {mobile ? <div className="bulk-payment-summary-cards">
            {summaryRows.map(row => <article className={`bulk-payment-summary-card${row.allocatedCents > 0 ? ' is-allocated' : ''}`} key={row.id} aria-label={tr('expense3', {v0: row.id})}>
              <div className="bulk-payment-card-heading"><div><span className="bulk-payment-expense-id">{tr('expense')}{row.id}</span><h4>{row.merchant || tr('expense4')}</h4></div><span className={`badge color-badge ${row.status.tone}`}>{row.status.label}</span></div>
              <dl className="bulk-payment-card-amounts">
                <div><dt>{tr('initialBalance')}</dt><dd>{money(row.residualCents)}</dd></div>
                <div><dt>{tr('paymentShare')}</dt><dd className={row.allocatedCents > 0 ? 'bulk-payment-allocated' : 'muted'}>{money(row.allocatedCents)}</dd></div>
                <div className="bulk-payment-card-balance"><dt>{tr('finalBalance')}</dt><dd className={row.balance === 0 ? 'text-ok' : ''}>{money(row.balance)}</dd></div>
              </dl>
            </article>)}
            <div className="bulk-payment-summary-card bulk-payment-summary-totals"><h4>{tr('totals')}</h4><dl className="bulk-payment-card-amounts">
              <div><dt>{tr('initialBalance')}</dt><dd>{money(total)}</dd></div>
              <div><dt>{tr('paymentAllocated')}</dt><dd className="bulk-payment-allocated">{money(allocatedTotal)}</dd></div>
              <div className="bulk-payment-card-balance"><dt>{tr('finalBalance')}</dt><dd>{money(total - allocatedTotal)}</dd></div>
            </dl></div>
          </div> :
          <div className="table-scroll" tabIndex={0} role="region" aria-label={tr('selectedExpenseBalance')}>
            <table className="bulk-payment-summary-table">
              <thead><tr><th scope="col">{tr('expense4')}</th><th scope="col">{tr('initialBalance')}</th><th scope="col">{tr('paymentShare')}</th><th scope="col">{tr('finalBalance')}</th><th scope="col">{tr('outcome')}</th></tr></thead>
              <tbody>{summaryRows.map(({balance, status, ...row}) => {
                return <tr key={row.id} className={row.allocatedCents > 0 ? 'is-allocated' : ''}>
                  <th scope="row"><span className="bulk-payment-expense-id">#{row.id}</span><strong>{row.merchant || tr('expense4')}</strong></th>
                  <td>{money(row.residualCents)}</td>
                  <td className={row.allocatedCents > 0 ? 'bulk-payment-allocated' : 'muted'}>{money(row.allocatedCents)}</td>
                  <td className={balance === 0 ? 'text-ok' : ''}><strong>{money(balance)}</strong></td>
                  <td><span className={`badge color-badge ${status.tone}`}>{status.label}</span></td>
                </tr>;
              })}</tbody>
              <tfoot><tr><th scope="row">{tr('total')}</th><td>{money(total)}</td><td>{money(allocatedTotal)}</td><td>{money(total - allocatedTotal)}</td><td/></tr></tfoot>
            </table>
          </div>}
        </section>}
        </div>
        <div className="bulk-edit-actions">
          {mobile && step === 2 ? <button type="button" className="btn btn-lg btn-ghost" disabled={saving} onClick={() => setStep(1)}><span className="btn-icon" aria-hidden="true">‹</span> {tr('back')}</button> : <button type="button" className="btn btn-lg btn-default" disabled={saving} onClick={onClose}>{tr('cancel')}</button>}
          <button key={mobile && step === 1 ? 'next' : 'save'} className="btn btn-lg btn-primary" type="submit" disabled={saving || !!validation || !paymentDate || !methodId}><span className="btn-icon" aria-hidden="true">{mobile && step === 1 ? '›' : '✓'}</span> {saving ? tr('saving') : mobile && step === 1 ? tr('next') : tr('savePayment')}</button>
        </div>
      </form>}
      </div>
    </div>
  </div>, document.body);
}
