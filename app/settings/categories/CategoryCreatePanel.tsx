'use client';

import {useTranslations} from 'next-intl';
import {useState} from 'react';
import ExpenseCategoryFormModal from './ExpenseCategoryFormModal';

type Props = {action: (formData: FormData) => void | Promise<void>; iconOptions: readonly string[]};

export default function CategoryCreatePanel({action, iconOptions}: Props) {
  const tr = useTranslations('settings');
  const [isOpen, setIsOpen] = useState(false);
  return <>
    <section className="card category-create-panel">
      <button type="button" className="category-create-toggle" aria-haspopup="dialog" aria-expanded={isOpen} onClick={() => setIsOpen(true)}>
        <span className="category-create-toggle-copy">
          <span className="category-create-toggle-icon btn-icon btn-icon-add" aria-hidden="true">＋</span>
          <span><strong>{tr('newCategory')}</strong><small>{tr('addACategoryToExpenseForms')}</small></span>
        </span>
        <span className="category-create-toggle-state btn-icon" aria-hidden="true">＋</span>
      </button>
    </section>
    {isOpen ? <ExpenseCategoryFormModal action={action} iconOptions={iconOptions} onClose={() => setIsOpen(false)}/> : null}
  </>;
}
