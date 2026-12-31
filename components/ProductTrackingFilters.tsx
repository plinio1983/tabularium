'use client';

import {useTranslations} from 'next-intl';
import {useId, useState} from 'react';
import {useRouter} from 'next/navigation';
import FilterDrawer from '@/components/FilterDrawer';
import EntityFormActions from '@/components/EntityFormActions';
import FilterIcon from '@/components/FilterIcon';
import {FormField} from '@/components/FormControls';
import {trackingIndicators} from '@/lib/product-tracking';

export default function ProductTrackingFilters({filters}: {filters: Record<string, string>}) {
  const tr = useTranslations('tracking');
  const [open, setOpen] = useState(false);
  const id = useId();
  const router = useRouter();
  return <>
    <button type="button" className="btn btn-lg btn-default app-filter-trigger" onClick={() => setOpen(true)}>
      <span className="btn-icon"><FilterIcon/></span><span className="app-filter-trigger-text">{tr('filters')}</span>
    </button>
    <FilterDrawer open={open} onClose={() => setOpen(false)} title={tr('productTrackingFilters')} panelClassName="record-filter-drawer-panel" actions={<EntityFormActions layout="drawer" formId={id} onCancel={() => setOpen(false)} submitLabel={tr('filter')} onReset={() => {
      setOpen(false);
      try {localStorage.removeItem('dmsAccounting.product-trackings.filters');} catch { /* Filters work without browser storage. */ }
      router.push('/product-trackings');
    }}/> }>
      <form id={id} key={JSON.stringify(filters)} className="record-filters recurring-drawer-filters record-styled-drawer-filters party-filters" action="/product-trackings" method="get">
        {['q', 'mobileSort'].map(key => filters[key] && <input key={key} type="hidden" name={key} value={filters[key]}/>)}
        {['name', 'batch', 'alias'].map((key, i) => <FormField className="record-filter-field" label={[tr('reference'), tr('batch2'), tr('name')][i]} icon={['▤', '#', '◇'][i]} htmlFor={`${id}-${key}`} key={key}><input id={`${id}-${key}`} name={key} defaultValue={filters[key]} /></FormField>)}
        <FormField className="record-filter-field" label={tr('arrivalsFrom')} icon="◷" htmlFor={`${id}-from`}><input id={`${id}-from`} type="date" name="from" defaultValue={filters.from}/></FormField>
        <FormField className="record-filter-field" label={tr('arrivalsTo')} icon="◷" htmlFor={`${id}-to`}><input id={`${id}-to`} type="date" name="to" defaultValue={filters.to}/></FormField>
        {['invoice', 'tracking'].map((key, i) => <FormField className="record-filter-field" label={i === 0 ? tr('invoice') : tr('trackingAttachment')} icon="📎" htmlFor={`${id}-${key}`} key={key}><select id={`${id}-${key}`} name={key} defaultValue={filters[key] ?? ''}><option value="">{tr('all')}</option><option value="present">{tr('present')}</option><option value="missing">{tr('missing')}</option></select></FormField>)}
        <FormField className="record-filter-field" label={tr('alert')} icon="!" htmlFor={`${id}-indicator`}><select id={`${id}-indicator`} name="indicator" defaultValue={filters.indicator ?? ''}><option value="">{tr('all2')}</option>{trackingIndicators.map(item => <option key={item.key} value={item.key}>{tr(item.label)}</option>)}</select></FormField>
        <FormField className="record-filter-field" label={tr('arrivalDate')} icon="◷" htmlFor={`${id}-missingEntry`}><select id={`${id}-missingEntry`} name="missingEntry" defaultValue={filters.missingEntry ?? ''}><option value="">{tr('all2')}</option><option value="1">{tr('missing')}</option></select></FormField>
      </form>
    </FilterDrawer>
  </>;
}
