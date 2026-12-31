'use client';

import {currencyDecimal} from '@/lib/currency-input';
import {useTranslations, useLocale} from 'next-intl';
import OptionPicker from './OptionPicker';
import AutoGrowTextarea from './AutoGrowTextarea';
import ProformaPayments from './ProformaPayments';
import {useEffect, useId, useRef, useState} from 'react';
import {euroCents, fiscalDocument, lineError, lineTotals, newLine, rates, stepQuantity, units, type Line, type Proforma, type summarizeProforma} from '@/lib/proforma';

type Props = {
  validationRequest: number;
  value: Proforma;
  onChange: (value: Proforma) => void;
  summary: ReturnType<typeof summarizeProforma>;
  fiscal: boolean;
  onFiscal: (value: boolean) => void;
};

type SwitchProps = {
  label: string;
  options: string[];
  selected: number;
  disabled?: boolean;
  onSelect: (index: number) => void;
};

function ProformaSwitch({label, options, selected, disabled, onSelect}: SwitchProps) {
  return <div className="pf-choice">
    <span>{label}</span>
    <div className="trend-mode-toggle report-sliding-toggle" role="group" aria-label={label}>
      {options.map((option, index) => <button key={option} type="button" disabled={disabled}
        className={`btn-lg trend-mode-button${selected === index ? ' is-active' : ''}`}
        aria-pressed={selected === index} onClick={() => onSelect(index)}>
        {option}
      </button>)}
    </div>
  </div>;
}

const rateLabels = rates.map(rate => rate + '%');

export default function ProformaEditor({value, onChange, summary, fiscal, onFiscal, validationRequest}: Props) {
  const tr = useTranslations('records');
  const locale = useLocale();
  const unitNames: Record<string, string> = {
    pz: tr('pieces'), g: tr('grams'), kg: tr('kilograms'), ml: tr('millilitres'), l: tr('litres'), cc: tr('cubicCentimetres'), cm: tr('centimetres'), mt: tr('metres')
  };
  const unitOptions = units.map(value => ({value, description: unitNames[value]}));
  const {lines, included} = value;
  const [active, setActive] = useState(0);
  const list = useId();
  const effective = summary?.data ?? fiscalDocument(value, fiscal);
  const errors = summary ? [] : effective.lines.map(line => lineError(line, included, tr));
  const invalid = errors.findIndex(Boolean);
  const editor = useRef<HTMLDivElement>(null);
  const handled = useRef(validationRequest);
  useEffect(() => {
    if (handled.current === validationRequest) return;
    handled.current = validationRequest;
    const section = editor.current?.closest('details');
    if (section) section.open = true;
    if (invalid >= 0) setActive(invalid);
    requestAnimationFrame(() => {
      const field = editor.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
      field?.focus({preventScroll:true});
      field?.scrollIntoView({block:'center'});
    });
  }, [validationRequest, invalid]);

  function change(rows: Line[], index: number) {
    onChange({...value, lines:rows});
    setActive(index);
  }
  function insert(line: Line, index: number) {
    const rows = [...lines];
    rows.splice(index, 0, line);
    change(rows,index);
    requestAnimationFrame(() => document.getElementById(list + '-' + index)?.focus());
  }
  function move(from: number, to: number) {
    const rows = [...lines];
    rows.splice(to,0,...rows.splice(from,1));
    change(rows,to);
  }
  return <div ref={editor} className="pf-editor full">
    <input type="hidden" name="proforma" value={JSON.stringify(effective)}/>
    <input type="hidden" name="amount" value={summary ? (summary.gross/100).toFixed(2) : ''}/>
    <input type="hidden" name="isFiscal" value={String(fiscal)}/>
    <input type="hidden" name="vatRate" value={summary?.rate ?? 0}/>
    <div className="pf-settings">
      <label className="pf-fiscal switch-toggle-field switch-inline wide">
        <span>{tr('taxRelated')}</span>
        <span className="switch">
          <input type="checkbox" role="switch" checked={fiscal} onChange={event => onFiscal(event.currentTarget.checked)}/>
          <span className="slider" aria-hidden="true"/>
        </span>
      </label>
      <ProformaSwitch label={tr('unitPrices')} options={[tr('vatExcluded'), tr('vatIncluded')]}
        selected={included ? 1 : 0} onSelect={index => onChange({...value, included:index === 1})}/>
    </div>
    {lines.map((line,i) => {
      const total = summary?.rows[i] ?? lineTotals(effective.lines[i],included);
      const error = validationRequest ? errors[i] : null;
      const quantityId = list + '-quantity-' + i;
      const less = stepQuantity(line.quantity, -1);
      const more = stepQuantity(line.quantity, 1);
      const errorId = list + '-error-' + i;
      const validation = (field: string) => error?.field === field ?
        {'aria-invalid':true, 'aria-describedby':errorId} : {};
      const patch = (fields: Partial<Line>) => change(lines.map((row,j) => i === j ? {...row,...fields} : row),i);
      return <div key={i} className={'pf-row' + (i === active ? ' pf-active':'')}>
        <button type="button" className="pf-heading" aria-expanded={active === i} onClick={() => setActive(i === active ? -1:i)}>
          <span>{i+1}. {line.description || tr('newItem')}</span>
          <strong>{total && !errors[i] ? euroCents(total.gross, locale) : tr('incomplete')} {i === active ? '−':'+'}</strong>
        </button>
        <div className="pf-fields">
          <label>{tr('nameDescription')}<AutoGrowTextarea id={list + '-' + i} maxLength={240} {...validation('description')} value={line.description} onChange={e => patch({description:e.target.value})}/></label>
          <div className="pf-quantity">
            <label htmlFor={quantityId}>{tr('quantity')}</label>
            <div className="pf-stepper">
              <button type="button" aria-label={tr('decreaseQuantity')} aria-controls={quantityId}
                disabled={less === null} onClick={() => less !== null && patch({quantity:less})}>−</button>
              <input id={quantityId} inputMode="decimal" {...validation('quantity')} value={line.quantity.replace(/[.,]/, currencyDecimal(locale))}
                onChange={e => patch({quantity:e.target.value})}/>
              <button type="button" aria-label={tr('increaseQuantity')} aria-controls={quantityId}
                disabled={more === null} onClick={() => more !== null && patch({quantity:more})}>+</button>
            </div>
          </div>
          <div className="pf-unit">
            <span>{tr('unit')}</span>
            <OptionPicker title={tr('unitOfMeasure')} label={tr('unitForItem', {v0: i+1})} columns={2} {...validation('unit')}
              value={line.unit} onChange={unit => patch({unit})}
              options={line.unit && !units.includes(line.unit)
                ? [...unitOptions, {value: line.unit, description: tr('custom')}] : unitOptions}/>
          </div>
          <label className="pf-price">{tr('unitPrice')}<input inputMode="decimal" placeholder={'0' + currencyDecimal(locale) + '00'} {...validation('price')} value={line.price.replace(/[.,]/, currencyDecimal(locale))} onChange={e => patch({price:e.target.value})} onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && i === lines.length-1 && total && lines.length < 200) {
              e.preventDefault();
              insert(newLine(),lines.length);
            }
          }}/></label>
          <ProformaSwitch label={tr('vatRate')} options={rateLabels} disabled={!fiscal}
            selected={rates.indexOf(effective.lines[i].rate)} onSelect={index => patch({rate:rates[index]})}/>
          {error && <span className="pf-error" id={errorId}>{error.message}</span>}
          <div className="pf-sub">{total && <>
            <span>{tr('taxableAmount')} {euroCents(total.net, locale)}</span>
            <span>{tr('vat')} {euroCents(total.vat, locale)}</span>
            <strong>{tr('total')} {euroCents(total.gross, locale)}</strong>
          </>}</div>
          <div className="pf-tools">
            <button type="button" disabled={!i} aria-label={tr('moveUp')} onClick={() => move(i,i-1)}>↑</button>
            <button type="button" disabled={i === lines.length-1} aria-label={tr('moveDown')} onClick={() => move(i,i+1)}>↓</button>
            <button type="button" disabled={lines.length >= 200} onClick={() => insert({...line},i+1)}>{tr('duplicate')}</button>
            <button type="button" disabled={lines.length === 1} onClick={() => change(lines.filter((_,j) => j !== i),Math.max(0,i-1))}>{tr('delete')}</button>
          </div>
        </div>
      </div>;
    })}
    <button className="btn btn-lg btn-default" type="button" disabled={lines.length >= 200} onClick={() => insert(newLine(),lines.length)}>{tr('addItem')}</button>
    <div className="pf-total" aria-live="polite">
      {summary ? <><span>{tr('taxableAmount')} {euroCents(summary.net, locale)}</span>
        {[...summary.byRate].map(([rate,tax]) => <span key={rate}>{tr('vat')} {rate}% · {euroCents(tax, locale)}</span>)}
        <strong>{tr('total')} {euroCents(summary.gross, locale)}</strong></> :
        invalid < 0 ? <span className="pf-error" role="alert" tabIndex={-1}>{tr('totalExceeds999999999999')}</span> :
        <span>{tr('completeItem')} {invalid+1} {tr('toCalculateTheTotal')}</span>}
    </div>
    <ProformaPayments selected={value.payments} onChange={payments => onChange({...value,payments})}/>
  </div>;
}
