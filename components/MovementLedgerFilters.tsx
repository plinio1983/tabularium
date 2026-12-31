'use client';

import {useTranslations} from 'next-intl';
import {useEffect, useId, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import FilterDrawer from './FilterDrawer';
import EntityFormActions from './EntityFormActions';
import FilterIcon from './FilterIcon';
import {useRouter, useSearchParams} from 'next/navigation';
import PeriodSelectorBox from './PeriodSelectorBox';
import {useCompanyTimeZone} from './CompanyTimeZoneProvider';
import {civilDateInTimeZone} from '@/lib/company-time';
import {linkedListContextKeys} from '@/lib/linked-record-list';
import {receiptPeriodParams} from '@/lib/receipt-period';

function FilterField({label, icon, children}: { label: string; icon: string; children: ReactNode }) {
    return <label className="app-form-field record-filter-field">
    <span className="app-form-field-label">
      <span className="app-form-field-icon" aria-hidden="true">{icon}</span>{label}
    </span>
        {children}
    </label>;
}

type Option = { id: number; name: string };
export default function MovementLedgerFilters({path, quick, year, from, to, methods, banks, types, channels}: {
    path: string; quick: string; year: string; from: string; to: string;
    methods: Option[]; banks: Option[]; types: { id: string; name: string }[]; channels: Option[];
}) {
    const tr = useTranslations('records');
    const router = useRouter();
    const params = useSearchParams();
    const allDates = params.get('dateMode') === 'all';
    const [open, setOpen] = useState(false);
    const formId = useId();
    const [listTriggerTarget, setListTriggerTarget] = useState<HTMLElement | null>(null);
    useEffect(() => {
        const media = window.matchMedia('(max-width: 760px)');
        const updateTarget = () => setListTriggerTarget(document.getElementById(media.matches ? 'ledger-mobile-filter-trigger' : 'ledger-list-filter-trigger'));
        updateTarget();
        media.addEventListener('change', updateTarget);
        return () => media.removeEventListener('change', updateTarget);
    }, [path]);
    const companyNow = civilDateInTimeZone(useCompanyTimeZone());
    const filterButton = <button className="btn btn-lg btn-default app-filter-trigger" type="button"
                                 onClick={() => setOpen(true)} aria-label={tr('filters')} aria-haspopup="dialog"
                                 aria-expanded={open}>
        <span className="btn-icon"><FilterIcon/></span><span className="app-filter-trigger-text">{tr('filters')}</span>
    </button>;
    return <div>
        <div className="filter-drawer-wrapper period-filter-drawer-wrapper">
            {filterButton}
        </div>
        {listTriggerTarget ? createPortal(filterButton, listTriggerTarget) : null}
        <PeriodSelectorBox dateQuick={quick} dateYear={year} companyNow={companyNow} label={tr('transactionPeriod')}
                           inactivePeriodLabel={allDates ? tr('allDates') : undefined}
                           onSelect={(value, selectedYear) => {
                               const next = receiptPeriodParams(params.toString(), value, selectedYear);
                               next.delete('dateMode');
                               router.replace(`${path}?${next}`, {scroll: false});
                           }}
                           onOpenFilters={() => setOpen(true)}/>
        <FilterDrawer open={open} onClose={() => setOpen(false)}
                      title={path === '/expenses/payments' ? tr('paymentFilters') : tr('incomingPaymentFilters')}
                      actions={<EntityFormActions layout="drawer" formId={formId} onCancel={() => setOpen(false)}
                                                  submitLabel={tr('filter')} onReset={() => {
                          setOpen(false);
                          router.replace(params.get('mobileList') === '1' ? `${path}?mobileList=1` : path, {scroll: false});
                      }}/>}>
            <form id={formId} key={params.toString() + open}
                  className="record-filters recurring-drawer-filters record-styled-drawer-filters" action={path}
                  method="get" onSubmit={event => {
                event.preventDefault();
                const next = new URLSearchParams();
                for (const key of ['sort', 'direction', 'mobileList', ...linkedListContextKeys]) {
                    const value = params.get(key);
                    if (value) next.set(key, value);
                }
                new FormData(event.currentTarget).forEach((value, key) => {
                    if (typeof value === 'string' && value) next.set(key, value);
                });
                if (allDates && !next.has('dateFrom') && !next.has('dateTo')) {
                    next.set('dateMode', 'all');
                } else if (next.get('dateFrom') === from && next.get('dateTo') === to && quick !== 'custom') {
                    next.delete('dateFrom');
                    next.delete('dateTo');
                    next.set('dateQuick', quick);
                    next.set('dateYear', year);
                }
                setOpen(false);
                router.replace(`${path}?${next}`, {scroll: false});
            }}>
                <FilterField label={tr('search2')} icon="⌕"><input name="search" defaultValue={params.get('search') ?? ''}
                                                             placeholder={tr('nameDescriptionOrDocumentNumber')}/></FilterField>
                <fieldset className="filter-group">
                    <legend>{tr('period')}</legend>
                    {/*<FilterField label="Intervallo" icon="▦">*/}
                    {/*    <select name="dateMode" defaultValue={params.get('dateMode') === 'all' ? 'all' : 'period'}>*/}
                    {/*        <option value="period">Periodo selezionato</option>*/}
                    {/*        <option value="all">Tutte le date</option>*/}
                    {/*    </select>*/}
                    {/*</FilterField>*/}
                    <FilterField label={tr('from')} icon="◷"><input type="date" name="dateFrom"
                                                             defaultValue={allDates ? '' : from}/></FilterField>
                    <FilterField label={tr('to')} icon="◷"><input type="date" name="dateTo" defaultValue={allDates ? '' : to}/></FilterField>
                </fieldset>
                <FilterField label={tr('method')} icon="◉"><select name="methodId"
                                                             defaultValue={params.get('methodId') ?? ''}>
                    <option value="">{tr('all')}</option>
                    {methods.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select></FilterField>
                <FilterField label={tr('bankAccount')} icon="▣"><select name="bankId"
                                                                    defaultValue={params.get('bankId') ?? ''}>
                    <option value="">{tr('all')}</option>
                    <option value="none">{tr('unspecified')}</option>
                    {banks.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select></FilterField>
                <FilterField label={tr('type')} icon="◇"><select name="type" defaultValue={params.get('type') ?? ''}>
                    <option value="">{tr('all')}</option>
                    {types.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select></FilterField>
                {channels.length > 0 ? <FilterField label={tr('salesChannel2')} icon="◇"><select name="salesChannelId"
                                                                                               defaultValue={params.get('salesChannelId') ?? ''}>
                    <option value="">{tr('all')}</option>
                    {channels.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select></FilterField> : null}
            </form>
        </FilterDrawer>
    </div>;
}
