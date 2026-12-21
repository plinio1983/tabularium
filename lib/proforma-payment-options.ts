import {createHash} from 'node:crypto';
import {methodKey,type ReceivingMethod} from './company-receiving-methods';

export type PaymentOption = Omit<ReceivingMethod,'paymentMethodId'> & {
  key:string; preferred:boolean; hint?:string;
};

// Bind the choice to the exact details shown, even if a method changes before submission.
export function paymentToken(item:ReceivingMethod|string) {
  return createHash('sha256').update(typeof item === 'string' ? 'bank:'+item : methodKey(item)).digest('hex');
}

export function proformaPaymentOptions(current:ReceivingMethod[], saved:ReceivingMethod[] | undefined, iban:string|null) {
  const available = new Set(current.map(paymentToken));
  const options = new Map<string,PaymentOption>();
  if (saved === undefined && iban) {
    const key = paymentToken(iban);
    options.set(key,{key,method:'Bonifico bancario',name:null,fields:[{label:'IBAN',value:iban}],notes:null,
      hint:'Banca di accredito della Proforma',preferred:true});
  }
  for (const item of saved ?? []) {
    const key = paymentToken(item);
    options.set(key,{...item,key,preferred:true,
      hint:available.has(key) ? 'Indicato nella Proforma' : 'Versione salvata nella Proforma'});
  }
  for (const item of current) {
    const key = paymentToken(item);
    if (!options.has(key)) options.set(key,{...item,key,preferred:false});
  }
  return [...options.values()];
}
