'use client';

import {createContext, useContext, type ReactNode, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef} from 'react';

export function ChartCloseButton() {
  return <button type="button" className="btn btn-neutral btn-icon-only modal-close-button" aria-label="Chiudi"
    onClick={event => event.currentTarget.closest('dialog')?.close()}>
    <span className="btn-icon" aria-hidden="true">×</span>
  </button>;
}

export function ExpandIcon() {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d="M1 6V1h5m4 0h5v5m0 4v5h-5m-4 0H1v-5"/>
  </svg>;
}

export const ChartExpanded = createContext(false);
const ExpandAction = createContext<ReactNode>(null);

export function ChartTitle({children}: {children: ReactNode}) {
  const action = useContext(ExpandAction);
  if (!action) return <>{children}</>;
  return <div className="chart-title-row">{children}{action}</div>;
}

type Props = ComponentPropsWithoutRef<'section'> & {enabled?: boolean};

export default function ExpandableChart({enabled = true, children, ...props}: Props) {
  const section = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const snapshot = useRef<{scrollLeft?: number; details: boolean[]} | null>(null);
  const scrollArea = () => section.current?.querySelector('.income-channel-trend-scroll');

  useLayoutEffect(() => {
    if (height !== null) dialog.current?.showModal();
    const previous = snapshot.current;
    if (!previous) return;
    if (height === null) trigger.current?.focus({preventScroll: true});
    section.current?.querySelectorAll('details').forEach((detail, i) => {
      detail.open = previous.details[i] ?? false;
    });
    const area = scrollArea();
    if (area && previous.scrollLeft !== undefined) area.scrollLeft = previous.scrollLeft;
    snapshot.current = null;
  }, [height]);

  function rememberView() {
    snapshot.current = {
      scrollLeft: scrollArea()?.scrollLeft,
      details: Array.from(section.current!.querySelectorAll('details'), detail => detail.open),
    };
  }

  if (!enabled) return <section {...props}>{children}</section>;

  const action = <button ref={trigger} className="chart-expand-action hidden-sm-up" type="button" aria-haspopup="dialog" onClick={() => {
    rememberView();
    setHeight(section.current!.getBoundingClientRect().height);
  }}><ExpandIcon/>Ingrandisci</button>;

  return <section {...props} ref={section} style={height === null ? undefined : {height, alignContent: 'start'}}>
    {height === null ? <ExpandAction.Provider value={action}>{children}</ExpandAction.Provider> : <dialog className="report-chart-dialog" ref={dialog}
      aria-label={props['aria-label']} aria-labelledby={props['aria-labelledby']} onClose={() => {
        rememberView();
        setHeight(null);
      }}>
      <div className="chart-dialog-actions">
        <ChartCloseButton/>
      </div>
      <ChartExpanded.Provider value={true}>{children}</ChartExpanded.Provider>
    </dialog>}
  </section>;
}
