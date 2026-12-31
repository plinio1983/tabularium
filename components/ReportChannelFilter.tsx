'use client';

import {useTranslations} from 'next-intl';
import {createContext, useContext, useState, type ReactNode} from 'react';
import IncomeChannelFilterModal from './IncomeChannelFilterModal';
import type {IncomeChannelTrendChannel} from '@/lib/income-channel-trend';

type Channel = Pick<IncomeChannelTrendChannel, 'id' | 'name' | 'icon'>;
type Selection = Set<number> | null;
type Filter = {channels: Channel[]; selected: Selection; apply: (ids: Selection) => void};

const ChannelContext = createContext<Filter | null>(null);

export function ReportChannelProvider({channels, children}: {channels: Channel[]; children: ReactNode}) {
  const [selected, apply] = useState<Selection>(null);
  return <ChannelContext.Provider value={{channels, selected, apply}}>{children}</ChannelContext.Provider>;
}

export function useChannelFilter(channels: Channel[] = []) {
  const shared = useContext(ChannelContext);
  const [selected, apply] = useState<Selection>(null);
  return shared ?? {channels, selected, apply};
}

export function ChannelFilterButton({filter, disabled}: {filter: Filter; disabled?: boolean}) {
  const t = useTranslations('analytics');
  const shared = useContext(ChannelContext) !== null;
  const [open, setOpen] = useState(false);
  const {channels, selected, apply} = filter;
  const count = selected === null ? t('all') : `${channels.filter(channel => selected.has(channel.id)).length}/${channels.length}`;
  return <>
    <button type="button" className={`btn btn-default btn-lg income-channel-filter-trigger${selected !== null ? ' is-filtered' : ''}`}
      aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} disabled={disabled}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4"/></svg>
      <span>{t('filterChannels')}</span>
      <span className="income-channel-filter-badge">{count}</span>
    </button>
    {open && <IncomeChannelFilterModal shared={shared} channels={channels} selected={selected} onClose={() => setOpen(false)} onApply={apply}/>}
  </>;
}
