'use client';

import {useEffect, useLayoutEffect, useState} from 'react';
import {createPortal} from 'react-dom';

const pendingKey = 'tabularium.pendingUpload';
const uploadedEvent = 'tabularium:uploaded';

export function reportUploadedFiles(files: File[]) {
  if (files.length) window.dispatchEvent(new CustomEvent(uploadedEvent, {detail: files.map(file => file.name)}));
}

export default function UploadFeedback() {
  const [names, setNames] = useState<string[]>([]);

  // Normal multipart submits reload the page. Consume the names once, before the
  // flash banner removes the server's success parameters from the address.
  useLayoutEffect(() => {
    try {
      const raw = sessionStorage.getItem(pendingKey);
      sessionStorage.removeItem(pendingKey);
      if (!raw) return;
      const pending = JSON.parse(raw);
      const params = new URLSearchParams(location.search);
      if (params.has('error') || Date.now() - pending.time > 600000) return;
      const success = pending.importing ? params.has('imported') : ['created', 'updated'].includes(params.get('saved') ?? '');
      if (success && Array.isArray(pending.names) && pending.names.every((name: unknown) => typeof name === 'string')) {
        setNames(pending.names);
      }
    } catch { /* Storage can be disabled. The form's normal feedback still works. */ }
  }, []);

  useEffect(() => {
    function remember(event: SubmitEvent) {
      const form = event.target;
      if (event.defaultPrevented || !(form instanceof HTMLFormElement)) return;
      const input = form.querySelector<HTMLInputElement>('.file-drop-field input[type=file]:enabled');
      if (!input?.files?.length || !input.name) return;
      const names = Array.from(input.files, file => file.name);
      try {
        sessionStorage.setItem(pendingKey, JSON.stringify({names, importing: form.id === 'expenseImportForm', time: Date.now()}));
      } catch { /* Do not block the submit. */ }
    }
    const show = (event: Event) => setNames((event as CustomEvent<string[]>).detail);
    window.addEventListener('submit', remember);
    window.addEventListener(uploadedEvent, show);
    return () => {
      window.removeEventListener('submit', remember);
      window.removeEventListener(uploadedEvent, show);
    };
  }, []);

  useEffect(() => {
    if (!names.length) return;
    const timeout = window.setTimeout(() => setNames([]), 10000);
    return () => window.clearTimeout(timeout);
  }, [names]);

  if (!names.length) return null;
  return createPortal(<div className="upload-feedback">
    <div role="status">
      <strong>✓ {names.length === 1 ? 'File caricato' : `${names.length} file caricati`} con successo</strong>
      <ul>{names.map((name, index) => <li key={index}>{name}</li>)}</ul>
    </div>
    <button className="btn btn-neutral btn-icon-only modal-close-button" type="button" aria-label="Chiudi conferma caricamento" onClick={() => setNames([])}>×</button>
  </div>, document.body);
}
