'use client';

import {useTranslations, useLocale} from 'next-intl';
import {useId, useLayoutEffect, useRef, useState, type FormEvent} from 'react';
import {createPortal} from 'react-dom';
import {FormField} from './FormControls';
import EntityFormActions from './EntityFormActions';
import {useRouter} from 'next/navigation';
import {euro} from '@/lib/money';
import {currencyDecimal} from '@/lib/currency-input';
import {parseVatReference, reconcileVat, vatQuarterSummary, type VatQuarter} from '@/lib/vat-adjustment';

type Operation = 'save' | 'cancel' | 'restore';

export default function VatAdjustment({data}: {data: VatQuarter}) {
  const t = useTranslations('analytics');
  const locale = useLocale();
  const money = (value: number) => euro(value / 100, locale);
  const signed = (value: number) => (value > 0 ? '+' : '') + money(value);
  const balanceLabel = (value: number) => value > 0 ? t('vatDue') : value < 0 ? t('inputVatCredit') : t('vatBalance');
  const actions: Record<string, string> = {CREATE: t('created'), UPDATE: t('edited'), CANCEL: t('cancelled'), RESTORE: t('restored')};
  const {companyId, year, quarter, editable, calculated, settled, entry} = data;
  const {active, drift, residual, adjustment, balance} = vatQuarterSummary(data);
  const title = t('quarterNumber', {v0: quarter}) + ' ' + year;
  const dialog = useRef<HTMLDialogElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const router = useRouter();
  const id = useId();
  const [operation, setOperation] = useState<Operation | null>(null);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const decimal = currencyDecimal(locale);
  const target = parseVatReference(input, decimal);
  const preview = target === null ? null : reconcileVat(calculated, settled, target);
  const baseAmounts = <>
    <span>{t('calculatedVat')} <b>{money(calculated)}</b></span>
    <span>{t('alreadyPaid')} <b>{money(settled)}</b></span>
    <span>{balanceLabel(residual)} {t('beforeAdjustmentSuffix')} <b>{money(Math.abs(residual))}</b></span>
  </>;
  const open = (operation: Operation) => {
    setOperation(operation);
    setError('');
    const remaining = (entry?.reference ?? calculated) - settled;
    setInput(entry && remaining >= 0 ? (remaining / 100).toFixed(2).replace('.', decimal) : '');
  };
  useLayoutEffect(() => {
    if (operation) dialog.current?.showModal();
  }, [operation]);
  useLayoutEffect(() => {
    if (error) errorRef.current?.scrollIntoView({block: 'center'});
  }, [error]);
  const close = () => {
    if (!busy) dialog.current?.close();
  };
  const heading = operation === 'cancel' ? t('cancelVatAdjustment') : operation === 'restore' ? t('restoreVatAdjustment') : t('vatReconciliation');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !operation) return;
    const body = new FormData(event.currentTarget);
    if (operation === 'save' && target !== null) body.set('amount', (target / 100).toFixed(2));
    for (const [key, value] of Object.entries({companyId, year, quarter, calculated, settled, operation, version: entry?.version ?? 0})) {
      body.set(key, String(value));
    }
    const attachment = body.get('attachment');
    if (attachment instanceof File && attachment.size > 10 * 1024 * 1024) {
      setError(t('pdfExceeds10Mb'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await fetch('/api/vat-adjustments', {method: 'POST', headers: {'x-vat-form': '2'}, body});
      if (!result.ok) {
        setError((await result.json()).error || t('unableToSave'));
        return;
      }
      dialog.current?.close();
      router.refresh();
    } catch {
      setError(t('saveNotConfirmedRefreshTheReport'));
    } finally {
      setBusy(false);
    }
  }

  if (!editable && !active) return null;
  return <section className="vat-reconciliation" id={'rettifica-' + quarter}>
    <div className="vat-reconciliation-top">
      <strong>{title}</strong>
      {active && <span className={drift ? 'vat-review' : 'vat-matched'}>{drift ? t('reviewRequired') : t('reconciled')}</span>}
      {editable && <button className="btn btn-lg btn-default" type="button" onClick={() => open(entry?.cancelled ? 'restore' : 'save')}>
        {entry?.cancelled ? t('restoreAdjustment') : active ? drift ? t('reviewAdjustment') : t('editAdjustment') :
          <span>{t('vatAdjustment')}<span className="hidden-sm-down"> {t('quarterNumber', {v0: quarter})}</span></span>}
      </button>}
    </div>
    {!!drift && <p className="vat-alert">{t('theVatCalculationChangedBy')} {signed(drift)} {t('afterReconciliationTheOriginalAdjustmentStill')}</p>}
    {active && <div className="vat-amounts">
      {baseAmounts}
      <span>{t('vatAdjustment')} <b>{signed(adjustment)}</b></span>
      <span>{balanceLabel(balance)} {t('afterAdjustment')} <b>{money(Math.abs(balance))}</b></span>
    </div>}
    {entry && editable && <details>
      <summary>{entry.cancelled ? t('adjustmentCancelled') : ''}{t('detailsAndHistory')}{entry.history.length})</summary>
      {entry.notes && <p>{entry.notes}</p>}
      {entry.attachmentName && <a href={'/api/vat-adjustments?id=' + entry.id} download>{t('download')} {entry.attachmentName}</a>}
      {entry.history.map((item, index) => <div className="vat-version" key={index}>
        <strong>{actions[item.action]} · {new Date(item.date).toLocaleString(locale, {timeZone: 'Europe/Rome', dateStyle: 'short', timeStyle: 'short'})} · {item.author}</strong>
        {item.settled === undefined
          ? <span>{t('calculatedVat')} {money(item.calculated)} {t('referenceBeforePayments')} {money(item.reference)}</span>
          : <span>{t('balanceBeforeAdjustment')} {money(item.calculated - item.settled)} {t('reportedBalance')} {money(item.reference - item.settled)}</span>}
        <span>{t('adjustment')} {signed(item.reference - item.calculated)}</span>
        {item.notes && <span>{item.notes}</span>}
        {item.attachmentName && <span>{t('attachment')} {item.attachmentName}</span>}
      </div>)}
      {active && <button className="btn btn-default" type="button" onClick={() => open('cancel')}>{t('cancelAdjustment')}</button>}
    </details>}
    {editable && operation && createPortal(
      <dialog ref={dialog} className="modal-backdrop app-form-modal vat-editor" aria-labelledby={id + '-title'}
        onClose={() => setOperation(null)} onCancel={event => {if (busy) event.preventDefault();}}
        onMouseDown={event => {if (event.target === event.currentTarget) close();}}>
        <div className="modal-card modal-card-wide entity-form-modal-card">
          <div className="modal-title">
            <div>
              <h3 id={id + '-title'}>{heading}</h3>
              <span className="badge mt-8">{title}</span>
            </div>
            <button type="button" className="btn btn-neutral btn-icon-only modal-close-button" aria-label={t('close')} disabled={busy} onClick={close}>
              <span className="btn-icon" aria-hidden="true">×</span>
            </button>
          </div>
          <form className="card form app-record-form entity-form entity-styled-form inline-create-form" onSubmit={submit}>
            {operation === 'save' ? <>
              <details className="form-section full entity-form-section" open>
                <summary><span><span className="entity-form-section-icon" aria-hidden="true">%</span>{t('reconciliation')}</span></summary>
                <div className="form-section-grid entity-form-section-grid">
                  <div className="vat-amounts full">{baseAmounts}</div>
                  <FormField className="full" label={t('vatPayableF24')} icon="€" htmlFor={id + '-amount'}
                    hint={t('enterTheVatStillPayableVia')}>
                    <input id={id + '-amount'} name="amount" inputMode="decimal" required maxLength={24} placeholder={'0' + decimal + '00'}
                      value={input} onChange={event => setInput(event.target.value)} aria-invalid={!!input && target === null}/>
                    {input && target === null && <small className="form-error" role="alert">{t('enterZeroOrAPositiveAmount')}</small>}
                  </FormField>
                  <div className="vat-amounts full" aria-live="polite">
                    <span>{t('vatAdjustment')} <b>{preview ? signed(preview.adjustment) : '—'}</b></span>
                    <span>{t('vatPayableAfterAdjustment')} <b>{target === null ? '—' : money(target)}</b></span>
                  </div>
                </div>
              </details>
              <details className="form-section full entity-form-section" open={!!(entry?.notes || entry?.attachmentName)}>
                <summary><span><span className="entity-form-section-icon" aria-hidden="true">▤</span>{t('notesAndAttachments')}</span></summary>
                <div className="form-section-grid entity-form-section-grid">
                  <FormField label={t('optionalNotes')} icon="✎" htmlFor={id + '-notes'} className="full">
                    <textarea id={id + '-notes'} name="notes" maxLength={2000} rows={2} defaultValue={entry?.notes}/>
                  </FormField>
                  <FormField label={entry?.attachmentName ? t('replaceAttachment') : t('optionalAttachment')} icon="＋"
                    htmlFor={id + '-file'} className="full" hint={t('attachAPdfUpTo10')}>
                    <input id={id + '-file'} type="file" name="attachment" accept="application/pdf,.pdf"/>
                  </FormField>
                  {entry?.attachmentName && <label className="vat-remove full"><input type="checkbox" name="remove" value="yes"/> {t('remove')} {entry.attachmentName}</label>}
                </div>
              </details>
            </> : entry && <p className="full">{operation === 'cancel'
              ? t('cancelTheAdjustmentOf') + signed(entry.reference - entry.calculated) + '? ' + t('historyAvailable')
              : t('reapplyTheAdjustmentOf') + signed(entry.reference - entry.calculated) + '? ' + t('newResidual', {v0: money(calculated + entry.reference - entry.calculated - settled)})}</p>}
            {error && <p ref={errorRef} className="inline-form-error full" role="alert">{error}</p>}
            <EntityFormActions onCancel={close} submitting={busy} submitDisabled={operation === 'save' && target === null}
              submitLabel={operation === 'save' ? t('saveAdjustment') : operation === 'cancel' ? t('confirmCancellation') : t('restore')}
              mobileSubmitLabel={operation === 'save' ? t('save') : operation === 'cancel' ? t('confirm') : t('restore')}/>
          </form>
        </div>
      </dialog>, document.body)}
  </section>;
}
