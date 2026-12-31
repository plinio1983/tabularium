'use client';

import {useTranslations} from 'next-intl';
import {Children, cloneElement, createContext, useContext, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode} from 'react';
import ReceiptDisclosureIndicator from '@/components/ReceiptDisclosureIndicator';
import {animateReceiptLayout, captureReceiptLayout, type ReceiptLayout} from '@/lib/receipt-expansion-motion';

const GroupContext = createContext<{expanded: boolean; toggle: () => void; id: string} | null>(null);

export function DesktopReceiptDescription({children}: {children: ReactNode}) {
  const tr = useTranslations('records');
  const group = useContext(GroupContext);
  if (!group) return <>{children}</>;
  return <a className="receipt-description-link" href={`#${group.id}`} aria-expanded={group.expanded}
    title={group.expanded ? tr('groupReceipts') : tr('expandReceipts2')}
    onClick={event => {event.preventDefault(); event.stopPropagation(); group.toggle();}}>
    <span className="receipt-disclosure-label">{children}</span><ReceiptDisclosureIndicator expanded={group.expanded} className="receipt-description-arrow"/>
  </a>;
}

type Row = ReactElement<React.ComponentPropsWithRef<'tr'>>;

export default function DesktopReceiptGroup({groupKey, storageKey, summary, children}: {
  groupKey: string; storageKey: string; summary: Row; children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const anchor = useRef<HTMLTableRowElement>(null);
  const before = useRef<ReceiptLayout | null>(null);
  const id = `receipt-group-${groupKey}`;
  useLayoutEffect(() => {
    const restore = () => {
      try {setExpanded(JSON.parse(sessionStorage.getItem(storageKey) || '[]').includes(groupKey));} catch {setExpanded(false);}
    };
    restore();
    window.addEventListener('income-receipts:expand', restore);
    return () => window.removeEventListener('income-receipts:expand', restore);
  }, [groupKey, storageKey]);
  useLayoutEffect(() => {
    const snapshot = before.current;
    before.current = null;
    const body = anchor.current?.closest('tbody') ?? null;
    animateReceiptLayout(body, snapshot);
    if (snapshot) {
      const row = expanded
        ? Array.from(body?.querySelectorAll<HTMLTableRowElement>('tr[data-receipt-member]') ?? []).find(member => member.dataset.receiptMember === groupKey)
        : anchor.current;
      row?.querySelector<HTMLElement>('.receipt-description-link')?.focus({preventScroll: true});
      window.dispatchEvent(new Event('record-view-change'));
    }
  }, [expanded]);
  function toggle() {
    before.current = captureReceiptLayout(anchor.current?.closest('tbody') ?? null);
    let saved = false;
    try {
      const keys = new Set<string>(JSON.parse(sessionStorage.getItem(storageKey) || '[]'));
      if (expanded) keys.delete(groupKey); else keys.add(groupKey);
      sessionStorage.setItem(storageKey, JSON.stringify([...keys]));
      saved = true;
    } catch { /* The in-memory interaction also works when storage is disabled. */ }
    setExpanded(!expanded);
    if (saved) window.dispatchEvent(new Event('income-receipts:expand'));
  }
  return <GroupContext.Provider value={{expanded, toggle, id}}>
    {cloneElement(summary, {id, ref: anchor, hidden: expanded, 'data-receipt-group': groupKey} as React.ComponentPropsWithRef<'tr'>)}
    {Children.map(children, child => cloneElement(child as Row, {hidden: !expanded, 'data-receipt-member': groupKey} as React.ComponentPropsWithRef<'tr'>))}
  </GroupContext.Provider>;
}
