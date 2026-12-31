'use client';

import {useTranslations} from 'next-intl';
import type {SettingsRights} from '@/lib/access-profile';

import {useEffect, useState} from 'react';
import IncomeEntityDeleteForm from './IncomeEntityDeleteForm';

type Channel = {
  id: number;
  name: string;
  icon: string | null;
  sortOrder: number;
  isDefault?: boolean;
  isFallback?: boolean;
  _count: {incomes: number};
};

type Props = {
  rights:SettingsRights;
  channels: Channel[];
  iconOptions: readonly string[];
  updateAction: (formData: FormData) => void;
  deleteAction: (formData: FormData) => void;
};

export default function IncomeSalesChannelGrid({rights,channels, iconOptions, updateAction, deleteAction}: Props) {
  const tr = useTranslations('settings');
  const [editing, setEditing] = useState<Channel | null>(null);

  useEffect(() => {
    if (!editing) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEditing(null);
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [editing]);

  return <>
    <section className="card settings-entity-list-card sales-channel-list-card">
      <div className="settings-entity-list-heading"><div><h3>{tr('configuredChannels')}</h3><p className="muted">{channels.length} {tr('channelCount', {count: channels.length})}</p></div></div>
      <div className="settings-entity-list">
      {channels.map(channel => <article className="settings-entity-item" key={channel.id}>
        <span className="settings-entity-icon" aria-hidden="true">{channel.icon || '•'}</span>
        <div className="settings-entity-copy">
          <strong>{channel.name} {channel.isDefault ? <span className="badge">{tr('preselected')}</span> : null} {channel.isFallback ? <span className="badge tone-neutral">{tr('fallback')}</span> : null}</strong>
          <span>{tr('order')} {channel.sortOrder} · {channel._count.incomes} {channel._count.incomes === 1 ? tr('incomeEntry') : tr('incomeEntries')}</span>
        </div>
        <div className="settings-entity-actions">
          {rights.remove && (!channel.isFallback
            ? <IncomeEntityDeleteForm id={channel.id} kind="channel" name={channel.name} action={deleteAction}/>
            : <button className="btn btn-lg btn-danger" type="button" disabled>{tr('remove')}</button>)}
          {rights.edit && <button className="btn btn-lg btn-primary" type="button" onClick={() => setEditing(channel)}>
            <span className="btn-icon">✎</span> {tr('edit')}
          </button>}
        </div>
      </article>)}
      </div>
    </section>

    {editing ? <div
      className="modal-backdrop app-form-modal sales-channel-edit-backdrop"
      role="presentation"
      onMouseDown={() => setEditing(null)}
    >
      <section
        className="modal-card settings-form-modal sales-channel-edit-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sales-channel-edit-title"
        onMouseDown={event => event.stopPropagation()}
      >
        <div className="toolbar-card modal-toolbar-card">
          <div>
            <h3 id="sales-channel-edit-title">{tr('editSalesChannel')}</h3>
            <p className="muted">{tr('updateTheNameIconAndPositionIn')}</p>
          </div>
          <button className="btn btn-neutral btn-icon-only modal-close-button" type="button" aria-label={tr('close')} onClick={() => setEditing(null)}><span className="btn-icon">×</span></button>
        </div>
        <form action={updateAction} className="form app-record-form sales-channel-edit-form">
          <input type="hidden" name="id" value={editing.id}/>
          <input type="hidden" name="kind" value="channel"/>
          <div className="app-form-field span-2"><label className="app-form-field-label">{tr('name')}</label><input name="name" defaultValue={editing.name} maxLength={80} required autoFocus/></div>
          <div className="app-form-field"><label className="app-form-field-label">{tr('icon')}</label>
            <select name="icon" defaultValue={editing.icon ?? ''}>
              <option value="">{tr('none')}</option>
              {iconOptions.map(icon => <option key={icon} value={icon}>{icon}</option>)}
            </select>
          </div>
          <label className="app-form-field">{tr('dropdownOrder')}
            <input name="sortOrder" type="number" min="0" max="9999" step="1" defaultValue={editing.sortOrder}/>
          </label>
          {!editing.isFallback ? <label className="span-2 sales-channel-default-field">
            <input name="isDefault" type="checkbox" defaultChecked={editing.isDefault}/>
            <span>{tr('preselectThisChannelForNewIncomeEntries')}</span>
          </label> : <p className="muted span-2">{tr('thisFallbackChannelIsUsedOnlyWhen')}</p>}
          <div className="actions-row span-2 sales-channel-edit-actions">
            <button className="btn btn-lg btn-default" type="button" onClick={() => setEditing(null)}>{tr('cancel')}</button>
            <button className="btn btn-lg btn-primary" type="submit"><span className="btn-icon">✓</span> {tr('saveChanges')}</button>
          </div>
        </form>
      </section>
    </div> : null}
  </>;
}
