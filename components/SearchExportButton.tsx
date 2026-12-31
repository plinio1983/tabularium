import {useTranslations} from 'next-intl';
/** Exports the current search independently of the list's selected checkboxes. */
export default function SearchExportButton({entity, returnTo, disabled = false, incomeSearch = false}: {
  entity: 'expenses' | 'incomes' | 'receipts' | 'suppliers' | 'clients' | 'employees' | 'recurring-incomes' | 'recurring-expenses'; returnTo: string; disabled?: boolean; incomeSearch?: boolean;
}) {
  const t = useTranslations('common');
  const listUrl = new URL(returnTo.startsWith('/') ? returnTo : decodeURIComponent(returnTo), 'http://localhost');
  const params = new URLSearchParams(listUrl.search);
  for (const key of ['mobileList', 'new', 'editId', 'copyId', 'saved', 'error', 'ids', 'bulkAction']) params.delete(key);
  if (incomeSearch) params.set('source', 'incomes');
  const href = `/api/exports/${entity}${params.size ? `?${params}` : ''}`;
  return <a className={`bulk-direct-link${disabled ? ' is-disabled' : ''}`} href={disabled ? undefined : href}
    data-bulk-search-export aria-disabled={disabled ? 'true' : undefined} aria-label={t('export')}
    title={t('export')}>
    <span className="btn-icon" aria-hidden="true">⇩</span><span className="hidden-sm-down">{t('export')}</span>
  </a>;
}
