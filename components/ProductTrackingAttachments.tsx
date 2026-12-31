'use client';
import {trackingMessage} from '@/lib/tracking-message';

import {useTranslations, useLocale} from 'next-intl';
import FileDropField from '@/components/FileDropField';
import {useEffect, useId, useRef, useState, type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {createPortal} from 'react-dom';
import {DateField, FormField} from '@/components/FormControls';
import InfoHint from '@/components/InfoHint';
import {calendarDateInput, dateInputInTimeZone} from '@/lib/company-time';
import {formatCompactDate} from '@/lib/date-format';
import {
    invoiceRow,
    invoiceDraftError,
    type TrackingInvoice,
    type TrackingInvoiceRow,
    type TrackingInvoiceFormState
} from '@/lib/product-tracking-invoice';
import {documentDraftError, type TrackingDocument} from '@/lib/product-tracking-document';
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {latestTrackingDocumentDate, trackingDocumentAge, trackingDocumentAgeClass} from '@/lib/tracking-document-age';

export default function ProductTrackingAttachments({
                                                       initialAttachments,
                                                       kind = 'INVOICE',
                                                       trackingId,
                                                       readOnly = false,
                                                       disabled = false,
                                                       onStateChange,
                                                       initiallyAddAttachment = false,
                                                       addAttachmentTrigger,
                                                   }: {
    initialAttachments: Array<TrackingInvoice | TrackingDocument>;
    kind?: 'INVOICE' | 'TRACKING';
    trackingId?: number;
    readOnly?: boolean;
    disabled?: boolean;
    onStateChange?: (state: TrackingInvoiceFormState) => void;
    initiallyAddAttachment?: boolean;
    addAttachmentTrigger?: ReactNode;
}) {
    const tr = useTranslations('tracking');
    const locale = useLocale();
    const router = useRouter();
    const timeZone = useCompanyTimeZone();
    const today = dateInputInTimeZone(timeZone);
    const isInvoice = kind === 'INVOICE';
    const title = isInvoice ? tr('invoices') : tr('documents');
    const addLabel = isInvoice ? tr('addInvoice') : tr('addDocument');
    const endpoint = isInvoice ? 'invoices' : 'documents';
    const fieldId = useId();
    const [rows, setRows] = useState<TrackingInvoiceRow[]>(() => initialAttachments.map(item => invoiceRow({
        ...item,
        invoiceDate: 'invoiceDate' in item ? item.invoiceDate : ''
    })));
    const [draft, setDraft] = useState<TrackingInvoiceRow | null>(() => initiallyAddAttachment && !readOnly && initialAttachments.length < 5 ? {
        key: 'new-0',
        originalName: '',
        invoiceDate: isInvoice ? today : '',
        documentDate: isInvoice ? undefined : today
    } : null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('');
    const nextKey = useRef(initiallyAddAttachment ? 1 : 0);
    const busyRef = useRef(false);
    const draftRef = useRef<HTMLDivElement>(null);
    const locked = disabled || busy;

    useEffect(() => {
        if (trackingId) setRows(initialAttachments.map(item => invoiceRow({
            ...item,
            invoiceDate: 'invoiceDate' in item ? item.invoiceDate : ''
        })));
    }, [initialAttachments, trackingId]);
    useEffect(() => {
        onStateChange?.({
            rows,
            hasDraft: draft !== null,
            removedIds: initialAttachments.filter(a => !rows.some(row => row.id === a.id)).map(a => a.id)
        });
    }, [rows, draft, initialAttachments, onStateChange]);
    useEffect(() => {
        if (!draft) return;
        const previousFocus = trackingId ? document.activeElement as HTMLElement | null : null;
        draftRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
        draftRef.current?.querySelector<HTMLInputElement>('input')?.focus({preventScroll: true});
        return () => {if (previousFocus?.isConnected) previousFocus.focus({preventScroll: true});};
    }, [draft?.key, trackingId]);

    function edit(row: TrackingInvoiceRow) {
        if (locked || draft) return;
        setError('');
        setFeedback('');
        setDraft({...row});
    }

    async function confirmDraft() {
        if (!draft || locked || busyRef.current) return;
        const validation = isInvoice ? invoiceDraftError(draft) : documentDraftError(draft);
        if (validation) {
            setError(validation);
            return;
        }
        if (!trackingId) {
            setRows(current => current.some(row => row.key === draft.key) ? current.map(row => row.key === draft.key ? draft : row) : [...current, draft]);
            setDraft(null);
            setFeedback(draft.file ? tr('fileAddedSaveTheTrackingRecordTo') : '');
            setError('');
            return;
        }
        busyRef.current = true;
        setBusy(true);
        setError('');
        try {
            const data = new FormData();
            data.set(isInvoice ? 'invoiceDate' : 'documentDate', isInvoice ? draft.invoiceDate : draft.documentDate ?? '');
            if (draft.file) data.append('document', draft.file);
            const response = await fetch(`/api/product-trackings/${trackingId}/${endpoint}${draft.id ? `/${draft.id}` : ''}`, {
                method: 'POST',
                body: data
            });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || tr('couldNotSave', {v0: isInvoice ? tr('theInvoice') : tr('theDocument')}));
            const confirmed = invoiceRow({
                ...payload,
                invoiceDate: isInvoice ? calendarDateInput(payload.invoiceDate) : '',
                documentDate: calendarDateInput(payload.documentDate)
            });
            setRows(current => draft.id ? current.map(row => row.id === draft.id ? confirmed : row) : [...current, confirmed]);
            setDraft(null);
            setFeedback(draft.file ? tr('uploadedSuccessfully', {v0: draft.file.name}) : isInvoice ? draft.id ? tr('invoiceUpdated') : tr('invoiceAdded') : draft.id ? tr('documentUpdated') : tr('documentAdded'));
            router.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : tr('couldNotSave', {v0: isInvoice ? tr('theInvoice') : tr('theDocument')}));
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    }

    async function remove(row: TrackingInvoiceRow) {
        if (locked || draft || busyRef.current) return;
        if (row.id && !window.confirm(isInvoice ? tr('deleteThisInvoiceAndItsAttachment') : tr('deleteThisTrackingDocument'))) return;
        setError('');
        setFeedback('');
        if (!trackingId) {
            setRows(current => current.filter(item => item.key !== row.key));
            return;
        }
        busyRef.current = true;
        setBusy(true);
        try {
            const response = await fetch(`/api/product-trackings/${trackingId}/${endpoint}/${row.id}`, {method: 'DELETE'});
            if (!response.ok) {
                const payload = await response.json();
                throw new Error(payload.error || tr('couldNotDelete', {v0: isInvoice ? tr('theInvoice') : tr('theDocument')}));
            }
            setRows(current => current.filter(item => item.id !== row.id));
            setFeedback(isInvoice ? tr('invoiceDeleted') : tr('documentDeleted'));
            router.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : tr('couldNotDelete', {v0: isInvoice ? tr('theInvoice') : tr('theDocument')}));
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    }

    const addButton = !readOnly && (addAttachmentTrigger
        // Server-provided children can be deferred Flight references, not elements
        // that cloneElement can inspect. Render them unchanged inside a native group.
        ? <fieldset className="product-tracking-add-trigger" disabled={locked || draft !== null}
                    aria-label={trackingId ? (isInvoice ? tr('manageInvoices') : tr('manageDocuments')) : addLabel}>{addAttachmentTrigger}</fieldset>
        :
        <button type="button" className="btn btn-lg btn-default" disabled={locked || draft !== null || rows.length >= 5}
                onClick={() => {
                    setError('');
                    setFeedback('');
                    setDraft({key: `new-${nextKey.current++}`, originalName: '', invoiceDate: isInvoice ? today : '', documentDate: isInvoice ? undefined : today});
                }}><span className="btn-icon btn-icon-add" aria-hidden="true">＋</span> {addLabel}</button>);

    const rowDate = (row: TrackingInvoiceRow) => isInvoice ? row.invoiceDate : row.documentDate;
    const latestDate = latestTrackingDocumentDate(rows.map(rowDate));
    const latestAge = trackingDocumentAge(latestDate, today, tr);

    function summary(row: TrackingInvoiceRow) {
        const age = trackingDocumentAge(rowDate(row), today, tr);
        return <article
            className={`payment-row payment-summary-row product-tracking-invoice-summary${isInvoice ? '' : ' product-tracking-document-summary'}`}
            key={row.key}>
            <div className="payment-summary-primary">
                <span
                    className="payment-summary-kicker">{isInvoice ? tr('invoiceFile') : tr('trackingDocument')}</span>
                {row.id && !row.file ? <a href={`/api/product-tracking-attachments/${row.id}?download=1`}
                                          download={row.originalName}
                                          className={trackingId ? 'product-tracking-attachment-download' : undefined}
                                          aria-label={tr('download', {v0: row.originalName})}><strong>{row.originalName}</strong></a> :
                    <strong>{row.file?.name ?? row.originalName}</strong>}
            </div>
            {/*<div className="payment-summary-secondary">*/}
            {<div className="payment-summary-date">
                <span>{isInvoice ? tr('invoiceDate') : tr('documentDate')}</span><strong>{!isInvoice && !row.documentDate ? tr('missingDocumentDate') : formatCompactDate(isInvoice ? row.invoiceDate : row.documentDate!, locale)}</strong>{age.date &&
                <small className={trackingDocumentAgeClass(age)}>{age.label}</small>}</div>}
            <div className="payment-summary-meta">
                <div>
                    <span>{tr('size')}</span><strong>{row.sizeBytes ? `${Math.max(1, Math.round(row.sizeBytes / 1024))} KB` : '—'}</strong>
                </div>
            </div>
            {/*</div>*/}
            {!readOnly && !trackingId && <div className="payment-row-actions">
                <button type="button" className="btn btn-lg btn-default" disabled={locked || draft !== null}
                        onClick={() => edit(row)}><span className="btn-icon">✎</span> {tr('edit')}
                </button>
                <button type="button" className="btn btn-lg btn-danger remove-row" disabled={locked || draft !== null}
                        onClick={() => remove(row)}><span className="btn-icon">🗑</span> {tr('delete')}
                </button>
            </div>}
        </article>;
    }

    const draftEditor = draft && <div ref={draftRef} className="payment-row product-tracking-invoice-editor">
            <fieldset disabled={locked} className="product-tracking-fields">
                <FormField
                    label={draft.id ? tr('replaceDocumentOptional') : isInvoice ? tr('invoiceFile2') : tr('trackingDocument2')}
                    icon="📎" htmlFor={`${fieldId}-document`}>
                    <FileDropField key={draft.key} id={`${fieldId}-document`} disabled={locked}
                        label={isInvoice ? tr('invoiceFile') : tr('trackingDocument')}
                        onSelect={([file]) => {
                            setDraft(current => current ? {...current, file, originalName: file.name, sizeBytes: file.size} : null);
                            setError('');
                        }}/>
                    {!draft.file && draft.originalName && <small className="muted">{draft.originalName}</small>}
                </FormField>
                <DateField label={isInvoice ? tr('invoiceDate2') : tr('documentDate2')}
                           name={isInvoice ? "invoiceDraftDate" : "documentDraftDate"} required
                           value={isInvoice ? draft.invoiceDate : draft.documentDate ?? ''}
                           onChange={value => setDraft(current => current ? {
                               ...current,
                               [isInvoice ? 'invoiceDate' : 'documentDate']: value
                           } : null)}/>
            </fieldset>
            <div className="payment-edit-actions">
                <button type="button" className="btn btn-lg btn-default" disabled={locked} onClick={() => {
                    setDraft(null);
                    setError('');
                }}><span className="btn-icon">×</span> {tr('cancel')}
                </button>
                <button type="button" className="btn btn-lg btn-primary payment-collapse-action" disabled={locked}
                        onClick={confirmDraft}><span className="btn-icon">✓</span> {busy ? tr('saving') : tr('confirm')}
                </button>
            </div>
        </div>;

    const content = <div className="form-section-stack product-tracking-invoice-list">
        {!trackingId && <div className="form-summary"><span
            className="muted">{isInvoice ? tr('upTo5Invoices') : tr('upTo5Documents')} {tr('label10MbPerDocument')}</span>{addButton}
        </div>}
        {rows.filter(row => trackingId || row.key !== draft?.key).map(summary)}
        {!trackingId && draftEditor}
        {!rows.length && !draft && <div
            className="record-empty-state">{isInvoice ? tr('noInvoicesAdded') : tr('noTrackingDocumentsAdded')}</div>}
        {draft && !trackingId &&
            <p className="muted">{tr('confirmOrCancel')} {isInvoice ? tr('theOpenInvoice') : tr('theOpenDocument')} {tr('beforeSavingTheTrackingRecord')}</p>}
        {rows.length >= 5 && !draft && !readOnly &&
            <p className="muted">{isInvoice ? tr('youHaveReachedTheLimitOf5') : tr('youHaveReachedTheLimitOf52')}</p>}
        {error && !(trackingId && draft) && <p className="form-error" role="alert">{trackingMessage(error, tr)}</p>}
        {feedback && <p className="text-ok" role="status">{feedback}</p>}
    </div>;

    if (trackingId) return <section className="record-detail-section">
        {draft && createPortal(<div className="modal-backdrop app-form-modal" role="dialog" aria-modal="true"
            aria-label={isInvoice ? tr('editInvoice') : tr('editTrackingDocument')}
            onKeyDown={event => {if (event.key === 'Escape' && !locked) {setDraft(null); setError('');}}}
            onMouseDown={event => {if (event.target === event.currentTarget && !locked) {setDraft(null); setError('');}}}>
            <div className="modal-card">
                <div className="modal-title"><h3>{isInvoice ? tr('editInvoice') : tr('editTrackingDocument')}</h3>
                    <button type="button" className="btn btn-neutral btn-icon-only modal-close-button" aria-label={tr('close')}
                        disabled={locked} onClick={() => {setDraft(null); setError('');}}>×</button>
                </div>
                <div className="app-record-form">{draftEditor}</div>
                {error && <p className="form-error" role="alert">{trackingMessage(error, tr)}</p>}
            </div>
        </div>, document.body)}
        <div className="record-detail-section-heading">
            <div>
                <div className="product-tracking-invoice-title"><h2>{title}</h2><span
                    className="badge">{rows.length}/5</span>{rows.length > 0 &&
                    <small className={trackingDocumentAgeClass(latestAge)}
                           title={latestDate ? tr('latestDocument', {v0: formatCompactDate(latestDate, locale)}) : tr('noDocumentDateAvailable')}>· {latestAge.label}</small>}
                </div>
                <p>{isInvoice ? tr('invoiceFilesAndDates') : tr('trackingDocumentsAndDates')}</p>
            </div>
            <div className="record-detail-section-heading-actions">
                {rows.some(row => row.id) && <a className="btn btn-lg btn-default"
                    href={`/api/product-trackings/${trackingId}/attachments/archive?kind=${kind}`} download
                    aria-label={isInvoice ? tr('downloadAllInvoices') : tr('downloadAllTrackingDocuments')}>
                    <span className="btn-icon" aria-hidden="true">⇩</span> {tr('downloadAll')}
                </a>}
                {addButton}
            </div>
        </div>
        <div className="app-record-form record-detail-payment-summary-list">{content}</div>
    </section>;
    return <details className="form-section full entity-form-section expense-attachments-section" open>
        <summary>
            <span className="info-label-row">
                <span><span className="entity-form-section-icon"
                            aria-hidden="true">▤</span>{title} ({rows.length}/5)</span>
                <InfoHint compactOnly
                          title={title}>{isInvoice ? tr('addAFileAndTheInvoiceDate') : tr('addATrackingDocumentAndTheDocument')} {tr('documentsWillBeSavedWithTheTracking')}</InfoHint>
            </span>
            <small
                className="info-hint-desktop-text">{isInvoice ? tr('oneFileAndDatePerInvoice') : tr('oneFileAndDatePerAttachmentUp')}</small>
        </summary>
        {content}
    </details>;
}
