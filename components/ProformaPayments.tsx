'use client';

import {useEffect,useState} from 'react';
import {methodKey,methodTitle,receivingSchema,type ReceivingMethod} from '@/lib/company-receiving-methods';

export default function ProformaPayments({selected,onChange}: {
  selected:ReceivingMethod[] | undefined;
  onChange:(methods:ReceivingMethod[] | undefined)=>void;
}) {
  const [available,setAvailable] = useState<ReceivingMethod[]>([]);
  const [loading,setLoading] = useState(true);
  const [failed,setFailed] = useState(false);
  const [attempt,setAttempt] = useState(0);
  const [initial] = useState(selected ?? []);
  const [legacy] = useState(selected === undefined);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    fetch('/api/companies/receiving-methods',{signal:controller.signal,cache:'no-store'})
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = receivingSchema.array().parse(await response.json());
        if (!controller.signal.aborted) setAvailable(data);
      })
      .catch(() => {if (!controller.signal.aborted) setFailed(true);})
      .finally(() => {if (!controller.signal.aborted) setLoading(false);});
    return () => controller.abort();
  }, [attempt]);

  const keys = new Set(available.map(methodKey));
  const options = [...initial.filter(item => !keys.has(methodKey(item))), ...available];
  const chosen = selected ?? [];
  return <fieldset className="pf-payments">
    <legend>Modalità di pagamento</legend>
    {loading && <small>Caricamento…</small>}
    {failed && <div role="alert">Metodi non disponibili. <button type="button" onClick={() => setAttempt(n => n+1)}>Riprova</button></div>}
    {!failed && !loading && !options.length && <small>Puoi aggiungere i metodi di accredito in Dati azienda.</small>}
    {legacy && <label>
      <input type="checkbox" checked={selected === undefined} onChange={() => onChange(selected === undefined ? [] : undefined)}/>
      <span>Usa l’IBAN della banca di accredito, se presente</span>
    </label>}
    {options.length > 0 && <small>Seleziona i dati da includere nel PDF. Puoi scegliere più metodi.</small>}
    {options.map(item => {
      const key = methodKey(item);
      const checked = chosen.some(other => methodKey(other) === key);
      return <label key={key}>
        <input type="checkbox" checked={checked} onChange={() =>
          onChange(checked ? chosen.filter(other => methodKey(other) !== key) : [...chosen,item])}/>
        <span><strong>{methodTitle(item)}</strong>
          {!keys.has(key) && !loading && <small>Versione salvata nella Proforma</small>}
          {item.fields.map((field,i) => <small key={i}>{field.label}: {field.value}</small>)}
          {item.notes && <small>{item.notes}</small>}
        </span>
      </label>;
    })}
  </fieldset>;
}
