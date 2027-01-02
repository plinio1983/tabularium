'use client';

import {useState} from 'react';
import {useTranslations} from 'next-intl';
import {FormField, SelectField} from '@/components/FormControls';
import type {SettingsRights} from '@/lib/access-profile';
import SettingsModal, {SettingsSection, type Action} from '../payment-credit/PaymentCreditModal';

type Category = {id: number; name: string; icon: string | null};
type Authority = {
  id: number; name: string; kind: string; defaultDescription: string | null;
  defaultExpenseCategoryId: number | null; iban: string | null; notes: string | null;
  isActive: boolean; isSystemDefault: boolean; usageCount: number; hasRecurring: boolean;
};
type Props = {
  rights: SettingsRights; authorities: Authority[]; categories: Category[];
  saveAction: Action; toggleAction: Action; deleteAction: Action;
};

export default function TaxAuthorityManager({rights, authorities, categories, saveAction, toggleAction, deleteAction}: Props) {
  const tr = useTranslations('settings');
  const kinds = [
    {value: 'FISCAL', label: tr('tax')}, {value: 'SOCIAL_SECURITY', label: tr('socialSecurity')},
    {value: 'INSURANCE', label: tr('insurance')}, {value: 'LOCAL', label: tr('localAuthority')},
    {value: 'COLLECTION', label: tr('taxCollection')}, {value: 'OTHER', label: tr('other')}
  ];
  const [dialog, setDialog] = useState<{mode: 'edit'; entry?: Authority} | {mode: 'remove'; entry: Authority} | null>(null);
  const close = () => setDialog(null);

  return <section className="card settings-entity-list-card">
    <div className="settings-entity-list-heading">
      <div>
        <h3>{tr('configuredAuthorities')}</h3>
        <p className="muted">{authorities.length} {tr('authorityCount', {count: authorities.length})}</p>
      </div>
      {rights.create && <button type="button" className="btn btn-lg btn-primary" aria-haspopup="dialog" onClick={() => setDialog({mode: 'edit'})}>
        <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span> {tr('newAuthority')}
      </button>}
    </div>
    <div className="settings-entity-list">{authorities.map(entry =>
      <article className={`settings-entity-item tax-authority-item${entry.isActive ? '' : ' is-archived'}`} key={entry.id}>
        <span className="settings-entity-icon" aria-hidden="true">🏛</span>
        <div className="settings-entity-copy">
          <strong>{entry.name}</strong>
          <span>{kinds.find(kind => kind.value === entry.kind)?.label ?? entry.kind} · {entry.usageCount} {tr('movementCount', {count: entry.usageCount})}
            {entry.hasRecurring && tr('recurringBadge')}{entry.isSystemDefault && tr('defaultBadge')}{!entry.isActive && tr('archivedBadge')}</span>
        </div>
        <div className="settings-entity-actions">
          {rights.archive && <form action={toggleAction}>
            <input type="hidden" name="id" value={entry.id}/>
            <button className="btn btn-lg btn-default" type="submit">{entry.isActive ? tr('archive') : tr('restore')}</button>
          </form>}
          {rights.remove && !entry.isSystemDefault && !entry.usageCount && !entry.hasRecurring &&
            <button className="btn btn-lg btn-danger" type="button" aria-haspopup="dialog" onClick={() => setDialog({mode: 'remove', entry})}>{tr('remove')}</button>}
          {rights.edit && <button className="btn btn-lg btn-primary" type="button" aria-haspopup="dialog" onClick={() => setDialog({mode: 'edit', entry})}>
            <span className="btn-icon" aria-hidden="true">✎</span> {tr('edit')}
          </button>}
        </div>
      </article>
    )}</div>
    {dialog?.mode === 'remove' && <SettingsModal title={tr('removeAuthorityTitle')} submitLabel={tr('remove')} action={deleteAction} onClose={close} danger>
      <input type="hidden" name="id" value={dialog.entry.id}/>
      <p>{tr('removeAuthority', {name: dialog.entry.name})}</p>
    </SettingsModal>}
    {dialog?.mode === 'edit' && <AuthorityForm entry={dialog.entry} categories={categories} kinds={kinds} action={saveAction} onClose={close}/>}
  </section>;
}

function AuthorityForm({entry, categories, kinds, action, onClose}: {
  entry?: Authority; categories: Category[]; kinds: {value: string; label: string}[]; action: Action; onClose: () => void;
}) {
  const tr = useTranslations('settings');
  const [kind, setKind] = useState(entry?.kind ?? 'FISCAL');
  const [category, setCategory] = useState(String(entry?.defaultExpenseCategoryId ?? ''));
  return <SettingsModal title={entry ? tr('editAuthority') : tr('newAuthority')} submitLabel={entry ? tr('saveChanges') : tr('addAuthority')} action={action} onClose={onClose}>
    {entry && <input type="hidden" name="id" value={entry.id}/>}
    <SettingsSection title={tr('authorityDetails')}>
      <FormField label={tr('authorityName')} icon="🏛" htmlFor="authority-name">
        <input id="authority-name" name="name" defaultValue={entry?.name ?? ''} placeholder={tr('eGAgenziaDelleEntrate')} maxLength={120} required/>
      </FormField>
      <SelectField label={tr('type')} name="kind" options={kinds} value={kind} onChange={setKind}/>
      <SelectField label={tr('defaultCategory')} name="defaultExpenseCategoryId" value={category} onChange={setCategory}
        options={[{value: '', label: tr('noDefaultCategory')}, ...categories.map(c => ({value: c.id, label: [c.icon, c.name].filter(Boolean).join(' ')}))]}/>
      <FormField label="IBAN" icon="▥" htmlFor="authority-iban">
        <input id="authority-iban" name="iban" defaultValue={entry?.iban ?? ''} placeholder={tr('eGIt60x0542811101000000123456')} maxLength={34}/>
      </FormField>
      <FormField className="full" label={tr('defaultDescription')} icon="▤" htmlFor="authority-description" hint={tr('suggestedWhenThisAuthorityIsSelectedFor')}>
        <input id="authority-description" name="defaultDescription" defaultValue={entry?.defaultDescription ?? ''} placeholder={tr('eGTaxAndContributionPayment')} maxLength={200}/>
      </FormField>
      <FormField className="full" label={tr('internalNotes')} icon="≡" htmlFor="authority-notes">
        <textarea id="authority-notes" name="notes" defaultValue={entry?.notes ?? ''} placeholder={tr('notesReferencesOrInternalInstructions')} rows={3}/>
      </FormField>
    </SettingsSection>
  </SettingsModal>;
}
