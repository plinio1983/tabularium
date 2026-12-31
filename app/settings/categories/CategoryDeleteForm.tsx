'use client';

import {useTranslations} from 'next-intl';
type Props = {
  id: number;
  name: string;
  action: (formData: FormData) => void;
};

export default function CategoryDeleteForm({ id, name, action }: Props) {
  const tr = useTranslations('settings');
  return <form
    action={action}
    className="category-settings-delete-form"
    onSubmit={(event) => {
      if (!window.confirm(tr('removeTheCategoryLinkedExpensesWillHave', {v0: name}))) {
        event.preventDefault();
      }
    }}
  >
    <input type="hidden" name="id" value={id} />
    <button type="submit" className="btn btn-xs btn-danger">{tr('remove')}</button>
  </form>;
}
