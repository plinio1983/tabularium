'use client';

import {useTranslations} from 'next-intl';
import {Fragment,useState, type ReactNode} from 'react';
import {FormField,SelectField} from '@/components/FormControls';
import InfoHint from '@/components/InfoHint';
import SettingsModal,{SettingsSection} from '../payment-credit/PaymentCreditModal';
import {grantKeys,requiresView,type Grant} from '@/lib/access-profile';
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
  const tr = useTranslations('settings');
  return <div className="settings-entity-actions">
    <button type="button" className="btn btn-lg btn-primary" aria-label={tr('edit2', {name})} aria-haspopup="dialog" onClick={onClick}>
      <span className="btn-icon" aria-hidden="true">✎</span> {tr('edit')}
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

type SettingsTranslator = ReturnType<typeof useTranslations<'settings'>>;

function summary(profile: Profile, tr: SettingsTranslator) {
  return grantKeys.filter(key => profile.permissions.includes(key)).map(key => tr(`grant_${key}`)).join(' · ');
}

function ProfileForm({profile,invite,close}: {profile?:CountedProfile;invite?:boolean;close:()=>void}) {
  const tr = useTranslations('settings');
  const groups:[string,Grant[]][] = [
    [tr('vatReport'),['vatAdjustments']],
    [tr('cashRegister'),['register','receiptViewOwn','receiptEditOwn','receiptDeleteOwn','receiptViewOthers','receiptEditOthers','receiptDeleteOthers']],
    [tr('productTracking'),['tracking','trackingCreate','trackingEdit','trackingDelete']],
    [tr('readOnlyLists'),['expenses','incomes','recurringExpenses','recurringIncomes','clients','suppliers']],
    [tr('expenseCategories'),['categoriesView', 'categoriesCreate', 'categoriesEdit', 'categoriesDelete']],
    [tr('salesChannels'),['channelsView', 'channelsCreate', 'channelsEdit', 'channelsDelete']],
    [tr('paymentsAndIncomingPayments'),['paymentsView', 'paymentsCreate', 'paymentsEdit', 'paymentsDelete', 'registerSettings']],
    [tr('taxAuthorities'),['authoritiesView', 'authoritiesCreate', 'authoritiesEdit', 'authoritiesArchive', 'authoritiesDelete']],
  ];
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
  return <SettingsModal title={profile?tr('editProfile'):invite?tr('createTheFirstProfile'):tr('newProfile')}
    onClose={close} action={saveProfile} submitDisabled={!selected.length}
    submitLabel={<>{saveIcon} {invite?tr('saveAndContinue'):tr('saveProfile')}</>}>
    {profile && <input type="hidden" name="id" value={profile.id}/>}
    {invite && <input type="hidden" name="invite" value="yes"/>}
    <SettingsSection title={tr('accessProfile')}>
      {invite && <p className="full muted">{tr('choosePermissionsFirstThenEnterTheEmail')}</p>}
      <FormField className="full" htmlFor="profile-name" label={tr('profileName')} icon="✎">
        <input id="profile-name" name="name" required maxLength={60} pattern=".*\S.*" defaultValue={profile?.name} placeholder={tr('eGWarehouse')}/>
      </FormField>
      <p className="full muted" aria-live="polite">{selected.length ? tr('selectedPermissions', {count: selected.length}) : tr('selectAtLeastOnePermission')}
        {!!profile?.count && tr('changesApplyToEveryoneWithThisProfile')}</p>
    </SettingsSection>
    {groups.map(([title,keys])=><SettingsSection key={title} title={title+' · '+keys.filter(k=>selected.includes(k)).length+'/'+keys.length} initiallyOpen={false}>
      {keys[0].endsWith('View') && <p className="full muted info-hint-desktop-text">{tr('theseSettingsAreSharedAcrossAllCompanies')}</p>}
      {keys[0]==='tracking' && <p className="full muted info-hint-desktop-text">{tr('enableViewingOnlyToAllowReadOnly')}</p>}
      {keys.map(key=>{
        const receipt=key.startsWith('receipt');
        const fullLabel = tr(`grant_${key}`);
        const label = receipt ? tr(key.startsWith('receiptView') ? 'viewReceipt' : key.startsWith('receiptEdit') ? 'editReceipt' : 'deleteReceipt') : fullLabel;
        return <Fragment key={key}>
          {key==='receiptViewOwn' && <h4 className="full receipt-scope-title">{tr('ownReceipts')}</h4>}
          {key==='receiptViewOthers' && <h4 className="full receipt-scope-title">{tr('otherUsersReceipts')}</h4>}
          <Option label={label} accessibleLabel={fullLabel}
            hint={tr(`help_${key}`)+(keys[0].endsWith('View')?tr('appliesToAllCompanies'):'')}
            name="permission" value={key} checked={selected.includes(key)} change={()=>toggle(key)}/>
        </Fragment>;
      })}
    </SettingsSection>)}
  </SettingsModal>;
}

function UserForm({profiles,companies,member,close,suspend}:Pick<Data,'profiles'|'companies'> & {
  member?:Member;close:()=>void;suspend:()=>void
}) {
  const tr = useTranslations('settings');

  const [profile,setProfile]=useState(String(member?.profileId ?? (profiles.length===1 ? profiles[0].id : '')));
  const [ids,setIds]=useState(companies.filter(c=>member ? member.companyIds.includes(c.id) : companies.length===1).map(c=>c.id));
  const current=profiles.find(p=>String(p.id)===profile);
  return <SettingsModal title={member?tr('editAccess'):tr('inviteUser')} action={assignProfile} onClose={close}
    submitDisabled={!ids.length || !profile} submitLabel={<>{saveIcon} {member?tr('saveAccess'):tr('sendInvitation')}</>}>
    <SettingsSection title={tr('userDetails')}>
      {member ? <>
        <input type="hidden" name="member" value={member.id}/>
        <p className="full"><strong>{member.name}</strong> · {member.email}</p>
        {!member.profileId && <p className="full muted">{tr('thisProfileWillReplaceThePermissionsOf')}</p>}
      </> : <>
        <FormField className="full" label={tr('email')} icon="✉" htmlFor="member-email" hint={tr('existingUsersCanAcceptDirectlyInWorkspace')}>
          <input id="member-email" name="email" type="email" required autoComplete="off"/>
        </FormField>
      </>}
      <SelectField className="full" label={tr('accessProfile')} name="profile" icon="▤" value={profile} onChange={setProfile} required
        options={[{value:'',label:tr('selectProfile'),disabled:true},...profiles.map(p=>({value:p.id,label:p.name}))]}/>
      {current && <p className="full muted">{summary(current,tr)}</p>}
    </SettingsSection>
    <SettingsSection title={tr('authorisedCompanies')}>
      {!ids.length && <p className="full muted">{companies.length?tr('selectAtLeastOneCompany'):tr('noActiveCompanies')}</p>}
      {companies.map(c=><Option key={c.id} label={c.name} name="company" value={c.id} checked={ids.includes(c.id)}
        change={()=>setIds(ids.includes(c.id)?ids.filter(id=>id!==c.id):[...ids,c.id])}/>)}
    </SettingsSection>
    {member?.profileId && member.companyIds.length>0 &&
      <button type="button" className="btn btn-default text-critical" onClick={suspend}>{tr('suspendAccess')}</button>}
  </SettingsModal>;
}

export function ProfileManager({profiles}:{profiles:CountedProfile[]}) {
  const tr = useTranslations('settings');
  const [editor,setEditor]=useState<Extract<Editor,{kind:'profile'}>|null>(null);
  return <>
    <List title={tr('accessProfiles')} button={tr('newProfile')} onAdd={()=>setEditor({kind:'profile'})}>
      {!profiles.length && <p className="muted">{tr('createTheFirstProfileToChooseWhich')}</p>}
      {profiles.map(p=><article className="settings-entity-item" key={p.id}>
        <span className="settings-entity-icon" aria-hidden="true">▤</span>
        <div className="settings-entity-copy">
          <strong>{p.name}</strong><span><b>{p.count} {tr('userCount', {count:p.count})}</b> · {summary(p,tr)}</span>
        </div>
        <Edit name={p.name} onClick={()=>setEditor({kind:'profile',profile:p})}/>
      </article>)}
    </List>
    {editor && <ProfileForm profile={editor.profile} close={()=>setEditor(null)}/>}
  </>;
}

export function UserManager({profiles,companies,members,invite}:Data & {invite:boolean}) {
  const tr = useTranslations('settings');
  const roles:Record<string,string> = {OWNER:tr('owner'),ADMIN:tr('administrator'),VIEWER:tr('viewer'),ACCOUNTANT:tr('accountant')};
  const [editor,setEditor]=useState<Editor|null>(invite && profiles.length ? {kind:'user'} : null);
  const close=()=>setEditor(null);
  return <>
    <List title={tr('workspaceUsers')} button={tr('inviteUser')} onAdd={()=>setEditor(profiles.length?{kind:'user'}:{kind:'profile',invite:true})}>
      {members.map(m=>{
        const profile=profiles.find(p=>p.id===m.profileId);
        const names=companies.filter(c=>m.companyIds.includes(c.id)).map(c=>c.name);
        const state=!m.active?tr('disabled2'):profile && !names.length?tr('suspended'):m.pending?tr('awaitingActivation'):'';
        return <article className="settings-entity-item" key={m.id}>
          <span className="settings-entity-icon" aria-hidden="true">👤</span>
          <div className="settings-entity-copy">
            <strong>{m.name}{m.self && tr('currentUser')}</strong>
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
    {editor?.kind==='suspend' && editor.member && <SettingsModal title={tr('suspendAccess')} danger submitLabel={tr('suspend')} action={assignProfile} onClose={close}>
      <input type="hidden" name="member" value={editor.member.id}/>
      <input type="hidden" name="action" value="suspend"/>
      <p>{editor.member.name} {tr('willLoseAccessToEveryCompanyIn')}</p>
    </SettingsModal>}
  </>;
}
