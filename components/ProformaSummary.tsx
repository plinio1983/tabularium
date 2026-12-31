import {currencyDecimal} from '@/lib/currency-input';
import {useTranslations, useLocale} from 'next-intl';
import {methodTitle} from '@/lib/company-receiving-methods';
import {euroCents, type summarizeProforma} from '@/lib/proforma';

type Props = {summary: NonNullable<ReturnType<typeof summarizeProforma>>};

export function ProformaReviewItems({summary}: Props) {
  const tr = useTranslations('records');
  const locale = useLocale();

  return <>
    <div className="record-review-item wide">
      <i aria-hidden="true">€</i><span>{tr('unitPrices')}<strong>{summary.data.included ? tr('vatIncluded') : tr('vatExcluded')}</strong></span>
    </div>
    {summary.rows.map((row, i) => <div className="record-review-item wide pf-review-line" key={i}>
      <i aria-hidden="true">{i + 1}</i>
      <span><LineDetails row={row}/><strong className="income-description-text">{row.description}</strong></span>
      <strong>{euroCents(row.gross, locale)}</strong>
    </div>)}
    <div className="record-review-item">
      <i aria-hidden="true">€</i><span>{tr('taxableAmount')}<strong>{euroCents(summary.net, locale)}</strong></span>
    </div>
    <div className="record-review-item">
      <i aria-hidden="true">%</i><span>{tr('vat')}<strong>{euroCents(summary.vat, locale)}</strong></span>
    </div>
    {summary.data.payments?.map((payment,i) => <div key={i} className="record-review-item wide">
      <i aria-hidden="true">€</i><span>{tr('proposedPayment')}<strong>{methodTitle(payment)}</strong></span>
    </div>)}
  </>;
}

export default function ProformaSummary({summary}: Props) {
  const tr = useTranslations('records');
  const locale = useLocale();
  return <div className="record-detail-status-strip income-detail-data-strip pf-summary">
    <div className="income-detail-total"><span>{tr('total')}</span><strong>{euroCents(summary.gross, locale)}</strong></div>
    <div><span>{tr('unitPrices')}</span><strong>{summary.data.included ? tr('vatIncluded') : tr('vatExcluded')}</strong></div>
    <div><span>{tr('taxableAmount')}</span><strong>{euroCents(summary.net, locale)}</strong></div>
    <div><span>{tr('vat')}</span><strong>{euroCents(summary.vat, locale)}</strong></div>
    {summary.rows.map((row, i) => <div className="pf-detail-line" key={i}>
      <span><b className="income-description-text">{row.description}</b><LineDetails row={row}/></span>
      <strong>{euroCents(row.gross, locale)}</strong>
    </div>)}
    {summary.data.payments?.map((payment,i) => <div className="pf-detail-line" key={'payment-'+i}>
      <span><b>{methodTitle(payment)}</b>
        {payment.fields.map(field => field.label+': '+field.value).join(' · ')}
        {payment.notes && <> · {payment.notes}</>}
      </span>
    </div>)}
  </div>;
}

function LineDetails({row}: {row: Props['summary']['rows'][number]}) {
  const tr = useTranslations('records');
  const locale = useLocale();
  return <>{row.quantity.replace('.', currencyDecimal(locale))} {row.unit} × {row.price.replace('.', currencyDecimal(locale))} {tr('vat2')} {row.rate}% ({euroCents(row.vat, locale)})</>;
}
