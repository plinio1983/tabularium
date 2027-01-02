import {euro} from '@/lib/money';
import {partySummaries} from '@/lib/party-summary';
import {accountingYear} from '@/lib/accounting-year';
import {getTranslations, getLocale} from 'next-intl/server';
import InfoHint from '@/components/InfoHint';
import {employeeSearchWhere} from '@/lib/entity-list-search';
import SearchExportButton from '@/components/SearchExportButton';
import Link from 'next/link';
import {prisma} from '@/lib/prisma';
import {requireWorkspaceRole, workspaceOperationalRoles} from '@/lib/auth';
import NewEmployeePanel from '@/components/NewEmployeePanel';
import EmployeeEditModalController from '@/components/EmployeeEditModalController';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import {stripFlashRecord} from '@/lib/flash';
import EmployeeFiltersDrawer from '@/components/EmployeeFiltersDrawer';
import LiveSearch from '@/components/LiveSearch';
import BulkSelectionController from '@/components/BulkSelectionController';
import ClickableDesktopRows from '@/components/ClickableDesktopRows';

const text = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? '' : value ?? '';

const filterKeys = ['firstName', 'lastName', 'employeeCode', 'taxCode', 'email', 'phone', 'iban', 'status', 'hiredFrom', 'hiredTo', 'terminatedFrom', 'terminatedTo'] as const;

export default async function EmployeesPage({searchParams}: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('records');
    const locale = await getLocale();
    const sortOptions = [
        {value: 'name_asc', label: tr('surnameAZ')}, {value: 'name_desc', label: tr('surnameZA')},
        {value: 'hired_desc', label: tr('mostRecentlyHired')}, {value: 'hired_asc', label: tr('earliestHires')}
    ];
    const date = (value: Date | null) => value ? new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeZone: 'UTC'
    }).format(value) : '—';
    const current = await requireWorkspaceRole(workspaceOperationalRoles, '/employees');
    const raw = (await searchParams) ?? {};
    const filters = stripFlashRecord(raw);
    const search = text(filters.search).trim();
    const status = text(filters.status);
    const firstName = text(filters.firstName).trim();
    const lastName = text(filters.lastName).trim();
    const employeeCode = text(filters.employeeCode).trim();
    const taxCode = text(filters.taxCode).trim();
    const email = text(filters.email).trim();
    const phone = text(filters.phone).trim();
    const iban = text(filters.iban).trim();
    const hiredFrom = text(filters.hiredFrom);
    const hiredTo = text(filters.hiredTo);
    const terminatedFrom = text(filters.terminatedFrom);
    const terminatedTo = text(filters.terminatedTo);
    const sort = text(filters.mobileSort) || 'name_asc';
    const year = accountingYear(current);
    const [employees, summaries] = await Promise.all([
        prisma.employee.findMany({
            where: employeeSearchWhere(filters, current.workspace.id, current.company.id),
            orderBy: [{lastName: 'asc'}, {firstName: 'asc'}]
        }),
        partySummaries('employee', current.workspace.id, current.company.id, year)
    ]);
    employees.sort((a, b) => {
        if (sort === 'name_desc') return `${b.lastName} ${b.firstName}`.localeCompare(`${a.lastName} ${a.firstName}`, 'it');
        if (sort === 'hired_desc') return (b.hiredAt?.getTime() ?? 0) - (a.hiredAt?.getTime() ?? 0);
        if (sort === 'hired_asc') return (a.hiredAt?.getTime() ?? 0) - (b.hiredAt?.getTime() ?? 0);
        return `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'it');
    });
    const currentQuery = new URLSearchParams();
    if (search) currentQuery.set('search', search);
    if (text(filters.mobileSort)) currentQuery.set('mobileSort', sort);
    filterKeys.forEach(key => {
        const item = text(filters[key]);
        if (item) currentQuery.set(key, item);
    });
    const returnTo = `/employees${currentQuery.size ? `?${currentQuery}` : ''}`;
    const activeFilters = [
        search && {label: tr('search2'), value: search}, firstName && {
            label: tr('firstName'),
            value: firstName
        }, lastName && {label: tr('surname'), value: lastName},
        employeeCode && {label: tr('employeeId2'), value: employeeCode}, taxCode && {
            label: tr('taxId'),
            value: taxCode
        }, email && {label: tr('email'), value: email},
        phone && {label: tr('phone'), value: phone}, iban && {label: 'IBAN', value: iban}, status && {
            label: tr('status'),
            value: status === 'ACTIVE' ? tr('active3') : tr('inactive')
        },
        hiredFrom && {label: tr('hireDateFrom'), value: hiredFrom}, hiredTo && {label: tr('hireDateTo'), value: hiredTo},
        terminatedFrom && {label: tr('endDateFrom'), value: terminatedFrom}, terminatedTo && {
            label: tr('endDateTo'),
            value: terminatedTo
        }
    ].filter(Boolean) as Array<{ label: string; value: string }>;
    return <div className="grid employees-page">
        <EmployeeEditModalController/><ClickableDesktopRows/><BulkSelectionController/>
        <div className="toolbar-card toolbar-card-wrap">
            <div><h2>{tr('employees')}</h2><p className="muted">{tr('companyDirectory')} {current.company.name}.</p></div>
            <div className="toolbar-actions"><NewEmployeePanel initialOpen={text(raw.new) === '1'}/></div>
        </div>
        <ActionFeedbackBanner searchParams={raw} savedMessages={{
            created: tr('employeeCreated'),
            updated: tr('employeeUpdated'),
            deleted: tr('employeeDeleted'),
            bulk_deleted: tr('employeesDeleted'),
            activated: tr('employeeReactivated'),
            deactivated: tr('employeeDeactivated')
        }} errorMessages={{
            invalid: tr('checkTheDetailsEntered'),
            not_found: tr('employeeNotFound'),
            duplicate_code: tr('thisEmployeeIdIsAlreadyInUse')
        }} defaultSavedMessage={tr('operationCompleted')} defaultErrorMessage={tr('unableToCompleteTheOperation')}/>
        <div className="card record-list-card record-list-grid">
            <div className="list-heading recurring-list-heading entity-list-heading">
                <div>
                    <div className="info-title-row">
                        <h2 className="hidden-sm-up">{tr('employees')}</h2>
                        <h2 className="hidden-sm-down">{tr('employeeList')}</h2>
                        <InfoHint compactOnly title={tr('employees')}>{tr('companyDirectory')} {current.company.name}.</InfoHint></div>
                    <p className="muted">{tr('resultsShown')} {employees.length}</p></div>

            </div>
            <LiveSearch name="search" label={tr('searchEmployees')}
                        placeholder={tr('firstNameSurnameEmployeeIdOrTax')}/>
            {activeFilters.length ? <div className="recurring-active-filters">
                <div><span className="recurring-active-filters-title">{tr('activeFilters')}</span>
                    <div className="recurring-active-filter-tags">{activeFilters.map(item => <span className="badge"
                                                                                                   key={`${item.label}-${item.value}`}><strong>{item.label}:</strong> {item.value}</span>)}</div>
                </div>
                <Link className="btn btn-xs btn-neutral recurring-active-filters-reset" href="/employees"><span
                    className="btn-icon">×</span> {tr('reset')}</Link>
            </div> : null}
            <form id="employeeBulkForm" action={`/api/employees/bulk?returnTo=${encodeURIComponent(returnTo)}`}
                  method="post"
                  className="bulk-actions-bar grouped-bulk-actions-bar party-bulk-actions-bar confirm-bulk-form"
                  data-bulk-button-group="true">
                <label className="bulk-select-all-inline"><input type="checkbox" className="bulk-select-all"
                                                                 data-bulk-target="employeeBulkForm"
                                                                 aria-label={tr('selectAllVisibleEmployees')}/></label>
                <div className="bulk-action-buttons btn-group">
                    <details className="bulk-action-menu bulk-action-menu-disabled" data-bulk-menu
                             data-bulk-form="employeeBulkForm">
                        <summary className="bulk-action-trigger" aria-label={tr('bulkActions')}><span className="btn-icon"
                                                                                                    aria-hidden="true">⚙</span><span className="bulk-label">{tr('actions')}</span>
                        </summary>
                        <div className="bulk-action-menu-panel">
                            <button className="btn btn-lg btn-option" type="submit" name="bulkAction" value="export_csv"
                                formAction="/api/exports/employees" formMethod="post" data-confirm-label={tr('exportData')}>
                                <span className="btn-icon">⇩</span><span>{tr('exportData')}</span>
                            </button>
                            <button className="btn btn-lg btn-option danger-menu-item"
                                    type="submit" name="bulkAction" value="delete"><span
                                className="btn-icon">🗑</span><span className="hidden-sm-down">{tr('removeSelected')}</span>
                            </button>
                        </div>
                    </details>
                    <div className="bulk-direct-actions" data-bulk-direct-actions data-bulk-form="employeeBulkForm"
                         data-edit-trigger-attr="data-employee-edit-id"><a href="#"
                                                                           className="bulk-direct-link is-disabled"
                                                                           data-bulk-edit aria-disabled="true"><span
                        className="btn-icon">✎</span><span className="hidden-sm-down">{tr('edit')}</span></a>
                        <SearchExportButton entity="employees" returnTo={encodeURIComponent(returnTo)} disabled={employees.length === 0}/>

                    </div>
                </div>
                <div className="bulk-inner-container">
                    <button className="bulk-direct-link btn btn-lg bulk-add-link btn-primary entity-bar-add" type="button"
                            data-bulk-new data-employee-new data-floating-label="Dipendente"><span
                        className="btn-icon btn-icon-add">＋</span><span className="hidden-sm-down">{tr('employee')}</span></button>
                    <EmployeeFiltersDrawer filters={filters}/></div>
            </form>
            <div className="table-scroll">
                <table className="table compact-table">
                    <thead>
                    <tr>
                        <th className="cell-center"><input type="checkbox" className="bulk-select-all"
                                                           data-bulk-target="employeeBulkForm"
                                                           aria-label={tr('selectAllEmployees')}/></th>
                        <th>{tr('employee')}</th>
                        <th>{tr('employeeId2')}</th>
                        <th>{tr('taxId')}</th>
                        <th>{tr('hireDate')}</th>
                        <th>{tr('endDate2')}</th>
                        <th>{tr('status')}</th>
                        <th className="text-right">{tr('annualPay')} {year}</th>
                        <th className="text-right">{tr('payDisbursed')} {year}</th>
                        <th className="text-right">{tr('outstandingPay')}</th>
                    </tr>
                    </thead>
                    <tbody>{employees.map(employee => <tr key={employee.id}
                                                          className={`clickable-desktop-row${employee.status === 'INACTIVE' ? ' row-muted' : ''}`}
                                                          data-row-href={`/employees/${employee.id}?returnTo=${encodeURIComponent(returnTo)}`}
                                                          tabIndex={0}>
                        <td className="cell-center"><input form="employeeBulkForm" className="bulk-select-all"
                                                           type="checkbox" name="ids" value={employee.id}
                                                           aria-label={tr('selectEmployee', {v0: employee.lastName, v1: employee.firstName})}/>
                        </td>
                        <td><strong>{employee.lastName} {employee.firstName}</strong>{employee.email ? <><br/><small
                            className="muted">{employee.email}</small></> : null}</td>
                        <td>{employee.employeeCode ?? '—'}</td>
                        <td>{employee.taxCode ?? '—'}</td>
                        <td>{date(employee.hiredAt)}</td>
                        <td>{date(employee.terminatedAt)}</td>
                        <td><span
                            className={employee.status === 'ACTIVE' ? 'badge tone-ok' : 'badge tone-neutral'}>{employee.status === 'ACTIVE' ? tr('active3') : tr('inactive')}</span>
                        </td>
                        <td className="text-right">{euro(summaries.get(employee.id)?.annualAmount ?? 0, locale)}</td>
                        <td className="text-right">{euro(summaries.get(employee.id)?.paid ?? 0, locale)}</td>
                        <td className="text-right">{euro(summaries.get(employee.id)?.openAmount ?? 0, locale)}</td>
                    </tr>)}</tbody>
                </table>
            </div>
            <div className="party-mobile-list mobile-record-list employee-mobile-list" aria-label={tr('mobileEmployeeList')}>{employees.map(employee => <article
                className="party-mobile-item mobile-record-item" key={employee.id}>
                <div className="mobile-record-select"><input form="employeeBulkForm" type="checkbox" name="ids"
                                                             value={employee.id}
                                                             aria-label={tr('selectEmployee', {v0: employee.lastName, v1: employee.firstName})}/>
                </div>
                <Link className="mobile-record-link party-mobile-link"
                      href={`/employees/${employee.id}?returnTo=${encodeURIComponent(returnTo)}`}>
                    <div className="mobile-record-main">
                        <div className="mobile-record-title-row">
                            <div className="mobile-record-title-left">
                                <strong>{employee.lastName} {employee.firstName}</strong></div>
                            <div className="mobile-record-title-right"><span
                                className={employee.status === 'ACTIVE' ? 'badge tone-ok' : 'badge tone-neutral'}>{employee.status === 'ACTIVE' ? tr('active3') : tr('inactive')}</span>
                            </div>
                        </div>
                        <div className="mobile-record-subtitle employee-mobile-identifiers">
                            <span><span className="employee-mobile-field-label">{tr('employeeId3')}</span> {employee.employeeCode || '—'}</span>
                            <span><span className="employee-mobile-field-label">{tr('taxId2')}</span> {employee.taxCode || '—'}</span>
                        </div>
                        <div className="mobile-record-meta employee-mobile-details">
                            <span><span className="employee-mobile-field-label">{tr('hireDate2')}</span> {date(employee.hiredAt)}</span>
                            <span>{tr('annualPay')} {year} <strong>{euro(summaries.get(employee.id)?.annualAmount ?? 0, locale)}</strong></span>
                            <span>{tr('payDisbursed')} {year} <strong>{euro(summaries.get(employee.id)?.paid ?? 0, locale)}</strong></span>
                            <span>{tr('outstandingPay')} <strong>{euro(summaries.get(employee.id)?.openAmount ?? 0, locale)}</strong></span>
                        </div>
                    </div>
                </Link></article>)}</div>
            {!employees.length ? <p className="muted empty-state">{tr('noEmployeeFound')}</p> : null}
        </div>
    </div>;
}
