import {getTranslations} from 'next-intl/server';
import InfoHint from '@/components/InfoHint';
import Link from 'next/link';
import { requireWorkspaceRole, workspaceManagementRoles } from '@/lib/auth';
import DetailBackButton from '@/components/DetailBackButton';

export default async function CategoriesSettingsPage() {
  const tr = await getTranslations('settings');
  await requireWorkspaceRole(workspaceManagementRoles, '/settings/categories');

  return <div className="grid admin-page settings-admin-page categories-settings-page">
    <div className="toolbar-card">
      <div><div className="info-title-row"><h2>{tr('categories')}</h2><InfoHint compactOnly title={tr('categories')}>{tr('chooseWhichCategoriesToConfigure')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('chooseWhichCategoriesToConfigure')}</p></div>
      <DetailBackButton href="/settings" />
    </div>
    <div className="settings-category-hub">
      <Link className="card settings-category-link" href="/settings/categories/expenses">
        <span className="settings-category-link-icon" aria-hidden="true">🧾</span>
        <span><strong>{tr('expenseCategories')}</strong><small>{tr('manageExpenseCategoriesAbbreviationsAndIcons')}</small></span>
      </Link>
      <Link className="card settings-category-link" href="/settings/categories/incomes">
        <span className="settings-category-link-icon" aria-hidden="true">💶</span>
        <span><strong>{tr('salesChannels')}</strong><small>{tr('manageSalesChannelsUsedForIncome')}</small></span>
      </Link>
    </div>
  </div>;
}
