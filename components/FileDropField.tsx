'use client';

import {useTranslations} from 'next-intl';
import {useEffect, useId, useRef, useState, type RefObject} from 'react';

const documents = '.pdf,.jpg,.jpeg,.png,.webp,.xml,.p7m';

type Props = {
  id?: string;
  name?: string;
  label?: string;
  accept?: string;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
  maxMB?: number;
  inputRef?: RefObject<HTMLInputElement | null>;
  files?: File[];
  retained?: number;
  onSelect?: (files: File[]) => void;
};

export default function FileDropField({id, name, label: providedLabel, accept = documents, hint, required, disabled,
  maxMB = 10, inputRef, files, retained = 0, onSelect}: Props) {
  const tr = useTranslations('records');
  const label = providedLabel ?? tr('attachments');
  const localRef = useRef<HTMLInputElement>(null);
  const ref = inputRef ?? localRef;
  const [single, setSingle] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const hintId = useId();
  const multiple = files !== undefined;
  const selected = files ?? single;
  const full = multiple && retained + selected.length >= 5;

  useEffect(() => setError(''), [files?.length, retained]);

  function select(incoming: File[]) {
    const input = ref.current;
    if (!input || input.matches(':disabled')) return;
    const invalid = incoming.find(file => !accept.split(',').some(ext => ext.startsWith('.') && file.name.toLowerCase().endsWith(ext)));
    const empty = incoming.find(file => !file.size);
    const large = incoming.find(file => maxMB && file.size > maxMB * 1024 * 1024);
    const message = invalid ? tr('unsupportedFormatFor', {v0: invalid.name})
      : empty ? tr('fileIsEmpty', {v0: empty.name})
      : large ? tr('exceedsTheMbLimit', {v0: large.name, v1: maxMB})
      : !multiple && incoming.length > 1 ? tr('chooseOneFileAtATime')
      : multiple && retained + selected.length + incoming.length > 5 ? tr('youCanAddUpTo5Attachments')
      : '';
    const added = message ? [] : incoming;
    const next = multiple || !added.length ? [...selected, ...added] : added;
    // Keep the native multipart payload in the same order as the attachment type controls.
    const transfer = new DataTransfer();
    next.forEach(file => transfer.items.add(file));
    input.files = transfer.files;
    setError(message);
    if (!added.length) return;
    if (!multiple) setSingle(added);
    onSelect?.(added);
  }

  return <div className="file-drop-field">
    <label className={`file-drop-target${dragging ? ' is-dragging' : ''}`}
      onDragOver={event => {
        event.preventDefault();
        if (!ref.current?.matches(':disabled')) {
          event.dataTransfer.dropEffect = 'copy';
          setDragging(true);
        }
      }}
      onDragLeave={event => {if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);}}
      onDrop={event => {
        event.preventDefault();
        setDragging(false);
        select(Array.from(event.dataTransfer.files));
      }}>
      <input type="file" ref={ref} id={id} name={name} accept={accept} multiple={multiple} aria-label={label}
        aria-describedby={hintId} required={required} disabled={disabled} aria-disabled={disabled || full} onClick={event => {if (full) event.preventDefault();}}
        onChange={event => select(Array.from(event.currentTarget.files ?? []))}/>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 16V3m-5 5 5-5 5 5M4 14v4a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-4"/>
      </svg>
      <strong>{full ? tr('label5AttachmentLimitReached') : multiple ? tr('dropFilesHere') : tr('dropFileHere')}</strong>
      {!full && <span>{tr('or')} <b>{selected.length ? multiple ? tr('addMoreFiles') : tr('replaceTheFile') : tr('browseFiles')}</b></span>}
      <small id={hintId}>{hint ?? tr('pdfJpgPngWebpXmlP7m10', {v0: multiple ? tr('max5Files') : ''})}</small>
    </label>
    {error && <div role="alert" className="inline-warning">{error}</div>}
    <div role="status" className="file-drop-status">
      {selected.length > 0 && (multiple
        ? tr('saveToFinishUploading', {v0: selected.length === 1 ? tr('label1FileSelected') : selected.length + tr('filesSelected')})
        : <>{tr('fileSelected')} <strong>{selected[0].name}</strong> · {Math.max(1, Math.round(selected[0].size / 1024))} KB</>)}
    </div>
  </div>;
}
