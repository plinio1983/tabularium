import {getTranslations, getLocale} from 'next-intl/server';
import InfoHint from '@/components/InfoHint';
import MobileRecordViews, {MobileRecordCloseButton} from '@/components/MobileRecordViews';
import {weekdayLabel} from '@/lib/recurring-cadence';
import DeleteActionButton from '@/components/DeleteActionButton';
import {notFound} from 'next/navigation';
import {prisma} from '@/lib/prisma';
import {requireWorkspace} from '@/lib/auth';
import {euro} from '@/lib/money';
import {detailBackHref} from '@/lib/detail-navigation';
import {orderBanks, orderPaymentMethods} from '@/lib/workspace-defaults';
import RecurringStateProvider from '@/components/RecurringStateProvider';
import RecurringStateToggle from '@/components/RecurringStateToggle';
import RecurringDetailState from '@/components/RecurringDetailState';
import RecurringDetailActionsMenu from '@/components/RecurringDetailActionsMenu';
import RecurringIncomeEditModal from '@/components/RecurringIncomeEditModal';
import DetailBackButton from '@/components/DetailBackButton';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import IncomesList from '@/components/IncomesList';

export default async function RecurringIncomeDetailPage({params, searchParams}: {
    params: Promise<{id: string}>;
    searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
    const tr = await getTranslations('records');
    const locale = await getLocale();
    const cadenceLabels: Record<string, string> = {
        WEEKLY: tr('weekly'), MONTHLY: tr('monthly'), EVERY_2_MONTHS: tr('every2Months'), EVERY_3_MONTHS: tr('every3Months'),
        EVERY_6_MONTHS: tr('every6Months'), YEARLY: tr('yearly'), EVERY_2_YEARS: tr('every2Years')
    };
    const billingLabels: Record<string, string> = {
        SAME_MONTH: tr('sameMonth'), NEXT_MONTH: tr('nextMonth'), CUSTOM_MONTH: tr('specifiedMonth')
    };
    const months = ['', tr('january'), tr('february'), tr('march'), tr('april'), tr('may'), tr('june'), tr('july'), tr('august'), tr('september'), tr('october'), tr('november'), tr('december')];
    function dateLabel(value: Date) {
        return new Intl.DateTimeFormat(locale, {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}).format(value);
    }
    const current = await requireWorkspace('/recurring-incomes');
    const id = Number((await params).id);
    if (!Number.isSafeInteger(id) || id <= 0) notFound();
    const query = (await searchParams) ?? {};
    const rawReturnTo = Array.isArray(query.returnTo) ? query.returnTo[0] : query.returnTo;
    const candidate = detailBackHref(rawReturnTo, `/recurring-incomes/${id}`, '/recurring-incomes');
    const returnTo = ['/', '/recurring-incomes'].includes(candidate.split('?')[0]) ? candidate : '/recurring-incomes';
    const detailHref = `/recurring-incomes/${id}?returnTo=${encodeURIComponent(returnTo)}`;
    const encodedDetailHref = encodeURIComponent(detailHref);
    const workspaceId = current.workspace.id;
    const companyId = current.company.id;
    const [item, channels, customers, rawMethods, rawBanks] = await Promise.all([
        prisma.recurringIncome.findFirst({
            where: {id, workspaceId, companyId},
            include: {
                customer: true, salesChannel: true, incomeCategory: true, paymentMethod: true, bank: true,
                generatedIncomes: {
                    where: {workspaceId, companyId},
                    include: {customer: true, salesChannelRef: true, paymentMethodRef: true, creditBank: true, credits: true, attachments: true},
                    orderBy: [{billingYear: 'desc'}, {billingMonth: 'desc'}, {id: 'desc'}], take: 24
                }
            }
        }),
        prisma.incomeSalesChannel.findMany({where: {workspaceId}, orderBy: [{sortOrder: 'asc'}, {name: 'asc'}]}),
        prisma.customer.findMany({where: {workspaceId}, orderBy: {businessName: 'asc'}}),
        prisma.paymentMethod.findMany({where: {workspaceId}}),
        prisma.bank.findMany({where: {workspaceId}})
    ]);
    if (!item) notFound();
    const methods = orderPaymentMethods(rawMethods, 'INCOME');
    const banks = orderBanks(rawBanks).map(bank => ({...bank, isPrimary: bank.id === current.company.primaryBankId}));
    const {customer, salesChannel, incomeCategory, paymentMethod, bank, generatedIncomes, ...rule} = item;
    const editableItem = {...rule, amount: item.amount.toString(), vatRate: item.vatRate.toString()};
    const stateProps = {kind: 'income' as const, id, active: item.isActive, archived: Boolean(item.archivedAt)};
    const cadence = cadenceLabels[item.cadence] ?? item.cadence;
    const creditDay = item.cadence === 'WEEKLY' ? weekdayLabel(item.creditDay, locale) : item.creditMonth ? `${item.creditDay ?? '-'} ${months[item.creditMonth]}` : item.creditDay ? tr('day', {v0: item.creditDay}) : '-';
    const billing = `${billingLabels[item.billingPeriodMode] ?? item.billingPeriodMode}${item.billingMonth ? ` · ${months[item.billingMonth]}` : ''}`;
    const generatedTotal = generatedIncomes.reduce((sum, income) => sum + Number(income.amount), 0);
    const actions = <>
        <div className="left-side"><DetailBackButton href={returnTo}/></div>
        <div className="right-side">
            <RecurringStateToggle {...stateProps} returnTo={encodedDetailHref}/>
            <RecurringDetailActionsMenu>
                <summary className="btn btn-lg btn-default" aria-label={tr('recurringIncomeActions')} title={tr('recurringIncomeActions')}>
                    <span className="btn-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></span>
                </summary>
                <div className="recurring-detail-actions-panel">
                    <button className="btn btn-lg btn-option" type="button" data-recurring-income-edit-id={id}><span className="btn-icon">✎</span> {tr('edit')}</button>
                    <DeleteActionButton action={`/api/recurring-incomes/${id}?returnTo=${encodeURIComponent(returnTo)}`}
                        confirmMessage={tr('removeThisRecurringIncomeThisActionCannot')}
                        className="btn btn-lg btn-danger"><span className="btn-icon">🗑</span> {tr('delete')}</DeleteActionButton>
                </div>
            </RecurringDetailActionsMenu>
            <div className="recurring-detail-actions-inline">
                <button className="btn btn-lg btn-default" type="button" data-recurring-income-edit-id={id}><span className="btn-icon">✎</span> {tr('edit')}</button>
                    <DeleteActionButton action={`/api/recurring-incomes/${id}?returnTo=${encodeURIComponent(returnTo)}`}
                        confirmMessage={tr('removeThisRecurringIncomeThisActionCannot')}
                        className="btn btn-lg btn-danger"><span className="btn-icon">🗑</span> {tr('delete')}</DeleteActionButton>
            </div>
        </div>
    </>;
    return <RecurringStateProvider>
        <RecurringIncomeEditModal items={[editableItem]} channels={channels} customers={customers} methods={methods} banks={banks}>
            <div className="grid record-detail-page recurring-record-detail-page recurring-income-detail-page">
                <ActionFeedbackBanner searchParams={query}
                    savedMessages={{updated: tr('recurringIncomeUpdated'), activated: tr('recurrenceEnabled'), deactivated: tr('recurrenceDisabled')}}
                    errorMessages={{invalid_state: tr('unableToChangeStatusUpdateExpiredEnd'), invalid: tr('checkTheDetailsEntered')}}/>
                <div className="record-detail-shell">
                    <article className="record-detail-document recurring-detail-document">
                    <div className="record-detail-action-row hidden-sm-up">{actions}</div>
                <MobileRecordViews kind="income" title={tr('generatedIncome')} linkLabel={tr('viewGeneratedIncome')} count={generatedIncomes.length} summary={<>
                        <div className="record-detail-action-row hidden-sm-down">{actions}</div>
                        <section className="record-detail-hero">
                            <div className="record-detail-title-block">
                                <p className="record-detail-kicker"><span>{tr('recurringIncome2')}{id}</span></p>
                                <p className="record-detail-kicker"><RecurringDetailState {...stateProps} variant="badge"/></p>
                                <h1>{customer?.businessName ?? item.description}</h1>
                                <div className="record-detail-meta-line"><span>{salesChannel.name}</span><span className="recurring-income-description">{item.description}</span></div>
                            </div>
                            <aside className="record-detail-amount-panel">
                                <div className="record-detail-amount-panel-header-row"><span className="record-detail-amount-panel-header">{tr('recurringAmount')}</span></div>
                                <strong>{euro(item.amount.toString(), locale)}</strong>
                                <div className="record-detail-badge-row"><RecurringDetailState {...stateProps} variant="summary"/><span className="badge">{cadence}</span></div>
                            </aside>
                        </section>
                        <section className="record-detail-status-strip income-detail-overview">
                            <div><span>{tr('frequency')}</span><strong>{cadence}</strong></div>
                            <div><span>{tr('collectionDay')}</span><strong>{creditDay}</strong></div>
                            <div><span>{tr('invoicing')}</span><strong>{billing}</strong></div>
                            <div><span>{tr('collection')}</span><strong>{item.isAutomaticCredit ? tr('automatic') : tr('manual')}</strong></div>
                        </section>
                        <RecurringDetailState {...stateProps} variant="progress"/>
                        <section className="record-detail-section">
                            <div className="record-detail-section-heading"><div><div className="info-title-row"><h2>{tr('recurrenceDetails')}</h2><InfoHint compactOnly title={tr('recurrenceDetails')}>{tr('ruleDetailsAndSettings')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('ruleDetailsAndSettings')}</p></div></div>
                            <div className="record-detail-status-strip recurring-income-data">
                                <div><span>{tr('description')}</span><strong>{item.description}</strong></div>
                                <div><span>{tr('customer')}</span><strong>{customer?.businessName ?? '-'}</strong></div>
                                <div><span>{tr('salesChannel2')}</span><strong>{salesChannel.name}</strong></div>
                                <div><span>{tr('category')}</span><strong>{incomeCategory.name}</strong></div>
                                <div><span>{tr('startDate')}</span><strong>{dateLabel(item.startDate)}</strong></div>
                                <div><span>{tr('endDate')}</span><strong>{item.endDate ? dateLabel(item.endDate) : tr('noEndDate')}</strong></div>
                                <div><span>{tr('status')}</span><RecurringDetailState {...stateProps} variant="text"/></div>
                                <div><span>{tr('taxRelated')}</span><strong>{item.isFiscal ? '✓ ' + tr('yes') : tr('no2')}</strong></div>
                                <div><span>{tr('vat')}</span><strong>{item.vatRate.toString()}%</strong></div>
                            </div>
                        </section>
                        <section className="record-detail-section">
                            <div className="record-detail-section-heading"><div><div className="info-title-row"><h2>{tr('collectionRule')}</h2><InfoHint compactOnly title={tr('collectionRule')}>{tr('methodAndBankForThisRecurrence')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('methodAndBankForThisRecurrence')}</p></div></div>
                            <div className="record-detail-status-strip recurring-income-data">
                                <div><span>{tr('collectionMethod')}</span><strong>{paymentMethod?.name ?? '-'}</strong></div>
                                <div><span>{tr('bank')}</span><strong>{bank?.name ?? '-'}</strong></div>
                                <div><span>{tr('automaticCollection')}</span><strong>{item.isAutomaticCredit ? '✓ ' + tr('yes') : tr('no2')}</strong></div>
                                <div><span>{tr('collectionDay')}</span><strong>{creditDay}</strong></div>
                            </div>
                        </section>
                        <section className="record-detail-section"><div className="record-detail-item record-detail-item-wide"><span>{tr('notes')}</span><strong className="displayed-notes">{item.notes ?? '-'}</strong></div></section>
                        </>}>
                <section className="record-detail-section record-list-card record-list-grid recurring-generated-list">
                            <div className="record-detail-section-heading mobile-record-list-header"><div><div className="info-title-row"><h2>{tr('generatedIncome')}</h2><InfoHint compactOnly title={tr('generatedIncome')}>{tr('latestIncomeGeneratedByThisRule')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('latestIncomeGeneratedByThisRule')}</p></div><span className="badge">{generatedIncomes.length} {tr('records')} {euro(generatedTotal, locale)}</span>
                        <MobileRecordCloseButton/></div>
                            <IncomesList incomes={generatedIncomes} returnTo={encodeURIComponent(`${detailHref}&mobileList=1`)} banks={banks} paymentMethods={methods} salesChannels={channels} customers={customers} timeZone={current.company.timeZone} emptyMessage={tr('thisRecurrenceHasNotGeneratedAnyIncome')}/>
                        </section>
                    </MobileRecordViews>
            </article>
                </div>
            </div>
        </RecurringIncomeEditModal>
    </RecurringStateProvider>;
}
