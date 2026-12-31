'use client';

import {useTranslations} from 'next-intl';
import {useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import Link from 'next/link';
import {linkedListReturnHref} from '@/lib/linked-record-list';
import {usePathname, useRouter, useSearchParams} from 'next/navigation';

/** Two mobile views sharing the existing server-rendered summary and records. */
export default function MobileRecordViews({summary, children, title, count, kind = 'expense', linkLabel, linkedListHref, mobileListAction}: {
  summary: ReactNode; children: ReactNode; title: string; count: number; kind?: 'expense' | 'income' | 'company'; linkLabel?: string; linkedListHref?: string; mobileListAction?: ReactNode;
}) {
  const tr = useTranslations('records');
  const pathname = usePathname();
  const params = useSearchParams();
  const open = !linkedListHref && params.get('mobileList') === '1';
  const [mobile, setMobile] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLAnchorElement>(null);
  const previousOpen = useRef(open);
  const summaryScroll = useRef(0);
  const query = new URLSearchParams(params.toString());
  query.set('mobileList', '1');
  const href = `${pathname}?${query}`;

  useLayoutEffect(() => {
    const media = window.matchMedia('(max-width: 760px)');
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useLayoutEffect(() => {
    if (summaryRef.current) summaryRef.current.inert = mobile && open;
    if (listRef.current) listRef.current.inert = mobile && !open;
    if (mobile && previousOpen.current !== open) {
      window.scrollTo({top: open ? 0 : summaryScroll.current, behavior: 'instant'});
      (open ? listRef.current?.querySelector<HTMLButtonElement>('.mobile-record-close') : triggerRef.current)?.focus({preventScroll: true});
    }
    previousOpen.current = open;
    window.dispatchEvent(new Event('record-view-change'));
  }, [open, mobile]);

  function showList() {
    summaryScroll.current = window.scrollY;
    // Native history preserves the mounted records and supports browser Back.
    window.history.pushState(null, '', href);
  }

  return <div className="mobile-record-views" data-list-open={open} data-external-list={Boolean(linkedListHref)}>
    <div className="mobile-record-summary" ref={summaryRef}>
      {summary}
      <Link ref={triggerRef} className={`card month-report-record-link is-${kind} mobile-record-open`} href={linkedListHref ?? href}
        onClick={event => {
          if (linkedListHref) return;
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault(); showList();
        }}>
        <span>{linkLabel ?? tr('view', {v0: kind === 'income' ? tr('income6') : tr('expenses2')})} · {count}</span><strong aria-hidden="true">→</strong>
      </Link>
      {mobile && mobileListAction}
    </div>
    <div className="mobile-record-list-pane" aria-label={title} ref={listRef} onTransitionEnd={event => {
      if (event.target === event.currentTarget && event.propertyName === 'transform') window.dispatchEvent(new Event('record-view-change'));
    }}>
      {children}
    </div>
  </div>;
}

export function MobileRecordCloseButton() {
  const tr = useTranslations('records');
  const router = useRouter();
  const params = useSearchParams();
  const pathname = usePathname();
  const company = pathname === '/settings/company';
  const origin = company ? null : linkedListReturnHref(params.get('listReturnTo'), pathname);
  function closeList() {
    if (origin) {router.replace(origin); return;}
    const next = new URLSearchParams(window.location.search);
    next.delete('mobileList');
    window.history.replaceState(null, '', `${pathname}${next.size ? `?${next}` : ''}`);
  }
  return <button type="button" className="btn btn-neutral btn-icon-only modal-close-button mobile-record-close"
    aria-label={company ? tr('backToCompanyDetails') : origin === '/incomes/cash-register' ? tr('closeListAndReturnToCashRegister') : origin ? tr('closeListAndReturnToDetails') : tr('closeListAndReturnToSummary')} data-page-transition-back={origin || undefined} onClick={closeList}>
    <span className="btn-icon">×</span>
  </button>;
}
