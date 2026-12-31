'use client';

import {useTranslations} from 'next-intl';
import { useState } from 'react';
import type { ReactNode } from 'react';

type DeleteActionButtonProps = {
  action: string;
  method?: 'POST' | 'DELETE';
  confirmMessage: string;
  title?: string;
  ariaLabel?: string;
  className?: string;
  children?: ReactNode;
};

export default function DeleteActionButton({
  action,
  method = 'POST',
  confirmMessage,
  title,
  ariaLabel,
  className = 'btn btn-xs btn-danger icon-action',
  children = <span className="btn-icon">🗑️</span>
}: DeleteActionButtonProps) {
  const t = useTranslations('common');
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleClick() {
    if (isDeleting) return;
    const confirmed = window.confirm(confirmMessage);
    if (!confirmed) return;

    setIsDeleting(true);
    try {
      const formData = new FormData();
      formData.set('_action', 'delete');
      const response = await fetch(action, {
        method,
        body: method === 'POST' ? formData : undefined,
        redirect: method === 'DELETE' ? 'error' : 'follow',
      });

      if (response.redirected && response.url) {
        window.location.assign(response.url);
        return;
      }

      if (response.ok) {
        window.location.reload();
        return;
      }

      alert(t('deleteFailed'));
      setIsDeleting(false);
    } catch (error) {
      console.error(error);
      alert(t('deleteError'));
      setIsDeleting(false);
    }
  }

  return (
    <button
      type="button"
      title={title ?? t('delete')}
      aria-label={ariaLabel ?? t('delete')}
      className={className}
      onClick={handleClick}
      disabled={isDeleting}
    >
      {isDeleting ? <span className="btn-icon">…</span> : children}
    </button>
  );
}
