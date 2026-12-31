import {useTranslations} from 'next-intl';
import Link from 'next/link';
import type {ComponentProps} from 'react';

type Props = ComponentProps<typeof Link> & {size?: 'md' | 'lg'};

/** Navigation back to an explicit destination; desktop keeps the destination label. */
export default function BackTrigger({children, className = '', size = 'lg', ...props}: Props) {
  const t = useTranslations('common');
  const label = typeof children === 'string' ? children.trim() || t('back') : children ?? t('back');
  return <Link {...props} data-page-transition="backward"
    className={`btn btn-${size} btn-ghost back-trigger ${className}`}
    aria-label={props['aria-label'] ?? (typeof label === 'string' ? label : t('back'))}
    title={props.title ?? (typeof label === 'string' ? label : t('back'))}>
    <svg className="back-trigger-icon" width="28" height="28" viewBox="0 0 28 28" fill="none"
      stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M23 14H5M13 6l-8 8 8 8"/>
    </svg>
    <span className="back-trigger-label">{label}</span>
  </Link>;
}
