'use client';

import {useTranslations} from 'next-intl';

import {useRef} from 'react';

type Props = {
  years: string[];
  value: string;
  allowReselect?: boolean;
  onChange: (year: string) => void;
};

export default function YearDropdown({years, value, allowReselect, onChange}: Props) {
  const t = useTranslations('navigation');
  const menu = useRef<HTMLDetailsElement>(null);

  return <details ref={menu} data-dismiss-menu className="quick-year-menu"
    onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
    }}
    onToggle={event => {
      if (event.currentTarget.open) {
        const panel = event.currentTarget.querySelector<HTMLElement>('.detail-actions-menu-panel');
        const active = panel?.querySelector<HTMLElement>('[aria-pressed=true]');
        if (panel && active) panel.scrollTop = active.offsetTop - (panel.clientHeight - active.offsetHeight) / 2;
      }
    }}>
    <summary className="option-picker-trigger" aria-label={`${t('year')}: ${value}`}>
      <span className="option-picker-value">{value}</span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </summary>
    <div className="detail-actions-menu-panel">
      {years.map(year => <button key={year} type="button" aria-pressed={year === value}
        className={`btn btn-lg${year === value ? ' btn-active' : ''}`}
        onClick={() => {
          if (menu.current) {
            menu.current.open = false;
            menu.current.querySelector('summary')?.focus({preventScroll: true});
          }
          if (allowReselect || year !== value) onChange(year);
        }}>{year}</button>)}
    </div>
  </details>;
}
