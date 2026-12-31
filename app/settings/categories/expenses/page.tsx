import {getTranslations} from 'next-intl/server';
import {settingsRights} from '@/lib/access-profile';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import InfoHint from '@/components/InfoHint';
import { requireWorkspaceRole, workspaceManagementRoles } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { categoryIconOptions, defaultExpenseCategoryCode, orderExpenseCategories } from '@/lib/workspace-defaults';
import { createCategoryAction, deleteCategoryAction, setVatSettlementCategoryAction, updateCategoryAction } from '../actions';
import CategoryCreatePanel from '../CategoryCreatePanel';
import ExpenseCategoryList from './ExpenseCategoryList';
import DetailBackButton from '@/components/DetailBackButton';

export const dynamic = 'force-dynamic';

export default async function ExpenseCategoriesSettingsPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = await getTranslations('settings');
  const errorMessages: Record<string, string> = {
    invalid: tr('enterANameAndAbbreviation'),
    code_length: tr('theAbbreviationCannotExceed5Characters'),
    code_format: tr('theAbbreviationCanContainOnlyLettersAnd'),
    icon_invalid: tr('selectAValidIcon'),
    code_exists: tr('aCategoryWithThisAbbreviationAlreadyExists'),
    not_found: tr('categoryNotFound'),
    in_use: tr('thisCategoryIsInUseReassignThe'),
    vat_settlement_category: tr('thisCategoryIsUsedForVatSettlements'),
    default_category_protected: tr('theDefaultCategoryIsASystemCategory')
  };
  const savedMessages: Record<string, string> = {
    created: tr('categoryAdded'),
    updated: tr('categoryUpdated'),
    deleted: tr('categoryRemoved'),
    vat_settlement_category: tr('vatSettlementCategoryUpdated')
  };
  const current = await requireWorkspaceRole(workspaceManagementRoles, '/settings/categories/expenses');
  const rights=settingsRights(current.membership,'categories');
  const params = (await searchParams) ?? {};
  const [categoryRecords, workspace] = await Promise.all([
    prisma.expenseCategory.findMany({
      where: { workspaceId: current.workspace.id },
      include: { _count: { select: { expenses: true, recurringExpenses: true } } },
      orderBy: { id: 'asc' }
    }),
    prisma.workspace.findUnique({ where: { id: current.workspace.id }, select: { vatSettlementCategoryId: true } })
  ]);
  const categories = orderExpenseCategories(categoryRecords);

  return <div className="grid admin-page settings-admin-page categories-settings-page">
    <div className="toolbar-card">
      <div><div className="info-title-row"><h2>{tr('expenseCategories')}</h2><InfoHint compactOnly title={tr('expenseCategories')}>{tr('manageExpenseCategoriesAbbreviationsAndIconsUsed')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('manageExpenseCategoriesAbbreviationsAndIconsUsed')}</p></div>
      <DetailBackButton href="/settings"/>
    </div>
    <ActionFeedbackBanner searchParams={params} savedMessages={savedMessages} errorMessages={errorMessages} usageLabel={tr('linkedTransactions')}
      defaultSavedMessage={tr('categoriesUpdated')} defaultErrorMessage={tr('couldNotUpdateCategories')}/>
    {rights.create && <CategoryCreatePanel action={createCategoryAction} iconOptions={categoryIconOptions} />}
    <ExpenseCategoryList rights={rights}
      categories={categories.map(category => ({
        id: category.id,
        name: category.name,
        code: category.code,
        icon: category.icon,
        usageCount: category._count.expenses + category._count.recurringExpenses,
        protected: category.code === defaultExpenseCategoryCode
      }))}
      iconOptions={categoryIconOptions}
      updateAction={updateCategoryAction}
      deleteAction={deleteCategoryAction}
    />
    {rights.edit && <form action={setVatSettlementCategoryAction} className="card form vat-settlement-category-setting vat-settlement-category-card">
      <div className="vat-settlement-category-title">
        <span className="vat-settlement-category-icon" aria-hidden="true">%</span>
        <div>
          <div className="info-title-row"><h3>{tr('vatSettlementCategory')}</h3><InfoHint compactOnly title={tr('vatSettlementCategory')}>{tr('categoryAutomaticallyAssignedToExpensesThatRecord')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('categoryAutomaticallyAssignedToExpensesThatRecord')}</p>
        </div>
      </div>
      <div className="app-form-field vat-settlement-category-field">
        <label className="app-form-field-label" htmlFor="vat-settlement-category">
          <span className="app-form-field-icon" aria-hidden="true">🏷</span>
          <span>{tr('defaultCategory')}</span>
        </label>
        <div className="app-select-control">
          <select id="vat-settlement-category" name="categoryId" defaultValue={workspace?.vatSettlementCategoryId ?? ''} required>
            <option value="" disabled>{tr('selectACategory')}</option>
            {categories.map(category => <option key={category.id} value={category.id}>{category.icon ? `${category.icon} ` : ''}{category.name}</option>)}
          </select>
          <span className="app-select-caret" aria-hidden="true">⌄</span>
        </div>
        <small className="app-form-field-hint">{tr('thisCategoryWillApplyAutomaticallyToNew')}</small>
      </div>
      <div className="actions-row vat-settlement-category-actions">
        <button className="btn btn-lg btn-primary" type="submit"><span className="btn-icon">✓</span> {tr('saveSettings')}</button>
      </div>
    </form>}
  </div>;
}
