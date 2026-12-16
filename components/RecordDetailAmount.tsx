import {euro, hasPartialResidual} from '@/lib/money';

export default function RecordDetailAmount({amount, residual, tone}: {amount: number; residual: number; tone: string}) {
    const partial = hasPartialResidual(amount, residual);

    return (
        <strong className="record-detail-title-amount">
            {partial && (
                <span className={`record-detail-residual ${tone}`}>
                    <span className="sr-only">Residuo </span>{euro(residual)}
                </span>
            )}
            <span className={partial ? 'record-detail-total' : tone}>
                {partial && <span className="record-detail-total-label">Totale </span>}
                {euro(amount)}
            </span>
        </strong>
    );
}
