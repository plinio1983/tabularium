"use client";

import {useTranslations} from 'next-intl';
import {FormField} from '@/components/FormControls';

type Props = {
  mobile?: boolean;
  fiscal: boolean;
  vatRate: string | number;
  disabled?: boolean;
  onFiscalChange: (value: boolean) => void;
  onVatChange: (value: string) => void;
};

export default function AmountFiscalOptions({mobile = false, fiscal, vatRate, disabled = false, onFiscalChange, onVatChange}: Props) {
  const tr = useTranslations('records');
  const activeVatRate = fiscal ? String(vatRate) : '0';
  const toggle = <div className="trend-mode-toggle report-sliding-toggle amount-fiscal-toggle" role="group" aria-label={tr('taxTreatment')}>
    {[true, false].map(value => <button key={String(value)} type="button" className={`btn-lg trend-mode-button${fiscal === value ? ' is-active' : ''}`}
      disabled={disabled} aria-pressed={fiscal === value} onMouseDown={event => event.preventDefault()} onClick={() => {
        if (!disabled && value !== fiscal) onFiscalChange(value);
      }}>
      {value ? tr('taxRelated') : tr('nonTax2')}
    </button>)}
  </div>;
  const rates = <div className={mobile ? 'amount-vat-buttons-separated' : 'app-due-date-shortcuts'} role="group" aria-label={tr('vatRate')}>
    {['0', '4', '10', '22'].map(rate => <button key={rate} type="button" disabled={disabled || !fiscal}
      className={mobile ? `btn btn-lg ${activeVatRate === rate ? 'btn-primary' : 'btn-default'}` : activeVatRate === rate ? 'is-selected' : ''}
      aria-pressed={activeVatRate === rate} onMouseDown={event => event.preventDefault()} onClick={() => {
        if (!disabled && fiscal) onVatChange(rate);
      }}>{rate}%</button>)}
  </div>;
  return mobile ? <div className="amount-fiscal-options-mobile full">{toggle}<FormField label={tr('rate')} icon="%">{rates}</FormField></div> :
    <FormField className="amount-fiscal-options-desktop" label={tr('vatRate')} icon="%">
      <div className="amount-fiscal-options-row">{toggle}{rates}</div>
    </FormField>;
}
