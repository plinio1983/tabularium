'use client';

import {useEffect, useRef, useState, type FormEvent} from 'react';
import {createPortal} from 'react-dom';
import {useRouter} from 'next/navigation';
import {FormField, DateField, SelectField} from '@/components/FormControls';
import {CurrencyInput} from '@/components/CurrencyInput';
import AmountFiscalOptions from '@/components/AmountFiscalOptions';
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {dateInputInTimeZone} from '@/lib/company-time';
import {applyCurrencyInputKeyWithState} from '@/lib/currency-input';
import {receiptLineLimit, receiptLineSummary} from '@/lib/cash-register-lines';
import {receiptEditLines, receiptEditAmounts, receiptEditPayload, type ReceiptEditData, type ReceiptEditLine} from '@/lib/receipt-edit';
import {euro} from '@/lib/money';

export default function CashRegisterReceiptEditModal({receiptId, onClose}: {receiptId: number; onClose: () => void}) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [data, setData] = useState<ReceiptEditData | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setMounted(true);
    const previousFocus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {document.body.style.overflow = overflow; if (previousFocus?.isConnected) previousFocus.focus({preventScroll: true});};
  }, []);
  useEffect(() => {if (mounted) close.current?.focus();}, [mounted]);
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError('');
    fetch(`/api/cash-register/receipts/${receiptId}/edit-data`, {cache: 'no-store', signal: controller.signal})
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || 'Impossibile caricare lo scontrino.');
        if (!controller.signal.aborted) setData(body);
      }).catch(cause => {if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Impossibile caricare lo scontrino.');});
    return () => controller.abort();
  }, [receiptId, retry]);
  if (!mounted) return null;
  return createPortal(<div className="modal-backdrop app-form-modal receipt-edit-modal" role="dialog" aria-modal="true" aria-label={`Modifica scontrino #${receiptId}`}
    onMouseDown={event => {if (event.target === event.currentTarget && !busy) onClose();}}
    onKeyDown={event => {
      if (event.key === 'Escape' && !busy) {event.stopPropagation(); onClose();}
      if (event.key !== 'Tab') return;
      const controls = Array.from(card.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), a[href]') ?? [])
        .filter(control => control.getClientRects().length);
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {event.preventDefault(); last?.focus();}
      if (!event.shiftKey && document.activeElement === last) {event.preventDefault(); first?.focus();}
    }}>
    <div className="modal-card modal-card-wide receipt-edit-card" ref={card}>
      <div className="modal-title"><div><h3>Modifica scontrino #{receiptId}</h3><p className="muted">Aggiorna importi e dettagli dello scontrino.</p></div>
        <button ref={close} className="btn btn-neutral btn-icon-only modal-close-button" type="button" disabled={busy} onClick={onClose} aria-label="Chiudi modifica scontrino"><span className="btn-icon" aria-hidden="true">×</span></button>
      </div>
      {data ? <ReceiptEditForm key={receiptId} data={data} onCancel={onClose} onBusy={setBusy} onSaved={() => {onClose(); router.refresh();}}/> :
        <div className="receipt-edit-body" aria-busy={!error}>{error ? <div role="alert"><p className="form-error">{error}</p><button className="btn btn-lg btn-default" type="button" onClick={() => setRetry(value => value + 1)}>Riprova</button></div> : <p role="status">Caricamento scontrino…</p>}</div>}
    </div>
  </div>, document.body);
}

export function ReceiptEditForm({data, onCancel, onSaved, onBusy}: {data: ReceiptEditData; onCancel: () => void; onSaved: () => void; onBusy: (value: boolean) => void}) {
  const timeZone = useCompanyTimeZone();
  const [lines, setLines] = useState(() => receiptEditLines(data.receipt.lines));
  const [date, setDate] = useState(() => dateInputInTimeZone(timeZone, new Date(data.receipt.creditDate)));
  const [description, setDescription] = useState(data.receipt.description ?? '');
  const [channelId, setChannelId] = useState(String(data.receipt.salesChannelId));
  const [methodId, setMethodId] = useState(String(data.receipt.paymentMethodId));
  const [bankId, setBankId] = useState(String(data.receipt.bankId));
  const [activeLine, setActiveLine] = useState<string | null>(null);
  const [closingLine, setClosingLine] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sending = useRef(false);
  const nextKey = useRef(lines.length);
  const keyState = useRef<{separatorDigits: 0 | 1 | null}>({separatorDigits: null});
  let summary: ReturnType<typeof receiptLineSummary> | null = null;
  try {summary = receiptLineSummary(receiptEditAmounts(lines));} catch { /* An incomplete amount stays editable. */ }
  const hasNonFiscal = lines.some(line => !line.isFiscal);
  const method = data.methods.find(method => String(method.id) === methodId);
  const methodIssue = !method?.enabled ? 'Seleziona un metodo di pagamento disponibile.' : hasNonFiscal && method.systemRole !== 'CASH' ? 'Gli importi non fiscali richiedono il pagamento in contanti.' : '';
  function updateLine(key: string, changes: Partial<ReceiptEditLine>) {setLines(current => current.map(line => line.key === key ? {...line, ...changes} : line));}
  function activate(key: string) {
    if (!window.matchMedia('(max-width: 900px)').matches) return;
    if (activeLine !== key) keyState.current.separatorDigits = null;
    setClosingLine(null);
    setActiveLine(key);
  }
  function closeKeypad() {if (activeLine !== null) setClosingLine(activeLine);}
  function selectPayment(value: string) {
    setMethodId(value);
    const selected = data.methods.find(method => String(method.id) === value);
    const bank = selected?.bankRules.find(rule => rule.salesChannelId === Number(channelId))?.bankId ?? selected?.defaultBankId;
    if (bank && data.banks.some(item => item.id === bank)) setBankId(String(bank));
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    setError('');
    let payload;
    try {payload = receiptEditPayload(data, {lines, date, description, channelId, methodId, bankId}, timeZone);} catch (cause) {setError(cause instanceof Error ? cause.message : 'Controlla i dati inseriti.'); return;}
    sending.current = true; setBusy(true); onBusy(true);
    try {
      const response = await fetch(`/api/cash-register/receipts/${data.receipt.id}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload)});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Salvataggio non riuscito. Riprova.');
      onSaved();
    } catch (cause) {setError(cause instanceof Error ? cause.message : 'Salvataggio non riuscito. Riprova.');}
    finally {sending.current = false; setBusy(false); onBusy(false);}
  }
  return <form className="form app-record-form receipt-edit-form" onSubmit={submit} onKeyDown={event => {
    if (event.key === 'Escape' && activeLine !== null) {event.preventDefault(); event.stopPropagation(); closeKeypad();}
    if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') event.preventDefault();
  }}>
    <fieldset className="receipt-edit-body" disabled={busy}>
      <div className="form-summary receipt-edit-totals" aria-live="polite">
        {[['Totale', summary?.amount], ['Netto', summary?.net], ['IVA', summary?.receiptVatAmount]].map(([label, amount]) => <div key={String(label)}><span className="muted">{label}</span><strong>{typeof amount === 'number' ? euro(amount) : '—'}</strong></div>)}
      </div>
      <div className="receipt-edit-lines">
        {lines.map((line, index) => <section key={line.key} className="form-section receipt-edit-line" aria-label={`Importo ${index + 1}`}>
          <div className="receipt-edit-line-heading"><h4>Importo {index + 1}</h4><button type="button" className="btn btn-lg btn-danger" disabled={busy || lines.length === 1} aria-label={`Rimuovi importo ${index + 1}`}
            onClick={() => {setLines(current => current.filter(item => item.key !== line.key)); if (activeLine === line.key) {setActiveLine(null); setClosingLine(null);}}}><span className="btn-icon" aria-hidden="true">×</span> Rimuovi</button></div>
          <div className="form-section-grid">
            <FormField className="full" label="Importo IVA inclusa" icon="€" htmlFor={`receipt-${data.receipt.id}-${line.key}-amount`}><div className="money-input"><span>€</span><CurrencyInput id={`receipt-${data.receipt.id}-${line.key}-amount`} value={line.amount} onValueChange={amount => updateLine(line.key, {amount})}
              onFocus={() => activate(line.key)} onClick={() => activate(line.key)} onClear={() => {keyState.current.separatorDigits = null; activate(line.key);}} disabled={busy} required clearable suppressSoftKeyboard aria-label={`Importo riga ${index + 1}`}/></div></FormField>
            {activeLine === line.key && <div className={`receipt-edit-keypad-wrap full${closingLine === line.key ? ' is-closing' : ''}`} onAnimationEnd={event => {
              if (event.target === event.currentTarget && event.animationName === 'receipt-edit-keypad-exit' && closingLine === line.key) {setActiveLine(null); setClosingLine(null);}
            }}><div className="app-amount-keypad receipt-edit-keypad" aria-label={`Tastierino importo ${index + 1}`}>
              {['1','2','3','4','5','6','7','8','9',',','0','backspace'].map(key => <button key={key} type="button" disabled={busy} aria-label={key === 'backspace' ? 'Cancella ultima cifra' : key}
                onMouseDown={event => event.preventDefault()} onClick={() => updateLine(line.key, {amount: applyCurrencyInputKeyWithState(line.amount, key, keyState.current)})}>{key === 'backspace' ? '⌫' : key}</button>)}
            </div><button className="btn btn-md btn-link btn-icon-only receipt-edit-keypad-collapse" type="button" disabled={busy} aria-label="Chiudi tastierino" onMouseDown={event => event.preventDefault()} onClick={closeKeypad}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg></button></div>}
            <AmountFiscalOptions fiscal={line.isFiscal} vatRate={line.vatRate} disabled={busy} onFiscalChange={fiscal => updateLine(line.key, {isFiscal: fiscal, vatRate: fiscal ? '22' : '0'})} onVatChange={vatRate => updateLine(line.key, {vatRate})}/>
            <AmountFiscalOptions mobile fiscal={line.isFiscal} vatRate={line.vatRate} disabled={busy} onFiscalChange={fiscal => updateLine(line.key, {isFiscal: fiscal, vatRate: fiscal ? '22' : '0'})} onVatChange={vatRate => updateLine(line.key, {vatRate})}/>
            <FormField className="full" label="Descrizione importo (opzionale)" icon="≡" htmlFor={`receipt-${data.receipt.id}-${line.key}-description`}><input id={`receipt-${data.receipt.id}-${line.key}-description`} value={line.description} maxLength={200} disabled={busy} onChange={event => updateLine(line.key, {description: event.currentTarget.value})}/></FormField>
          </div>
        </section>)}
      </div>
      <button className="btn btn-lg btn-default receipt-edit-add-line" type="button" disabled={busy || lines.length >= receiptLineLimit} onClick={() => {
        const key = `line-${nextKey.current++}`; setLines(current => [...current, {key, amount: '', isFiscal: true, vatRate: '22', description: ''}]); activate(key);
      }}><span className="btn-icon btn-icon-add" aria-hidden="true">＋</span> Aggiungi importo</button>
      <section className="form-section"><div className="receipt-edit-line-heading"><h4>Dettagli e pagamento</h4></div><div className="form-section-grid">
        <DateField label="Data" name="receiptDate" value={date} onChange={setDate} required/>
        <SelectField label="Canale di vendita" name="receiptChannel" value={channelId} onChange={setChannelId} disabled={busy} options={data.channels.map(channel => ({value: channel.id, label: channel.name}))}/>
        <SelectField label="Metodo di pagamento" name="receiptMethod" value={methodId} onChange={selectPayment} disabled={busy} options={data.methods.map(method => ({value: method.id, label: `${method.name}${!method.enabled ? ' (non disponibile)' : ''}`, disabled: !method.enabled || hasNonFiscal && method.systemRole !== 'CASH'}))}/>
        <SelectField label="Conto di accredito" name="receiptBank" value={bankId} onChange={setBankId} disabled={busy} options={data.banks.map(bank => ({value: bank.id, label: bank.name}))}/>
        {methodIssue && <p className="inline-warning full" role="alert">{methodIssue}</p>}
        <FormField className="full" label="Descrizione scontrino (opzionale)" icon="≡" htmlFor={`receipt-${data.receipt.id}-description`}><input id={`receipt-${data.receipt.id}-description`} value={description} maxLength={200} disabled={busy} onChange={event => setDescription(event.currentTarget.value)}/></FormField>
      </div></section>
    </fieldset>
    <div className="receipt-edit-actions actions-row">
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn btn-lg btn-default" type="button" disabled={busy} onClick={onCancel}><span className="btn-icon" aria-hidden="true">×</span> Annulla</button>
      <button className="btn btn-lg btn-primary" type="submit" disabled={busy || !summary || Boolean(methodIssue)}><span className="btn-icon" aria-hidden="true">✓</span> {busy ? 'Salvataggio…' : 'Salva modifiche'}</button>
    </div>
  </form>;
}
