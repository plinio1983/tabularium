'use client';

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

const unitNames: Record<string, string> = {
  pz: 'Pezzi', g: 'Grammi', kg: 'Chilogrammi', ml: 'Millilitri', l: 'Litri', cc: 'Centimetri cubi', cm: 'Centimetri', mt: 'Metri'
};
const unitOptions = units.map(value => ({value, description: unitNames[value]}));
const rateLabels = rates.map(rate => rate + '%');

export default function ProformaEditor({value, onChange, summary, fiscal, onFiscal, validationRequest}: Props) {
  const {lines, included} = value;
  const [active, setActive] = useState(0);
  const list = useId();
  const effective = summary?.data ?? fiscalDocument(value, fiscal);
  const errors = summary ? [] : effective.lines.map(line => lineError(line, included));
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
        <span>Fiscale</span>
        <span className="switch">
          <input type="checkbox" role="switch" checked={fiscal} onChange={event => onFiscal(event.currentTarget.checked)}/>
          <span className="slider" aria-hidden="true"/>
        </span>
      </label>
      <ProformaSwitch label="Prezzi unitari" options={['IVA esclusa', 'IVA inclusa']}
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
          <span>{i+1}. {line.description || 'Nuova voce'}</span>
          <strong>{total && !errors[i] ? euroCents(total.gross) : 'Da completare'} {i === active ? '−':'+'}</strong>
        </button>
        <div className="pf-fields">
          <label>Nome / Descrizione<AutoGrowTextarea id={list + '-' + i} maxLength={240} {...validation('description')} value={line.description} onChange={e => patch({description:e.target.value})}/></label>
          <div className="pf-quantity">
            <label htmlFor={quantityId}>Quantità</label>
            <div className="pf-stepper">
              <button type="button" aria-label="Diminuisci quantità" aria-controls={quantityId}
                disabled={less === null} onClick={() => less !== null && patch({quantity:less})}>−</button>
              <input id={quantityId} inputMode="decimal" {...validation('quantity')} value={line.quantity}
                onChange={e => patch({quantity:e.target.value})}/>
              <button type="button" aria-label="Aumenta quantità" aria-controls={quantityId}
                disabled={more === null} onClick={() => more !== null && patch({quantity:more})}>+</button>
            </div>
          </div>
          <div className="pf-unit">
            <span>Unità</span>
            <OptionPicker title="Unità di misura" label={`Unità voce ${i+1}`} columns={2} {...validation('unit')}
              value={line.unit} onChange={unit => patch({unit})}
              options={line.unit && !units.includes(line.unit)
                ? [...unitOptions, {value: line.unit, description: 'Personalizzata'}] : unitOptions}/>
          </div>
          <label className="pf-price">Prezzo unit. €<input inputMode="decimal" placeholder="0,00" {...validation('price')} value={line.price} onChange={e => patch({price:e.target.value})} onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && i === lines.length-1 && total && lines.length < 200) {
              e.preventDefault();
              insert(newLine(),lines.length);
            }
          }}/></label>
          <ProformaSwitch label="Aliquota IVA" options={rateLabels} disabled={!fiscal}
            selected={rates.indexOf(effective.lines[i].rate)} onSelect={index => patch({rate:rates[index]})}/>
          {error && <span className="pf-error" id={errorId}>{error.message}</span>}
          <div className="pf-sub">{total && <>
            <span>Imponibile {euroCents(total.net)}</span>
            <span>IVA {euroCents(total.vat)}</span>
            <strong>Totale {euroCents(total.gross)}</strong>
          </>}</div>
          <div className="pf-tools">
            <button type="button" disabled={!i} aria-label="Sposta su" onClick={() => move(i,i-1)}>↑</button>
            <button type="button" disabled={i === lines.length-1} aria-label="Sposta giù" onClick={() => move(i,i+1)}>↓</button>
            <button type="button" disabled={lines.length >= 200} onClick={() => insert({...line},i+1)}>Duplica</button>
            <button type="button" disabled={lines.length === 1} onClick={() => change(lines.filter((_,j) => j !== i),Math.max(0,i-1))}>Elimina</button>
          </div>
        </div>
      </div>;
    })}
    <button className="btn btn-lg btn-default" type="button" disabled={lines.length >= 200} onClick={() => insert(newLine(),lines.length)}>＋ Aggiungi voce</button>
    <div className="pf-total" aria-live="polite">
      {summary ? <><span>Imponibile {euroCents(summary.net)}</span>
        {[...summary.byRate].map(([rate,tax]) => <span key={rate}>IVA {rate}% · {euroCents(tax)}</span>)}
        <strong>Totale {euroCents(summary.gross)}</strong></> :
        invalid < 0 ? <span className="pf-error" role="alert" tabIndex={-1}>Il totale supera 9.999.999.999,99 €.</span> :
        <span>Completa la voce {invalid+1} per calcolare il totale.</span>}
    </div>
    <ProformaPayments selected={value.payments} onChange={payments => onChange({...value,payments})}/>
  </div>;
}
