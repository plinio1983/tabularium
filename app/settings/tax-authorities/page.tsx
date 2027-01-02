import {getTranslations} from 'next-intl/server';
import {settingsRights} from '@/lib/access-profile';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import InfoHint from '@/components/InfoHint';
import {requireWorkspaceRole, workspaceManagementRoles} from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import {ensureWorkspaceDefaults, orderExpenseCategories} from '@/lib/workspace-defaults';
import DetailBackButton from '@/components/DetailBackButton';
import {deleteTaxAuthorityAction, saveTaxAuthorityAction, toggleTaxAuthorityAction} from './actions';
import TaxAuthorityManager from './TaxAuthorityManager';

export const dynamic = 'force-dynamic';

export default async function TaxAuthoritiesPage({searchParams}: {searchParams?: Promise<Record<string,string|string[]|undefined>>}) {
  const tr = await getTranslations('settings');
  const current = await requireWorkspaceRole(workspaceManagementRoles, '/settings/tax-authorities');
  const rights=settingsRights(current.membership,'authorities');
  await ensureWorkspaceDefaults(current.workspace.id);
  const params = await searchParams ?? {};
  const [authorities, categoryRecords] = await Promise.all([
    prisma.taxAuthority.findMany({where: {workspaceId: current.workspace.id}, include: {_count: {select: {expenses: true, recurringExpenses: true}}}, orderBy: [{isActive: 'desc'}, {name: 'asc'}]}),
    prisma.expenseCategory.findMany({where: {workspaceId: current.workspace.id}})
  ]);
  const categories = orderExpenseCategories(categoryRecords);
  return <div className="grid admin-page settings-admin-page categories-settings-page tax-authorities-settings-page">
    <div className="toolbar-card"><div><div className="info-title-row"><h2>{tr('taxAndSocialSecurityAuthorities')}</h2><InfoHint compactOnly title={tr('taxAndSocialSecurityAuthorities')}>{tr('managePayeesAvailableForTaxExpenses')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('managePayeesAvailableForTaxExpenses')}</p></div><DetailBackButton href="/settings"/></div>
    <ActionFeedbackBanner searchParams={params} savedMessages={{removed: tr('authorityRemoved')}}
      errorMessages={{duplicate: tr('anAuthorityWithThisNameAlreadyExists'), protected: tr('authorityProtected')}}
      defaultSavedMessage={tr('detailsUpdated')} defaultErrorMessage={tr('checkTheDetailsEntered')}/>
    <TaxAuthorityManager rights={rights} authorities={authorities.map(authority => ({
      id: authority.id, name: authority.name, kind: authority.kind,
      defaultDescription: authority.defaultDescription,
      defaultExpenseCategoryId: authority.defaultExpenseCategoryId,
      iban: authority.iban, notes: authority.notes, isActive: authority.isActive,
      isSystemDefault: authority.isSystemDefault, usageCount: authority._count.expenses, hasRecurring: authority._count.recurringExpenses > 0
    }))} categories={categories.map(category => ({id: category.id, name: category.name, icon: category.icon}))} saveAction={saveTaxAuthorityAction} toggleAction={toggleTaxAuthorityAction} deleteAction={deleteTaxAuthorityAction}/>
  </div>;
}
