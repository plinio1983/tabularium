'use client';

import {useRef, type ReactNode} from 'react';

export default function RecurringDetailActionsMenu({children}: {children: ReactNode}) {
  const menuRef = useRef<HTMLDetailsElement>(null);

  return <details data-dismiss-menu ref={menuRef} className="recurring-detail-actions-menu">{children}</details>;
}
