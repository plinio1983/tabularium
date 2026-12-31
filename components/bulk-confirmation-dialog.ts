import type {RecordTranslator} from '@/i18n/record-status';
import {bulkConfirmationContent} from '@/lib/bulk-confirmation';

// Native modal dialogs provide focus containment and make the page underneath inert.
export function confirmBulkOperation(tr: RecordTranslator, action: string, count: number, signal: AbortSignal, excluded = 0): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  return new Promise(resolve => {
    const content = bulkConfirmationContent(tr, action, count, excluded);
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = document.createElement('dialog');
    dialog.className = 'bulk-confirmation-dialog';
    const title = document.createElement('h2');
    title.id = 'bulk-confirmation-title';
    title.textContent = content.title;
    const message = document.createElement('p');
    message.id = 'bulk-confirmation-description';
    message.textContent = content.message;
    dialog.setAttribute('aria-labelledby', title.id);
    dialog.setAttribute('aria-describedby', message.id);
    const actions = document.createElement('div');
    actions.className = 'bulk-confirmation-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn btn-lg btn-default';
    cancel.textContent = tr('cancel');
    cancel.autofocus = true;
    const confirm = document.createElement('button');
    confirm.type = 'button';
    confirm.className = `btn btn-lg btn-primary${content.destructive ? ' bulk-confirmation-danger' : ''}`;
    confirm.textContent = content.confirmLabel;
    actions.append(cancel, confirm);
    dialog.append(title, message, actions);
    let settled = false;
    function finish(approved: boolean) {
      if (settled) return;
      settled = true;
      confirm.disabled = true;
      signal.removeEventListener('abort', abort);
      dialog.close();
      dialog.remove();
      if (previousFocus?.isConnected) previousFocus.focus({preventScroll: true});
      resolve(approved);
    }
    function abort() {finish(false);}
    cancel.addEventListener('click', () => finish(false));
    confirm.addEventListener('click', () => finish(true));
    dialog.addEventListener('cancel', event => {event.preventDefault(); finish(false);});
    dialog.addEventListener('close', () => finish(false));
    signal.addEventListener('abort', abort, {once: true});
    document.body.append(dialog);
    dialog.showModal();
    cancel.focus();
  });
}

/** Snapshot the payload before prompting, preserving the clicked button's export endpoint. */
export function snapshotBulkSubmission(form: HTMLFormElement, submitter: HTMLElement | null, ids: string[], action: string) {
  const data = new FormData(form);
  data.delete('ids');
  for (const id of new Set(ids)) data.append('ids', id);
  data.set('bulkAction', action);
  const destination = submitter?.getAttribute('formaction') || form.action;
  const method = submitter?.getAttribute('formmethod') || form.method;
  const target = submitter?.getAttribute('formtarget') || form.target;
  return () => {
    const submission = document.createElement('form');
    submission.hidden = true;
    submission.action = destination;
    submission.method = method;
    submission.target = target;
    for (const [name, value] of data) {
      if (typeof value !== 'string') continue;
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = name;
      input.value = value;
      submission.append(input);
    }
    document.body.append(submission);
    // This form has no confirmation marker: it submits once, without re-prompting.
    submission.requestSubmit();
    window.setTimeout(() => submission.remove(), 1000);
  };
}
