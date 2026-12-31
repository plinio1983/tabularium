import {getTranslations} from 'next-intl/server';
import {useTranslations} from 'next-intl';
import {requireWorkspace} from '@/lib/auth';
import FileDropField from '@/components/FileDropField';
import BackTrigger from '@/components/BackTrigger';
import { Suspense } from 'react';
import Link from 'next/link';
import ReceiptCsvImport from '@/components/ReceiptCsvImport';
import ExpenseImportTypeSelector from '@/components/ExpenseImportTypeSelector';

function param(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

async function ImportExpensesContent({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = await getTranslations('records');
  await requireWorkspace('/expenses/import');
  const params = (await searchParams) ?? {};
  const imported = param(params, 'imported');
  const skipped = param(params, 'skipped');
  const deleted = param(params, 'deleted');
  const updated = param(params, 'updated');
  const duplicates = param(params, 'duplicates');
  const related = param(params, 'related');
  const importType = param(params, 'type') ?? 'single_expenses';
  const sheets = param(params, 'sheets');
  const error = param(params, 'error');
  const detail = param(params, 'detail');
  const hasResult = imported !== undefined || skipped !== undefined || deleted !== undefined || updated !== undefined || sheets !== undefined;
  const strong = (text: React.ReactNode) => <strong>{text}</strong>;
  const entityLabels: Record<string, { plural: string; listHref: string }> = {
    single_expenses: { plural: tr('expenses'), listHref: '/expenses' },
    recurring_definitions: { plural: tr('recurringRules'), listHref: '/recurring-expenses' },
    incomes: { plural: tr('income4'), listHref: '/incomes' },
    customers: { plural: tr('customers'), listHref: '/clients' },
    suppliers: { plural: tr('suppliers'), listHref: '/suppliers' }
  };
  const entity = Object.hasOwn(entityLabels, importType) ? entityLabels[importType] : entityLabels.single_expenses;
  if (importType === 'receipts') return <div className="grid import-page">
    <div className="toolbar-card import-hero-card"><div className="import-hero-title"><h2>{tr('importData')}</h2><p className="muted">{tr('previewReceiptsBeforeImporting')}</p></div><ExpenseImportTypeSelector initialType="receipts"/></div>
    <ReceiptCsvImport/>
  </div>;

  return <div className="grid import-page">
    <div className="toolbar-card import-hero-card">
      <div className="import-hero-title">
        {/*<span className="badge">Importazione dati</span>*/}
        <BackTrigger href="/">{tr('backToDashboard')}</BackTrigger>
        <h2>{tr('importDataFromExcelOds')}</h2>
        <p className="muted">{tr('importExpensesRecurringRulesIncomeCustomersOr')}</p>
      </div>
      <div className="import-hero-actions">
        <ExpenseImportTypeSelector initialType={importType} />
      </div>
    </div>

    {error ? <div className="card import-status-card error-card">
      <strong>{tr('importFailed')}</strong>
      <div className="muted">
        {error === 'invalid_file_type'
          ? <div className="inline-modal-error">{tr('invalidFormatUseAnXlsxXlsOr')}</div>
          : error === 'file_too_large'
            ? <div className="inline-modal-error">{tr('theFileExceedsThe20MbLimit')}</div>
        : error === 'empty_file'
          ? tr('noRowsInTheFileMatchedThe')
          : error === 'no_rows_imported'
            ? tr('noRowsWereImportedCheckTheRequired')
            : tr('checkThatTheFileIsValidAnd')}
      </div>
      {skipped ? <p className="muted">{tr('skippedRows')} {skipped}</p> : null}
      {sheets ? <p className="muted">{tr('sheetsRead')} {sheets}</p> : null}
      {detail ? <p className="muted import-result-detail">{tr('firstRowsSkipped')} {detail}</p> : null}
      {detail ? <p className="muted">{tr('technicalDetails')} {detail}</p> : null}
    </div> : null}

    {!error && hasResult ? <div className="card import-status-card success-card">
      <div className="import-status-heading">
        <div>
          <span className="badge">{tr('completed2')}</span>
          <h3>{tr('importComplete')}</h3>
        </div>
        <Link className="btn btn-lg btn-primary" href={entity.listHref}><span className="btn-icon">↗</span>{tr('goTo')} {entity.plural.toLowerCase()}</Link>
      </div>
      <div className="import-result-grid">
        <div><span>{tr(importType === 'customers' || importType === 'suppliers' ? 'importCreated' : 'importCreatedEntries', {entity: entity.plural})}</span><strong>{imported}</strong></div>
        <div><span>{tr('updatedRecords')}</span><strong>{updated ?? 0}</strong></div>
        <div><span>{tr('duplicatesSkipped')}</span><strong>{duplicates ?? 0}</strong></div>
        <div><span>{tr('invalidRows')}</span><strong>{skipped ?? 0}</strong></div>
        <div><span>{tr('recordsDeletedBeforeImport')}</span><strong>{deleted ?? 0}</strong></div>
        <div><span>{tr('linkedRecordsCreated')}</span><strong>{related ?? 0}</strong></div>
      </div>
      {sheets ? <p className="muted">{tr('sheetsRead')} {sheets}</p> : null}
    </div> : null}

    <div className="import-layout-grid">
      <form id="expenseImportForm" action="/api/expenses/import" method="post" encType="multipart/form-data" className="card import-form-card">
        <div className="import-card-heading">
          <div>
            <h3>{tr('newImport')}</h3>
            <p className="muted">{tr('acceptedFormatsAreXlsxXlsAndOds')}</p>
          </div>
          {/*<span className="badge">Step 1</span>*/}
        </div>

        <FileDropField label={tr('fileToImport')} name="file" accept=".xlsx,.xls,.ods" maxMB={20}
          hint={tr('xlsxXlsOdsMax20MbUse')} required/>

        <label className="import-clear-option">
          <input type="checkbox" name="clearBeforeImport" />
          <span>
            <strong>{tr('deleteExistingRecordsBeforeImporting')}</strong>
            <small className="muted">{tr('appliesToExpensesRecurringRulesAndStandard')}</small>
          </span>
        </label>

        <div className="actions-row right-actions">
          <Link data-page-transition="backward" className="btn btn-lg btn-default" href="/"><span className="btn-icon">✕</span> {tr('cancel')}</Link>
          <button type="submit" className="btn btn-lg btn-primary"><span className="btn-icon">⬆</span>{tr('startImport')}</button>
        </div>
      </form>

      <div className="card import-template-card">
        <div className="import-card-heading">
          <div>
            <h3>{tr('template')}</h3>
            <p className="muted">{tr('downloadTheSampleFileFillInThe')}</p>
          </div>
          <span className="badge">XLSX</span>
        </div>
        <p className="muted import-template-note">{tr('selectingAnImportTypeAutomaticallyUpdatesThe')}</p>
      </div>
    </div>

    <div className="card import-rules-card">
      <h3>{tr('importRules')}</h3>
      <ul className="muted import-rules-list">
        <li>{tr.rich('importRuleDates', {strong})}</li>
        <li>{tr.rich('importRulePartial', {strong})}</li>
        <li>{tr.rich('importRuleStatus', {strong})}</li>
        <li>{tr.rich('importRuleBank', {strong})}</li>
        <li>{tr.rich('importRuleSupplier', {strong})}</li>
        <li>{tr.rich('importRuleRecurrence', {strong})}</li>
        <li>{tr.rich('importRuleMatch', {strong})}</li>
        <li>{tr('duplicateIncomeEntriesAreIdentifiedByComparing')}</li>
        <li>{tr('missingCustomersAndChannelsAreCreatedAutomatically')}</li>
      </ul>
    </div>
  </div>;
}

export default function ImportExpensesPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = useTranslations('records');
  return (
    <Suspense fallback={<div className="card"><p className="muted">{tr('loadingImport')}</p></div>}>
      <ImportExpensesContent searchParams={searchParams} />
    </Suspense>
  );
}
