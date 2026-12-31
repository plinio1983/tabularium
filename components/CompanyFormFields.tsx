import {useTranslations} from 'next-intl';
import InfoHint from '@/components/InfoHint';
import type {ReactNode} from "react";
import {DEFAULT_COMPANY_TIME_ZONE, supportedCompanyTimeZones} from "@/lib/company-time";

type CompanyValues = {
    name?: string | null;
    code?: string | null;
    legalName?: string | null;
    vatNumber?: string | null;
    taxCode?: string | null;
    pec?: string | null;
    sdiCode?: string | null;
    address?: string | null;
    timeZone?: string | null;
};

function Field({idPrefix, name, label, icon, className = "", children}: {
    idPrefix: string;
    name: string;
    label: string;
    icon: string;
    className?: string;
    children: ReactNode;
}) {
    return <div className={`app-form-field ${className}`.trim()}>
        <label className="app-form-field-label" htmlFor={`${idPrefix}-${name}`}>
            <span className="app-form-field-icon" aria-hidden="true">{icon}</span>
            <span>{label}</span>
        </label>
        {children}
    </div>;
}

export default function CompanyFormFields({company, idPrefix = "company", autoFocus = false}: {company?: CompanyValues; idPrefix?: string; autoFocus?: boolean}) {
    const tr = useTranslations('settings');
    const timeZones = supportedCompanyTimeZones();
    return <>
        <details className="form-section full entity-form-section company-form-section" open>
            <summary>
                <span className="info-label-row"><span><span className="entity-form-section-icon" aria-hidden="true">◎</span>{tr('identity')}</span><InfoHint compactOnly title={tr('identity')}>{tr('companyDisplayNameAndDetails')}</InfoHint></span><small className="info-hint-desktop-text">{tr('companyDisplayNameAndDetails')}</small>
            </summary>
            <div className="form-section-grid entity-form-section-grid">
                <Field idPrefix={idPrefix} name="name" label={tr('shortName')} icon="◎">
                    <input id={`${idPrefix}-name`} name="name" defaultValue={company?.name ?? ""} placeholder={tr('eGMainCompany')} autoComplete="organization" maxLength={100} required autoFocus={autoFocus}/>
                </Field>
                <Field idPrefix={idPrefix} name="code" label={tr('code')} icon="#">
                    <input id={`${idPrefix}-code`} name="code" defaultValue={company?.code ?? ""} placeholder={tr('generatedFromTheName')} autoComplete="off" maxLength={30}/>
                </Field>
                <Field idPrefix={idPrefix} name="legalName" label={tr('businessName')} icon="◉" className="span-2">
                    <input id={`${idPrefix}-legalName`} name="legalName" defaultValue={company?.legalName ?? ""} placeholder={tr('eGExampleLtd')} autoComplete="organization" maxLength={160}/>
                </Field>
            </div>
        </details>

        <details className="form-section full entity-form-section company-form-section" open>
            <summary>
                <span className="info-label-row"><span><span className="entity-form-section-icon" aria-hidden="true">◷</span>{tr('localisation')}</span><InfoHint compactOnly title={tr('localisation')}>{tr('timeZoneUsedForTransactionsDueDates')}</InfoHint></span><small className="info-hint-desktop-text">{tr('timeZoneUsedForTransactionsDueDates')}</small>
            </summary>
            <div className="form-section-grid entity-form-section-grid">
                <Field idPrefix={idPrefix} name="timeZone" label={tr('timeZone')} icon="◷" className="span-2">
                    <select id={`${idPrefix}-timeZone`} name="timeZone" defaultValue={company?.timeZone ?? DEFAULT_COMPANY_TIME_ZONE} required>
                        {timeZones.map(timeZone => <option value={timeZone} key={timeZone}>{timeZone}</option>)}
                    </select>
                </Field>
            </div>
        </details>

        <details className="form-section full entity-form-section company-form-section" open>
            <summary>
                <span className="info-label-row"><span><span className="entity-form-section-icon" aria-hidden="true">▤</span>{tr('taxDetailsAndAddress')}</span><InfoHint compactOnly title={tr('taxDetailsAndAddress')}>{tr('taxIdentifiersEInvoicingAndAddress')}</InfoHint></span><small className="info-hint-desktop-text">{tr('taxIdentifiersEInvoicingAndAddress')}</small>
            </summary>
            <div className="form-section-grid entity-form-section-grid">
                <Field idPrefix={idPrefix} name="vatNumber" label={tr('vatNumber')} icon="#">
                    <input id={`${idPrefix}-vatNumber`} name="vatNumber" defaultValue={company?.vatNumber ?? ""} placeholder="IT01234567890" autoComplete="off" maxLength={32}/>
                </Field>
                <Field idPrefix={idPrefix} name="taxCode" label={tr('taxId')} icon="№">
                    <input id={`${idPrefix}-taxCode`} name="taxCode" defaultValue={company?.taxCode ?? ""} placeholder={tr('companyTaxId')} autoComplete="off" maxLength={32}/>
                </Field>
                <Field idPrefix={idPrefix} name="pec" label="PEC" icon="✉">
                    <input id={`${idPrefix}-pec`} name="pec" type="email" defaultValue={company?.pec ?? ""} placeholder={tr('companyPecIt')} autoComplete="email" maxLength={160}/>
                </Field>
                <Field idPrefix={idPrefix} name="sdiCode" label={tr('sdiCode')} icon="▤">
                    <input id={`${idPrefix}-sdiCode`} name="sdiCode" defaultValue={company?.sdiCode ?? ""} placeholder={tr('eGAbc1234')} autoComplete="off" maxLength={16}/>
                </Field>
                <Field idPrefix={idPrefix} name="address" label={tr('address')} icon="⌂" className="span-2">
                    <input id={`${idPrefix}-address`} name="address" defaultValue={company?.address ?? ""} placeholder={tr('streetNumberPostcodeCityAndProvince')} autoComplete="street-address" maxLength={240}/>
                </Field>
            </div>
        </details>
    </>;
}
