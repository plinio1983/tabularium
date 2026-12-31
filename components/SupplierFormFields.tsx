import {useTranslations} from 'next-intl';
import InfoHint from '@/components/InfoHint';
import type {ReactNode} from 'react';
import {supplierDefaultVatRates} from '@/lib/supplier-defaults';

type CategoryOption = {id: number; name: string; icon?: string | null};

type SupplierValues = {
  businessName?: string | null;
  alias?: string | null;
  email?: string | null;
  vatNumber?: string | null;
  taxCodeSdi?: string | null;
  pec?: string | null;
  iban?: string | null;
  swift?: string | null;
  internalNotes?: string | null;
  defaultExpenseCategoryId?: number | null;
  defaultVatRate?: string | number | {toString(): string} | null;
};

function Field({name, label, icon, className = '', children}: {
  name: string;
  label: string;
  icon: string;
  className?: string;
  children: ReactNode;
}) {
  return <div className={`app-form-field ${className}`.trim()}>
    <label className="app-form-field-label" htmlFor={`supplier-${name}`}>
      <span className="app-form-field-icon" aria-hidden="true">{icon}</span>
      <span>{label}</span>
    </label>
    {children}
  </div>;
}

export default function SupplierFormFields({supplier, categories}: {
  supplier?: SupplierValues;
  categories: CategoryOption[];
}) {
  const tr = useTranslations('records');
  return <>
    <details className="form-section full entity-form-section" open>
      <summary>
        <span className="info-label-row"><span><span className="entity-form-section-icon" aria-hidden="true">◉</span>{tr('details2')}</span><InfoHint compactOnly title={tr('details2')}>{tr('taxDetailsContactPersonAndPaymentDetails')}</InfoHint></span><small className="info-hint-desktop-text">{tr('taxDetailsContactPersonAndPaymentDetails')}</small>
      </summary>
      <div className="form-section-grid entity-form-section-grid">
        <Field name="businessName" label={tr('businessName')} icon="◉" className="span-2">
          <input id="supplier-businessName" name="businessName" defaultValue={supplier?.businessName ?? ''} placeholder={tr('eGExampleLtd2')} autoComplete="organization" maxLength={160} required autoFocus/>
        </Field>
        <Field name="alias" label={tr('contact2')} icon="♙">
          <input id="supplier-alias" name="alias" defaultValue={supplier?.alias ?? ''} placeholder={tr('fullName')} autoComplete="name" maxLength={120}/>
        </Field>
        <Field name="email" label={tr('email')} icon="@">
          <input id="supplier-email" name="email" type="email" defaultValue={supplier?.email ?? ''} placeholder={tr('accountsExampleCom2')} autoComplete="email" maxLength={160}/>
        </Field>
        <Field name="vatNumber" label={tr('vatNoTaxCode')} icon="#">
          <input id="supplier-vatNumber" name="vatNumber" defaultValue={supplier?.vatNumber ?? ''} placeholder="IT01234567890" autoComplete="off" maxLength={32}/>
        </Field>
        <Field name="taxCodeSdi" label={tr('sdiCode')} icon="▤">
          <input id="supplier-taxCodeSdi" name="taxCodeSdi" defaultValue={supplier?.taxCodeSdi ?? ''} placeholder={tr('eGAbc1234')} autoComplete="off" maxLength={16}/>
        </Field>
        <Field name="pec" label="PEC" icon="✉">
          <input id="supplier-pec" name="pec" type="email" defaultValue={supplier?.pec ?? ''} placeholder={tr('companyPecIt')} autoComplete="email" maxLength={160}/>
        </Field>
        <Field name="iban" label="IBAN" icon="▥">
          <input id="supplier-iban" name="iban" defaultValue={supplier?.iban ?? ''} placeholder="IT60 X054 2811 1010 0000 0123 456" autoComplete="off" maxLength={64}/>
        </Field>
        <Field name="swift" label={tr('swiftBic')} icon="⇄">
          <input id="supplier-swift" name="swift" defaultValue={supplier?.swift ?? ''} placeholder={tr('eGBcititmm')} autoComplete="off" maxLength={16}/>
        </Field>
        <Field name="defaultExpenseCategoryId" label={tr('defaultCategory')} icon="◇">
          <div className="app-select-control">
            <select id="supplier-defaultExpenseCategoryId" name="defaultExpenseCategoryId" defaultValue={supplier?.defaultExpenseCategoryId ?? ''}>
              <option value="">{tr('noCategory')}</option>
              {categories.map(category => <option key={category.id} value={category.id}>
                {category.icon ? `${category.icon} ${category.name}` : category.name}
              </option>)}
            </select>
            <span className="app-select-caret" aria-hidden="true">⌄</span>
          </div>
        </Field>
        <Field name="defaultVatRate" label={tr('defaultVatRate')} icon="%">
          <div className="app-select-control">
            <select id="supplier-defaultVatRate" name="defaultVatRate" defaultValue={supplier?.defaultVatRate?.toString() ?? ''}>
              <option value="">{tr('noVatRate')}</option>
              {supplierDefaultVatRates.map(rate => <option key={rate} value={rate}>{rate}%</option>)}
            </select>
            <span className="app-select-caret" aria-hidden="true">⌄</span>
          </div>
        </Field>
      </div>
    </details>

    <details className="form-section full entity-form-section" open>
      <summary>
        <span className="info-label-row"><span><span className="entity-form-section-icon" aria-hidden="true">≡</span>{tr('notes')}</span><InfoHint compactOnly title={tr('notes')}>{tr('internalNotesAndOperationalInformation')}</InfoHint></span><small className="info-hint-desktop-text">{tr('internalNotesAndOperationalInformation')}</small>
      </summary>
      <div className="form-section-stack">
        <Field name="internalNotes" label={tr('internalNotes')} icon="≡" className="full">
          <textarea id="supplier-internalNotes" name="internalNotes" rows={4} defaultValue={supplier?.internalNotes ?? ''} placeholder={tr('enterAnyUsefulReferencesOrNotes')}/>
        </Field>
      </div>
    </details>
  </>;
}
