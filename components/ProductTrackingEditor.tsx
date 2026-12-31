'use client';
import {trackingMessage} from '@/lib/tracking-message';

import {useTranslations} from 'next-intl';
import {reportUploadedFiles} from '@/components/UploadFeedback';
import {useCallback, useEffect, useId, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {useRouter} from 'next/navigation';
import MobileFormStickyActions from '@/components/MobileFormStickyActions';
import {normalizeTrackingStep, trackingDocumentError, trackingWizardSteps} from '@/lib/product-tracking-wizard';
import {DateField, FormField} from '@/components/FormControls';
import InfoHint from '@/components/InfoHint';
import SupplierAutocomplete, {type SupplierAutocompleteOption} from '@/components/SupplierAutocomplete';
import ProductTrackingDocuments from '@/components/ProductTrackingDocuments';
import {appendTrackingDocuments, type TrackingDocumentFormState} from '@/lib/product-tracking-document';
import ProductTrackingInvoices from '@/components/ProductTrackingInvoices';
import {appendTrackingInvoices, invoiceRow, type TrackingInvoiceFormState} from '@/lib/product-tracking-invoice';
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {dateInputInTimeZone} from '@/lib/company-time';
import {appendFlash} from '@/lib/flash';
import {preparePageReturn} from '@/lib/page-transition';

export type TrackingEditorRecord = {
  id: number; name: string; batch: string; batchYear: number; inStock: boolean; alias: string | null; entryDate: string;
  supplierId?: number | null; supplier?: SupplierAutocompleteOption | null;
  attachments: {id: number; kind: 'INVOICE' | 'TRACKING'; originalName: string; invoiceDate: string; documentDate?: string; sizeBytes?: number | null}[];
};

export default function ProductTrackingEditor({record, returnTo = '/product-trackings', initiallyOpen = false, className, initialMobileStep = 1, openNewInvoice = false, openNewDocument = false, disabled = false, mobileSummaryAction = false, triggerLabel, managementStep, onClose}: {
  managementStep?: 2 | 3; onClose?: () => void; triggerLabel?: string; record?: TrackingEditorRecord; returnTo?: string; initiallyOpen?: boolean; className?: string; initialMobileStep?: number; openNewInvoice?: boolean; openNewDocument?: boolean; disabled?: boolean; mobileSummaryAction?: boolean;
}) {
  const tr = useTranslations('tracking');
  const router = useRouter();
  const timeZone = useCompanyTimeZone();
  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const isolatedStep = isMobile ? managementStep : undefined;
  const [open, setOpen] = useState(initiallyOpen);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [inStock, setInStock] = useState(record?.inStock ?? true);
  const [entryDate, setEntryDate] = useState(() => record?.entryDate ?? '');
  const initialInvoices = useMemo(() => record?.attachments.filter(a => a.kind === 'INVOICE') ?? [], [record?.attachments]);
  const [invoiceState, setInvoiceState] = useState<TrackingInvoiceFormState>(() => ({rows: initialInvoices.map(invoiceRow), removedIds: [], hasDraft: openNewInvoice && initialInvoices.length < 5}));
  const initialDocuments = useMemo(() => record?.attachments.filter(a => a.kind === 'TRACKING') ?? [], [record?.attachments]);
  const [documentState, setDocumentState] = useState<TrackingDocumentFormState>(() => ({rows: initialDocuments.map(invoiceRow), removedIds: [], hasDraft: openNewDocument && initialDocuments.length < 5}));
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [wizardStep, setMobileStep] = useState(() => normalizeTrackingStep(initialMobileStep));
  const mobileStep = isolatedStep ?? wizardStep;
  const trackingError = trackingDocumentError(0, documentState.rows.flatMap(row => row.file ? [row.file] : []));
  const overLimit = documentState.rows.length > 5 || invoiceState.rows.length > 5;
  const close = useCallback(() => {
    if (saving) return;
    setOpen(false);
    if (onClose) onClose();
    else if (initiallyOpen) {preparePageReturn(returnTo); router.push(returnTo);}
  }, [saving, initiallyOpen, returnTo, router, onClose]);

  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const media = window.matchMedia('(max-width: 900px)');
    const update = () => setIsMobile(media.matches);
    update(); setMounted(true);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!open || !mounted) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const onKeyDown = (event: KeyboardEvent) => {if (event.key === 'Escape') closeRef.current();};
    document.addEventListener('keydown', onKeyDown);
    return () => {document.removeEventListener('keydown', onKeyDown); if (previousFocus?.isConnected) previousFocus.focus({preventScroll: true});};
  }, [open, mounted]);

  function startEditing() {
    if (disabled || saving) return;
    setDocumentState({rows: initialDocuments.map(invoiceRow), removedIds: [], hasDraft: openNewDocument && initialDocuments.length < 5});
    setInvoiceState({rows: initialInvoices.map(invoiceRow), removedIds: [], hasDraft: openNewInvoice && initialInvoices.length < 5});
    setMobileStep(normalizeTrackingStep(initialMobileStep));
    setInStock(record?.inStock ?? true);
    setEntryDate(record?.entryDate ?? ''); setError(''); setOpen(true);
  }
  function goToMobileStep(step: number) {
    if (saving || isolatedStep) return;
    setMobileStep(normalizeTrackingStep(step));
  }
  function revealInvalid(field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
    const step = field.closest<HTMLElement>('[data-tracking-step]')?.dataset.trackingStep;
    if (step) setMobileStep(normalizeTrackingStep(step));
    let section = field.closest('details');
    while (section) {section.open = true; section = section.parentElement?.closest('details') ?? null;}
    window.requestAnimationFrame(() => {field.reportValidity(); field.focus();});
  }
  function validateFields(scope: HTMLElement | null) {
    if (!scope) return true;
    const fields = Array.from(scope.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea'));
    const invalid = fields.find(field => {
      if (field.disabled) return false;
      if (field instanceof HTMLInputElement && ['name', 'batch'].includes(field.name)) field.setCustomValidity(field.value.trim() ? '' : tr('fillInThisField'));
      return !field.checkValidity();
    });
    if (invalid) {revealInvalid(invalid); return false;}
    return true;
  }
  function nextMobileStep() {
    if (saving || isolatedStep) return;
    if (mobileStep === 2 && documentState.hasDraft) {setError(tr('confirmOrCancelTheOpenDocumentBefore')); return;}
    if (mobileStep === 2 && trackingError) {setError(trackingError); return;}
    if (!validateFields(formRef.current?.querySelector<HTMLElement>(`[data-tracking-step="${mobileStep}"]`) ?? null)) return;
    setError(''); goToMobileStep(mobileStep + 1);
  }
  useEffect(() => {
    if (!open || !mounted) return;
    const media = window.matchMedia('(max-width: 900px)');
    const focusStep = () => {
      if (!media.matches && initialMobileStep === 1) return;
      window.requestAnimationFrame(() => {
        const section = formRef.current?.querySelector<HTMLElement>(`[data-tracking-step="${mobileStep}"]`);
        section?.querySelectorAll('details').forEach(item => {item.open = true;});
        if (section instanceof HTMLDetailsElement) section.open = true;
        section?.scrollIntoView({behavior: 'smooth', block: 'start'});
        section?.querySelector<HTMLInputElement>('input:not([type="hidden"])')?.focus({preventScroll: true});
      });
    };
    focusStep(); media.addEventListener('change', focusStep);
    return () => media.removeEventListener('change', focusStep);
  }, [mobileStep, open, mounted, initialMobileStep]);
  const title = isolatedStep ? isolatedStep === 2 ? tr('manageDocuments') : tr('manageInvoices') : record ? tr('editTrackingRecord') : tr('newTrackingRecord');
  const mobileSummary = mobileSummaryAction && mounted ? document.getElementById('product-tracking-mobile-summary-actions') : null;
  return <>
    {mobileSummary && !record && !initiallyOpen && createPortal(<button type="button" className="btn btn-lg btn-primary" onClick={startEditing} disabled={disabled || saving}>
      <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span>{tr('newTrackingRecord')}
    </button>, mobileSummary)}
    {!initiallyOpen && <button type="button" className={className ?? (record ? 'btn btn-lg btn-default' : 'btn btn-lg btn-primary btn-stretch')} onClick={startEditing} disabled={disabled}>
      <span className={record && !openNewInvoice && !openNewDocument ? 'btn-icon' : 'btn-icon btn-icon-add'} aria-hidden="true">{record && !openNewInvoice && !openNewDocument ? '✎' : '＋'}</span>{triggerLabel ?? (openNewDocument ? tr('addDocument') : openNewInvoice ? tr('addInvoice') : record ? tr('edit') : tr('newTrackingRecord'))}
    </button>}
    {mounted && open && createPortal(<div className="modal-backdrop app-form-modal product-tracking-modal" role="dialog" aria-modal="true" aria-label={title}
      onMouseDown={event => {if (event.target === event.currentTarget) close();}}>
      <div className="modal-card modal-card-wide entity-form-modal-card">
        <div className="modal-title"><div><h3>{title}</h3><p className="muted">{tr('productDetailsAndAssociatedDocuments')}</p></div>
          <button type="button" className="btn btn-neutral btn-icon-only modal-close-button" aria-label={tr('close')} onClick={close} disabled={saving}><span className="btn-icon">×</span></button>
        </div>
        <form id={formId} ref={formRef} noValidate className={`card form app-record-form entity-form entity-styled-form inline-create-form app-form-wizard product-tracking-wizard app-form-wizard-current-${mobileStep}`} onInvalidCapture={event => {
          // Reveal invalid required fields before the browser moves focus to them.
          const target = event.target as HTMLElement;
          const invalidStep = target.closest<HTMLElement>('[data-tracking-step]')?.dataset?.trackingStep;
          if (invalidStep) setMobileStep(normalizeTrackingStep(invalidStep));
          let section = target.closest('details');
          while (section) {section.open = true; section = section.parentElement?.closest('details') ?? null;}
        }} onSubmit={async event => {
          event.preventDefault();
          if (saving) return;
          if (!isolatedStep && window.matchMedia('(max-width: 900px)').matches && mobileStep < 3) {nextMobileStep(); return;}
          if (documentState.hasDraft) {setMobileStep(2); setError(tr('confirmOrCancelTheOpenTrackingDocument')); return;}
          if (invoiceState.hasDraft) {setMobileStep(3); setError(tr('confirmOrCancelTheOpenInvoiceBefore')); return;}
          if (trackingError) {setMobileStep(2); setError(trackingError); return;}
          if (overLimit || !validateFields(formRef.current)) return;
          const data = new FormData(event.currentTarget);
          try {appendTrackingDocuments(data, documentState); appendTrackingInvoices(data, invoiceState);} catch (err) {setError(err instanceof Error ? err.message : tr('checkTheDocumentsAndInvoices')); return;}
          setSaving(true); setError('');
          try {
            const response = await fetch(`/api/product-trackings${record ? `/${record.id}` : ''}`, {method: 'POST', body: data});
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || tr('couldNotSaveTheTrackingRecord'));
            reportUploadedFiles([...documentState.rows, ...invoiceState.rows].flatMap(row => row.file ? [row.file] : []));
            setOpen(false); onClose?.(); preparePageReturn(returnTo);
            router.push(appendFlash(returnTo, {saved: record ? 'updated' : 'created'})); router.refresh();
          } catch (err) {setError(err instanceof Error ? err.message : tr('couldNotSaveTheTrackingRecord'));}
          finally {setSaving(false);}
        }}>
          {!isolatedStep && <div className="app-form-wizard-header full">
            <div className="app-form-wizard-heading"><span>{tr('stepOf3', {v0: mobileStep})}</span><strong>{tr(trackingWizardSteps[mobileStep - 1].title)}</strong></div>
            <InfoHint compactOnly title={tr('aboutThisStep')}>{tr(trackingWizardSteps[mobileStep - 1].description)}</InfoHint>
            <div className="app-form-wizard-progress" aria-label={tr('stepOf3', {v0: mobileStep})}><span style={{width: `${mobileStep / 3 * 100}%`}}/></div>
          </div>}
          <fieldset disabled={saving} className="full product-tracking-fields">
            <details className="form-section full entity-form-section app-form-wizard-step app-form-wizard-step-1" data-tracking-step="1" open>
              <summary><span className="info-label-row"><span><span className="entity-form-section-icon" aria-hidden="true">▤</span>{tr('product')}</span><InfoHint compactOnly title={tr('product')}>{tr('referenceBatchAndYearAreRequiredName')}</InfoHint></span><small className="info-hint-desktop-text">{tr('referenceBatchAndYearAreRequired')}</small></summary>
              <div className="form-section-grid entity-form-section-grid">
                <FormField label={tr('reference2')} icon="▤" htmlFor={`${formId}-name`}><input id={`${formId}-name`} name="name" required autoFocus={initialMobileStep === 1} onChange={event => event.currentTarget.setCustomValidity('')} maxLength={250} defaultValue={record?.name} placeholder={tr('productReference')}/></FormField>
                <FormField label={tr('batch3')} icon="#" htmlFor={`${formId}-batch`}><input id={`${formId}-batch`} name="batch" required onChange={event => event.currentTarget.setCustomValidity('')} maxLength={250} autoComplete="off" defaultValue={record?.batch} placeholder={tr('eGLot001')}/></FormField>
                <FormField label={tr('year2')} icon="▦" htmlFor={`${formId}-batchYear`}><input id={`${formId}-batchYear`} name="batchYear" type="number" required min={1000} max={9999} step={1} defaultValue={record?.batchYear ?? Number(dateInputInTimeZone(timeZone).slice(0, 4))}/></FormField>
                <FormField label={tr('name')} icon="◇" htmlFor={`${formId}-alias`}><input id={`${formId}-alias`} name="alias" maxLength={250} defaultValue={record?.alias ?? ''} placeholder={tr('productName')}/></FormField>
                <SupplierAutocomplete label={tr('supplier')} required={false} allowCreate={false} wizardStep={false}
                  initialSupplierId={record?.supplierId} suppliers={record?.supplier ? [record.supplier] : []}/>
                <DateField label={tr('arrivalDate')} name="entryDate" value={entryDate} onChange={setEntryDate}/>
                <div className="switch-toggle-field switch-inline wide">
                  <div className="switch-toggle-field-label app-form-field-label"><span className="app-form-field-icon" aria-hidden="true">●</span><label htmlFor={`${formId}-inStock`}>In stock</label></div>
                  <input type="hidden" name="inStock" value={inStock ? 'true' : 'false'}/>
                  <label className="switch" htmlFor={`${formId}-inStock`}>
                    <small className="text-muted">{inStock ? 'In stock' : 'Out of stock'}</small>
                    <input id={`${formId}-inStock`} type="checkbox" role="switch" checked={inStock} onChange={event => setInStock(event.currentTarget.checked)}/>
                    <span className="slider"/>
                  </label>
                </div>
              </div>
            </details>
            <div className="full app-form-wizard-step app-form-wizard-step-2" data-tracking-step="2">
              <ProductTrackingDocuments initialDocuments={initialDocuments} onStateChange={setDocumentState} disabled={saving} initiallyAddDocument={openNewDocument}/>
            </div>
            <div className="full app-form-wizard-step app-form-wizard-step-3" data-tracking-step="3">
              <ProductTrackingInvoices initialInvoices={initialInvoices} onStateChange={setInvoiceState} disabled={saving} initiallyAddInvoice={openNewInvoice}/>
            </div>
          </fieldset>
          {overLimit && <p role="alert" className="full form-error">{tr('upTo5DocumentsPerCategoryRemove')}</p>}
          {error && <p role="alert" className="full form-error">{trackingMessage(error, tr)}</p>}
          <div className="full actions-row form-actions-row form-sticky-actions entity-form-actions product-tracking-desktop-actions">
            <button className="btn btn-lg btn-default" type="button" onClick={close} disabled={saving}><span className="btn-icon">✕</span> {tr('cancel')}</button>
            <button className="btn btn-lg btn-primary" type="submit" disabled={saving || overLimit || !!trackingError || invoiceState.hasDraft || documentState.hasDraft}><span className="btn-icon">✓</span> {saving ? tr('saving') : tr('saveTrackingRecord')}</button>
          </div>
          <MobileFormStickyActions currentStep={isolatedStep ? 1 : mobileStep} submitStep={isolatedStep ? 1 : 3} onBack={() => goToMobileStep(mobileStep - 1)} onNext={nextMobileStep} onCancel={close} submitLabel={isolatedStep ? tr('save') : tr('saveTrackingRecord')} isSubmitting={saving} nextDisabled={saving || mobileStep === 2 && (!!trackingError || documentState.hasDraft)} submitDisabled={overLimit || !!trackingError || invoiceState.hasDraft || documentState.hasDraft} error={trackingMessage(error, tr)}/>
        </form>
      </div>
    </div>, document.body)}
  </>;
}
