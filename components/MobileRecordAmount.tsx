import {euro, hasPartialResidual, recordAmountTone} from '@/lib/money';

export default function MobileRecordAmount({amount, residual, tone}: {amount: number; residual: number; tone: string}) {
    const total = euro(amount);
    const className = `mobile-record-amount ${recordAmountTone(amount, tone)}`;
    if (!hasPartialResidual(amount, residual)) {
        return <span className={className}>{total}</span>;
    }

    return (
        <span className="mobile-partial-amount" data-total={total}>
            <span className={className}><span className="sr-only">Residuo </span>{euro(residual)}</span>
            <small><span className="sr-only">Totale </span>{total}</small>
        </span>
    );
}
