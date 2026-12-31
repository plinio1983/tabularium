import {getTranslations} from 'next-intl/server';
import {settingsRights,type SettingsRights} from '@/lib/access-profile';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import InfoHint from '@/components/InfoHint';
import {requireWorkspaceRole, workspaceManagementRoles} from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import {ensureWorkspaceDefaults, incomeEntityIconOptions} from '@/lib/workspace-defaults';
import IncomeEntityCreatePanel from './IncomeEntityCreatePanel';
import IncomeSalesChannelGrid from './IncomeSalesChannelGrid';
import {
    createIncomeEntityAction,
    deleteIncomeEntityAction,
    updateCashRegisterIncomeDefaultsAction,
    updateIncomeEntityAction
} from './actions';
import DetailBackButton from '@/components/DetailBackButton';

function EntitySection({title, kind, entities, rights}: {
    rights: SettingsRights;
    title: string;
    kind: 'channel';
    entities: Array<{
        id: number;
        code: string;
        name: string;
        icon: string | null;
        sortOrder?: number;
        isDefault?: boolean;
        isFallback?: boolean;
        _count: { incomes: number }
    }>;
}) {
    return <div className="income-entity-settings-section">
        {rights.create && <IncomeEntityCreatePanel action={createIncomeEntityAction} kind={kind} iconOptions={incomeEntityIconOptions}/>}
        <IncomeSalesChannelGrid rights={rights}
            channels={entities.map(entity => ({...entity, sortOrder: entity.sortOrder ?? 0}))}
            iconOptions={incomeEntityIconOptions}
            updateAction={updateIncomeEntityAction}
            deleteAction={deleteIncomeEntityAction}
        />
    </div>;
}

export const dynamic = 'force-dynamic';

export default async function IncomeCategoriesSettingsPage({searchParams}: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('settings');
    const errors: Record<string, string> = {
        invalid: tr('fillInAllFieldsCorrectly'),
        icon_invalid: tr('selectAValidIcon'),
        not_found: tr('entryNotFound'),
        in_use: tr('thisEntryIsInUseReassignThe'),
        cash_register_in_use: tr('thisEntryIsUsedByTheCash'),
        fallback_delete: tr('theDefaultFallbackChannelCannotBeDeleted')
    };
    const current = await requireWorkspaceRole(workspaceManagementRoles, '/settings/categories/incomes');
  const rights=settingsRights(current.membership,'channels');
    await ensureWorkspaceDefaults(current.workspace.id);
    const params = (await searchParams) ?? {};
    const [channels, workspaceSettings] = await Promise.all([
        prisma.incomeSalesChannel.findMany({
            where: {workspaceId: current.workspace.id},
            include: {_count: {select: {incomes: true}}},
            orderBy: [{sortOrder: 'asc'}, {name: 'asc'}]
        }),
        prisma.workspace.findUnique({
            where: {id: current.workspace.id},
            select: {cashRegisterSalesChannelId: true}
        })
    ]);
    return <div className="grid admin-page settings-admin-page categories-settings-page">
        <div className="toolbar-card">
            <div><div className="info-title-row"><h2>{tr('salesChannels')}</h2><InfoHint compactOnly title={tr('salesChannels')}>{tr('manageSalesChannelsAndTheirOrderIn')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('manageSalesChannelsAndTheirOrderIn')}</p>
            </div>
            <DetailBackButton href="/settings"/></div>
        <ActionFeedbackBanner searchParams={params} errorMessages={errors} usageLabel={tr('linkedIncome')}
          defaultSavedMessage={tr('settingsUpdated')} defaultErrorMessage={tr('couldNotUpdateSettings')}/>
        <EntitySection rights={rights} title={tr('salesChannels')} kind="channel" entities={channels}/>
        {rights.edit && <form action={updateCashRegisterIncomeDefaultsAction} className="card form cash-register-settings-form sales-channel-register-card">
            <div className="sales-channel-register-title">
                <span className="vat-settlement-category-icon" aria-hidden="true">▣</span>
                <div>
                    <div className="info-title-row"><h3>{tr('cashRegister')}</h3><InfoHint compactOnly title={tr('defaultChannel')}>{tr('defaultChannelForCounterSales')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('defaultChannelForCounterSales')}</p>
                </div>
            </div>
            <label className="app-form-field">{tr('defaultChannel')}
                <select name="cashRegisterSalesChannelId" defaultValue={workspaceSettings?.cashRegisterSalesChannelId ?? ''} required>
                    <option value="">{tr('select')}</option>
                    {channels.map(channel =>
                        <option value={channel.id} key={channel.id}>{channel.icon ?? ''} {channel.name}</option>)}
                </select>
            </label>
            <button className="btn btn-lg btn-primary" type="submit"><span className="btn-icon">✓</span> {tr('saveSettings')}</button>
        </form>}
    </div>;
}
