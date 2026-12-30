'use client';

import {Fragment,useState, type ReactNode} from 'react';
import {FormField,SelectField} from '@/components/FormControls';
import InfoHint from '@/components/InfoHint';
import SettingsModal,{SettingsSection} from '../payment-credit/PaymentCreditModal';
import {grants,grantKeys,requiresView,type Grant} from '@/lib/access-profile';
import {assignProfile,saveProfile} from './actions';

type Profile = {id:number; name:string; permissions:string[]};
type CountedProfile = Profile & {count:number};
type Company = {id:number; name:string};
type Member = {
  id:number; name:string; email:string; role:string; profileId:number|null; companyIds:number[];
  protected:boolean; self:boolean; active:boolean; pending:boolean;
};
type Data = {profiles:Profile[]; members:Member[]; companies:Company[]};
type Editor = {kind:'profile'; profile?:CountedProfile; invite?:boolean} | {kind:'user'|'suspend'; member?:Member};
const roles:Record<string,string> = {OWNER:'Proprietario',ADMIN:'Amministratore',VIEWER:'Lettore',ACCOUNTANT:'Contabile'};
const groups:[string,Grant[]][] = [
  ['Report IVA',['vatAdjustments']],
  ['Registratore di cassa',['register','receiptViewOwn','receiptEditOwn','receiptDeleteOwn','receiptViewOthers','receiptEditOthers','receiptDeleteOthers']],
  ['Tracking prodotti',['tracking','trackingCreate','trackingEdit','trackingDelete']],
  ['Liste in sola lettura',['expenses','incomes','recurringExpenses','recurringIncomes','clients','suppliers']],
  ['Categorie di spesa',['categoriesView', 'categoriesCreate', 'categoriesEdit', 'categoriesDelete']],
  ['Canali di vendita',['channelsView', 'channelsCreate', 'channelsEdit', 'channelsDelete']],
  ['Pagamento e accredito',['paymentsView', 'paymentsCreate', 'paymentsEdit', 'paymentsDelete', 'registerSettings']],
  ['Enti fiscali',['authoritiesView', 'authoritiesCreate', 'authoritiesEdit', 'authoritiesArchive']],
];

function List({title,button,onAdd,children}: {title:string;button:string;onAdd:()=>void;children:ReactNode}) {
  return <section className="card settings-entity-list-card">
    <div className="settings-entity-list-heading">
      <h3>{title}</h3>
      <button type="button" className="btn btn-lg btn-primary" aria-haspopup="dialog" onClick={onAdd}>
        <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span> {button}
      </button>
    </div>
    <div className="settings-entity-list">{children}</div>
  </section>;
}

function Edit({name,onClick}: {name:string;onClick:()=>void}) {
  return <div className="settings-entity-actions">
    <button type="button" className="btn btn-lg btn-primary" aria-label={'Modifica '+name} aria-haspopup="dialog" onClick={onClick}>
      <span className="btn-icon" aria-hidden="true">✎</span> Modifica
    </button>
  </div>;
}

function Option({label,accessibleLabel=label,hint,name,value,checked,change}:{
  label:string;accessibleLabel?:string;hint?:string;name:string;value:string|number;checked:boolean;change:()=>void
}) {
  return <label className="switch-toggle-field switch-inline wide payment-settings-switch permission-row">
    <span><span>{label}</span>{hint && <InfoHint title={accessibleLabel}>{hint}</InfoHint>}</span>
    <span className="switch">
      <input type="checkbox" role="switch" aria-label={accessibleLabel} name={name} value={value} checked={checked} onChange={change}/>
      <span className="slider" aria-hidden="true"/>
    </span>
  </label>;
}

const saveIcon = <span className="btn-icon" aria-hidden="true">✓</span>;

function ProfileForm({profile,invite,close}: {profile?:CountedProfile;invite?:boolean;close:()=>void}) {
  const [selected,setSelected] = useState(profile?.permissions ?? []);
  function toggle(key:Grant) {
    const next = new Set(selected);
    if (next.has(key)) {
      next.delete(key);
      for (const dependent of grantKeys) if (requiresView[dependent]===key) next.delete(dependent);
    } else {
      next.add(key);
      const view=requiresView[key];
      if (view) next.add(view);
    }
    setSelected([...next]);
  }
  return <SettingsModal title={profile?'Modifica profilo':invite?'Crea il primo profilo':'Nuovo profilo'}
    onClose={close} action={saveProfile} submitDisabled={!selected.length}
    submitLabel={<>{saveIcon} {invite?'Salva e continua':'Salva profilo'}</>}>
    {profile && <input type="hidden" name="id" value={profile.id}/>}
    {invite && <input type="hidden" name="invite" value="yes"/>}
    <SettingsSection title="Profilo di accesso">
      {invite && <p className="full muted">Prima scegli i permessi. Poi inserirai l’email della persona da invitare.</p>}
      <FormField className="full" htmlFor="profile-name" label="Nome profilo" icon="✎">
        <input id="profile-name" name="name" required maxLength={60} pattern=".*\S.*" defaultValue={profile?.name} placeholder="Es. Magazzino"/>
      </FormField>
      <p className="full muted" aria-live="polite">{selected.length ? 'Permessi selezionati: '+selected.length : 'Seleziona almeno un permesso.'}
        {!!profile?.count && ' Le modifiche valgono per tutti gli utenti del profilo.'}</p>
    </SettingsSection>
    {groups.map(([title,keys])=><SettingsSection key={title} title={title+' · '+keys.filter(k=>selected.includes(k)).length+'/'+keys.length} initiallyOpen={false}>
      {keys[0].endsWith('View') && <p className="full muted info-hint-desktop-text">Queste impostazioni sono condivise da tutte le società del workspace.</p>}
      {title==='Tracking prodotti' && <p className="full muted info-hint-desktop-text">Attiva solo la visualizzazione per consentire la consultazione senza modifiche.</p>}
      {keys.map(key=>{
        const receipt=key.startsWith('receipt');
        const label=receipt ? grants[key][0].split(' ')[0] : grants[key][0];
        return <Fragment key={key}>
          {key==='receiptViewOwn' && <h4 className="full receipt-scope-title">Scontrini propri</h4>}
          {key==='receiptViewOthers' && <h4 className="full receipt-scope-title">Scontrini di altri utenti</h4>}
          <Option label={label} accessibleLabel={grants[key][0]}
            hint={grants[key][1]+(keys[0].endsWith('View')?' Vale per tutte le società.':'')}
            name="permission" value={key} checked={selected.includes(key)} change={()=>toggle(key)}/>
        </Fragment>;
      })}
    </SettingsSection>)}
  </SettingsModal>;
}

function UserForm({profiles,companies,member,close,suspend}:Pick<Data,'profiles'|'companies'> & {
  member?:Member;close:()=>void;suspend:()=>void
}) {
  const [profile,setProfile]=useState(String(member?.profileId ?? (profiles.length===1 ? profiles[0].id : '')));
  const [ids,setIds]=useState(companies.filter(c=>member ? member.companyIds.includes(c.id) : companies.length===1).map(c=>c.id));
  const current=profiles.find(p=>String(p.id)===profile);
  return <SettingsModal title={member?'Modifica accesso':'Invita utente'} action={assignProfile} onClose={close}
    submitDisabled={!ids.length || !profile} submitLabel={<>{saveIcon} {member?'Salva accesso':'Invia invito'}</>}>
    <SettingsSection title="Dati utente">
      {member ? <>
        <input type="hidden" name="member" value={member.id}/>
        <p className="full"><strong>{member.name}</strong> · {member.email}</p>
        {!member.profileId && <p className="full muted">Il profilo sostituirà i permessi del ruolo attuale.</p>}
      </> : <>
        <FormField className="full" label="Email" icon="✉" htmlFor="member-email" hint="Chi ha già un account può accettare direttamente da Workspace. Chi è nuovo deve registrarsi con questa email. L’invito vale 7 giorni.">
          <input id="member-email" name="email" type="email" required autoComplete="off"/>
        </FormField>
      </>}
      <SelectField className="full" label="Profilo di accesso" name="profile" icon="▤" value={profile} onChange={setProfile} required
        options={[{value:'',label:'Seleziona profilo',disabled:true},...profiles.map(p=>({value:p.id,label:p.name}))]}/>
      {current && <p className="full muted">{summary(current)}</p>}
    </SettingsSection>
    <SettingsSection title="Società autorizzate">
      {!ids.length && <p className="full muted">{companies.length?'Seleziona almeno una società.':'Nessuna società attiva.'}</p>}
      {companies.map(c=><Option key={c.id} label={c.name} name="company" value={c.id} checked={ids.includes(c.id)}
        change={()=>setIds(ids.includes(c.id)?ids.filter(id=>id!==c.id):[...ids,c.id])}/>)}
    </SettingsSection>
    {member?.profileId && member.companyIds.length>0 &&
      <button type="button" className="btn btn-default text-critical" onClick={suspend}>Sospendi accesso</button>}
  </SettingsModal>;
}

function summary(profile:Profile) {
  return groups.flatMap(([,keys])=>keys).filter(k=>profile.permissions.includes(k)).map(k=>grants[k][0]).join(' · ');
}

export function ProfileManager({profiles}:{profiles:CountedProfile[]}) {
  const [editor,setEditor]=useState<Extract<Editor,{kind:'profile'}>|null>(null);
  return <>
    <List title="Profili di accesso" button="Nuovo profilo" onAdd={()=>setEditor({kind:'profile'})}>
      {!profiles.length && <p className="muted">Crea il primo profilo per scegliere quali funzioni assegnare agli utenti.</p>}
      {profiles.map(p=><article className="settings-entity-item" key={p.id}>
        <span className="settings-entity-icon" aria-hidden="true">▤</span>
        <div className="settings-entity-copy">
          <strong>{p.name}</strong><span><b>{p.count} {p.count===1?'utente':'utenti'}</b> · {summary(p)}</span>
        </div>
        <Edit name={p.name} onClick={()=>setEditor({kind:'profile',profile:p})}/>
      </article>)}
    </List>
    {editor && <ProfileForm profile={editor.profile} close={()=>setEditor(null)}/>}
  </>;
}

export function UserManager({profiles,companies,members,invite}:Data & {invite:boolean}) {
  const [editor,setEditor]=useState<Editor|null>(invite && profiles.length ? {kind:'user'} : null);
  const close=()=>setEditor(null);
  return <>
    <List title="Utenti del workspace" button="Invita utente" onAdd={()=>setEditor(profiles.length?{kind:'user'}:{kind:'profile',invite:true})}>
      {members.map(m=>{
        const profile=profiles.find(p=>p.id===m.profileId);
        const names=companies.filter(c=>m.companyIds.includes(c.id)).map(c=>c.name);
        const state=!m.active?'Disattivato':profile && !names.length?'Sospeso':m.pending?'In attesa di attivazione':'';
        return <article className="settings-entity-item" key={m.id}>
          <span className="settings-entity-icon" aria-hidden="true">👤</span>
          <div className="settings-entity-copy">
            <strong>{m.name}{m.self?' (tu)':''}</strong>
            {m.email!==m.name && <span>{m.email}</span>}
            <span><b>{profile?.name ?? roles[m.role]}</b>{state && ' · '+state}{profile && names.length>0 && ' · '+names.join(', ')}</span>
          </div>
          {!m.protected && profiles.length>0 && <Edit name={m.name} onClick={()=>setEditor({kind:'user',member:m})}/>}
        </article>;
      })}
    </List>
    {editor?.kind==='profile' && <ProfileForm {...editor} close={close}/>}
    {editor?.kind==='user' && <UserForm profiles={profiles} companies={companies} member={editor.member} close={close}
      suspend={()=>setEditor({kind:'suspend',member:editor.member})}/>}
    {editor?.kind==='suspend' && editor.member && <SettingsModal title="Sospendi accesso" danger submitLabel="Sospendi" action={assignProfile} onClose={close}>
      <input type="hidden" name="member" value={editor.member.id}/>
      <input type="hidden" name="action" value="suspend"/>
      <p>{editor.member.name} perderà l’accesso a tutte le società del workspace. Potrai riattivarlo selezionando di nuovo le società.</p>
    </SettingsModal>}
  </>;
}
