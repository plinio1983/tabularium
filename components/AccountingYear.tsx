'use client';

import {createContext, useContext, useTransition, type ReactNode} from 'react';
import {usePathname, useRouter, useSearchParams} from 'next/navigation';
import {useTranslations} from 'next-intl';
import {saveAccountingYear} from '@/app/accounting-year';
import {validAccountingYear, yearDestination} from '@/lib/accounting-year';
import YearDropdown from './YearDropdown';

type YearState = {companyId: number; year: number; today: {year: number; month: number}};
const Context = createContext<YearState | null>(null);

export function AccountingYearProvider({value, children}: {value: YearState | null; children: ReactNode}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAccountingYear() {
  const state = useContext(Context);
  const router = useRouter();
  const t = useTranslations('navigation');
  const [pending, start] = useTransition();
  function select(year: number, after?: () => void) {
    if (pending) return;
    start(async () => {
      if (state) {
        try {
          if (!await saveAccountingYear(state.companyId, year)) {
            router.refresh();
            return;
          }
        } catch {
          window.alert(t('yearSaveError'));
          return;
        }
      }
      after?.();
    });
  }
  return {state, select, pending, navigate: (year: number, href: string, scroll = false) =>
    select(year, () => router.push(href, {scroll}))};
}

export default function AccountingYearPicker() {
  const {state, select, navigate, pending} = useAccountingYear();
  const path = usePathname();
  const params = useSearchParams();
  if (!state) return null;
  const {year, today} = state;
  const years = Array.from({length: today.year - 1999}, (_, i) => String(today.year - i));
  const explicit = path === '/' ? params.get('annualYear') : path.match(/^\/months\/(\d+)\//)?.[1];
  return <div className="accounting-year-picker" aria-busy={pending}>
    <YearDropdown years={years} value={validAccountingYear(Number(explicit), today.year) ? String(Number(explicit)) : String(year)} allowReselect onChange={value => {
      const next = Number(value);
      if (next === year && (!explicit || explicit === value) && !params.has('accountingYear') && !params.has('dateYear') && !params.has('billingPeriodYear')) return;
      const href = yearDestination(path, params.toString(), next, today);
      if (href) navigate(next, href);
      else select(next);
    }}/>
  </div>;
}
