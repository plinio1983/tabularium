import {useTranslations} from 'next-intl';
import Link from 'next/link';
import type {ReactNode} from 'react';
import SearchExportButton from '@/components/SearchExportButton';
import {canConvertIncome} from '@/lib/record-conversion';

export default function ReceiptBulkActions({receipts, returnTo, filtersTrigger, incomeSearch = false}: {
  receipts: Array<{id: number; recurringIncomeId: number | null}>;
  returnTo: string; filtersTrigger?: ReactNode; incomeSearch?: boolean;
}) {
  const tr = useTranslations('records');
  const formId = 'cashRegisterReceiptBulkForm';
  const encodedReturnTo = encodeURIComponent(returnTo);
  return (
        <form id={formId} hidden={incomeSearch}
              action={`/api/cash-register/receipts/bulk?returnTo=${encodedReturnTo}`}
              method="post"
              className="bulk-actions-bar grouped-bulk-actions-bar cash-register-receipt-bulk-actions-bar confirm-bulk-form"
              data-bulk-button-group="true"
              data-bulk-subject="scontrini">
            <label className="bulk-select-all-inline cash-register-select-all">
                <input type="checkbox" className="bulk-select-all" data-bulk-target={formId}
                       aria-label={tr('selectAllVisibleReceipts')}/>
            </label>
            <div className="bulk-action-buttons btn-group">
                <details className="bulk-action-menu bulk-action-menu-disabled" data-bulk-menu data-bulk-form={formId}>
                    <summary className="bulk-action-trigger" aria-label={tr('bulkActions')}>
                        <span className="btn-icon" aria-hidden="true">⚙</span><span className="bulk-label">{tr('actions')}</span>
                    </summary>
                    <div className="bulk-action-menu-panel">
                        <button type="button" className="btn btn-lg btn-option" data-bulk-convert="incomes"
                                data-bulk-form={formId}
                                data-convert-eligible-ids={receipts.filter(receipt => canConvertIncome({
                                    incomeType: 'CASH_REGISTER',
                                    recurringIncomeId: receipt.recurringIncomeId
                                })).map(receipt => receipt.id).join(',')}
                                data-return-to={encodedReturnTo} disabled title={tr('selectASingleConvertibleRecord')}>
                            <span className="btn-icon">⇄</span><span>{tr('convertType')}</span>
                        </button>
                        <button type="button" className="btn btn-lg btn-option" data-bulk-action-proxy="[data-bulk-copy]" disabled><span className="btn-icon">⧉</span><span>{tr('copy')}</span></button>
                        <button className="btn btn-lg btn-option" type="submit" name="bulkAction" value="export_csv"
                                formAction="/api/exports/receipts" formMethod="post" data-confirm-label={tr('exportData')}>
                            <span className="btn-icon">⇩</span> {tr('exportData')}
                        </button>
                        <button className="btn btn-lg btn-option danger-menu-item" type="submit" name="bulkAction"
                                value="delete">
                            <span className="btn-icon">🗑</span><span className="bulk-label">{tr('removeSelected')}</span>
                        </button>
                    </div>
                </details>
                <div className="bulk-direct-actions"
                     data-bulk-direct-actions
                     data-bulk-multi-edit="true"
                     data-bulk-form={formId}
                     data-edit-trigger-attr="data-receipt-edit-id"
                     data-edit-base="/incomes/cash-register?editId="
                     data-edit-suffix=""
                     data-copy-base="/incomes/cash-register?copyId="
                     data-copy-single-only="true"
                     data-return-to={encodedReturnTo}>
                    <a href="#" className="bulk-direct-link is-disabled" data-bulk-edit aria-disabled="true">
                        <span className="btn-icon">✎</span><span className="bulk-label">{tr('edit')}</span>
                    </a>
                    <a href="#" className="bulk-direct-link is-disabled" data-bulk-copy aria-disabled="true" hidden>
                        <span className="btn-icon">⧉</span><span className="bulk-label">{tr('copy')}</span>
                    </a>
                    <SearchExportButton entity="receipts" incomeSearch={incomeSearch} returnTo={encodedReturnTo} disabled={!receipts.length}/>
                </div>
            </div>
            <div className="bulk-inner-container">
                {/*<Link className="btn btn-lg btn-default" href="/expenses/import?type=receipts">Importa CSV</Link>*/}
                <Link className="bulk-direct-link bulk-add-link btn btn-lg btn-primary"
                      href={`/incomes/cash-register?returnTo=${encodedReturnTo}`}
                      data-bulk-new
                      data-floating-label={tr('receipt4')}
                      data-floating-icon="+">
                    <span className="btn-icon btn-icon-add">＋</span><span className="bulk-label">{tr('receipt4')}</span>
                </Link>
                {filtersTrigger}
            </div>
        </form>
  );
}
