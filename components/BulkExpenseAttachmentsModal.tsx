'use client';

import {useTranslations} from 'next-intl';
import {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';

type Filter = 'ALL' | 'INVOICES' | 'PAYMENTS';
type Summary = { selectedExpenses: number; matchedExpenses: number; attachmentCount: number; totalBytes: number };

function selectedIds(formId: string) {
    const selector = `input[name="ids"][form="${CSS.escape(formId)}"]:checked, form#${CSS.escape(formId)} input[name="ids"]:checked`;
    return [...new Set(Array.from(document.querySelectorAll<HTMLInputElement>(selector)).map(input => Number(input.value)).filter(Number.isInteger))];
}

function formatBytes(value: number) {
    if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(value / 1024))} KB`;
}

export default function BulkExpenseAttachmentsModal({
                                                        formId,
                                                        endpoint = '/api/expenses/attachments/archive',
                                                        subject = 'spese',
                                                        recordIds,
                                                        disabled = false
                                                    }: {
    formId: string;
    endpoint?: string;
    subject?: 'spese' | 'incassi';
    recordIds?: number[];
    disabled?: boolean
}) {
    const tr = useTranslations('records');
    const filters: Array<{ value: Filter; label: string; icon: string }> = [
        {value: 'ALL', label: tr('all'), icon: '📎'},
        {value: 'INVOICES', label: tr('invoicesOnly'), icon: '▤'},
        {value: 'PAYMENTS', label: tr('paymentsOnly'), icon: '✓'}
    ];
    const [open, setOpen] = useState(false);
    const [ids, setIds] = useState<number[]>([]);
    const [filter, setFilter] = useState<Filter>('ALL');
    const [summary, setSummary] = useState<Summary | null>(null);
    const [email, setEmail] = useState('');
    const [busy, setBusy] = useState<'SUMMARY' | 'DOWNLOAD' | 'SHARE' | 'EMAIL' | null>(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    function showModal() {
        const selected = recordIds ?? selectedIds(formId);
        if (!selected.length) return;
        setIds(selected);
        setFilter('ALL');
        setError('');
        setNotice('');
        setOpen(true);
    }

    useEffect(() => {
        if (!open || !ids.length) return;
        const controller = new AbortController();
        setBusy('SUMMARY');
        setError('');
        fetch(endpoint, {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ids, filter, action: 'SUMMARY'}), signal: controller.signal
        }).then(async response => {
            const body = await response.json().catch(() => null);
            if (!response.ok) throw new Error(body?.error ?? tr('unableToCheckAttachments'));
            setSummary(body as Summary);
        }).catch(cause => {
            if (cause instanceof DOMException && cause.name === 'AbortError') return;
            setSummary(null);
            setError(cause instanceof Error ? cause.message : tr('checkFailed'));
        }).finally(() => setBusy(current => current === 'SUMMARY' ? null : current));
        return () => controller.abort();
    }, [open, ids, filter, endpoint]);

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
        document.body.classList.add('bulk-attachments-modal-open');
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.body.classList.remove('bulk-attachments-modal-open');
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    async function archive(action: 'DOWNLOAD' | 'SHARE') {
        setBusy(action);
        setError('');
        setNotice('');
        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ids, filter, action})
            });
            if (!response.ok) {
                const body = await response.json().catch(() => null);
                throw new Error(body?.error ?? tr('operationFailed'));
            }
            const blob = await response.blob();
            const filename = `allegati-${subject}-${new Date().toISOString().slice(0, 10)}.zip`;
            const file = new File([blob], filename, {type: 'application/zip'});
            if (action === 'SHARE' && navigator.share && (!navigator.canShare || navigator.canShare({files: [file]}))) {
                await navigator.share({
                    title: tr('attachments2', {v0: subject === 'incassi' ? tr('income6') : tr('expenses2')}),
                    text: tr('attachmentsForSelectedItems'),
                    files: [file]
                });
                setNotice(tr('archiveShared'));
            } else {
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = filename;
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                setNotice(action === 'SHARE' ? tr('sharingUnavailableArchiveDownloaded') : tr('downloadStarted'));
            }
        } catch (cause) {
            if (cause instanceof DOMException && cause.name === 'AbortError') return;
            setError(cause instanceof Error ? cause.message : tr('operationFailed'));
        } finally {
            setBusy(null);
        }
    }

    async function sendEmail() {
        if (!email.trim()) {
            setError(tr('enterTheRecipientSEmailAddress'));
            return;
        }
        setBusy('EMAIL');
        setError('');
        setNotice('');
        try {
            const response = await fetch(endpoint, {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ids, filter, action: 'EMAIL', email: email.trim()})
            });
            const body = await response.json().catch(() => null);
            if (!response.ok) throw new Error(body?.error ?? tr('unableToSendEmail'));
            setNotice(tr('emailSentTo', {v0: email.trim()}));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : tr('unableToSendEmail'));
        } finally {
            setBusy(null);
        }
    }

    const available = Boolean(summary?.attachmentCount) && !busy;
    const modal = open ? createPortal(
        <div className="app-form-modal-backdrop bulk-attachments-modal-backdrop" role="presentation"
             onMouseDown={event => event.target === event.currentTarget && setOpen(false)}>
            <section className="app-form-modal bulk-attachments-modal" role="dialog" aria-modal="true"
                     aria-labelledby={`${formId}-attachments-title`}>
                <div className="modal-title bulk-attachments-modal-header">
                    <div>
                        <h2 id={`${formId}-attachments-title`}>{tr('downloadAttachments')}</h2>
                        <p className="muted">{tr('chooseWhichDocumentsToIncludeForThe')} {ids.length} {tr('selectedRecords3')}</p>
                    </div>
                    <button className="btn btn-neutral btn-icon-only modal-close-button" type="button"
                            onClick={() => setOpen(false)} aria-label={tr('close')}><span className="btn-icon">×</span>
                    </button>
                </div>

                <div className="btn-group bulk-attachment-filter-group" role="group" aria-label={tr('attachmentType')}>
                    {filters.map(option => <button type="button"
                                                   className={filter === option.value ? 'is-selected' : ''}
                                                   aria-pressed={filter === option.value} key={option.value}
                                                   onClick={() => {
                                                       setFilter(option.value);
                                                       setNotice('');
                                                   }}><span className="btn-icon"
                        aria-hidden="true">{option.icon}</span>{subject === 'incassi' && option.value === 'PAYMENTS' ? tr('incomingPaymentsOnly') : option.label}
                    </button>)}
                </div>

                <div className="bulk-attachments-summary" aria-live="polite">
                    {busy === 'SUMMARY' ? <p>{tr('checkingAttachments')}</p> : summary ? <>
                        <div><span>{tr('selectedRecords4')}</span><strong>{summary.selectedExpenses}</strong></div>
                        <div><span>{tr('withAttachments')}</span><strong>{summary.matchedExpenses}</strong></div>
                        <div><span>{tr('documents')}</span><strong>{summary.attachmentCount}</strong></div>
                        <div>
                            <span>{tr('size')}</span><strong>{summary.totalBytes ? formatBytes(summary.totalBytes) : '—'}</strong>
                        </div>
                    </> : null}
                </div>

                <label className="app-form-field bulk-attachments-email-field">
                    <span className="app-form-field-label"><span className="app-form-field-icon"
                                                                 aria-hidden="true">@</span>{tr('recipientEmail')}</span>
                    <input type="email" value={email} onChange={event => setEmail(event.currentTarget.value)}
                           placeholder={tr('nameCompanyCom')} autoComplete="email"/>
                </label>

                {error ? <p className="inline-warning bulk-attachments-feedback" role="alert">{error}</p> : null}
                {notice ? <p className="inline-success bulk-attachments-feedback" role="status">{notice}</p> : null}
                {!busy && summary && !summary.attachmentCount ?
                    <p className="inline-warning bulk-attachments-feedback">{tr('noAttachmentsOfTheSelectedType')}</p> : null}

                <div className="actions-row form-actions-row bulk-attachments-actions">
                    <button className="btn btn-lg btn-default btn-cancel" type="button" disabled={Boolean(busy)}
                            onClick={() => setOpen(false)}><span className="btn-icon">×</span> {tr('cancel')}
                    </button>
                    <button className="btn btn-lg btn-default" type="button" disabled={!available || !email.trim()}
                            onClick={sendEmail}><span
                        className="btn-icon">✉</span>{busy === 'EMAIL' ? tr('sending') : tr('sendEmail')}</button>
                    <button className="btn btn-lg btn-default" type="button" disabled={!available}
                            onClick={() => archive('SHARE')}><span
                        className="btn-icon">↗</span>{busy === 'SHARE' ? tr('preparing') : tr('share')}</button>
                    <button className="btn btn-lg btn-primary" type="button" disabled={!available}
                            onClick={() => archive('DOWNLOAD')}><span
                        className="btn-icon">⇩</span>{busy === 'DOWNLOAD' ? tr('preparing') : tr('download')}</button>
                </div>
            </section>
        </div>, document.body
    ) : null;

    return <>
        <button className="btn btn-lg btn-option" type="button" onClick={showModal} disabled={disabled} data-bulk-download-attachments>
            <span className="btn-icon">📎</span><span className={recordIds ? undefined : "hidden-sm-down"}>{tr('downloadAttachments')}</span>
        </button>
        {modal}
    </>;
}
