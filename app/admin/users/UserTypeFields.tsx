'use client';

import {useState} from 'react';

export default function UserTypeFields() {
  const [admin, setAdmin] = useState(false);
  return <>
    <label className="switch-toggle-field">
      <span>Amministratore di sistema</span>
      <span className="switch">
        <input name="isSystemAdmin" type="checkbox" checked={admin} onChange={event => setAdmin(event.target.checked)} />
        <span className="slider" />
      </span>
    </label>
    {admin && <p className="muted">Accesso solo alla console amministrativa. Nessun workspace associato.</p>}
    <label hidden={admin} style={admin ? {display:'none'} : undefined}>
      Nome workspace<input name="workspaceName" disabled={admin} placeholder="Workspace utente" />
    </label>
  </>;
}
