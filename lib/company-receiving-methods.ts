import {z} from 'zod';

export const suggestedLabels = ['Beneficiario','Banca','IBAN','BIC/SWIFT','Email','Telefono','Link di pagamento','Causale','Codice identificativo'];
export const fieldsSchema = z.array(z.object({
  label: z.string().trim().min(1).max(80),
  value: z.string().trim().min(1).max(500)
})).min(1);
export const receivingSchema = z.object({
  paymentMethodId: z.number().int().positive(),
  method: z.string().min(1),
  name: z.string().max(80).nullable(),
  fields: fieldsSchema,
  notes: z.string().max(500).nullable()
});

export type ReceivingMethod = z.infer<typeof receivingSchema>;
export type MethodOption = {id:number; name:string; icon:string | null};

export function methodTitle(item: Pick<ReceivingMethod,"method"|"name">) {
  return [item.method,item.name].filter(Boolean).join(' · ');
}

export function methodText(item: ReceivingMethod) {
  return [methodTitle(item),...item.fields.map(({label,value}) => label+': '+value),item.notes].filter(Boolean).join('\n');
}

// Use the same key for options from the company and JSON snapshots read back from PostgreSQL.
export function methodKey(item: ReceivingMethod) {
  return JSON.stringify([item.paymentMethodId,item.method,item.name,item.fields.map(f => [f.label,f.value]),item.notes]);
}

export function validSelection(selection: ReceivingMethod[], available: ReceivingMethod[]) {
  const keys = new Set(available.map(methodKey));
  return selection.every(item => keys.delete(methodKey(item)));
}

function validIban(iban: string) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  if (iban.startsWith('IT') && !/^IT\d{2}[A-Z]\d{10}[A-Z0-9]{12}$/.test(iban)) return false;
  let remainder = 0;
  for (const char of iban.slice(4) + iban.slice(0,4)) {
    const n = parseInt(char,36);
    remainder = (remainder * (n < 10 ? 10 : 100) + n) % 97;
  }
  return remainder === 1;
}

export function parseReceivingMethods(form: FormData):
  | {methods: Omit<ReceivingMethod,'method'>[]; field?: never; error?: never}
  | {methods?: never; field: string; error: string} {
  const methods: Omit<ReceivingMethod,'method'>[] = [];
  for (const key of form.getAll('receiving')) {
    const read = (field: string) => String(form.get(field) ?? '').trim();
    const invalid = (field: string, error: string) => ({field:field, error});
    const paymentMethodId = Number(read('paymentMethodId-'+key));
    if (!Number.isSafeInteger(paymentMethodId) || paymentMethodId <= 0) return invalid('paymentMethodId-'+key,'Seleziona un metodo di accredito.');
    const name = read('methodName-'+key) || null;
    const notes = read('notes-'+key) || null;
    if (name && name.length > 80) return invalid('methodName-'+key,'Il nome supera gli 80 caratteri.');
    if (notes && notes.length > 500) return invalid('notes-'+key,'Le note superano i 500 caratteri.');
    const fields = [];
    for (const index of form.getAll('info-'+key)) {
      const label = read('infoLabel-'+index);
      let value = read('infoValue-'+index);
      if (!label || label.length > 80) return invalid('infoLabel-'+index,'Inserisci un’etichetta di massimo 80 caratteri.');
      if (!value || value.length > 500) return invalid('infoValue-'+index,'Inserisci un valore di massimo 500 caratteri.');
      const kind = label.toLowerCase();
      if (kind === 'iban') {
        value = value.replace(/\s/g,'').toUpperCase();
        if (!validIban(value)) return invalid('infoValue-'+index,'Controlla l’IBAN.');
      }
      if (/^(bic|swift|bic\s*\/\s*swift)$/.test(kind)) {
        value = value.toUpperCase();
        if (!/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(value)) return invalid('infoValue-'+index,'Controlla il BIC/SWIFT.');
      }
      if (/^e-?mail( beneficiario)?$/.test(kind) && !z.string().email().safeParse(value).success)
        return invalid('infoValue-'+index,'Controlla l’indirizzo email.');
      fields.push({label,value});
    }
    if (!fields.length) return invalid('paymentMethodId-'+key,'Inserisci almeno un’informazione per metodo.');
    const item = {paymentMethodId,name,fields,notes};
    if (methods.some(other => JSON.stringify(other) === JSON.stringify(item))) return invalid('methodName-'+key,'Questo metodo è già presente con gli stessi dati.');
    methods.push(item);
  }
  return {methods};
}
