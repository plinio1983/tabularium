'use client';

import {useEffect, useRef, type RefObject} from 'react';
import {menuDismissEvent} from '@/lib/menu-dismiss';

export function useMenuDismiss(root: RefObject<HTMLElement | null>, onDismiss: () => void) {
  const callback = useRef(onDismiss);
  callback.current = onDismiss;
  useEffect(() => {
    const element = root.current;
    const dismiss = () => callback.current();
    element?.addEventListener(menuDismissEvent, dismiss);
    return () => element?.removeEventListener(menuDismissEvent, dismiss);
  }, [root]);
}
