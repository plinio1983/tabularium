import {useTranslations} from 'next-intl';
type Props = {checked: boolean; onChange: (value: boolean) => void};

export default function ExpenseProfitControl({checked, onChange}: Props) {
    const tr = useTranslations('records');
    return <div className="form-fiscal-control-wrap">
        <label className="switch-toggle-field switch-inline wide expense-profit-control">
            <span className="app-form-field-label switch-toggle-field-label">
                <span className="app-form-field-icon" aria-hidden="true">%</span>
                <span>{tr('affectsTaxableProfit')}</span>
            </span>
            <input type="hidden" name="affectsFiscalProfit" value={String(checked)}/>
            <span className="switch">
                <input type="checkbox" role="switch" checked={checked}
                       onChange={event => onChange(event.currentTarget.checked)}/>
                <span className="slider" aria-hidden="true"/>
            </span>
        </label>
    </div>;
}
