import {useTranslations, useLocale} from 'next-intl';
import Link from 'next/link';
import {prisma} from '@/lib/prisma';
import {euro} from '@/lib/money';
import {summarizeDashboardTasks, dashboardTaskHref} from '@/lib/dashboard-tasks';

export default async function DashboardTasks({workspaceId, companyId, timeZone, now}: {
    workspaceId: number; companyId: number; timeZone: string; now: Date;
}) {
    const where = {workspaceId, companyId};
    const [expenses, incomes] = await Promise.all([
        prisma.expense.findMany({
            where, select: {
                amount: true, dueDate: true, isDeclared: true, invoiceStatus: true, expenseType: true,
                payments: {select: {amount: true}},
            }
        }),
        prisma.income.findMany({
            where, select: {
                amount: true, isFiscal: true, invoiceStatus: true, incomeType: true, credits: {select: {amount: true}},
            }
        }),
    ]);
    const totals = summarizeDashboardTasks(expenses, incomes, now, timeZone);
    return <DashboardTasksSummary totals={totals}/>;
}

export function DashboardTasksSummary({totals}: { totals: ReturnType<typeof summarizeDashboardTasks> }) {
    const t = useTranslations('analytics');
    const locale = useLocale();
    const rows = [
        {
            label: t('overduePayments'),
            href: dashboardTaskHref('expenses', 'overdue'), ...totals.overdue,
            detail: t('outstandingPayables'),
            critical: true
        },
        {
            label: t('invoicesNotIssued'),
            href: dashboardTaskHref('incomes', 'missing_invoice'), ...totals.invoicesNotEmitted,
            detail: t('documentAmount'),
            critical: false
        },
        {
            label: t('invoicesNotReceived'),
            href: dashboardTaskHref('expenses', 'missing_invoice'), ...totals.invoicesNotReceived,
            detail: t('documentAmount'),
            critical: false
        },
        {
            label: t('outstandingIncome'),
            href: dashboardTaskHref('incomes', 'uncredited'), ...totals.uncredited,
            detail: t('outstandingReceivables'),
            critical: false
        },
    ];
    return <section id="da-gestire" className="card dashboard-tasks dashboard-anchor-section" aria-labelledby="dashboard-tasks-title">
        <div><h2 id="dashboard-tasks-title">{t('actionRequired')}</h2><p className="muted">{t('currentStatusAllPeriodsIncludingPrevious')}</p></div>
        <div className="dashboard-task-list">{rows.map(row => <Link key={row.href} href={row.href}
                                                                    className={`dashboard-task-row ${row.count ? row.critical ? 'is-critical' : 'is-pending' : 'is-clear'}`}>
            <span
                className="dashboard-task-label">{row.label}<small>{row.count ? t('openFilteredList') : t('nothingOutstanding')}</small></span>
            <span className="dashboard-task-count" aria-label={`${row.count} record`}>{row.count}</span>
            <span
                className="dashboard-task-amount"><strong>{euro(row.amount, locale)}</strong><small>{row.detail}</small></span>
            <span aria-hidden="true">→</span>
        </Link>)}</div>
        <p className="muted dashboard-tasks-note">{t('itemsMayIncludeTheSameDocument')}</p>
    </section>;
}
