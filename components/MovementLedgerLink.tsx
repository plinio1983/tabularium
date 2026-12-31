import {useTranslations} from 'next-intl';
import Link from 'next/link';

export default function MovementLedgerLink({kind, id, origin}: {
    kind: 'supplier' | 'employee' | 'customer';
    id: number;
    origin: string;
}) {
    const tr = useTranslations('records');
    const credits = kind === 'customer';
    const path = credits ? '/incomes/credits' : '/expenses/payments';
    const query = new URLSearchParams({
        [`${kind}Id`]: String(id), dateMode: 'all', mobileList: '1', listReturnTo: origin
    });
    return <Link className="btn btn-sm btn-link" href={`${path}?${query}`} prefetch={false}>
        {credits ? tr('viewIncomingPayments') : tr('viewPayments')}
    </Link>;
}
