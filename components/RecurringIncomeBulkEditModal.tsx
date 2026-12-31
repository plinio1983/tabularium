"use client";

import {useTranslations, useLocale} from 'next-intl';
import {localizedWeekdays} from '@/lib/recurring-cadence';
import {type ReactNode, useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {DateField} from '@/components/FormControls';

type Option = {id: number; name: string; icon?: string | null};
type Step = '' | 'salesChannelId' | 'schedule' | 'credit';

function EditableField({title, hint, name, active, onChange, children}: {
  title: string; hint: string; name: string; active: boolean; onChange: (active: boolean) => void; children: ReactNode;
}) {
  const tr = useTranslations('records');
  return <section className={`bulk-edit-date-card bulk-edit-accounting-card${active ? ' is-active' : ''}`}>
    <div className="bulk-edit-date-card-heading">
      <div><strong>{title}</strong><small>{hint}</small></div>
      <div className="switch-toggle-field switch-clean switch-inline"><label className="switch" aria-label={tr('edit2', {v0: title})}>
        <input type="checkbox" name={name} checked={active} onChange={event => onChange(event.currentTarget.checked)}/><span className="slider"/>
      </label></div>
    </div>
    {active ? <div className="bulk-edit-accounting-control">{children}</div> : null}
  </section>;
}

export default function RecurringIncomeBulkEditModal({formId, action, channels, methods, banks}: {
  formId: string; action: string; channels: Option[]; methods: Option[]; banks: Option[];
}) {
  const tr = useTranslations('records');
  const weekdayOptions = localizedWeekdays(useLocale());
  const groups = [
    {name: 'salesChannelId', label: tr('salesChannel2'), hint: tr('assignTheSameSalesChannel'), icon: '🏷'},
    {name: 'schedule', label: tr('frequencyAndInvoicing'), hint: tr('frequencyStartDateAndBillingPeriod'), icon: '↻'},
    {name: 'credit', label: tr('incomingPayment'), hint: tr('receiptModeAndDay'), icon: '€'},
  ] as const;
  const cadences = [['WEEKLY', tr('weekly')], ['MONTHLY', tr('monthly')], ['EVERY_2_MONTHS', tr('every2Months')], ['EVERY_3_MONTHS', tr('every3Months')], ['EVERY_6_MONTHS', tr('every6Months')], ['YEARLY', tr('yearly')], ['EVERY_2_YEARS', tr('every2Years')]];
  const months = [tr('january'), tr('february'), tr('march'), tr('april'), tr('may'), tr('june'), tr('july'), tr('august'), tr('september'), tr('october'), tr('november'), tr('december')];
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [step, setStep] = useState<Step>('');
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [active, setActive] = useState<Record<string, boolean>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const value = (name: string) => values[name] || '';
  const change = (name: string, next: string) => setValues(previous => ({...previous, [name]: next}));
  const toggle = (name: string, next: boolean) => setActive(previous => ({...previous, [name]: next}));
  const close = () => {setOpen(false); setStep('');};

  useEffect(() => {
    const onRequest = (event: Event) => {
      if ((event as CustomEvent).detail?.formId !== formId) return;
      const selected = Array.from(document.querySelectorAll<HTMLInputElement>(`input[name="ids"][form="${formId}"]:checked, form#${formId} input[name="ids"]:checked`)).map(input => input.value);
      if (!selected.length) return;
      setIds(selected); setStep(''); setDirection('forward'); setActive({}); setValues({}); setOpen(true);
    };
    document.addEventListener('bulk-edit-request', onRequest);
    return () => document.removeEventListener('bulk-edit-request', onRequest);
  }, [formId]);

  const choose = (next: Step) => {setStep(next); setDirection('forward');};
  const back = () => {setStep(''); setDirection('back');};
  const optionSelect = (name: string, label: string, options: Option[]) => <label><span>{label}</span>
    <select name={name} required value={value(name)} onChange={event => change(name, event.target.value)}>
      <option value="">{tr('select')} {label.toLowerCase()}</option>{options.map(option => <option key={option.id} value={option.id}>{option.icon ? `${option.icon} ${option.name}` : option.name}</option>)}
    </select>
  </label>;
  const enabledFields = step === 'schedule' ? ['updateCadence', 'updateStartDate', 'updateBilling'] : ['updateCredit', 'updateCreditDay'];
  const incomplete = step === 'salesChannelId' ? !value('salesChannelId') : !enabledFields.some(name => active[name])
    || (step === 'schedule' && ((active.updateCadence && (!value('cadence') || (value('cadence') === 'WEEKLY' && !value('weeklyDay')))) || (active.updateStartDate && !value('startDate'))
      || (active.updateBilling && (!value('billingPeriodMode') || (value('billingPeriodMode') === 'CUSTOM_MONTH' && !value('billingMonth'))))))
    || (step === 'credit' && ((active.updateCreditDay && (!value('creditDay') || !Number.isInteger(Number(value('creditDay'))) || Number(value('creditDay')) < 1 || Number(value('creditDay')) > 30))
      || (active.updateCredit && (!value('isAutomaticCredit') || (value('isAutomaticCredit') === 'true' && (!value('paymentMethodId') || !value('bankId')))))));

  if (!open) return null;
  return createPortal(<div className="app-form-modal-backdrop bulk-category-modal-backdrop" role="presentation" onMouseDown={event => {if (event.target === event.currentTarget) close();}}>
    <div className="bulk-category-modal bulk-edit-fields-modal" role="dialog" aria-modal="true" aria-labelledby={`${formId}-bulk-edit-title`}>
      <div className="modal-toolbar-card toolbar-card">
        <div className="bulk-edit-toolbar-copy"><span className="bulk-edit-toolbar-kicker">{tr('bulkEdit')}</span>
          <h2 id={`${formId}-bulk-edit-title`}>{step ? groups.find(group => group.name === step)?.label : tr('editRecurringIncome2')}</h2>
          <p className="muted"><strong>{ids.length}</strong> {tr('selectedRecords2')}</p>
        </div>
        <button type="button" className="btn btn-neutral btn-icon-only modal-close-button bulk-edit-close-button" aria-label={tr('closeBulkEditor')} onClick={close}><span className="btn-icon" aria-hidden="true">×</span></button>
      </div>
      <div key={step} className={`bulk-edit-step bulk-edit-step-${direction}`}>
        {!step ? <div className="bulk-edit-form bulk-edit-choice-form">
          <div className="bulk-edit-choice-intro"><strong>{tr('whatWouldYouLikeToEdit')}</strong><span>{tr('chooseAGroupOfDetailsUnselectedFields')}</span></div>
          <div className="bulk-edit-fields-list">{groups.map(group => <button type="button" className="bulk-edit-field-button" key={group.name} onClick={() => choose(group.name)}>
            <span className="bulk-edit-field-icon btn-icon" aria-hidden="true">{group.icon}</span><span className="bulk-edit-field-copy"><strong>{group.label}</strong><small>{group.hint}</small></span><span className="bulk-edit-field-status btn-icon">›</span>
          </button>)}</div>
          <div className="bulk-edit-actions"><button type="button" className="btn btn-lg btn-default" onClick={close}>{tr('cancel')}</button></div>
        </div> : <form action={action} method="post" className={`bulk-edit-form ${step === 'salesChannelId' ? 'bulk-edit-category-form' : 'bulk-edit-accounting-form'}`}>
          <input type="hidden" name="bulkAction" value="bulk_edit"/><input type="hidden" name="field" value={step}/>
          {ids.map(id => <input type="hidden" name="ids" value={id} key={id}/>)}
          <div className={step === 'salesChannelId' ? 'bulk-edit-category-content' : 'bulk-edit-accounting-content'}>
            {step === 'salesChannelId' ? optionSelect('salesChannelId', tr('salesChannel2'), channels) : null}
            {step === 'schedule' ? <>
              <EditableField title={tr('frequency')} hint={tr('setTheFrequencyOfSelectedRecurrences')} name="updateCadence" active={!!active.updateCadence} onChange={next => toggle('updateCadence', next)}>
                <label><span>{tr('newFrequency')}</span><select name="cadence" required value={value('cadence')} onChange={event => change('cadence', event.target.value)}>
                  <option value="">{tr('selectFrequency')}</option>{cadences.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select></label>
                {value('cadence') === 'WEEKLY' ? <label><span>{tr('dayOfWeek')}</span><select name="weeklyDay" required value={value('weeklyDay')} onChange={event => change('weeklyDay', event.target.value)}>
                  <option value="">{tr('selectDay')}</option>{weekdayOptions.map(day => <option key={day.value} value={day.value}>{day.label}</option>)}
                </select></label> : null}
                <p className="muted">{tr('toSwitchToOrFromWeeklyOr')}</p>
              </EditableField>
              <EditableField title={tr('startDate')} hint={tr('setTheSameStartDateForSelected')} name="updateStartDate" active={!!active.updateStartDate} onChange={next => toggle('updateStartDate', next)}>
                <div className="app-form-wizard bulk-edit-date-control-scope"><DateField label={tr('newStartDate')} name="startDate" value={value('startDate')} onChange={next => change('startDate', next)} required/></div>
              </EditableField>
              <EditableField title={tr('billingPeriod2')} hint={tr('setTheBillingPeriodOfSelectedRecurrences')} name="updateBilling" active={!!active.updateBilling} onChange={next => toggle('updateBilling', next)}>
                <label><span>{tr('newBillingPeriod')}</span><select name="billingPeriodMode" required value={value('billingPeriodMode')} onChange={event => change('billingPeriodMode', event.target.value)}>
                  <option value="">{tr('selectPeriod')}</option><option value="SAME_MONTH">{tr('sameMonth')}</option><option value="NEXT_MONTH">{tr('nextMonth')}</option><option value="CUSTOM_MONTH">{tr('specifiedMonth')}</option>
                </select></label>
                {value('billingPeriodMode') === 'CUSTOM_MONTH' ? <label><span>{tr('billingMonth')}</span><select name="billingMonth" required value={value('billingMonth')} onChange={event => change('billingMonth', event.target.value)}>
                  <option value="">{tr('selectMonth')}</option>{months.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}
                </select></label> : null}
              </EditableField>
            </> : null}
            {step === 'credit' ? <>
              <EditableField title={tr('receiptMode')} hint={tr('chooseManualOrAutomaticReceipt')} name="updateCredit" active={!!active.updateCredit} onChange={next => toggle('updateCredit', next)}>
                <label><span>{tr('newReceiptMode')}</span><select name="isAutomaticCredit" required value={value('isAutomaticCredit')} onChange={event => change('isAutomaticCredit', event.target.value)}>
                  <option value="">{tr('selectMode')}</option><option value="false">{tr('manual2')}</option><option value="true">{tr('automatic2')}</option>
                </select></label>
                {value('isAutomaticCredit') === 'true' ? <>{optionSelect('paymentMethodId', tr('method'), methods)}{optionSelect('bankId', tr('bank'), banks)}</> : null}
              </EditableField>
              <EditableField title={tr('receiptDay')} hint={tr('dayOfMonthFrom1To30')} name="updateCreditDay" active={!!active.updateCreditDay} onChange={next => toggle('updateCreditDay', next)}>
                <label><span>{tr('newReceiptDay')}</span><select name="creditDay" required value={value('creditDay')} onChange={event => change('creditDay', event.target.value)}>
                  <option value="">{tr('selectDay')}</option>{Array.from({length: 30}, (_, index) => index + 1).map(day => <option key={day} value={day}>{day}</option>)}
                </select></label>
              </EditableField>
            </> : null}
            {step !== 'salesChannelId' && !enabledFields.some(name => active[name]) ? <p className="muted bulk-edit-dates-hint">{tr('enableAtLeastOneFieldToEdit')}</p> : null}
          </div>
          <div className="bulk-edit-actions"><button type="button" className="btn btn-lg btn-ghost" onClick={back}><span className="btn-icon">‹</span> {tr('back')}</button><button type="submit" className="btn btn-lg btn-primary" disabled={!!incomplete}><span className="btn-icon">✓</span> {tr('confirm')}</button></div>
        </form>}
      </div>
    </div>
  </div>, document.body);
}
