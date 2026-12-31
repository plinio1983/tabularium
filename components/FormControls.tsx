'use client';

import {useTranslations, useLocale} from 'next-intl';
import InfoHint from '@/components/InfoHint';
import { type ReactNode, useId, useRef } from 'react';
import {formatCompactDate} from '@/lib/date-format';

type FormFieldProps = {
  label: string;
  icon?: ReactNode;
  hint?: ReactNode;
  className?: string;
  htmlFor?: string;
  children: ReactNode;
};

export function FormField({ label, icon, hint, className = '', htmlFor, children }: FormFieldProps) {
  return <div className={`app-form-field ${className}`.trim()}>
    {hint ? <div className="info-field-heading"><label className="app-form-field-label" htmlFor={htmlFor}>
      {icon ? <span className="app-form-field-icon" aria-hidden="true">{icon}</span> : null}
      <span>{label}</span>
    </label><InfoHint compactOnly title={label}>{hint}</InfoHint></div> : <label className="app-form-field-label" htmlFor={htmlFor}>
      {icon ? <span className="app-form-field-icon" aria-hidden="true">{icon}</span> : null}
      <span>{label}</span>
    </label>}
    {children}
    {hint ? <small className="info-hint-desktop-text">{hint}</small> : null}
  </div>;
}

export function SupplierFormField({ label, icon, hint, className = '', htmlFor, children, onCreate }: FormFieldProps & { onCreate: () => void }) {
  const t = useTranslations('common');
  return <div className={`app-form-field ${className}`.trim()}>
    {hint ? <div className="info-field-heading"><label className="app-form-field-label" htmlFor={htmlFor}>
      {icon ? <span className="app-form-field-icon" aria-hidden="true">{icon}</span> : null}
      <span>{label}</span>
    </label><InfoHint compactOnly title={label}>{hint}</InfoHint></div> : <label className="app-form-field-label" htmlFor={htmlFor}>
      {icon ? <span className="app-form-field-icon" aria-hidden="true">{icon}</span> : null}
      <span>{label}</span>
    </label>}
      <button
          type="button"
          className="btn btn-lg btn-link"
          onClick={onCreate}
      >
          <span className="btn-icon btn-icon-add">＋</span> {t('new')}
      </button>
    {children}
    {hint ? <small className="info-hint-desktop-text">{hint}</small> : null}
  </div>;
}

type SelectOption = {
  value: string | number;
  label: ReactNode;
  disabled?: boolean;
};

type SelectFieldProps = {
  label: string;
  name: string;
  value: string | number;
  options: SelectOption[];
  onChange: (value: string) => void;
  icon?: ReactNode;
  hint?: ReactNode;
  className?: string;
  required?: boolean;
  disabled?: boolean;
};

export function SelectField({
  label, name, value, options, onChange, icon = '⌄', hint, className = '', required, disabled
}: SelectFieldProps) {
  const generatedId = useId();
  const id = `${name}-${generatedId.replaceAll(':', '')}`;
  return <FormField label={label} icon={icon} hint={hint} className={className} htmlFor={id}>
    <div className="app-select-control">
      <select
        id={id}
        name={name}
        value={value}
        onChange={event => onChange(event.currentTarget.value)}
        required={required}
        disabled={disabled}
      >
        {options.map(option => <option key={String(option.value)} value={option.value} disabled={option.disabled}>
          {option.label}
        </option>)}
      </select>
      <span className="app-select-caret" aria-hidden="true">⌄</span>
    </div>
  </FormField>;
}

type DateFieldProps = {
  openOnClick?: boolean;
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  className?: string;
  required?: boolean;
  min?: string;
  max?: string;
  children?: ReactNode;
};

function datePresentation(value: string, locale: string) {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day, 12);
  return {
    weekday: new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(date),
    date: formatCompactDate(value, locale)
  };
}

export function DateField({ openOnClick, label, name, value, onChange, hint, className = '', required, min, max, children }: DateFieldProps) {
  const locale = useLocale();
  const t = useTranslations('common');
  const generatedId = useId();
  const id = `${name}-${generatedId.replaceAll(':', '')}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const presentation = datePresentation(value, locale);

  return <FormField label={label} icon="◷" hint={hint} className={`app-date-field ${className}`.trim()} htmlFor={id}>
    <div className="app-date-control">
      <input
        ref={inputRef}
        id={id}
        type="date"
        onClick={openOnClick ? event => {
          const input = event.currentTarget;
          if (!input.showPicker || input.matches(':disabled')) return;
          try {
            input.showPicker();
            event.preventDefault();
          } catch {
            // Keep the native click behaviour if this browser cannot open the picker here.
          }
        } : undefined}
        name={name}
        value={value}
        onChange={event => onChange(event.currentTarget.value)}
        required={required}
        min={min}
        max={max}
      />
      <div className="app-date-presentation" aria-hidden="true">
        <strong>{presentation?.date ?? t('selectDate')}</strong>
        <span>{presentation?.weekday ?? t('calendar')}</span>
      </div>
      <button
        type="button"
        className="app-date-picker-button"
        aria-label={t('openCalendar', {label})}
        onClick={() => {
          inputRef.current?.focus();
          inputRef.current?.showPicker?.();
        }}
      ><span className="btn-icon">▦</span></button>
    </div>
    {children}
  </FormField>;
}

type MonthFieldProps = Omit<DateFieldProps, 'children'>;

export function MonthField({ label, name, value, onChange, hint, className = '', required }: MonthFieldProps) {
  const locale = useLocale();
  const t = useTranslations('common');
  const generatedId = useId();
  const id = `${name}-${generatedId.replaceAll(':', '')}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [year, month] = value.split('-').map(Number);
  const presentation = year && month
    ? new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1, 12))
    : t('selectPeriod');

  return <FormField label={label} icon="▦" hint={hint} className={`app-date-field app-month-field ${className}`.trim()} htmlFor={id}>
    <div className="app-date-control app-month-picker-control">
      <input ref={inputRef} id={id} type="month" name={name} value={value} onChange={event => onChange(event.currentTarget.value)} required={required}/>
      <div className="app-date-presentation" aria-hidden="true">
        <strong>{presentation}</strong>
        <span>{t('selectMonth')}</span>
      </div>
      <button type="button" className="app-date-picker-button" aria-label={t('openMonth', {label})} onClick={() => {
        inputRef.current?.focus();
        inputRef.current?.showPicker?.();
      }}><span className="btn-icon">▦</span></button>
    </div>
  </FormField>;
}
