'use client';

import {useTranslations} from 'next-intl';
import {useEffect, useState} from 'react';
import InfoHint from '@/components/InfoHint';
import {SelectField} from '@/components/FormControls';
import type {BankOption} from './PaymentCreditForm';
import {saveRegisterMethods} from './actions';

type Method = {id:number; name:string; icon:string|null; cash:boolean; enabled:boolean; bankId:number|null};

export default function RegisterMethods({methods, banks, primaryId}: {
  methods: Method[]; banks: BankOption[]; primaryId: number|null;
}) {
  const tr = useTranslations('settings');
  const methodsHelp = tr('chooseTheAvailableMethodsAndWhichOne');
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 760px)');
    const sync = () => setMobile(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  const [rows, setRows] = useState(methods);
  const [preferred, setPreferred] = useState(primaryId);
  const enabled = rows.filter(row => row.enabled && !row.cash);
  const quick = enabled.find(row => row.id === preferred) ?? enabled[0];
  const options = [{value:'', label:tr('selectBank')}, ...banks.map(bank => ({
    value:String(bank.id), label:[bank.icon, bank.name].filter(Boolean).join(' ')
  }))];
  function patch(id:number, change: Partial<Method>) {
    setRows(previous => previous.map(row => row.id === id ? {...row, ...change} : row));
  }
  return <form className="card register-settings app-record-form" action={saveRegisterMethods}>
    <div className="info-title-row">
      <h3>{tr('availableMethods')}</h3>
      <InfoHint compactOnly title={tr('availableMethods')}>{methodsHelp}</InfoHint>
    </div>
    <p className="muted info-hint-desktop-text">{methodsHelp}</p>
    <div className="register-settings-head" aria-hidden="true">
      <span>{tr('paymentMethod')}</span>
      <span>{tr('receivingBank')}</span>
      <span>{tr('quickPayment')}</span>
    </div>
    {rows.map(row => <div key={row.id} className="register-settings-row" role="group" aria-label={row.name}
      data-cash={row.cash} data-quick={quick?.id === row.id}>
      {row.cash ? <strong>{row.icon} {row.name}</strong> : <label className="switch-toggle-field switch-inline wide payment-settings-switch">
        <span>{row.icon} {row.name}</span>
        <span className="switch">
          <input type="checkbox" role="switch" name="enabled" value={row.id} checked={row.enabled}
            onChange={event => {
              const nextQuick = !event.target.checked && quick?.id === row.id
                ? enabled.find(item => item.id !== row.id) : quick ?? row;
              setPreferred(nextQuick?.id ?? null);
              patch(row.id, {enabled:event.target.checked});
            }}/>
          <span className="slider" aria-hidden="true"/>
        </span>
      </label>}
      {row.cash ? <><strong>{tr('cassa')}</strong><span className="badge tone-success">{tr('alwaysAvailable')}</span></> :
        row.enabled && <>
          <SelectField name={`bank_${row.id}`} label={tr('receivingBank')} icon="▥" required
            options={options} value={String(row.bankId ?? '')} onChange={value => patch(row.id, {bankId:Number(value) || null})}/>
          {mobile ? <label className="register-quick-radio">
            {tr('quickPayment')}
            <input type="radio" name="quick" value={row.id} aria-label={tr('quickPaymentFor', {v0: row.name})}
              checked={row.id === quick?.id} onChange={() => setPreferred(row.id)}/>
          </label> : <label className="switch-toggle-field switch-inline wide payment-settings-switch register-quick">
            <span>{tr('quickPayment')}</span>
            <span className="switch">
              <input type="checkbox" role="switch" name="quick" value={row.id}
                aria-label={tr('quickPaymentFor', {v0: row.name})} aria-disabled={row.id === quick?.id}
                checked={row.id === quick?.id} onChange={() => setPreferred(row.id)}/>
              <span className="slider" aria-hidden="true"/>
            </span>
          </label>}
        </>}
    </div>)}
    <button className="btn btn-lg btn-primary" type="submit"><span className="btn-icon" aria-hidden="true">✓</span> {tr('saveChanges')}</button>
  </form>;
}
