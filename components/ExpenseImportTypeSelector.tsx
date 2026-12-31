"use client";

import {useTranslations} from 'next-intl';
import { useEffect, useState } from "react";
import {useRouter} from "next/navigation";

export default function ExpenseImportTypeSelector({initialType}: {initialType?: string}) {
  const tr = useTranslations('records');
  const importTypes = {
    receipts: {label: tr('receiptsCsv'), fileName: "import-scontrini-template.csv", href: "/api/cash-register/receipts/import", note: tr('previewReceiptsAndCheckForDuplicatesBefore')},
    single_expenses: {
      label: tr('individualExpenses'),
      fileName: "import-spese-template.xlsx",
      href: "/templates/import-spese-template.xlsx",
      note: tr('importYourExpenseHistoryRecurringEntriesAre')
    },
    recurring_definitions: {
      label: tr('importRecurringTitle'),
      fileName: "import-spese-ricorrenti-template.xlsx",
      href: "/templates/import-spese-ricorrenti-template.xlsx",
      note: tr('importRecurringRulesOnlyTheScheduledJob')
    },
    incomes: {
      label: tr('income4'),
      fileName: "import-incassi-template.xlsx",
      href: "/templates/import-incassi-template.xlsx",
      note: tr('importIncomeCreateMissingCustomersAndSkip')
    },
    customers: {
      label: tr('customers'),
      fileName: "import-clienti-template.xlsx",
      href: "/templates/import-clienti-template.xlsx",
      note: tr('createNewCustomersAndUpdateExistingOnes')
    },
    suppliers: {
      label: tr('suppliers'),
      fileName: "import-fornitori-template.xlsx",
      href: "/templates/import-fornitori-template.xlsx",
      note: tr('createNewSuppliersAndUpdateExistingOnes')
    }
  };
  type ImportType = keyof typeof importTypes;
  function validImportType(value?: string): value is ImportType {
    return Boolean(value && Object.hasOwn(importTypes, value));
  }
  const router = useRouter();
  const [importType, setImportType] = useState<ImportType>(validImportType(initialType) ? initialType : "single_expenses");
  const current = importTypes[importType];

  useEffect(() => {
    const clearInput = document.querySelector<HTMLInputElement>('#expenseImportForm input[name="clearBeforeImport"]');
    if (!clearInput) return;
    const disabled = importType === 'receipts' || importType === 'customers' || importType === 'suppliers';
    clearInput.disabled = disabled;
    if (disabled) clearInput.checked = false;
  }, [importType]);

  return <div className="import-type-selector">
    <label>
      {tr('importType')}
      <select form="expenseImportForm" name="importType" value={importType} onChange={(event) => {
        const next = event.currentTarget.value as ImportType;
        setImportType(next);
        if (next === 'receipts' || importType === 'receipts') router.push(`/expenses/import?type=${next}`);
      }}>
        {(['single_expenses', 'recurring_definitions', 'incomes', 'receipts', 'customers', 'suppliers'] as const).map(type =>
          <option key={type} value={type}>{importTypes[type].label}</option>)}
      </select>
    </label>
    {/*<a className="btn btn-lg btn-primary" href={current.href} download>*/}
    {/*  <span className="btn-icon">⬇</span>Scarica modello XLSX*/}
    {/*</a>*/}
    <a className="import-template-download" href={current.href} download>
      <span className="import-template-icon">⬇</span>
      <span>
        <strong>{tr('downloadSampleFile')}</strong>
        <small>{current.fileName}</small>
      </span>
    </a>
    <p className="muted import-template-note">{current.note}</p>
  </div>;
}
