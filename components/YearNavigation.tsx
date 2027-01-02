'use client';

import {useAccountingYear} from './AccountingYear';
import {useTranslations} from 'next-intl';

import Link from 'next/link';
import {useLayoutEffect, useRef, useState} from 'react';

type Option = {year: number; href: string};

type Props = {options: Option[]; year: number; currentYear?: number};

export default function YearNavigation({options, year, currentYear}: Props) {
  const t = useTranslations('navigation');
  const menu = useRef<HTMLDetailsElement>(null);
  const {navigate} = useAccountingYear();
  const choose = (option: Option) => (event: {preventDefault: () => void}) => {
    event.preventDefault();
    if (menu.current) menu.current.open = false;
    navigate(option.year, option.href);
  };
  const controls = useRef<HTMLElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const [showLabel, setShowLabel] = useState(false);
  useLayoutEffect(() => {
    const root = controls.current;
    const caption = label.current;
    const parent = root?.parentElement;
    if (!root || !caption || !parent) return;
    const fit = () => {
      const widths = Array.from(root.children).filter(child => child !== caption)
        .map(child => child.getBoundingClientRect().width).filter(width => width > 0);
      const gap = parseFloat(getComputedStyle(root).columnGap) || 0;
      const required = caption.getBoundingClientRect().width + widths.reduce((sum, width) => sum + width, 0) + gap * widths.length;
      setShowLabel(required <= parent.clientWidth);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(parent);
    Array.from(root.children).forEach(child => observer.observe(child));
    return () => observer.disconnect();
  }, [options]);
  if (!options.length) return null;
  // Reports use the most recent available years. Dashboard slots follow the calendar.
  const dashboard = currentYear !== undefined;
  const slot = (option: Option, index: number) => dashboard ? currentYear - option.year : index;
  const buttons = options.filter((option, index) => slot(option, index) < 3);
  const overflow = options.filter((option, index) => slot(option, index) >= 2);
  const third = options.find((option, index) => slot(option, index) === 2);
  const narrowOnly = overflow.length === 1 && overflow[0] === third;
  const selected = overflow.some(option => option.year === year);
  const activeClass = selected ? (third?.year === year ? ' is-active-narrow' : ' is-active') : ' btn-ghost';
  return <nav ref={controls} className="report-mobile-year-controls" aria-label={dashboard ? t('dashboardYear') : t('reportYear')}>
    <span ref={label} className={`report-mobile-year-label${showLabel ? '' : ' is-hidden'}`} aria-hidden={!showLabel}>
      {dashboard ? t('taxYear') : t('year').toUpperCase()}
    </span>
    <div className="report-mobile-year-buttons">{buttons.map(option => <Link
      key={option.year} href={option.href} scroll={false} aria-current={option.year === year ? 'page' : undefined}
      onNavigate={choose(option)}
      className={`btn btn-lg btn-main btn-action${option.year === year ? ' btn-active' : ''}${option === third ? ' report-mobile-year-third' : ''}`}>{option.year}</Link>)}</div>
    {overflow.length > 0 && <details data-dismiss-menu ref={menu} className={`report-mobile-year-menu${narrowOnly ? ' report-year-menu-narrow-only' : ''}`}>
      <summary className={`btn btn-lg${activeClass}`} title={t('moreYears')}>
        <span className="sr-only">{t('moreYears')}</span>
        {selected && <span className="selected-year">{year}</span>}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </summary>
      <div className="detail-actions-menu-panel" onClick={event => {
        if ((event.target as Element).closest('a') && menu.current) menu.current.open = false;
      }}>{overflow.map(option => <Link key={option.year} href={option.href} scroll={false}
        className={`btn btn-lg${option === third ? ' report-year-menu-third' : ''}`}
        onNavigate={choose(option)}
        aria-current={option.year === year ? 'page' : undefined}>{option.year}</Link>)}</div>
    </details>}
  </nav>;
}

export function ReportYearLink({year, children}: {year: number; children: React.ReactNode}) {
  const {navigate} = useAccountingYear();
  const href = `/months/${year}/1?mode=vat&period=year`;
  return <Link href={href} onNavigate={event => {
    event.preventDefault();
    navigate(year, href);
  }}>{children}</Link>;
}
