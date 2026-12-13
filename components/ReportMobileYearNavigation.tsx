'use client';

import Link from 'next/link';
import {useEffect, useLayoutEffect, useRef, useState} from 'react';

type Option = {year: number; href: string};

export default function ReportMobileYearNavigation({options, year}: {options: Option[]; year: number}) {
  const menu = useRef<HTMLDetailsElement>(null);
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
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) menu.current.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && menu.current?.open) {
        menu.current.open = false;
        menu.current.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  if (!options.length) return null;
  return <nav ref={controls} className="report-mobile-year-controls" aria-label="Anno del report">
    <span ref={label} className={`report-mobile-year-label${showLabel ? '' : ' is-hidden'}`} aria-hidden={!showLabel}>ANNO</span>
    <div className="report-mobile-year-buttons">{options.slice(0, 3).map((option, index) => <Link
      key={option.year} href={option.href} scroll={false} aria-current={option.year === year ? 'page' : undefined}
      className={`btn btn-lg btn-main btn-action${option.year === year ? ' btn-active' : ''}${index === 2 ? ' report-mobile-year-third' : ''}`}>{option.year}</Link>)}</div>
    {options.length > 2 && <details ref={menu} className={`report-mobile-year-menu${options.length === 3 ? ' report-year-menu-narrow-only' : ''}`}>
      <summary className="btn btn-lg btn-ghost" aria-label="Altri anni" title="Altri anni">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </summary>
      <div className="detail-actions-menu-panel" onClick={event => {
        if ((event.target as Element).closest('a') && menu.current) menu.current.open = false;
      }}>{options.slice(2).map((option, index) => <Link key={option.year} href={option.href} scroll={false}
        className={`btn btn-md${index === 0 ? ' report-year-menu-third' : ''}`}
        aria-current={option.year === year ? 'page' : undefined}>{option.year}</Link>)}</div>
    </details>}
  </nav>;
}
