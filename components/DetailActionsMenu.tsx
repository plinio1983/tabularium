'use client';

import {useTranslations} from 'next-intl';
import {useRef, type ReactNode} from 'react';

export default function DetailActionsMenu({children, label, desktop = false}: {children: ReactNode; label?: string; desktop?: boolean}) {
  const t = useTranslations('common');
  const menuRef = useRef<HTMLDetailsElement>(null);

  return <details data-dismiss-menu ref={menuRef} className={`detail-actions-menu${desktop ? " detail-actions-menu-desktop" : ""}`}>
    <summary className={label ? 'btn btn-lg btn-default' : 'btn btn-lg btn-ghost'} aria-label={t('detailActions')}>
      <span className="btn-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></span>{label}
    </summary>
    <div className="detail-actions-menu-panel" onClick={event => {
      const action = event.target instanceof Element ? event.target.closest('button, a') : null;
      if (!action || action.matches(':disabled, [aria-disabled="true"]')) return;
      // Let delegated action handlers and native form submissions run first.
      window.setTimeout(() => {if (menuRef.current) menuRef.current.open = false;}, 0);
    }}>{children}</div>
  </details>;
}
