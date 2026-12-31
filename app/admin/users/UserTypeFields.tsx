'use client';

import {useState} from 'react';

export default function UserTypeFields({adminLabel, adminHint, workspaceLabel, placeholder}: {
  adminLabel: string; adminHint: string; workspaceLabel: string; placeholder: string;
}) {
  const [admin, setAdmin] = useState(false);
  return <>
    <label className="switch-toggle-field">
      <span>{adminLabel}</span>
      <span className="switch">
        <input name="isSystemAdmin" type="checkbox" checked={admin} onChange={event => setAdmin(event.target.checked)} />
        <span className="slider" />
      </span>
    </label>
    {admin && <p className="muted">{adminHint}</p>}
    <label hidden={admin} style={admin ? {display:'none'} : undefined}>
      {workspaceLabel}<input name="workspaceName" disabled={admin} placeholder={placeholder} />
    </label>
  </>;
}
