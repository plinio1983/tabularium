import {useTranslations, useLocale} from 'next-intl';
import {euro, hasPartialResidual, recordAmountTone} from '@/lib/money';

export default function MobileRecordAmount({amount, residual, tone, totalClassName}: {amount: number; residual: number; tone: string; totalClassName?: string}) {
    const t = useTranslations('common');
    const locale = useLocale();
    const total = euro(amount, locale);
    const className = `mobile-record-amount ${recordAmountTone(amount, tone)}`;
    if (!hasPartialResidual(amount, residual)) {
        return <span className={className}>{total}</span>;
    }

    return (
        <span className="mobile-partial-amount" data-total={total}>
            <span className={className}><span className="sr-only">{t('remaining')} </span>{euro(residual, locale)}</span>
            <small className={totalClassName}><span className="sr-only">{t('total')} </span>{total}</small>
        </span>
    );
}
