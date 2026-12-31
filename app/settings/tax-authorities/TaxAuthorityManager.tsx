'use client';

import {useTranslations} from 'next-intl';
import type {SettingsRights} from '@/lib/access-profile';

import {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';

type Action = (formData: FormData) => void | Promise<void>;
type Category = {id: number; name: string; icon: string | null};
type Authority = {
  id: number; name: string; kind: string; defaultDescription: string | null;
  defaultExpenseCategoryId: number | null; iban: string | null; notes: string | null;
  isActive: boolean; isSystemDefault: boolean; usageCount: number;
};
type Props = {rights:SettingsRights; authorities: Authority[]; categories: Category[]; saveAction: Action; toggleAction: Action};

export default function TaxAuthorityManager({rights,authorities, categories, saveAction, toggleAction}: Props) {
  const tr = useTranslations('settings');
  const kinds = [['FISCAL',tr('tax')],['SOCIAL_SECURITY',tr('socialSecurity')],['INSURANCE',tr('insurance')],['LOCAL',tr('localAuthority')],['COLLECTION',tr('taxCollection')],['OTHER',tr('other')]] as const;
  const [editing, setEditing] = useState<Authority | 'new' | null>(null);
  useEffect(() => {
    if (!editing) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setEditing(null); };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', close);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener('keydown', close); };
  }, [editing]);

  const current = editing === 'new' ? null : editing;
  const modal = editing ? createPortal(<div className="modal-backdrop app-form-modal tax-authority-modal-backdrop" role="presentation" onMouseDown={event => {
    if (event.target === event.currentTarget) setEditing(null);
  }}><section className="modal-card settings-form-modal tax-authority-modal" role="dialog" aria-modal="true" aria-labelledby="tax-authority-modal-title">
    <div className="toolbar-card modal-toolbar-card"><div><h2 id="tax-authority-modal-title">{current ? tr('editAuthority') : tr('newAuthority')}</h2><p className="muted">{current?.name ?? tr('addAPayeeForTaxesAndContributions')}</p></div><button className="btn btn-neutral btn-icon-only modal-close-button" type="button" aria-label={tr('close')} onClick={() => setEditing(null)}><span className="btn-icon">×</span></button></div>
    <form action={saveAction} className="card form app-record-form tax-authority-modal-form">
      {current ? <input type="hidden" name="id" value={current.id}/> : null}
      {current ? <input type="hidden" name="isActive" value={current.isActive ? 'on' : ''}/> : null}
      <label className="app-form-field"><span className="app-form-field-label"><span className="app-form-field-icon" aria-hidden="true">🏛</span><span>{tr('authorityName')}</span></span><input name="name" defaultValue={current?.name ?? ''} placeholder={tr('eGAgenziaDelleEntrate')} maxLength={120} required autoFocus/></label>
      <label className="app-form-field"><span className="app-form-field-label"><span className="app-form-field-icon" aria-hidden="true">◇</span><span>{tr('type')}</span></span><span className="app-select-control"><select name="kind" defaultValue={current?.kind ?? 'FISCAL'}>{kinds.map(([value,label]) => <option value={value} key={value}>{label}</option>)}</select><span className="app-select-caret" aria-hidden="true">⌄</span></span></label>
      <label className="app-form-field"><span className="app-form-field-label"><span className="app-form-field-icon" aria-hidden="true">◇</span><span>{tr('defaultCategory')}</span></span><span className="app-select-control"><select name="defaultExpenseCategoryId" defaultValue={current?.defaultExpenseCategoryId ?? ''}><option value="">{tr('noDefaultCategory')}</option>{categories.map(category => <option value={category.id} key={category.id}>{category.icon ?? ''} {category.name}</option>)}</select><span className="app-select-caret" aria-hidden="true">⌄</span></span></label>
      <label className="app-form-field"><span className="app-form-field-label"><span className="app-form-field-icon" aria-hidden="true">▥</span><span>IBAN</span></span><input name="iban" defaultValue={current?.iban ?? ''} placeholder={tr('eGIt60x0542811101000000123456')} maxLength={34}/></label>
      <label className="app-form-field full"><span className="app-form-field-label"><span className="app-form-field-icon" aria-hidden="true">▤</span><span>{tr('defaultDescription')}</span></span><input name="defaultDescription" defaultValue={current?.defaultDescription ?? ''} placeholder={tr('eGTaxAndContributionPayment')} maxLength={200}/><small>{tr('suggestedWhenThisAuthorityIsSelectedFor')}</small></label>
      <label className="app-form-field full"><span className="app-form-field-label"><span className="app-form-field-icon" aria-hidden="true">≡</span><span>{tr('internalNotes')}</span></span><textarea name="notes" defaultValue={current?.notes ?? ''} placeholder={tr('notesReferencesOrInternalInstructions')} rows={3}/></label>
      <footer className="actions-row full tax-authority-modal-actions"><button className="btn btn-lg btn-default" type="button" onClick={() => setEditing(null)}><span className="btn-icon">×</span> {tr('cancel')}</button><button className="btn btn-lg btn-primary" type="submit"><span className="btn-icon">✓</span> {current ? tr('saveChanges') : tr('addAuthority')}</button></footer>
    </form>
  </section></div>, document.body) : null;

  return <>
    {rights.create && <section className="card category-create-panel tax-authority-create-panel"><button type="button" className="category-create-toggle" onClick={() => setEditing('new')}><span className="category-create-toggle-copy"><span className="category-create-toggle-icon btn-icon" aria-hidden="true">🏛</span><span><strong>{tr('newTaxOrSocialSecurityAuthority')}</strong><small>{tr('addAPayeeToTheTaxExpense')}</small></span></span><span className="category-create-toggle-symbol btn-icon btn-icon-add" aria-hidden="true">＋</span></button></section>}
    <section className="card settings-entity-list-card tax-authority-list-card"><div className="settings-entity-list-heading"><div><h3>{tr('configuredAuthorities')}</h3><p className="muted">{authorities.length} {tr('authorityCount', {count: authorities.length})}</p></div></div>
      <div className="settings-entity-list">{authorities.map(authority => <article className={`settings-entity-item tax-authority-item${authority.isActive ? '' : ' is-archived'}`} key={authority.id}>
        <span className="settings-entity-icon" aria-hidden="true">🏛</span><div className="settings-entity-copy"><strong>{authority.name}</strong><span>{kinds.find(([value]) => value === authority.kind)?.[1] ?? authority.kind} · {authority.usageCount} {tr('movementCount', {count: authority.usageCount})}{authority.isSystemDefault ? tr('defaultBadge') : ''}{!authority.isActive ? tr('archivedBadge') : ''}</span></div>
        <div className="settings-entity-actions">{rights.remove && <form action={toggleAction}><input type="hidden" name="id" value={authority.id}/><button className="btn btn-xs btn-default" type="submit"><span className="btn-icon" aria-hidden="true">{authority.isActive ? '▣' : '↥'}</span> {authority.isActive ? tr('archive') : tr('restore')}</button></form>}{rights.edit && <button className="btn btn-xs btn-primary" type="button" onClick={() => setEditing(authority)}><span className="btn-icon" aria-hidden="true">✎</span> {tr('edit')}</button>}</div>
      </article>)}</div>
    </section>{modal}
  </>;
}
