export function bulkConfirmationContent(action: string, count: number, excluded = 0) {
  if (action === 'invalid_invoice') return {
    title: 'Operazione non applicabile',
    message: 'La selezione contiene spese che non prevedono fattura. Nessuna spesa è stata modificata. Seleziona soltanto spese standard fiscali con fattura prevista.',
    confirmLabel: 'Ho capito', destructive: false,
  };
  const subject = count === 1 ? 'la spesa selezionata' : `le ${count} spese selezionate`;
  if (action === 'invoice_emitted' && excluded > 0) return {
    title: 'La selezione contiene spese diverse',
    message: `Hai selezionato ${count + excluded} spese: ${count} ${count === 1 ? 'prevede' : 'prevedono'} fattura, ${excluded} no. Vuoi impostare lo stato fattura su “Ricevuta” soltanto per ${count === 1 ? 'la spesa idonea' : `le ${count} spese idonee`}? Le altre resteranno invariate.`,
    confirmLabel: count === 1 ? 'Conferma per 1 spesa' : `Conferma per ${count} spese`,
    destructive: false,
  };
  if (action === 'delete') return {
    title: 'Elimina spese',
    message: `Vuoi eliminare ${subject}? L’operazione non può essere annullata.`,
    confirmLabel: count === 1 ? 'Elimina spesa' : `Elimina ${count} spese`,
    destructive: true,
  };
  if (action === 'invoice_emitted') return {
    title: 'Fattura emessa',
    message: `Vuoi impostare lo stato fattura su “Ricevuta” per ${subject}?`,
    confirmLabel: 'Conferma', destructive: false,
  };
  if (action === 'export_search') return {
    title: 'Esporta risultati',
    message: 'Vuoi esportare in CSV tutti i risultati della ricerca corrente? La selezione delle righe non limita questa esportazione.',
    confirmLabel: 'Esporta risultati', destructive: false,
  };
  if (action === 'export_csv') return {
    title: 'Esporta spese', message: `Vuoi esportare in CSV ${subject}?`,
    confirmLabel: 'Esporta', destructive: false,
  };
  return {
    title: 'Conferma operazione', message: `Vuoi eseguire l’operazione su ${subject}?`,
    confirmLabel: 'Conferma', destructive: false,
  };
}
