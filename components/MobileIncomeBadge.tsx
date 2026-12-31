import {useTranslations} from 'next-intl';
type Income = {
    incomeType?: string;
    proformaNumber?: string | null;
    recurringIncomeId?: number | null;
};

export default function MobileIncomeBadge({income}: {income: Income | 'receipt'}) {
    const tr = useTranslations('records');
    const labels = {
        PR: tr('proForma'),
        I: tr('simpleIncome'),
        IR: tr('recurringIncome3'),
        S: tr('receipt4')
    };
    const code = income === 'receipt' || income.incomeType === 'CASH_REGISTER' ? 'S'
        : income.proformaNumber ? 'PR' : income.recurringIncomeId ? 'IR' : 'I';

    return <span className="badge color-badge single-expense-badge mobile-income-badge"
                 data-income-type={code} title={labels[code]} aria-label={labels[code]}>{code}</span>;
}
