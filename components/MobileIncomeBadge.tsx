type Income = {
    incomeType?: string;
    proformaNumber?: string | null;
    recurringIncomeId?: number | null;
};

const labels = {
    PR: 'Proforma',
    I: 'Incasso semplice',
    IR: 'Incasso ricorrente',
    S: 'Scontrino'
};

export default function MobileIncomeBadge({income}: {income: Income | 'receipt'}) {
    const code = income === 'receipt' || income.incomeType === 'CASH_REGISTER' ? 'S'
        : income.proformaNumber ? 'PR' : income.recurringIncomeId ? 'IR' : 'I';

    return <span className="badge color-badge single-expense-badge mobile-income-badge"
                 data-income-type={code} title={labels[code]} aria-label={labels[code]}>{code}</span>;
}
