import {useTranslations} from 'next-intl';
import type {ReactNode} from 'react';
import DetailBackButton from '@/components/DetailBackButton';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';

export type FeedbackParams = {saved?:string;error?:string};

export default function PermissionSection({title,help,back="/settings/permissions",params,children}:{
  title:string; help:string; back?:string; params?:FeedbackParams; children:ReactNode;
}) {
  const tr = useTranslations('settings');
  const messages: Record<string,string> = {
    invite:tr('profileCreated'), profile:tr('profileSaved'),
    invited:tr('invitationValidFor7DaysEmailQueued'),
    inApp:tr('invitationSavedInWorkspaceEmailNotSent'),
    pending:tr('anInvitationIsAlreadyPendingRevokeIt'),
    revoked:tr('invitationRevoked'),
    assigned:tr('accessUpdated'), suspended:tr('accessSuspendedForThisWorkspace'),
    invalid:tr('checkTheDetailsEntered'), companies:tr('selectAtLeastOneActiveCompany'),
    duplicate:tr('aProfileWithThisNameAlreadyExists'), exists:tr('thisUserIsAlreadyAMemberOf'),
    retry:tr('theDataHasChangedTryAgain')
  };
  return <div className="grid admin-page settings-admin-page categories-settings-page permissions-page">
    <div className="toolbar-card">
      <div>
        <h2>{title}</h2>
        <p className="muted info-hint-desktop-text">{help}</p>
      </div>
      <DetailBackButton href={back}/>
    </div>
    {params && <ActionFeedbackBanner searchParams={params} savedMessages={messages} errorMessages={messages}/>}
    {children}
  </div>;
}
