"use client";

import {useTranslations} from 'next-intl';
export type ExpenseCreationType = "counter" | "single" | "recurring" | "vat" | "tax" | "payroll";

type Props = {
    selected?: ExpenseCreationType;
    onSelect?: (type: ExpenseCreationType) => void;
    onSelectCounter?: () => void;
    availableTypes?: ExpenseCreationType[];
    showCounter?: boolean;
    recurringOnly?: boolean;
    disabled?: boolean;
    disabledTypes?: ExpenseCreationType[];
    className?: string;
    title?: string;
};

export default function ExpenseTypeChoice({
    selected,
    availableTypes,
    showCounter = true,
    recurringOnly = false,
    onSelect,
    onSelectCounter,
    disabled = false,
    disabledTypes = [],
    className = "",
    title: providedTitle,
}: Props) {
    const tr = useTranslations('records');
    const title = providedTitle ?? tr('expenseType2');
    const options: Array<{type: ExpenseCreationType; icon: string; label: string; description: string}> = [
        {type: "single", icon: "●", label: tr('oneOff'), description: tr('oneOffExpense')},
        {type: "vat", icon: tr('vat'), label: tr('vatSettlement'), description: tr('vatPayment')},
        {type: "tax", icon: tr('f24'), label: tr('taxes'), description: tr('nonVatTaxesAndContributions')},
        {type: "payroll", icon: "BP", label: tr('salary'), description: tr('employeePay')},
    ];
    return <div className={`entry-type-choice full ${className}`.trim()}>
        <span className="entry-type-choice-title">{title}</span>
        <div className="entry-type-choice-grid" role="radiogroup" aria-label={tr('expenseType2')}>
            {options.slice(0, 1).filter(option => !availableTypes || availableTypes.includes(option.type)).map(option => <TypeButton key={option.type} option={recurringOnly ? {...option, label: tr('standard'), description: tr('standardRecurringExpense')} : option} selected={selected} disabled={disabled || disabledTypes.includes(option.type) || (!onSelect && selected !== option.type)} onSelect={onSelect}/>) }
            {showCounter ? <button type="button" role="radio" aria-checked={selected === "counter"} className={selected === "counter" ? "is-selected" : ""} disabled={disabled || disabledTypes.includes("counter") || !onSelectCounter} onClick={onSelectCounter}>
                <span className="btn-icon" aria-hidden="true">🛍️</span><strong>{tr('counterPurchase')}</strong><small>{tr('purchaseAlreadyPaid')}</small>
            </button> : null}
            {options.slice(1).filter(option => !availableTypes || availableTypes.includes(option.type)).map(option => <TypeButton key={option.type} option={option} selected={selected} disabled={disabled || disabledTypes.includes(option.type) || (!onSelect && selected !== option.type)} onSelect={onSelect}/>) }
        </div>
    </div>;
}

function TypeButton({option, selected, disabled, onSelect}: {
    option: {type: ExpenseCreationType; icon: string; label: string; description: string};
    selected?: ExpenseCreationType;
    disabled: boolean;
    onSelect?: (type: ExpenseCreationType) => void;
}) {
    const isSelected = selected === option.type;
    return <button type="button" role="radio" aria-checked={isSelected} className={isSelected ? "is-selected" : ""} disabled={disabled} onClick={() => onSelect?.(option.type)}>
        <span className="btn-icon" aria-hidden="true">{option.icon}</span><strong>{option.label}</strong><small>{option.description}</small>
    </button>;
}
