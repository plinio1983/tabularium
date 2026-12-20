'use client';

import {useLayoutEffect, useRef} from 'react';

/** Start at the right edge, leaving manual scrolling alone until the period changes. */
export function useRecentChartScroll(periodKey: string) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.scrollLeft = element.scrollWidth - element.clientWidth;
  }, [periodKey]);
  return ref;
}
