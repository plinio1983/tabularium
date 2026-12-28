'use client';

import {useState} from 'react';
import {SelectField} from '@/components/FormControls';
import type {BankOption} from './PaymentCreditForm';
import PaymentCreditModal, {SettingsSection, type Action} from './PaymentCreditModal';

type Route = {id:number; name:string; defaultBank:string; channels:{name:string; icon:string|null; field:string; bankId:string}[]};
type Props = {routes:Route[]; banks:BankOption[]; action:Action};

function RoutingForm({routes,banks,action,onClose}:Props & {onClose:()=>void}) {
  const [values,setValues] = useState(()=>Object.fromEntries(routes.flatMap(route=>
    route.channels.map(channel=>[channel.field,channel.bankId]))));
  const options = banks.map(b=>({value:String(b.id),label:[b.icon,b.name].filter(Boolean).join(' ')}));
  return <PaymentCreditModal title="Modifica instradamento" action={action} submitLabel="Salva modifiche" onClose={onClose}>
    {routes.map(route=><SettingsSection key={route.id} title={route.name}>
      {route.channels.map(channel=><SelectField key={channel.field} label={channel.name} icon={channel.icon || '⇄'} name={channel.field}
        value={values[channel.field]} options={[{value:'default',label:`Predefinita · ${route.defaultBank}`}, ...options]} required onChange={value=>setValues(prev=>({...prev,[channel.field]:value}))}/>)}
    </SettingsSection>)}
  </PaymentCreditModal>;
}

export default function PaymentCreditRouting(props:Props) {
  const [open,setOpen] = useState(false);
  const names = new Map(props.banks.map(b=>[String(b.id),[b.icon,b.name].filter(Boolean).join(' ')]));
  const ready = props.routes.length > 0 && props.routes[0].channels.length > 0;
  return <section className="card settings-entity-list-card">
    <div className="settings-entity-list-heading">
      <h3>Instradamento accrediti</h3>
      {ready && <button type="button" className="btn btn-lg btn-primary" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
        <span className="btn-icon" aria-hidden="true">✎</span> Modifica
      </button>}
    </div>
    {ready ? <>
      <p className="muted">Banca di accredito per metodo e canale di vendita. Cash resta associato a Cassa.</p>
      {props.routes.map(route=><div key={route.id} className="payment-routing-summary">
        <h4>{route.name}</h4>
        <dl>{route.channels.map(channel=><div key={channel.field}>
          <dt>{channel.icon && <span aria-hidden="true">{channel.icon} </span>}{channel.name}</dt><dd>{channel.bankId === 'default' ? `${route.defaultBank} (predefinita)` : names.get(channel.bankId) ?? 'Da configurare'}</dd>
        </div>)}</dl>
      </div>)}
      {open && <RoutingForm {...props} onClose={()=>setOpen(false)}/>}
    </> : <p className="muted">Abilita almeno un metodo diverso da Cash nel registratore e configura un canale di vendita.</p>}
  </section>;
}
