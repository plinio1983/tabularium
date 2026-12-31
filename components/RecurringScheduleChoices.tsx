'use client';

import {useTranslations, useLocale} from 'next-intl';
import {FormField} from '@/components/FormControls';
import {localizedWeekdays} from '@/lib/recurring-cadence';

type ChoiceProps = {value: string; onChange: (value: string) => void; className?: string};

export function BillingPeriodChoices({value, onChange, label, customLabel, disabled = false}: ChoiceProps & {
  label: string; customLabel: string; disabled?: boolean;
}) {
  const tr = useTranslations('records');
  const selected = disabled ? 'SAME_MONTH' : value;
  const options = [
    {value: 'SAME_MONTH', label: tr('sameMonth')},
    {value: 'NEXT_MONTH', label: tr('nextMonth')},
    {value: 'CUSTOM_MONTH', label: customLabel},
  ];
  return <FormField label={label} icon="▦" className="recurring-billing-period-field full">
    <input type="hidden" name="billingPeriodMode" value={selected}/>
    <div className="recurring-billing-period-choices" role="group" aria-label={label}>
      {options.map(option => <button key={option.value} type="button" disabled={disabled}
        className={`btn btn-lg ${selected === option.value ? 'btn-primary' : 'btn-default'}`}
        aria-pressed={selected === option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}
    </div>
  </FormField>;
}

export function CadenceChoices({value, onChange, className = '', label: providedLabel, hint}: ChoiceProps & {label?: string; hint?: string}) {
  const tr = useTranslations('records');
  const label = providedLabel ?? tr('frequency');
  const cadenceOptions = [
    {value: 'WEEKLY', label: tr('week')},
    {value: 'MONTHLY', label: tr('month')},
    {value: 'EVERY_2_MONTHS', label: tr('label2Months')},
    {value: 'EVERY_3_MONTHS', label: tr('label3Months')},
    {value: 'EVERY_6_MONTHS', label: tr('label6Months')},
    {value: 'YEARLY', label: tr('year')},
    {value: 'EVERY_2_YEARS', label: tr('label2Years')},
  ];
  return <FormField label={label} icon="↻" className={className} hint={hint}>
    <input type="hidden" name="cadence" value={value}/>
    <div className="recurring-cadence-choices" role="group" aria-label={label}>
      {cadenceOptions.map(option => <button key={option.value} type="button"
        className={`btn btn-lg ${value === option.value ? 'btn-primary' : 'btn-default'}`}
        aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}
    </div>
  </FormField>;
}

export function WeekdayChoices({value, onChange, className = '', name}: ChoiceProps & {name: 'dueDay' | 'creditDay'}) {
  const tr = useTranslations('records');
  const weekdayOptions = localizedWeekdays(useLocale());
  return <FormField label={tr('dayOfWeek')} icon="№" className={className}>
    <input type="hidden" name={name} value={value}/>
    <div className="btn-group recurring-weekday-choices" role="group" aria-label={tr('dayOfWeek')}>
      {weekdayOptions.map(option => <button key={option.value} type="button"
        className={`btn btn-lg ${Number(value) === option.value ? 'btn-primary' : 'btn-default'}`}
        aria-label={option.label} title={option.label} aria-pressed={Number(value) === option.value}
        onClick={() => onChange(String(option.value))}>
        <span className="hidden-md-up" aria-hidden="true">{option.label.slice(0, 1)}</span>
        <span className="hidden-md-down" aria-hidden="true">{option.label.slice(0, 3)}</span>
      </button>)}
    </div>
  </FormField>;
}
