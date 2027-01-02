import AccountingYearPicker from '@/components/AccountingYear';
import {useTranslations} from 'next-intl';
import {getTranslations, getLocale} from 'next-intl/server';
import MovementLedgerLink from '@/components/MovementLedgerLink';
import Link from 'next/link';
import {linkedRecordListHref, summaryListHref} from '@/lib/linked-record-list';
import InfoHint from '@/components/InfoHint';
import MobileRecordViews, {MobileRecordCloseButton} from '@/components/MobileRecordViews';
import DetailActionsBar from '@/components/DetailActionsBar';
import {notFound} from 'next/navigation';
import {requireWorkspace} from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import {euro} from '@/lib/money';
import {orderBanks, orderPaymentMethods} from '@/lib/workspace-defaults';
import IncomesList from '@/components/IncomesList';
import ClientEditModalController from '@/components/ClientEditModalController';
import DeleteActionButton from '@/components/DeleteActionButton';
import DetailBackButton from '@/components/DetailBackButton';
import {badgeClass, incomeCreditStatusStyles} from '@/lib/income-ui';
import {detailBackHref} from '@/lib/detail-navigation';
import {prepareIncomeList} from '@/lib/income-list';
import {matchesIncomeTask} from '@/lib/dashboard-tasks';
import {incomeCreditSummary} from '@/lib/income-credits';
import {accountingYear} from '@/lib/accounting-year';
import CopyValueButton from '@/components/CopyValueButton';

function valueOrDash(value?: string | null) {
    return value?.trim() || '-';
}

function CopyableField({label, value, className = ''}: { label: string; value?: string | null; className?: string }) {
    const tr = useTranslations('records');
    const display = valueOrDash(value);
    return <div className={`${className} copyable-detail-field`}>
        <span>{label}</span><strong className={label === tr('internalNotes') ? 'displayed-notes' : undefined}>{display}</strong><CopyValueButton value={display === '-' ? '' : display}/>
    </div>;
}

export default async function ClientDetailPage({params, searchParams}: {
    params: Promise<{ id: string }>;
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('records');
    const locale = await getLocale();
    const current = await requireWorkspace('/clients');
    const id = Number((await params).id);
    const query = (await searchParams) ?? {};
    const rawReturnTo = Array.isArray(query.returnTo) ? query.returnTo[0] : query.returnTo;
    const backHref = detailBackHref(rawReturnTo, `/clients/${id}`, '/clients');
    const [customer, banks, paymentMethods, salesChannels, customers] = await Promise.all([
        prisma.customer.findFirst({
            where: {id, workspaceId: current.workspace.id},
            include: {
                incomes: {
                    where: {companyId: current.company.id},
                    include: {
                        salesChannelRef: true,
                        customer: true,
                        paymentMethodRef: true,
                        creditBank: true,
                        credits: true
                    },
                    orderBy: {creditDate: 'desc'}
                }
            }
        }),
        prisma.bank.findMany({where: {workspaceId: current.workspace.id}}), prisma.paymentMethod.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.incomeSalesChannel.findMany({
            where: {workspaceId: current.workspace.id},
            orderBy: [{sortOrder: 'asc'}, {name: 'asc'}]
        }),
        prisma.customer.findMany({where: {workspaceId: current.workspace.id}, orderBy: {businessName: 'asc'}})
    ]);
    if (!customer) notFound();
    const uncredited = customer.incomes.filter(income => matchesIncomeTask(income, 'uncredited'));
    const uncreditedTotal = uncredited.reduce((sum, income) => sum + incomeCreditSummary(income).residual, 0);
    const selectedYear = accountingYear(current);
    const annualIncomes = customer.incomes.filter(income => income.billingYear === selectedYear);
    const annualTotal = annualIncomes.reduce((sum, income) => sum + Number(income.amount), 0);
    const returnTo = encodeURIComponent(`/clients/${customer.id}?${new URLSearchParams({mobileList: '1', returnTo: backHref})}`);
    const {standardIncomes: listedIncomes, cashRegisterGroups} = prepareIncomeList(customer.incomes);

    const origin = `/clients/${customer.id}?${new URLSearchParams({returnTo: backHref})}`;
    const listHref = linkedRecordListHref('customer', customer.id, origin);
    const ledgerLink = <MovementLedgerLink kind="customer" id={customer.id} origin={origin}/>;
    const openHref = summaryListHref(listHref, {creditStatus: 'not_complete'});
    const annualHref = summaryListHref(listHref, {accountingYear: selectedYear});

    return <div className="grid record-detail-page party-detail-page client-detail-page">
        <ClientEditModalController salesChannels={salesChannels}/>
        <MobileRecordViews linkedListHref={listHref} kind="income" title={tr('linkedIncome')} linkLabel={tr('linkedIncome')} count={listedIncomes.length + cashRegisterGroups.length} mobileListAction={ledgerLink} summary={<>
        <div className="record-detail-shell">
            <article className="record-detail-document party-detail-document">
            <div className="record-detail-action-row record-detail-responsive-actions hidden-sm-up">
                <div className="left-side"><DetailBackButton href={backHref}/></div>
                {!customer.systemRole ? <div className="right-side">
                    <DetailActionsBar beforeMenu={<AccountingYearPicker/>} mobileMenuOnly
                        primary={<>
                            <button className="btn btn-lg btn-option" type="button" data-client-edit-id={customer.id}><span className="btn-icon">✎</span> {tr('edit')}</button>
                            <button className="btn btn-lg btn-option" type="button" data-income-new><span className="btn-icon btn-icon-add">＋</span> {tr('addIncome')}</button>
                            <DeleteActionButton action={'/api/clients/' + customer.id} confirmMessage={tr('confirmCustomerRemoval')} className="btn btn-lg btn-option detail-actions-delete"><span className="btn-icon">🗑</span> {tr('delete')}</DeleteActionButton>
                        </>}
                    />
                </div> : <div className="right-side"><AccountingYearPicker/><span className="badge">{tr('systemCustomer')}</span></div>}
            </div>
                <div className="record-detail-action-row record-detail-responsive-actions hidden-sm-down">
                    <div className="left-side"><DetailBackButton href={backHref}/></div>
                    {!customer.systemRole ? <div className="right-side">
                        <DetailActionsBar mobileMenuOnly
                            primary={<>
                                <button className="btn btn-lg btn-option" type="button" data-client-edit-id={customer.id}><span className="btn-icon">✎</span> {tr('edit')}</button>
                                <button className="btn btn-lg btn-option" type="button" data-income-new><span className="btn-icon btn-icon-add">＋</span> {tr('addIncome')}</button>
                                <DeleteActionButton action={'/api/clients/' + customer.id} confirmMessage={tr('confirmCustomerRemoval')} className="btn btn-lg btn-option detail-actions-delete"><span className="btn-icon">🗑</span> {tr('delete')}</DeleteActionButton>
                            </>}
                        />
                    </div> : <span className="badge">{tr('systemCustomer')}</span>}
                </div>
                <section className="record-detail-hero">
                    <div>
                        <div className="record-detail-title-block">
                            <p className="record-detail-kicker">{tr('customer3')}{customer.id}</p>
                            <h1>{customer.businessName}</h1>
                            <div className="record-detail-meta-line">
                                {customer.alias?.trim() ? <span className="badge color-badge tone-muted">{customer.alias}</span> : null}
                                <span className="badge color-badge tone-neutral">{customer.incomes.length} {tr('linkedIncomeEntries', {count: customer.incomes.length})}</span>
                            </div>
                        </div>
                    </div>
                    <aside className="record-detail-amount-panel">
                        <div className="record-detail-amount-panel-header-row">
                            <span className="record-detail-amount-panel-header">{tr('outstanding2')}</span></div>
                        <strong className={uncreditedTotal > 0 ? 'text-warning' : 'text-ok'}>
                            <Link className="party-summary-link" href={openHref} prefetch={false} aria-label={tr('outstandingIncome', {v0: euro(uncreditedTotal, locale)})}>{euro(uncreditedTotal, locale)}</Link>
                        </strong>
                        <div className="record-detail-badge-row">
                            <span className={badgeClass(uncreditedTotal > 0 ? incomeCreditStatusStyles.DA_ACCREDITARE.className : incomeCreditStatusStyles.ACCREDITATO.className)}>{uncredited.length} {tr('openEntries', {count: uncredited.length})}</span>
                        </div>
                    </aside>
                </section>
                <section className="record-detail-status-strip client-income-summary">
                    <Link className="party-summary-link" href={listHref} prefetch={false}>
                        <span>{tr('linkedIncome')}</span>
                        <strong>{customer.incomes.length}</strong>
                    </Link>
                    <Link className="party-summary-link" href={openHref} prefetch={false}>
                        <span>{tr('outstanding2')}</span>
                        <strong>{uncredited.length}</strong>
                    </Link>
                    <Link className="party-summary-link" href={openHref} prefetch={false}>
                        <span>{tr('outstandingAmount')}</span>
                        <strong className={uncreditedTotal > 0 ? 'text-warning' : 'text-ok'}>{euro(uncreditedTotal, locale)}</strong>
                    </Link>
                    <Link className="party-summary-link" href={annualHref} prefetch={false}>
                        <span>{tr('income4')} {selectedYear}</span>
                        <strong>{euro(annualTotal, locale)}</strong>
                    </Link>
                </section>
                <div className="client-detail-mobile-add-order">
                    <button className="btn btn-lg btn-primary" type="button" data-income-new>
                        <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span>{tr('addOrder')}
                    </button>
                </div>
                <details className="record-detail-section party-detail-collapsible">
                    <summary className="record-detail-section-heading">
                        <div><div className="info-title-row"><h2>{tr('details2')}</h2><InfoHint compactOnly title={tr('details2')}>{tr('customerDetails')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('customerDetails')}</p></div>
                        <span className="party-detail-collapsible-toggle" aria-hidden="true">⌄</span></summary>
                    <div className="record-detail-status-strip party-detail-info-strip">
                        <CopyableField label={tr('businessName')} value={customer.businessName}/><CopyableField label={tr('contact2')} value={customer.alias}/><CopyableField label={tr('email')} value={customer.email}/><CopyableField label={tr('vatNoTaxCode')} value={customer.vatNumber}/><CopyableField label={tr('sdiCode')} value={customer.taxCodeSdi}/><CopyableField label="PEC" value={customer.pec}/><CopyableField label="IBAN" value={customer.iban}/><CopyableField label={tr('swift')} value={customer.swift}/><CopyableField label={tr('defaultSalesChannel')} value={salesChannels.find(channel => channel.id === customer.defaultSalesChannelId)?.name}/><CopyableField label={tr('internalNotes')} value={customer.internalNotes} className="span-2"/>
                    </div>
                </details>
            </article>
        </div>
        </>}>
        <div className="card record-list-card record-list-grid client-linked-incomes">
            <div className="list-heading mobile-record-list-header">
                <div><h2>{tr('linkedIncome')}</h2>
                    <p className="muted">{tr('resultsShown')} {listedIncomes.length + cashRegisterGroups.length}</p>
                </div>
                {ledgerLink}
                <MobileRecordCloseButton/>
            </div>
            <IncomesList timeZone={current.company.timeZone} incomes={listedIncomes} cashRegisterGroups={cashRegisterGroups} returnTo={returnTo} banks={orderBanks(banks).map(bank => ({
                ...bank,
                isPrimary: bank.id === current.company.primaryBankId
            }))} paymentMethods={orderPaymentMethods(paymentMethods, 'INCOME')} salesChannels={salesChannels} customers={customers} initialCustomerId={customer.id} hideCustomer emptyMessage={tr('noIncomeLinkedToThisCustomer')}/>
        </div>
        </MobileRecordViews>
    </div>;
}
