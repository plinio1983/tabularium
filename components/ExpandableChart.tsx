'use client';

import {useTranslations} from 'next-intl';
import {createContext, useContext, type ReactNode, useLayoutEffect, useRef, type ComponentPropsWithoutRef} from 'react';
import {createPortal} from 'react-dom';
import {ChartViewer, titles, type ChartKind} from './ReportChartViewer';

function ExpandButton({label, onOpen}: {label: string; onOpen: (button: HTMLButtonElement) => void}) {
  return <button className="chart-expand-action hidden-sm-up" type="button" aria-haspopup="dialog"
    onClick={event => onOpen(event.currentTarget)}>
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M1 6V1h5m4 0h5v5m0 4v5h-5m-4 0H1v-5"/>
    </svg>
    {label}
  </button>;
}

export const ChartExpanded = createContext(false);
const ExpandAction = createContext<ReactNode>(null);

export function ChartLabel({children, expanded}: {children: string; expanded: string}) {
  return <span>{useContext(ChartExpanded) ? expanded : children}</span>;
}

export function ChartTitle({children, presentation = false}: {children: ReactNode; presentation?: boolean}) {
  const t = useTranslations('analytics');
  const viewer = useContext(ChartViewer);
  const expand = useContext(ExpandAction);
  const action = presentation ? viewer?.present && <ExpandButton label={t('presentation')} onOpen={viewer.present}/> : expand;
  if (!action) return <>{children}</>;
  return <div className="chart-title-row">{children}{action}</div>;
}

type Props = ComponentPropsWithoutRef<'section'> & {
  enabled?: boolean;
  chart: ChartKind | ChartKind[];
  presentation?: ReactNode;
  showTitle?: boolean;
  slideClassName?: string;
};

export default function ExpandableChart({enabled = true, chart, children, presentation, showTitle, slideClassName, ...props}: Props) {
  const t = useTranslations('analytics');
  const section = useRef<HTMLElement>(null);
  const viewer = useContext(ChartViewer);
  const current = viewer?.active;
  const expanded = current && (Array.isArray(chart) ? chart.includes(current) : current === chart);
  const register = viewer?.register;
  // Keep the receipt filter available if all receipts disappear while viewing it.
  const available = enabled || !!expanded;
  useLayoutEffect(() => {
    const node = section.current;
    if (!available || !register || !node) return;
    const kinds = Array.isArray(chart) ? chart : [chart];
    const remove = kinds.map(kind => register({kind, section: node}));
    return () => remove.forEach(unregister => unregister());
  }, [available, register, chart]);

  const slide = useRef<HTMLDivElement>(null);
  const scroll = useRef<{inline?: number; expanded?: number}>({});
  useLayoutEffect(() => {
    const root = expanded ? slide.current : section.current;
    const area = root?.querySelector('.income-channel-trend-scroll, .quarter-report-scroll');
    if (!area) return;
    const key = expanded ? 'expanded' : 'inline';
    const offset = scroll.current[key];
    if (offset !== undefined) area.scrollLeft = offset;
    return () => {scroll.current[key] = area.scrollLeft;};
  }, [expanded, viewer?.target]);

  const action = enabled && viewer ? <ExpandButton label={t('enlarge')}
    onOpen={() => viewer.open(Array.isArray(chart) ? chart[0] : chart)}/> : null;

  return <section {...props} ref={section} tabIndex={-1}>
    {(!expanded || presentation !== undefined) && <ExpandAction.Provider value={action}>{children}</ExpandAction.Provider>}
    {expanded && viewer?.target && createPortal(
      <ChartExpanded.Provider value={true}>
        <div ref={slide} className={slideClassName ? 'report-chart-slide ' + slideClassName : 'report-chart-slide'} data-chart={current}>
          {showTitle && <h2>{t(titles[current])}</h2>}
          {presentation ?? children}
        </div>
      </ChartExpanded.Provider>, viewer.target
    )}
  </section>;
}
