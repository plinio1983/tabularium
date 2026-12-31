import type {RecordTranslator} from '@/i18n/record-status';

// The existing API, CSV parser and receipt validators return Italian messages.
// Only translate recognised diagnostics. Never rewrite user-entered values.
const receiptMessages = new Map<string, Parameters<RecordTranslator>[0]>([
  ['Importo o descrizione non validi.', 'invalidReceiptLine'],
  ['Importo non valido: usa al massimo due decimali.', 'receiptDecimals'],
  ['Aliquota IVA non valida.', 'invalidReceiptVat'],
  ['Totale scontrino troppo alto.', 'receiptTotalLimit'],
  ['Inserisci una riduzione positiva.', 'positiveDiscount'],
  ['La percentuale deve essere inferiore al 100%.', 'discountPercentageLimit'],
  ['Riduzione inferiore a un centesimo.', 'discountBelowCent'],
  ['La riduzione deve lasciare un importo positivo.', 'discountTotalLimit'],
  ['La riduzione azzererebbe una voce dello scontrino.', 'discountLineLimit'],
  ['Dati scontrino non validi', 'invalidReceipt'],
  ['Importi non validi', 'invalidAmounts'],
  ['Scontrino non trovato', 'missingReceipt'],
  ['Completa la configurazione del registratore di cassa', 'registerSetup'],
  ['Gli scontrini con importi non fiscali possono essere incassati solo in contanti', 'cashReceiptOnly'],
  ['Configura la banca per questo metodo e canale', 'registerBankSetup'],
  ['Questo inserimento è già stato salvato con dati diversi. Ricarica il registratore.', 'receiptChanged'],
  ['Registrazione non riuscita. Riprova senza perdere gli importi inseriti.', 'receiptSaveFailed'],
  ['Seleziona un metodo di pagamento disponibile.', 'selectAnAvailablePaymentMethod'],
  ['Gli importi non fiscali richiedono il pagamento in contanti.', 'nonFiscalAmountsMustBePaidIn'],
  ['Seleziona il canale di vendita.', 'receiptChannel'],
  ['Seleziona il conto di accredito.', 'receiptAccount'],
  ['Inserisci una data valida.', 'receiptDateRequired'],
  ['La descrizione può contenere al massimo 200 caratteri.', 'receiptDescriptionLimit'],
  ['Da importare', 'readyToImport'],
  ['Completa la configurazione del registratore di cassa prima di importare.', 'registerSetupImport'],
  ['Codice e nome del canale non corrispondono.', 'channelMismatch'],
  ['Metodo non abilitato per il registratore di cassa.', 'registerMethodDisabled'],
  ['Gli scontrini non fiscali richiedono il metodo contanti.', 'importCashRequired'],
  ['Già presente: sarà ignorato', 'importAlreadyExists'],
  ['Identificativo già presente con dati diversi: nessuna sovrascrittura', 'importConflict'],
  ['Riga non valida', 'invalidImportRow'],
  ['Anteprima cambiata: analizza nuovamente il file prima di importare.', 'importPreviewChanged'],
  ['Correggi errori e conflitti nel file prima di importare.', 'importFixConflicts'],
  ['Campo tra virgolette non chiuso.', 'csvUnclosedQuote'],
  ['Colonne non valide. Usa il modello CSV Scontrini o un file esportato dalla pagina Andamento scontrini.', 'csvInvalidHeaders'],
  ['Il file non contiene scontrini.', 'csvNoReceipts'],
  ['Numero di colonne non valido.', 'csvColumnCount'],
  ['Versione CSV non supportata.', 'csvVersion'],
  ['Identificativo origine obbligatorio, massimo 180 caratteri.', 'csvSourceRequired'],
  ['Data e ora non valide: usa ISO con fuso, ad esempio 2026-09-10T14:30:00+02:00.', 'csvTimestamp'],
  ['Data e ora non valide.', 'csvInvalidDate'],
  ['Importo positivo richiesto, massimo due decimali e nessun separatore delle migliaia.', 'csvAmount'],
  ['Fiscale deve essere Sì o No.', 'csvFiscal'],
  ['IVA ammessa: 0, 4, 10, 22; per i non fiscali deve essere 0.', 'csvVat'],
  ['Periodo contabile richiesto nel formato AAAA-MM (1900–2199).', 'csvPeriod'],
  ['Testo troppo lungo o caratteri non validi.', 'csvText'],
  ['Canale, metodo e banca sono obbligatori.', 'csvMissingFields'],
  ['Colonne dettaglio non valide.', 'csvDetails'],
  ['Importi non validi.', 'csvAmounts'],
  ['Totale o fiscalità non corrispondenti agli importi.', 'csvTotalMismatch'],
  ['Categoria non valida.', 'csvCategory'],
  ['Riga non valida.', 'csvInvalidRow'],
  ['Carica un CSV UTF-8 non vuoto, massimo 5 MB.', 'csvSize'],
  ['La sostituzione dello storico scontrini non è consentita.', 'csvHistory'],
  ['Analizza il file prima di importare.', 'csvPreview'],
  ['I dati sono cambiati durante l’importazione. Analizza nuovamente il file.', 'csvChanged'],
  ['Importazione non completata. Nessuno scontrino è stato salvato.', 'csvFailed'],
  ['Autenticazione richiesta', 'registerAuth'],
  ['ID non valido', 'registerId'],
]);

export function receiptMessage(message: string, tr: RecordTranslator) {
  const key = receiptMessages.get(message);
  if (key) return tr(key);
  const limit = /^Inserisci da 1 a (\d+) importi\.$/.exec(message);
  if (limit) return tr('receiptLineLimit', {limit: limit[1]});
  const csvLimit = /^Sono consentiti al massimo (\d+) scontrini per file\.$/.exec(message);
  if (csvLimit) return tr('csvLimit', {limit: csvLimit[1]});
  const quotes = /^Virgolette non valide alla riga (\d+)\.$/.exec(message);
  if (quotes) return tr('csvQuotes', {line: quotes[1]});
  const separator = /^Separatore non valido alla riga (\d+): usa il punto e virgola\.$/.exec(message);
  if (separator) return tr('csvSeparator', {line: separator[1]});
  const code = /^Codice canale non trovato: (.+)\.$/.exec(message);
  if (code) return tr('csvMissingCode', {code: code[1]});
  const reference = /^(Canale|Metodo|Banca|Categoria) non trovato o ambiguo: (.+)\. Configuralo prima di importare\.$/.exec(message);
  if (reference) {
    const kind = reference[1] === 'Canale' ? tr('channel') : reference[1] === 'Metodo' ? tr('method')
      : reference[1] === 'Banca' ? tr('csvBank') : tr('category');
    return tr('csvReference', {kind, name: reference[2]});
  }
  return message;
}
