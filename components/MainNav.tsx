'use client';

import {useAccountingYear} from './AccountingYear';
import {applyPickerYear, reportHref} from '@/lib/accounting-year';
import {useTranslations} from 'next-intl';

import Link from 'next/link';
import {useEffect, useState, Suspense} from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import MonthlyReportIcon from '@/components/MonthlyReportIcon';
import CashRegisterIcon from '@/components/CashRegisterIcon';
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {hasLinkedListContext} from '@/lib/live-search';
import {isDocumentNavigationActive} from '@/lib/navigation';

const persistedFilterKeys: Record<string, string> = {
  '/expenses': 'dmsAccounting.expenses.filters',
  '/incomes': 'dmsAccounting.incomes.filters',
};

const filterMaxAgeMs = 24 * 60 * 60 * 1000;
const transientParams = new Set(['new', 'copyId', 'returnTo', 'saved', 'error', 'usage', 'mobileList', 'listReturnTo']);

function readStoredFilter(storageKey: string) {
  const raw = window.localStorage.getItem(storageKey);
  if (!raw) return '';

  try {
    const parsed = JSON.parse(raw) as { value?: unknown; savedAt?: unknown };
    if (typeof parsed.value !== 'string' || typeof parsed.savedAt !== 'number') {
      window.localStorage.removeItem(storageKey);
      return '';
    }

    if (Date.now() - parsed.savedAt > filterMaxAgeMs) {
      window.localStorage.removeItem(storageKey);
      return '';
    }

    return filterSearch(parsed.value);
  } catch {
    window.localStorage.removeItem(storageKey);
    return '';
  }
}

function writeStoredFilter(storageKey: string, value: string) {
  window.localStorage.setItem(storageKey, JSON.stringify({ value, savedAt: Date.now() }));
}

function filterSearch(search: string) {
  const params = new URLSearchParams(search);
  transientParams.forEach((param) => params.delete(param));
  const value = params.toString();
  return value ? `?${value}` : '';
}

function MainNavContent() {
  const t = useTranslations('navigation');
  const pathname = usePathname() || '/';
  const searchParams = useSearchParams();
  const [savedFilters, setSavedFilters] = useState<Record<string, string>>({});
  const timeZone = useCompanyTimeZone();
  const {state} = useAccountingYear();
  const currentMonthHref = reportHref(state, timeZone);
  const navigationLinks = [
      { href: '/', label: t('dashboard'), shortLabel: t('home'), icon: '⌂', match: (pathname: string) => pathname === '/' },
      { href: '/expenses', label: t('expenses'), shortLabel: t('expenses'), icon: '−', match: (pathname: string) => isDocumentNavigationActive(pathname, '/expenses') },
      { href: '/incomes', label: t('incomes'), shortLabel: t('incomes'), icon: '+', match: (pathname: string) => isDocumentNavigationActive(pathname, '/incomes') },
      { href: currentMonthHref, label: t('report'), shortLabel: t('report'), icon: <MonthlyReportIcon/>, match: (currentPathname: string) => currentPathname.startsWith('/months/') },
      { href: '/incomes/cash-register', label: t('receipts'), shortLabel: t('receipts'), icon: <CashRegisterIcon/>, match: (pathname: string) => pathname === '/incomes/cash-register' || pathname === '/incomes/cash-register/', isMonthLink: true },
  ];
  const navigationMobileLinks = [
      navigationLinks[0],
      navigationLinks[1],
      navigationLinks[3],
      navigationLinks[2],
      navigationLinks[4],
  ];
  useEffect(() => {
    const nextSavedFilters: Record<string, string> = {};

    Object.entries(persistedFilterKeys).forEach(([path, storageKey]) => {
      const saved = readStoredFilter(storageKey);
      if (saved) nextSavedFilters[path] = saved;
    });

    const storageKey = persistedFilterKeys[pathname];
    if (storageKey && !hasLinkedListContext(searchParams)) {
      const search = searchParams.toString();
      const filteredSearch = filterSearch(search ? `?${search}` : '');

      if (filteredSearch) {
        writeStoredFilter(storageKey, filteredSearch);
        nextSavedFilters[pathname] = filteredSearch;
      }
    }

    setSavedFilters(nextSavedFilters);
  }, [pathname, searchParams]);

  function navHref(baseHref: string) {
    if (baseHref === '/incomes/cash-register') {
      const query = searchParams.toString();
      const returnTo = pathname.replace(/\/$/, '') === baseHref
        ? searchParams.get('returnTo') || '/incomes'
        : `${pathname}${query ? `?${query}` : ''}`;
      return `${baseHref}?returnTo=${encodeURIComponent(returnTo)}`;
    }
    if (!persistedFilterKeys[baseHref]) return baseHref;
    if (pathname === baseHref) return baseHref;
    const params = new URLSearchParams(savedFilters[baseHref]);
    if (state) applyPickerYear(params, state.year);
    return params.size ? `${baseHref}?${params}` : baseHref;
  }

  return (
    <>
      <div className="nav-links" aria-label={t('main')}>
        {navigationLinks.map((link) => {
          const isActive = link.match(pathname);
          return (
            <Link
              key={link.href}
              href={navHref(link.href)}
              className={[isActive ? 'nav-link-active' : '', 'isMonthLink' in link && link.isMonthLink ? 'nav-link-month' : ''].filter(Boolean).join(' ') || undefined}
              aria-current={isActive ? 'page' : undefined}
            >
              <span className="nav-link-icon" aria-hidden="true">{link.icon}</span>
              <span className="hidden-md-up">{link.shortLabel}</span>
              <span className="hidden-md-down">{link.label}</span>
            </Link>
          );
        })}
      </div>
      <nav className="mobile-bottom-nav" aria-label={t('mobile')}>
        {navigationMobileLinks.map((link) => {
          const isActive = link.match(pathname);
          return (
            <Link
              key={`mobile-${link.href}`}
              href={navHref(link.href)}
              className={isActive ? 'mobile-bottom-nav-active' : undefined}
              aria-current={isActive ? 'page' : undefined}
            >
              <span className="mobile-bottom-nav-icon" aria-hidden="true">{link.icon}</span>
              <strong>{link.shortLabel}</strong>
            </Link>
          );
        })}
      </nav>
    </>
  );
}

export default function MainNavSuspenseWrapper() {
  return (
    <Suspense fallback={null}>
      <MainNavContent />
    </Suspense>
  );
}
// dms-searchparams-suspense-wrapper
