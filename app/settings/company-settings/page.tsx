import {getTranslations, getLocale} from 'next-intl/server';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import Link from 'next/link';
import ClearPersistedFilters from '@/components/ClearPersistedFilters';
import {requireWorkspaceRole, workspaceManagementRoles} from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import DetailBackButton from '@/components/DetailBackButton';
import CompanyCreatePanel from './CompanyCreatePanel';
import CompanyDeleteForm from './CompanyDeleteForm';
import {companyUsageSelect, type CompanyUsage} from '@/lib/company-usage';
import {deleteCompanyAction, saveCompanyAction, setDefaultCompanyAction, toggleCompanyAction} from './actions';

export default async function CompanyConfigurationPage({searchParams}: {searchParams?: Promise<Record<string, string | string[] | undefined>>}) {
  const tr = await getTranslations('settings');
  const locale = await getLocale();
  const current = await requireWorkspaceRole(workspaceManagementRoles, '/settings/company-settings');
  const companies = await prisma.company.findMany({
    where: {workspaceId: current.workspace.id},
    include: {_count: {select: companyUsageSelect}},
    orderBy: [{isActive: 'desc'}, {isDefault: 'desc'}, {name: 'asc'}, {id: 'asc'}]
  });
  // Keep the database order within the remaining enabled and disabled companies.
  companies.sort((a, b) => Number(b.id === current.company.id) - Number(a.id === current.company.id));
  const activeCount = companies.filter(company => company.isActive).length;
  const params = (await searchParams) ?? {};
  const errors: Record<string, string> = {
    invalid: tr('enterAtLeastACompanyName'),
    invalid_timezone: tr('selectAValidTimeZone'),
    duplicate: tr('thisCodeIsAlreadyInUseIn'),
    last_active: tr('atLeastOneCompanyMustRemainEnabled'),
    in_use: tr('thisCompanyHasLinkedDataReviewThe'),
    conflict: tr('theSettingsHaveChangedSinceYouOpened'),
    not_found: tr('companyNotFound')
  };
  const savedMessages: Record<string, string> = {
    '1': tr('companySaved'),
    switched: tr('companyNowInUse', {name: current.company.name}),
    default: tr('defaultCompanyUpdated'),
    status: tr('companyStatusUpdated'),
    deleted: tr('companyDeleted')
  };
  return <div className="grid admin-page settings-admin-page categories-settings-page company-settings-page">
    <div className="toolbar-card">
      <div><h2>{tr('companies')}</h2><p className="muted">{tr('manageTheCompaniesInThisWorkspaceThe')}</p></div>
      <div className="settings-hub-toolbar-actions">
        <DetailBackButton href="/settings"/>
        <CompanyCreatePanel action={saveCompanyAction}/>
      </div>
    </div>
    {params.saved === 'switched' && <ClearPersistedFilters/>}
    <ActionFeedbackBanner searchParams={params} savedMessages={savedMessages} errorMessages={errors}
      defaultSavedMessage={tr('settingsUpdated')} defaultErrorMessage={tr('actionFailed')}/>
    <section className="grid company-settings-list">
      {companies.map(company => {
        const labels = {
          expenses: tr('usageExpenses', {count: company._count.expenses}),
          incomes: tr('usageIncome', {count: company._count.incomes}),
          recurringExpenses: tr('usageRecurringExpenses', {count: company._count.recurringExpenses}),
          recurringIncomes: tr('usageRecurringIncome', {count: company._count.recurringIncomes}),
          employees: tr('usageEmployees', {count: company._count.employees}),
          revenues: tr('usageSummaries', {count: company._count.revenues}),
          notifications: tr('usageNotifications', {count: company._count.notifications})
        };
        const currentCompany = company.id === current.company.id;
        const lastEnabled = company.isActive && activeCount === 1;
        const linked = (Object.keys(labels) as Array<keyof CompanyUsage>).filter(key => company._count[key] > 0);
        const count = linked.reduce((sum, key) => sum + company._count[key], 0);
        const blockedReason = lastEnabled ? tr('atLeastOneCompanyMustRemainEnabled')
          : count ? tr(company.isActive ? 'companyKeepHistory' : 'companyHasHistory') : undefined;
        const toggle = <form action={toggleCompanyAction}>
          <input type="hidden" name="id" value={company.id}/>
          <button className="btn btn-lg btn-default" type="submit" disabled={lastEnabled}>
            {company.isActive ? tr('disable') : tr('enable')}
          </button>
        </form>;
        const initials = company.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase(locale);
        return <article className="card company-settings-card" key={company.id} aria-current={currentCompany || undefined}>
          <div className="company-settings-heading">
            <div className="company-settings-summary">
              <span className="company-initials" aria-hidden="true">{initials}</span>
              <div>
                <div className="company-settings-badges">
                  <span className={currentCompany ? 'badge' : company.isActive ? 'badge tone-yes' : 'badge tone-muted'}>
                    {currentCompany ? tr('inUse') : company.isActive ? tr('enabled') : tr('disabled')}
                  </span>
                  {company.isDefault && <span className="badge tone-partial"><span aria-hidden="true">★ </span>{tr('default')}</span>}
                </div>
                <h3>{company.name}</h3>
                <p className="muted">{tr('code')} {company.code}{company.vatNumber && <> · {tr('vatNumber')} {company.vatNumber}</>}</p>
              </div>
            </div>
            <div className="company-card-actions">
              <CompanyCreatePanel action={saveCompanyAction} company={{id: company.id, name: company.name, code: company.code,
                legalName: company.legalName, vatNumber: company.vatNumber, taxCode: company.taxCode, pec: company.pec,
                sdiCode: company.sdiCode, address: company.address, timeZone: company.timeZone}}/>
              {currentCompany ? <Link className="btn btn-lg btn-default" href="/settings/company">{tr('companyDetails')} <span aria-hidden="true">→</span></Link>
                : company.isActive ? <form action="/api/companies/switch" method="post">
                  <input type="hidden" name="companyId" value={company.id}/>
                  <input type="hidden" name="returnTo" value="/settings/company-settings?saved=switched"/>
                  <button className="btn btn-lg btn-primary" type="submit">{tr('useCompany')}</button>
                </form> : toggle}
            </div>
          </div>
          <details>
            <summary>
              <span>{tr('companyManagement')}</span>
              <span className="muted">{tr('companyDataCount', {count})}</span>
            </summary>
            <dl className="company-settings-details">
              {[
                [tr('businessName'), company.legalName], [tr('taxId'), company.taxCode],
                [tr('sdiCode'), company.sdiCode], [tr('timeZone'), company.timeZone],
                ['PEC', company.pec, 'full'], [tr('address'), company.address, 'full'],
              ].map(([label, value, span]) => value && <div key={label} className={span ?? undefined}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
            {count > 0 && <section className="company-settings-usage">
              <h4>{tr('linkedData')}</h4>
              <dl className="company-usage-grid">
                {linked.map(key => <div className="company-usage-item" key={key}>
                  <dt>{labels[key]}</dt>
                  <dd>{company._count[key].toLocaleString(locale)}</dd>
                </div>)}
              </dl>
            </section>}
            <div className="company-card-actions">
              {!company.isDefault && company.isActive && <form action={setDefaultCompanyAction}>
                <input type="hidden" name="id" value={company.id}/>
                <button className="btn btn-lg btn-default" type="submit"><span className="btn-icon" aria-hidden="true">☆</span> {tr('setAsDefault')}</button>
              </form>}
              {company.isActive && toggle}
              <CompanyDeleteForm id={company.id} name={company.name} action={deleteCompanyAction} blockedReason={blockedReason}/>
            </div>
            {blockedReason && <p className="muted">{blockedReason}</p>}
          </details>
        </article>;
      })}
    </section>
  </div>;
}
