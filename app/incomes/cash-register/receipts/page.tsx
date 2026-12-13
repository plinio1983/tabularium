import InfoHint from '@/components/InfoHint';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import {receiptSearchWhere} from '@/lib/receipt-search';
import {existingReceiptLines, receiptLineSummary} from '@/lib/cash-register-lines';
import {isSingleMonthRange} from '@/lib/list-month-groups';
import MobileRecordViews from '@/components/MobileRecordViews';
import LiveSearch from '@/components/LiveSearch';
import Link from 'next/link';
import CashRegisterReceiptList from '@/components/CashRegisterReceiptList';
import {requireWorkspace} from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import {orderPaymentMethods} from '@/lib/workspace-defaults';
import {euro} from '@/lib/money';
import {
    buildDailyReceiptTrendRange,
    buildMonthlyReceiptTrend,
    trimReceiptTrendAfterLastMovement
} from '@/lib/cash-register-trend';
import {Prisma} from '@/generated/prisma/client';
import CashRegisterReceiptFiltersDrawer from '@/components/CashRegisterReceiptFiltersDrawer';
import CashRegisterReceiptPeriodSelector from '@/components/CashRegisterReceiptPeriodSelector';
import {resolveReceiptPeriod, receiptPeriodParams} from '@/lib/receipt-period';
import {addCalendarDays, dateInputInTimeZone, yearMonthInTimeZone, zonedMidnightUtc} from '@/lib/company-time';

function value(params: Record<string, string | string[] | undefined>, key: string) {
    const item = params[key];
    return Array.isArray(item) ? item[0] ?? '' : item ?? '';
}

export const dynamic = 'force-dynamic';

export default async function CashRegisterReceiptsPage({searchParams}: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const current = await requireWorkspace('/incomes/cash-register/receipts');
    const params = (await searchParams) ?? {};
    const search = value(params, 'search').trim();
    const searchSqlFilter = search ? Prisma.sql`AND strpos(lower(coalesce(description, '')), lower(${search})) > 0` : Prisma.empty;
    const timeZone = current.company.timeZone;
    const currentPeriod = yearMonthInTimeZone(timeZone);
    const period = resolveReceiptPeriod(params, dateInputInTimeZone(timeZone));
    const {from: dateFrom, to: dateTo, annual, year: billingYear} = period;
    const methodId = Number(value(params, 'paymentMethodId')) || null;
    const channelId = Number(value(params, 'salesChannelId')) || null;
    const fiscal = value(params, 'fiscal');
    const methodFilter = methodId ? Prisma.sql`AND "paymentMethodId" = ${methodId}` : Prisma.empty;
    const channelFilter = channelId ? Prisma.sql`AND "salesChannelId" = ${channelId}` : Prisma.empty;
    const fiscalFilter = fiscal === 'mixed' ? Prisma.sql`AND "receiptFiscalAmount" > 0 AND "receiptFiscalAmount" < amount` : fiscal === 'yes'
        ? Prisma.sql`AND "isFiscal" = true`
        : fiscal === 'no'
            ? Prisma.sql`AND coalesce("receiptFiscalAmount", CASE WHEN "isFiscal" THEN amount ELSE 0 END) < amount`
            : Prisma.empty;
    const creditDateFilter = {
        gte: zonedMidnightUtc(dateFrom, timeZone),
        lt: zonedMidnightUtc(addCalendarDays(dateTo, 1), timeZone),
    };
    const periodSqlFilter = Prisma.sql`AND "creditDate" >= ${creditDateFilter.gte} AND "creditDate" < ${creditDateFilter.lt}`;

    const [receipts, methods, channels, dailyAggregates, receiptYearBounds] = await Promise.all([
        prisma.income.findMany({
            where: receiptSearchWhere(current.workspace.id, current.company.id, timeZone, params),
            include: {paymentMethodRef: true, salesChannelRef: true, receiptLines: {orderBy: {position: 'asc'}}},
            orderBy: [{creditDate: 'desc'}, {id: 'desc'}],
            take: 1000
        }),
        prisma.paymentMethod.findMany({
            where: {workspaceId: current.workspace.id, cashRegisterEnabled: true, kind: {in: ['INCOME', 'BOTH']}}
        }),
        prisma.incomeSalesChannel.findMany({
            where: {workspaceId: current.workspace.id},
            orderBy: [{sortOrder: 'asc'}, {name: 'asc'}]
        }),
        prisma.$queryRaw<Array<{ day: string; count: number; total: string }>>(Prisma.sql`
            SELECT to_char((("creditDate" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}):: date, 'YYYY-MM-DD') AS day,
                count(*)::int AS count,
                coalesce(sum(amount), 0)::text AS total
            FROM "Income"
            WHERE "workspaceId" = ${current.workspace.id}
              AND "companyId" = ${current.company.id}
              AND "incomeType" = 'CASH_REGISTER' ${periodSqlFilter} ${methodFilter} ${channelFilter} ${fiscalFilter} ${searchSqlFilter}
            GROUP BY 1
            ORDER BY 1
        `),
        prisma.income.aggregate({
            where: {workspaceId: current.workspace.id, companyId: current.company.id, incomeType: 'CASH_REGISTER'},
            _min: {billingYear: true, creditDate: true}
        })
    ]);
    const orderedMethods = orderPaymentMethods(methods, 'INCOME');
    const aggregates = dailyAggregates.map(item => ({day: item.day, count: item.count, total: Number(item.total)}));
    const trend = trimReceiptTrendAfterLastMovement(annual ? buildMonthlyReceiptTrend(billingYear, aggregates) : buildDailyReceiptTrendRange(dateFrom, dateTo, aggregates));
    const receiptCount = trend.reduce((sum, point) => sum + point.count, 0);
    const bestReceiptPeriod = trend.filter(point => point.count > 0).reduce<(typeof trend)[number] | null>((best, point) => !best || point.total > best.total ? point : best, null);
    const selectedMethod = orderedMethods.find(item => item.id === methodId);
    const selectedChannel = channels.find(item => item.id === channelId);
    const activeFilters = [
        ...(search ? [{label: 'Ricerca', value: search}] : []),
        {
            label: 'Periodo',
            value: `${new Date(`${dateFrom}T12:00:00Z`).toLocaleDateString('it-IT', {timeZone: 'UTC'})} – ${new Date(`${dateTo}T12:00:00Z`).toLocaleDateString('it-IT', {timeZone: 'UTC'})}`
        },
        ...(selectedMethod ? [{
            label: 'Metodo',
            value: `${selectedMethod.icon ? `${selectedMethod.icon} ` : ''}${selectedMethod.name}`
        }] : []),
        ...(selectedChannel ? [{
            label: 'Canale',
            value: `${selectedChannel.icon ? `${selectedChannel.icon} ` : ''}${selectedChannel.name}`
        }] : []),
        ...(['yes', 'no', 'mixed'].includes(fiscal) ? [{
            label: 'Fiscalità',
            value: fiscal === 'mixed' ? 'Misti' : fiscal === 'yes' ? 'Fiscali' : 'Non fiscali'
        }] : []),
    ];
    const firstAvailableYear = Math.min(
        billingYear,
        currentPeriod.year,
        ...[
            receiptYearBounds._min.billingYear,
            receiptYearBounds._min.creditDate?.getUTCFullYear()
        ].filter((item): item is number => Number.isInteger(item))
    );
    const lastAvailableYear = Math.max(billingYear, currentPeriod.year);
    const years = Array.from({length: lastAvailableYear - firstAvailableYear + 1}, (_, index) => String(lastAvailableYear - index));
    const returnQuery = receiptPeriodParams('', period.quick, String(billingYear));
    if (search) returnQuery.set('search', search);
    if (period.quick === 'custom') {
        returnQuery.set('dateFrom', dateFrom);
        returnQuery.set('dateTo', dateTo);
    }
    if (methodId) returnQuery.set('paymentMethodId', String(methodId));
    if (channelId) returnQuery.set('salesChannelId', String(channelId));
    if (['yes', 'no', 'mixed'].includes(fiscal)) returnQuery.set('fiscal', fiscal);
    const receiptSummaryReturnTo = `/incomes/cash-register/receipts?${returnQuery}`;
    returnQuery.set('mobileList', '1');
    const receiptListReturnTo = `/incomes/cash-register/receipts${returnQuery.size ? `?${returnQuery}` : ''}`;

    const activeFiltersBox = <div key="receipt-active-filters" className="recurring-active-filters">
        <div>
            <span className="recurring-active-filters-title">Filtri attivi</span>
            <div className="recurring-active-filter-tags">{activeFilters.map(item =>
                <span className="badge" key={`${item.label}-${item.value}`}><strong>{item.label}:</strong> {item.value}</span>)}</div>
        </div>
        <Link className="btn btn-xs btn-neutral recurring-active-filters-reset"
              href="/incomes/cash-register/receipts"><span className="btn-icon">×</span> Reset</Link>
    </div>;

    return <div className="grid cash-register-receipts-page">
        <ActionFeedbackBanner searchParams={params} savedMessages={{}} errorMessages={{
            export_empty: 'Nessuno scontrino da esportare per la ricerca corrente.',
            export_failed: 'Esportazione scontrini non riuscita. Riprova.'
        }}/>
        <MobileRecordViews kind="income" title="Scontrini" linkLabel="Visualizza scontrini"
                           count={receiptCount} summary={<div className="card record-list-card receipt-overview-card">
            <div className="mobile-page-title expense-mobile-page-title"><h2>Scontrini</h2><p className="muted">Gestione degli scontrini fiscali e non fiscali.</p></div>
            <CashRegisterReceiptPeriodSelector dateQuick={period.quick} dateYear={String(billingYear)} years={years}/>
            <section className="record-top-summary" aria-labelledby="receipt-top-summary-title">
                <div className="card-heading-row">
                    <div><div className="info-title-row"><h2 id="receipt-top-summary-title">Riepilogo scontrini</h2><InfoHint compactOnly title="Riepilogo scontrini">Riepilogo degli scontrini compresi nei filtri correnti.</InfoHint></div><p className="muted info-hint-desktop-text">Riepilogo degli scontrini compresi nei filtri correnti.</p></div>
                </div>
                <div className="record-top-summary-grid">
                    <div className="record-top-summary-item is-primary"><span>Incasso</span><strong>{euro(aggregates.reduce((sum, item) => sum + item.total, 0))}</strong></div>
                    <div className="record-top-summary-item"><span>Scontrini</span><strong>{receiptCount}</strong></div>
                    <div className="record-top-summary-item record-top-summary-right"><span>Ticket medio</span><strong>{euro(receiptCount ? aggregates.reduce((sum, item) => sum + item.total, 0) / receiptCount : 0)}</strong></div>
                    <div className="record-top-summary-item"><span>{annual ? 'Mese migliore' : 'Giorno migliore'}</span><strong>{bestReceiptPeriod ? new Date(`${bestReceiptPeriod.day}T12:00:00Z`).toLocaleDateString('it-IT', annual ? {month: 'long', timeZone: 'UTC'} : {day: '2-digit', month: 'short', timeZone: 'UTC'}) : '—'}</strong></div>
                </div>
            </section>
            {activeFiltersBox}
            <Link className="btn btn-md btn-primary income-mobile-summary-add" href={`/incomes/cash-register?returnTo=${encodeURIComponent(receiptSummaryReturnTo)}`}>
                <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span>Nuovo scontrino
            </Link>
        </div>}>
            <CashRegisterReceiptList
                monthGrouping={!isSingleMonthRange(dateFrom, dateTo)}
                headerContent={<>
                    <LiveSearch name="search" label="Ricerca scontrino" placeholder="Descrizione scontrino"/>
                </>}
                returnTo={receiptListReturnTo}
                filtersTrigger={<CashRegisterReceiptFiltersDrawer key="receipt-filters" search={search}
                                                                  dateQuick={period.quick}
                                                                  dateYear={String(billingYear)} years={years}
                                                                  dateFrom={dateFrom} dateTo={dateTo}
                                                                  paymentMethodId={methodId} salesChannelId={channelId}
                                                                  fiscal={fiscal} paymentMethods={orderedMethods}
                                                                  salesChannels={channels}/>}
                receipts={receipts.map(receipt => ({
                    id: receipt.id,
                    recurringIncomeId: receipt.recurringIncomeId,
                    description: receipt.description,
                    amount: Number(receipt.amount),
                    creditDate: receipt.creditDate.toISOString(),
                    isFiscal: receipt.isFiscal,
                    vatRate: Number(receipt.vatRate),
                    mixed: receiptLineSummary(existingReceiptLines(receipt)).mixed,
                    vatLabel: [...new Set(existingReceiptLines(receipt).filter(line => line.isFiscal).map(line => `${line.vatRate}%`))].join(' / '),
                    salesChannelId: receipt.salesChannelId,
                    paymentMethodId: receipt.paymentMethodId,
                    salesChannel: receipt.salesChannelRef.name,
                    salesChannelIcon: receipt.salesChannelRef.icon,
                    paymentMethod: receipt.paymentMethodRef.name,
                    paymentMethodIcon: receipt.paymentMethodRef.icon
                }))}
            />
        </MobileRecordViews>
    </div>;
}
