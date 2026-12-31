'use client';

import {companyMessage} from '@/lib/company-message';
import {useTranslations} from 'next-intl';
import {useEffect, useLayoutEffect, useRef, useState, type FormEvent} from 'react';
import {createPortal} from 'react-dom';
import FloatingFeedback from '@/components/FloatingFeedback';
import {addressFields, emptyLocation, parseCompanyProfile, type CompanyProfile} from '@/lib/company-profile';

import PaymentFields from './PaymentFields';
import {parseReceivingMethods, type MethodOption, type ReceivingMethod} from '@/lib/company-receiving-methods';

type Props = {
  id: number;
  version: string;
  save: (form: FormData) => Promise<{error: string | null}>;
} & (
  | {profile: CompanyProfile; payments?: never}
  | {payments: {item: (ReceivingMethod & {position:number}) | null; options: MethodOption[]}; profile?: never}
);

function Field({label, name, value, max, icon, type = 'text', required = false, hint, autoFocus}: {
  label: string; name: string; value: string | null; max: number; icon: string;
  type?: string; required?: boolean; hint?: string; autoFocus?: boolean;
}) {
  return <label className="app-form-field">
    <span className="app-form-field-label"><span className="app-form-field-icon" aria-hidden="true">{icon}</span>{label}</span>
    <input autoFocus={autoFocus} name={name} inputMode={name === 'website' ? 'url' : undefined} defaultValue={value ?? ''} maxLength={max} type={type} required={required} placeholder={hint}/>
  </label>;
}

function EditorDialog({id, version, profile, payments, save, close}: Props & {close: (saved: boolean) => void}) {
  const tr = useTranslations('settings');
  const ref = useRef<HTMLDialogElement>(null);
  const [sites,setSites] = useState(() => profile?.locations.map((site,key) => ({site,key})) ?? []);
  const nextKey = useRef(sites.length);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {dialog.close(); document.body.style.overflow = previous;};
  }, []);

  useLayoutEffect(() => {
    if (error) ref.current?.querySelector('[aria-invalid]')?.scrollIntoView({block:'center'});
  }, [error]);

  function clearError() {
    setError('');
    ref.current?.querySelector('[aria-invalid]')?.removeAttribute('aria-invalid');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    clearError();
    const issue = profile ? parseCompanyProfile(data).error?.issues[0] : undefined;
    const payment = payments ? parseReceivingMethods(data) : undefined;
    if (issue || payment?.error) {
      const [group,index,field] = issue?.path ?? [];
      const name = issue ? (group === 'locations' ? field+'-'+sites[Number(index)]?.key : String(group)) : payment!.field!;
      const input = event.currentTarget.elements.namedItem(name);
      setError(issue?.code === 'too_big' ? tr('theValueIsTooLong') : companyMessage(issue?.message || payment!.error!, tr));
      if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement || input instanceof HTMLTextAreaElement) {
        const section = input.closest('details');
        if (section) section.open = true;
        input.setAttribute('aria-invalid','true');
        input.focus();
      }
      return;
    }
    setBusy(true);
    try {
      const result = await save(data);
      if (result.error) setError(companyMessage(result.error, tr));
      else close(true);
    } catch {
      setError(tr('saveFailedTryAgain'));
    } finally {setBusy(false);}
  }

  return <dialog className="company-profile-dialog" ref={ref} aria-labelledby="company-profile-title"
    onCancel={event => {event.preventDefault(); if (!busy) close(false);}}>
    <form onSubmit={submit} onInput={clearError} onInvalidCapture={event => {const section = event.target instanceof Element && event.target.closest('details'); if (section) section.open = true;}}>
      <div className="modal-title">
        <h3 id="company-profile-title">{payments ? (payments.item ? tr('editPaymentMethod') : tr('addPaymentMethod')) : tr('editCompanyDetails')}</h3>
        <button type="button" className="btn btn-neutral btn-icon-only modal-close-button" aria-label={tr('close')} disabled={busy} onClick={() => close(false)}>×</button>
      </div>
      <input type="hidden" name="id" value={id}/>
      <input type="hidden" name="version" value={version}/>
      <div inert={busy} className="app-record-form entity-form entity-styled-form company-profile-fields">
        {payments ? <PaymentFields {...payments} onChange={clearError}/> : <>
        <details className="form-section entity-form-section" open>
          <summary>{tr('companyAndTaxDetails')}</summary>
          <div className="form-section-grid entity-form-section-grid">
            <Field label={tr('shortName')} icon="◎" name="name" value={profile.name} max={100} required/>
            <Field label={tr('businessName')} icon="◉" name="legalName" value={profile.legalName} max={160}/>
            <Field label={tr('vatNumber')} icon="#" name="vatNumber" value={profile.vatNumber} max={32}/>
            <Field label={tr('taxId')} icon="№" name="taxCode" value={profile.taxCode} max={32}/>
            <Field label={tr('sdiCode')} icon="▤" name="sdiCode" value={profile.sdiCode} max={16}/>
            <Field label="PEC" icon="✉" name="pec" type="email" value={profile.pec} max={160}/>
          </div>
        </details>
        <details className="form-section entity-form-section" open>
          <summary>{tr('locationsAndAddresses')}</summary>
          {sites.map(({site,key},i) => <fieldset key={key}>
            <legend>{i ? tr('additionalLocation', {number: i}) : tr('registeredOffice')}</legend>
            <input type="hidden" name="site" value={key}/>
            {i > 0 && <div className="company-site-name">
              <Field name={'label-'+key} value={site.label} label={tr('locationName')} autoFocus={key >= profile.locations.length} max={80} icon="⌂" required hint={tr('eGWarehouse')}/>
              <button type="button" className="btn btn-lg btn-default" aria-label={tr('removeLocation', {number: i})}
                onClick={() => {
                  clearError();
                  setSites(sites.filter(entry => entry.key !== key));
                  ref.current?.querySelector<HTMLButtonElement>('.company-add-site')?.focus();
                }}>{tr('remove')}</button>
            </div>}
            <div className="form-section-grid entity-form-section-grid company-address-fields">
              {addressFields.map(([name]) => <Field key={name} label={tr(`location_${name}`)} name={name+'-'+key}
                value={site[name]} icon="⌂" max={{street:240, number:24, postalCode:20, city:100, province:80, country:80}[name]}/>)}
            </div>
          </fieldset>)}
          <button type="button" className="btn btn-default btn-lg company-add-site" onClick={() => {
            clearError();
            const key = nextKey.current++;
            setSites([...sites,{key,site:emptyLocation(sites.length === 1 ? tr('operatingAddress') : '')}]);
          }}>{tr('addLocation')}</button>
        </details>
        <details className="form-section entity-form-section" open>
          <summary>{tr('contactDetails')}</summary>
          <div className="form-section-grid entity-form-section-grid">
            <Field label={tr('phone')} icon="☎" type="tel" name="phone" value={profile.phone} max={40}/>
            <Field label={tr('mobile')} icon="☎" type="tel" name="mobile" value={profile.mobile} max={40}/>
            <Field label={tr('email')} icon="✉" type="email" name="email" value={profile.email} max={160}/>
            <Field label={tr('website')} icon="◎" name="website" value={profile.website} max={300} hint={tr('wwwExampleCom')}/>
          </div>
        </details>
        </>}
      </div>
      <footer>
        {error && <div role="alert">{error}</div>}
        <button type="button" className="btn btn-lg btn-default" disabled={busy} onClick={() => close(false)}>{tr('cancel')}</button>
        {(!payments || payments.options.length > 0) && <button type="submit" className="btn btn-lg btn-primary" disabled={busy}>{busy ? tr('saving') : tr('saveChanges')}</button>}
      </footer>
    </form>
  </dialog>;
}

export default function CompanyProfileEditor(props: Props) {
  const tr = useTranslations('settings');
  const [editing,setEditing] = useState<Props | null>(null);
  const [saved,setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const timeout = window.setTimeout(() => setSaved(false), 3500);
    return () => window.clearTimeout(timeout);
  }, [saved]);
  return <>
    <button className={props.payments?.item ? "company-method-link" : props.payments ? "btn btn-lg btn-default" : "btn btn-lg btn-primary"} type="button" aria-haspopup="dialog"
      title={props.payments?.item ? tr('edit') : undefined}
      aria-label={props.payments ? (props.payments.item ? tr('editPaymentMethod') : tr('addPaymentMethod')) : undefined}
      onClick={() => {setSaved(false); setEditing(props);}}>
      {props.payments && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {props.payments.item ? <path d="M14 5l5 5M3 21l5-1L21 7a2.8 2.8 0 0 0-4-4L4 16z"/> : <path d="M5 12h14M12 5v14"/>}
      </svg>}
      {props.payments ? (!props.payments.item && tr('add')) : <><span aria-hidden="true">✎</span> {tr('edit')}</>}
    </button>
    {editing && createPortal(<EditorDialog {...editing} close={ok => {setEditing(null); setSaved(ok);}}/>,document.body)}
    {saved && <FloatingFeedback onClose={() => setSaved(false)}>{props.payments ? tr('paymentDetailsUpdated') : tr('companyDetailsUpdated')}</FloatingFeedback>}
  </>;
}
