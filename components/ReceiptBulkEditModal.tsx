'use client';

import {useTranslations, useLocale} from 'next-intl';
import {useEffect, useLayoutEffect, useRef, useState, type FormEvent} from 'react';
import {createPortal} from 'react-dom';
import {useRouter} from 'next/navigation';
import {DateField, FormField, SelectField} from '@/components/FormControls';
import AutoGrowTextarea from '@/components/AutoGrowTextarea';
import {euro} from '@/lib/money';
import type {ReceiptChange, ReceiptOptions, ReceiptTaxChange, ReceiptTaxPreview} from '@/lib/receipt-bulk-edit';

const endpoint = '/api/cash-register/receipts/bulk';

function TaxSummary({preview, mode, rate}: {preview: ReceiptTaxPreview; mode: ReceiptTaxChange['mode']; rate: ReceiptTaxChange['vatRate']}) {
  const tr = useTranslations('records');
  const locale = useLocale();
  return <section className="bulk-edit-date-card receipt-tax-summary" aria-label={tr('changeSummary')}>
    <strong>{mode === 'nonFiscal' ? tr('allItemsNonTaxable') : mode === 'fiscal' ? tr('allItemsTaxableVat') + rate + '%' : tr('taxableItemsOnlyVat') + rate + '%'}</strong>
    <span>{tr('receiptCount', {count: preview.changed})} · {preview.lines === 1 ? tr('label1ItemToEdit') : preview.lines + tr('itemsToEdit')}</span>
    <table className={preview.total >= 1000000 ? 'receipt-tax-large' : undefined}>
      <caption>{tr('selectionTotals')}</caption>
      <thead><tr><th scope="col">{tr('amounts')}</th><th scope="col">{tr('before')}</th><th scope="col">{tr('after')}</th></tr></thead>
      <tbody>
        <tr><th scope="row">{tr('taxRelated')}</th><td>{euro(preview.fiscalBefore, locale)}</td><td>{euro(preview.fiscalAfter, locale)}</td></tr>
        <tr><th scope="row">{tr('vat')}</th><td>{euro(preview.vatBefore, locale)}</td><td>{euro(preview.vatAfter, locale)}</td></tr>
      </tbody>
    </table>
    <small>{tr('totalUnchanged')} {euro(preview.total, locale)}</small>
  </section>;
}

function Toggle({title, hint, checked, onChange}: {title: string; hint: string; checked: boolean; onChange: (value: boolean) => void}) {
  return <div className="bulk-edit-date-card-heading">
    <div><strong>{title}</strong><small>{hint}</small></div>
    <div className="switch-toggle-field switch-clean switch-inline">
      <label className="switch"><input type="checkbox" aria-label={title} checked={checked}
        onChange={event => onChange(event.target.checked)}/><span className="slider"/></label>
    </div>
  </div>;
}

export default function ReceiptBulkEditModal({ids, onClose, onSaved}: {ids: number[]; onClose: () => void; onSaved: (count: number) => void}) {
  const tr = useTranslations('records');
  const fields = [
    {kind: 'date', icon: '📅', label: tr('date'), hint: tr('changeTheDayKeepingTheOriginalTimes')},
    {kind: 'channel', icon: '🏪', label: tr('salesChannel2'), hint: tr('assignAChannelAndChooseWhetherTo')},
    {kind: 'payment', icon: '💳', label: tr('paymentAndReceipt'), hint: tr('changeTheMethodAccountOrBoth')},
    {kind: 'tax', icon: '%', label: tr('taxTreatmentAndVat'), hint: tr('changeRatesOrTaxTreatmentOfItems')},
    {kind: 'description', icon: '📝', label: tr('description'), hint: tr('replaceTheDescriptionWithoutChangingIndividualItems')}
  ] as const;
  const taxModes = [
    {value: 'vat', label: tr('vatOnly'), hint: tr('replaceVatRatesForTaxableItemsOnly')},
    {value: 'fiscal', label: tr('taxRelated'), hint: tr('makeAllItemsTaxableAndApplyThe')},
    {value: 'nonFiscal', label: tr('nonTax2'), hint: tr('makeAllItemsNonTaxableAndClear')}
  ] as const;
  function choices(items: ReceiptOptions['channels']) {
    return [{value: '', label: items.length ? tr('select2') : tr('noOptionsAvailable')},
      ...items.map(item => ({value: String(item.id), label: [item.icon, item.name].filter(Boolean).join(' ')}))];
  }
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const [step, setStep] = useState<ReceiptChange['kind'] | null>(null);
  const [options, setOptions] = useState<ReceiptOptions>();
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [taxMode, setTaxMode] = useState<ReceiptTaxChange['mode']>('vat');
  const [rate, setRate] = useState<ReceiptTaxChange['vatRate']>();
  const [preview, setPreview] = useState<ReceiptTaxPreview>();
  const [canConfirmTax, setCanConfirmTax] = useState(false);
  const previewing = step === 'tax' && !preview;
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');
  const [channel, setChannel] = useState('');
  const [recalculate, setRecalculate] = useState(false);
  const [method, setMethod] = useState('');
  const [bank, setBank] = useState('');
  const [editMethod, setEditMethod] = useState(false);
  const [editBank, setEditBank] = useState(false);
  const needsOptions = step === 'payment' || step === 'channel';
  const cash = editMethod && options?.methods.some(item => item.id === Number(method) && item.systemRole === 'CASH');
  const selectedBank = cash ? String(options?.banks.find(item => item.isFallback)?.id ?? '') : bank;
  const field = fields.find(item => item.kind === step);

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    const viewport = window.visualViewport;
    function fitViewport() {
      modal.style.setProperty('--receipt-height', (viewport?.height || window.innerHeight) + 'px');
      modal.style.setProperty('--receipt-top', (viewport?.offsetTop ?? 0) + 'px');
    }
    fitViewport();
    const frame = requestAnimationFrame(fitViewport);
    viewport?.addEventListener('resize', fitViewport);
    viewport?.addEventListener('scroll', fitViewport);
    window.addEventListener('resize', fitViewport);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', fitViewport);
      viewport?.removeEventListener('scroll', fitViewport);
      window.removeEventListener('resize', fitViewport);
      modal.close();
    };
  }, []);
  useLayoutEffect(() => {title.current?.focus();}, [step, preview]);
  useLayoutEffect(() => {if (error) alert.current?.scrollIntoView({block: "nearest"});}, [error]);
  // A double tap on Riepilogo must not confirm the freshly rendered preview.
  useEffect(() => {
    if (!preview) return;
    const timer = window.setTimeout(() => setCanConfirmTax(true), 500);
    return () => window.clearTimeout(timer);
  }, [preview]);
  useEffect(() => {
    if (!needsOptions || options) return;
    const controller = new AbortController();
    fetch(endpoint, {signal: controller.signal, cache: 'no-store'}).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!controller.signal.aborted) setOptions(data);
    }).catch(() => {
      if (!controller.signal.aborted) setError(tr('unableToLoadOptions'));
    });
    return () => controller.abort();
  }, [needsOptions, options, retry]);

  function selectedChange(): ReceiptChange | null {
    if (step === 'date' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) return {kind: step, date};
    if (preview && !canConfirmTax) return null;
    if (step === 'tax' && (taxMode === 'nonFiscal' || rate !== undefined))
      return {kind: step, mode: taxMode, ...(taxMode !== 'nonFiscal' && {vatRate: rate}), version: preview?.version};
    if (step === 'description' && description.trim()) return {kind: step, description: description.trim()};
    if (step === 'channel' && channel) return {kind: step, salesChannelId: Number(channel), recalculate};
    if (step === 'payment' && (editMethod || editBank) && (!editMethod || method) && (!editBank || selectedBank))
      return {kind: step, ...(editMethod && {paymentMethodId: Number(method)}), ...(editBank && {bankId: Number(selectedBank)})};
    return null;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const change = selectedChange();
    if (!change || busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(endpoint, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ids, change})});
      const result = await response.json();
      if (response.ok && previewing && result.preview?.version) {
        setCanConfirmTax(false);
        setPreview(result.preview);
        setBusy(false);
        return;
      }
      if (!response.ok || previewing || result.updated !== (preview?.changed ?? ids.length)) {
        if (response.status === 409) setPreview(undefined);
        setError(result.error || tr('saveFailed2'));
        setBusy(false);
        return;
      }
    } catch {
      setError(previewing ? tr('unableToLoadSummaryTryAgain') : tr('unableToVerifySaveRefreshTheList'));
      setBusy(false);
      return;
    }
    const selected = document.querySelectorAll<HTMLInputElement>('input[name="ids"][form="cashRegisterReceiptBulkForm"]:checked');
    selected.forEach(input => {input.checked = false;});
    selected[0]?.dispatchEvent(new Event('change', {bubbles: true}));
    onSaved(preview?.changed ?? ids.length);
    router.refresh();
  }

  return createPortal(<dialog ref={dialog} className="receipt-bulk-dialog bulk-category-modal bulk-edit-fields-modal"
    onClick={event => {
      if (event.target !== dialog.current || busy) return;
      const rect = dialog.current.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
    }}
    aria-labelledby="receipt-bulk-title" onCancel={event => {event.preventDefault(); if (!busy) onClose();}}>
    <div className="modal-toolbar-card toolbar-card">
      <div className="bulk-edit-toolbar-copy">
        <span className="bulk-edit-toolbar-kicker">{tr('bulkEdit')}</span>
        <h2 tabIndex={-1} ref={title} id="receipt-bulk-title">{preview ? tr('changeSummary') : field?.label ?? tr('editReceipts')}</h2>
        <p className="muted"><strong>{ids.length}</strong> {tr('selectedReceipts')}</p>
      </div>
      <button type="button" className="btn btn-neutral btn-icon-only modal-close-button bulk-edit-close-button" aria-label={tr('closeBulkEditor')}
        disabled={busy} onClick={onClose}><span className="btn-icon">×</span></button>
    </div>
    <div key={preview ? "preview" : step} className={'bulk-edit-step bulk-edit-step-' + (step ? 'forward' : 'back')}>
      {!step ? <div className="bulk-edit-form bulk-edit-choice-form">
        <div className="bulk-edit-fields-list">
          {fields.map(item => <button key={item.kind} type="button" className="bulk-edit-field-button" onClick={() => setStep(item.kind)}>
            <span className="bulk-edit-field-icon btn-icon" aria-hidden="true">{item.icon}</span>
            <span className="bulk-edit-field-copy"><strong>{item.label}</strong><small>{item.hint}</small></span>
            <span className="bulk-edit-field-status"><span className="btn-icon">›</span></span>
          </button>)}
        </div>
        <div className="bulk-edit-actions"><button type="button" className="btn btn-lg btn-default" onClick={onClose}>{tr('cancel')}</button></div>
      </div> : <form className="bulk-edit-form" onSubmit={submit}>
        <div className="bulk-edit-dates-content" onChange={() => setError('')}>
          {error && <p ref={alert} role="alert" className="inline-form-error">{error}</p>}
          {needsOptions && !options && (error ? <button type="button" className="btn btn-default" onClick={() => {setError(''); setRetry(retry + 1);}}>{tr('tryAgain')}</button> : <p role="status">{tr('loading')}</p>)}
          <fieldset disabled={busy} className="receipt-bulk-controls">
            {preview && <TaxSummary preview={preview} mode={taxMode} rate={rate}/>}
            {previewing && <section className="bulk-edit-date-card receipt-tax-options">
              <div className="receipt-tax-modes report-sliding-toggle" role="group" aria-label={tr('taxChangeType')}>
                {taxModes.map(item => <button key={item.value} type="button" className={'trend-mode-button' + (taxMode === item.value ? ' is-active' : '')} aria-pressed={taxMode === item.value}
                  onClick={() => {setTaxMode(item.value); setError('');}}>{item.label}</button>)}
              </div>
              <small className="bulk-edit-dates-hint">{taxModes.find(item => item.value === taxMode)?.hint}</small>
              {taxMode !== 'nonFiscal' && <FormField icon="%" label={tr('vatRate')}>
                <div className="receipt-tax-rates" role="group" aria-label={tr('vatRate')}>
                  {([0, 4, 10, 22] as const).map(value => <button key={value} type="button"
                    className={'btn btn-lg ' + (value === rate ? 'btn-primary' : 'btn-default')} aria-pressed={value === rate}
                    onClick={() => {setRate(value); setError('');}}>{value}%</button>)}
                </div>
              </FormField>}
            </section>}
            {step === 'date' && <section className="bulk-edit-date-card app-form-wizard">
              <DateField label={tr('newDate')} name="date" min="1000-01-01" max="9999-12-31" value={date} onChange={setDate} required/>
              <small className="bulk-edit-dates-hint">{field?.hint}</small>
            </section>}
            {step === 'description' && <section className="bulk-edit-date-card app-form-wizard">
              <FormField label={tr('newDescription')} icon="📝" htmlFor="receipt-bulk-description">
                <AutoGrowTextarea id="receipt-bulk-description" required maxLength={200} value={description} onChange={e => setDescription(e.target.value)}/>
              </FormField>
              <small className="bulk-edit-dates-hint">{field?.hint}</small>
            </section>}
            {step === 'channel' && options && <section className="bulk-edit-date-card app-form-wizard">
              <SelectField icon="🏪" name="channel" label={tr('salesChannel2')} value={channel} options={choices(options.channels)} onChange={setChannel} required/>
              <Toggle title={tr('recalculateReceivingAccount')} hint={recalculate ? tr('applyNewChannelRulesForEachMethod') : tr('keepCurrentAccounts')}
                checked={recalculate} onChange={setRecalculate}/>
            </section>}
            {step === 'payment' && options && <>
              <section className={'bulk-edit-date-card' + (editMethod ? ' is-active' : '')}>
                <Toggle title={tr('paymentMethod4')} hint={editMethod ? tr('useTheSameMethodForAllReceipts') : tr('keepCurrentMethods')}
                  checked={editMethod} onChange={value => {setEditMethod(value); setMethod('');}}/>
                {editMethod && <SelectField icon="💳" name="method" label={tr('newMethod')} value={method} options={choices(options.methods)}
                  onChange={setMethod} required/>}
              </section>
              <section className={'bulk-edit-date-card' + (editBank ? ' is-active' : '')}>
                <Toggle title={tr('receivingAccount')} hint={editBank ? (cash ? (selectedBank ? tr('cashIsCreditedToTheCashAccount') : tr('setUpTheCashAccountInSettings')) : tr('useTheSameAccountForAllReceipts')) : editMethod ? tr('theAccountWillBeRecalculatedForEach') : tr('keepCurrentAccounts')}
                  checked={editBank} onChange={value => {setEditBank(value); setBank('');}}/>
                {editBank && <SelectField icon="🏦" name="bank" label={tr('newAccount')} value={selectedBank} disabled={!!cash} options={choices(options.banks.filter(b => !cash || b.isFallback))} onChange={setBank} required/>}
              </section>
            </>}
          </fieldset>
        </div>
        <div className="bulk-edit-actions">
          <button type="button" className="btn btn-lg btn-ghost" disabled={busy} onClick={() => {setError(''); if (preview) setPreview(undefined); else setStep(null);}}><span className="btn-icon">‹</span> {tr('back')}</button>
          <button type="submit" className="btn btn-lg btn-primary" disabled={busy || !selectedChange()}>{previewing ? (busy ? tr('calculating') : tr('summary3')) : (busy ? tr('saving') : '✓ Conferma')}</button>
        </div>
      </form>}
    </div>
  </dialog>, document.body);
}
