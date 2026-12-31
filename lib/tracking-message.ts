import type {useTranslations} from 'next-intl';

type Translator = ReturnType<typeof useTranslations<'tracking'>>;

const diagnostics = new Map<string, Parameters<Translator>[0]>([
  ['Allegato non valido.', 'badAttachment'],
  ['Autenticazione richiesta', 'loginRequired'],
  ['Conferma o annulla il documento di tracciamento aperto prima di salvare.', 'confirmOrCancelTheOpenTrackingDocument'],
  ['Conferma o annulla la fattura aperta prima di salvare.', 'confirmOrCancelTheOpenInvoiceBefore'],
  ['Data non valida.', 'badDate'],
  ['Dati del documento non validi.', 'badDocument'],
  ['Dati del form non validi.', 'badForm'],
  ['Formato del documento fattura non consentito.', 'badInvoiceType'],
  ['Fornitore non valido per questo workspace.', 'badWorkspaceSupplier'],
  ['Fornitore non valido.', 'badSupplier'],
  ['Gli allegati devono essere file non vuoti.', 'emptyAttachments'],
  ['Gli allegati superano 50 MB.', 'attachmentsTooLarge'],
  ['Gli allegati superano il limite complessivo di 50 MB', 'totalTooLarge'],
  ['Il documento fattura non può essere vuoto.', 'emptyInvoice'],
  ['Il documento fattura supera il limite di 10 MB.', 'largeInvoice'],
  ['Impossibile eliminare la tracciatura. Riprova.', 'deleteError'],
  ['Impossibile eliminare le tracciature.', 'bulkDeleteError'],
  ['Impossibile salvare la tracciatura. Riprova.', 'saveError'],
  ['Inserisci un anno del lotto valido di quattro cifre.', 'invalidYear'],
  ['Nessun allegato del tipo richiesto nelle tracciature selezionate.', 'missingType'],
  ['Nessun documento da scaricare', 'nothingToDownload'],
  ['Nome troppo lungo.', 'longName'],
  ['Puoi allegare massimo 5 documenti di tracciamento.', 'maxFiles'],
  ['Puoi allegare massimo 5 fatture e 5 documenti di tracciamento.', 'maxAttachments'],
  ['Riferimento e lotto sono obbligatori (massimo 250 caratteri).', 'requiredFields'],
  ['Seleziona un documento di tracciamento.', 'chooseDocument'],
  ['Seleziona un documento fattura.', 'chooseInvoice'],
  ['Seleziona un solo documento non vuoto.', 'chooseSingle'],
  ['Selezione o azione non valida (massimo 500 tracciature).', 'invalidBulk'],
  ['Tracciatura non trovata', 'notFound'],
  ['Tracciatura non trovata.', 'recordMissing'],
  ['Tracciatura non valida.', 'badRecord'],
  ['Tracciatura o tipo di documento non valido', 'badType'],
  ['Un allegato non è disponibile. Archivio non creato.', 'missingAttachment'],
  ['Un file allegato non è disponibile. Archivio non creato.', 'missingFile'],
  ['Una tracciatura selezionata non è disponibile.', 'missingSelection'],
  ['Valore In stock non valido.', 'invalidStock'],
  ['La data fattura è obbligatoria per ogni fattura.', 'requireInvoiceDate'],
  ['La data documento è obbligatoria per ogni documento.', 'requireDocumentDate'],
  ['Data fattura non valida.', 'badInvoiceDate'],
  ['Data documento non valida.', 'badDocumentDate'],
]);

export function trackingMessage(message: string, tr: Translator) {
  const key = diagnostics.get(message);
  if (key) return tr(key);
  const empty = /^Il documento (.+) è vuoto\.$/.exec(message);
  if (empty) return tr('emptyFile', {name: empty[1]});
  const large = /^Il documento (.+) supera il limite di 10 MB\.$/.exec(message);
  if (large) return tr('largeFile', {name: large[1]});
  const format = /^Formato non consentito: (.+)\.$/.exec(message);
  return format ? tr('badFormat', {name: format[1]}) : message;
}
