'use client';

import {useTranslations} from 'next-intl';
import type {SettingsRights} from '@/lib/access-profile';

import {useState} from 'react';
import ExpenseCategoryFormModal from '../ExpenseCategoryFormModal';
import CategoryDeleteForm from '../CategoryDeleteForm';

type Action = (formData: FormData) => void | Promise<void>;

type Category = {
  id: number;
  name: string;
  code: string;
  icon: string | null;
  usageCount: number;
  protected: boolean;
};

type Props = {
  rights:SettingsRights;
  categories: Category[];
  iconOptions: readonly string[];
  updateAction: Action;
  deleteAction: Action;
};

export default function ExpenseCategoryList({rights,categories, iconOptions, updateAction, deleteAction}: Props) {
  const tr = useTranslations('settings');
  const [editing, setEditing] = useState<Category | null>(null);

  return <>
    <section className="card settings-entity-list-card" aria-label={tr('expenseCategories')}>
      <div className="settings-entity-list-heading">
        <div>
          <h3>{tr('configuredCategories')}</h3>
          <p className="muted">{categories.length} {tr('categoryCount', {count: categories.length})}</p>
        </div>
      </div>
      {categories.length ? <div className="settings-entity-list">
        {categories.map(category => <article className="settings-entity-item" key={category.id}>
          <span className="settings-entity-icon" aria-hidden="true">{category.icon || '•'}</span>
          <div className="settings-entity-copy">
            <strong>{category.name}</strong>
            <span><b>{category.code}</b> · {category.usageCount} {tr('movementCount', {count: category.usageCount})} {category.protected ? tr('protectedCategory') : ''}</span>
          </div>
          <div className="settings-entity-actions">
            {rights.remove && !category.protected ? <CategoryDeleteForm id={category.id} name={category.name} action={deleteAction}/> : null}
            {rights.edit && <button className="btn btn-xs btn-primary" type="button" onClick={() => setEditing(category)}>
              <span className="btn-icon" aria-hidden="true">✎</span> {tr('edit')}
            </button>}
          </div>
        </article>)}
      </div> : <p className="muted">{tr('noCategoriesConfigured')}</p>}
    </section>

    {editing ? <ExpenseCategoryFormModal category={editing} action={updateAction} iconOptions={iconOptions} onClose={() => setEditing(null)}/> : null}
  </>;
}
