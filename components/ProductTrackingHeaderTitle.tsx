'use client';

import {useTranslations} from 'next-intl';

import {useLayoutEffect, useRef, useState} from 'react';

export default function ProductTrackingHeaderTitle() {
  const t = useTranslations('navigation');
  const measure = useRef<HTMLSpanElement>(null);
  const [full, setFull] = useState(false);
  useLayoutEffect(() => {
    const text = measure.current;
    const container = text?.closest('.product-tracking-mobile-header-actions');
    if (!text || !container) return;
    const fit = () => setFull(text.getBoundingClientRect().width <= container.clientWidth);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    observer.observe(text);
    return () => observer.disconnect();
  }, []);
  return <div className="info-title-row"><h2 className="product-tracking-header-title">
    <span ref={measure} className="product-tracking-header-title-measure" aria-hidden="true">{t('products')}</span>
    {full ? t('products') : t('tracking')}
  </h2></div>;
}
