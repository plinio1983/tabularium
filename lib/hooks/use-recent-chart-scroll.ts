'use client';

import {useEffect, useRef} from 'react';

/** Start chronological charts at their newest edge on small screens. */
export function useRecentChartScroll(periodKey: string) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!window.matchMedia('(max-width: 760px)').matches) return;
    const frame = requestAnimationFrame(() => {
      const element = ref.current;
      if (element) element.scrollLeft = element.scrollWidth - element.clientWidth;
    });
    return () => cancelAnimationFrame(frame);
  }, [periodKey]);
  return ref;
}
