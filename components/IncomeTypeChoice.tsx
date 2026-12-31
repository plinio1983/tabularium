"use client";

import {useTranslations} from 'next-intl';
import CashRegisterIcon from '@/components/CashRegisterIcon';

export type IncomeCreationType = "single" | "recurring";

export type IncomeSelection = IncomeCreationType | "counter";

export function openCashRegister() {
    window.location.assign(`/incomes/cash-register?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`);
}

export default function IncomeTypeChoice({title, selected, onSelect, onSelectCounter, disabled = false, className = ""}: {
    title?: string;
    selected: IncomeSelection;
    onSelect?: (type: IncomeCreationType) => void;
    onSelectCounter?: () => void;
    disabled?: boolean;
    className?: string;
}) {
    const tr = useTranslations('records');
    return <div className={`entry-type-choice full ${className}`.trim()}>
        <span className="entry-type-choice-title">{title ?? tr('incomeType')}</span>
        <div className="entry-type-choice-grid" role="radiogroup" aria-label={tr('incomeType')}>
            <button type="button" className={selected === "single" ? "is-selected" : ""} role="radio"
                    aria-checked={selected === "single"} disabled={disabled || (!onSelect && selected !== "single")}
                    onClick={() => onSelect?.("single")}>
                <span className="btn-icon" aria-hidden="true">●</span><strong>{tr('income3')}<br/>{tr('oneOff2')}</strong><small>{tr('oneOffIncome')}</small>
            </button>
            <button type="button" className={selected === "recurring" ? "is-selected" : ""} role="radio"
                    aria-checked={selected === "recurring"}
                    disabled={disabled || (!onSelect && selected !== "recurring")}
                    onClick={() => onSelect?.("recurring")}>
                <span className="btn-icon" aria-hidden="true">↻</span><strong>{tr('income3')}<br/>{tr('recurring3')}</strong><small>{tr('periodicIncome')}</small>
            </button>
            <button type="button" role={onSelectCounter ? "radio" : undefined} aria-checked={onSelectCounter ? selected === "counter" : undefined}
                    className={onSelectCounter ? selected === "counter" ? "full is-selected" : "full" : undefined}
                    disabled={disabled} onClick={onSelectCounter ?? openCashRegister}>
                <span className="btn-icon" aria-hidden="true"><CashRegisterIcon/></span><strong>{tr('counterSale')}</strong><small>{tr('enterReceipts')}</small>
            </button>
        </div>
    </div>;
}
