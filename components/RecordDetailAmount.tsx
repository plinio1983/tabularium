import {useTranslations, useLocale} from 'next-intl';
import {euro, hasPartialResidual} from '@/lib/money';

export default function RecordDetailAmount({amount, residual, tone}: {amount: number; residual: number; tone: string}) {
    const t = useTranslations('common');
    const locale = useLocale();
    const partial = hasPartialResidual(amount, residual);

    return (
        <strong className="record-detail-title-amount">
            {partial && (
                <span className={`record-detail-residual ${tone}`}>
                    <span className="sr-only">{t('remaining')} </span>{euro(residual, locale)}
                </span>
            )}
            <span className={partial ? 'record-detail-total' : tone}>
                {partial && <span className="record-detail-total-label">{t('total')} </span>}
                {euro(amount, locale)}
            </span>
        </strong>
    );
}
