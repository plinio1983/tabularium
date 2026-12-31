'use client';

import {useTranslations} from 'next-intl';
import {Fragment, useSyncExternalStore, type ReactNode} from 'react';

function subscribe(onChange: () => void) {
  const media = window.matchMedia('(max-width: 760px)');
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
function viewport(): 'mobile' | 'desktop' {
  return window.matchMedia('(max-width: 760px)').matches ? 'mobile' : 'desktop';
}

/** Do not display an incorrect viewport list while the page is hydrating. */
export default function ResponsiveIncomeList({desktop, mobile}: {desktop: ReactNode; mobile: ReactNode}) {
  const tr = useTranslations('records');
  const currentViewport = useSyncExternalStore(subscribe, viewport, (): null => null);
  if (currentViewport === null) return <div className="stable-list-placeholder" role="status" aria-busy="true" aria-label={tr('loadingIncomeList')}>
    <span className="sr-only">{tr('loadingIncomeList2')}</span>
    <span aria-hidden="true"/><span aria-hidden="true"/><span aria-hidden="true"/>
  </div>;
  return <Fragment key={currentViewport}>{currentViewport === 'mobile' ? mobile : desktop}</Fragment>;
}
