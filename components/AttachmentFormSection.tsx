"use client";

import {useTranslations} from 'next-intl';
import FileDropField from '@/components/FileDropField';
import InfoHint from '@/components/InfoHint';
import LinkedRecordFields from '@/components/LinkedRecordFields';

import {useEffect, useRef, useState} from "react";

export type AttachmentTypeValue = "INVOICE" | "DOCUMENT" | "PAYMENT_RECEIPT";
export type FormAttachment = {id: number; originalName: string; sizeBytes?: number | null; type?: AttachmentTypeValue | null};

export default function AttachmentFormSection({initialAttachments = [], onStateChange, focusOnMount = false, readOnly = false}: {initialAttachments?: FormAttachment[]; onStateChange?: (count: number, error: string) => void; focusOnMount?: boolean; readOnly?: boolean}) {
  const tr = useTranslations('records');
  const typeOptions: Array<{value: AttachmentTypeValue; label: string; icon: string}> = [
    {value: "INVOICE", label: tr('invoice'), icon: "▤"},
    {value: "DOCUMENT", label: tr('document'), icon: "📄"},
    {value: "PAYMENT_RECEIPT", label: tr('proofOfReceipt'), icon: "€"},
  ];
  const inputRef = useRef<HTMLInputElement>(null);
  const sectionRef = useRef<HTMLDetailsElement>(null);
  const [removedIds, setRemovedIds] = useState<number[]>([]);
  const [existingTypes, setExistingTypes] = useState<Record<number, AttachmentTypeValue>>(() => Object.fromEntries(initialAttachments.map(item => [item.id, item.type ?? "DOCUMENT"])));
  const [files, setFiles] = useState<File[]>([]);
  const [fileTypes, setFileTypes] = useState<AttachmentTypeValue[]>([]);
  const retained = initialAttachments.filter(item => !removedIds.includes(item.id));
  const count = retained.length + files.length;
  const error = count > 5 ? tr('youCanUploadUpTo5Attachments') : "";

  useEffect(() => onStateChange?.(count, error), [count, error, onStateChange]);
  useEffect(() => {
    if (!focusOnMount) return;
    requestAnimationFrame(() => sectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'}));
  }, [focusOnMount]);

  function removeFile(index: number) {
    const nextFiles = files.filter((_, itemIndex) => itemIndex !== index);
    const transfer = new DataTransfer();
    nextFiles.forEach(file => transfer.items.add(file));
    if (inputRef.current) inputRef.current.files = transfer.files;
    setFiles(nextFiles);
    setFileTypes(current => current.filter((_, itemIndex) => itemIndex !== index));
  }

  return <details ref={sectionRef} className="form-section full expense-attachments-section app-form-wizard-step app-form-wizard-step-7" open>
    <summary><span className="info-label-row"><span>{tr('attachments')}</span><InfoHint compactOnly title={tr('attachments')}>{tr('filesXmlAndP7m')}</InfoHint></span><small className="info-hint-desktop-text">{tr('filesXmlAndP7m')}</small></summary>
    <LinkedRecordFields locked={readOnly}>
      <FileDropField name="attachments" inputRef={inputRef} files={files} retained={retained.length} disabled={readOnly}
        onSelect={added => {
          setFiles(current => [...current, ...added]);
          setFileTypes(current => [...current, ...added.map(() => "DOCUMENT" as const)]);
        }}/>
      {retained.map(attachment => {
        const currentType = existingTypes[attachment.id] ?? "DOCUMENT";
        return <div className="card attachment-type-item" key={attachment.id}>
          <input type="hidden" name="existingAttachmentIds" value={attachment.id}/><input type="hidden" name="existingAttachmentTypes" value={currentType}/>
          <div className="attachment-type-item-heading"><span aria-hidden="true">📎</span><strong>{attachment.originalName}</strong><small>{attachment.sizeBytes ? `${Math.max(1, Math.round(attachment.sizeBytes / 1024))} KB` : tr('savedAttachment')}</small></div>
          <div className="btn-group attachment-type-selector" role="group" aria-label={tr('typeOf', {v0: attachment.originalName})}>{typeOptions.map(option => <button type="button" key={option.value} className={currentType === option.value ? "is-selected" : ""} onClick={() => setExistingTypes(current => ({...current, [attachment.id]: option.value}))}><span className="btn-icon" aria-hidden="true">{option.icon}</span>{option.label}</button>)}</div>
          <button className="btn btn-lg btn-danger attachment-remove-button" type="button" onClick={() => setRemovedIds(current => [...current, attachment.id])}><span className="btn-icon">🗑</span> {tr('delete')}</button>
        </div>;
      })}
      {files.map((file, index) => {
        const currentType = fileTypes[index] ?? "DOCUMENT";
        return <div className="card attachment-type-item" key={`${file.name}-${file.size}-${index}`}>
          <input type="hidden" name="attachmentTypes" value={currentType}/>
          <div className="attachment-type-item-heading"><span aria-hidden="true">＋</span><strong>{file.name}</strong><small>{Math.max(1, Math.round(file.size / 1024))} KB</small></div>
          <div className="btn-group attachment-type-selector" role="group" aria-label={tr('typeOf', {v0: file.name})}>{typeOptions.map(option => <button type="button" key={option.value} className={currentType === option.value ? "is-selected" : ""} onClick={() => setFileTypes(current => current.map((value, itemIndex) => itemIndex === index ? option.value : value))}><span className="btn-icon" aria-hidden="true">{option.icon}</span>{option.label}</button>)}</div>
          <button className="btn btn-lg btn-danger attachment-remove-button" type="button" onClick={() => removeFile(index)}><span className="btn-icon">🗑</span> {tr('delete')}</button>
        </div>;
      })}
      {error ? <p className="inline-warning full">{error}</p> : null}
    </LinkedRecordFields>
  </details>;
}
