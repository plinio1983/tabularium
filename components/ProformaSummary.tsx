import {methodTitle} from '@/lib/company-receiving-methods';
import {euroCents, type summarizeProforma} from '@/lib/proforma';

type Props = {summary: NonNullable<ReturnType<typeof summarizeProforma>>};

function lineDetails(row: Props['summary']['rows'][number]) {
  return <>{row.quantity.replace('.',',')} {row.unit} × {row.price.replace('.',',')} € · IVA {row.rate}% ({euroCents(row.vat)})</>;
}

export function ProformaReviewItems({summary}: Props) {
  return <>
    <div className="record-review-item wide">
      <i aria-hidden="true">€</i><span>Prezzi unitari<strong>IVA {summary.data.included ? 'inclusa' : 'esclusa'}</strong></span>
    </div>
    {summary.rows.map((row, i) => <div className="record-review-item wide pf-review-line" key={i}>
      <i aria-hidden="true">{i + 1}</i>
      <span>{lineDetails(row)}<strong className="income-description-text">{row.description}</strong></span>
      <strong>{euroCents(row.gross)}</strong>
    </div>)}
    <div className="record-review-item">
      <i aria-hidden="true">€</i><span>Imponibile<strong>{euroCents(summary.net)}</strong></span>
    </div>
    <div className="record-review-item">
      <i aria-hidden="true">%</i><span>IVA<strong>{euroCents(summary.vat)}</strong></span>
    </div>
    {summary.data.payments?.map((payment,i) => <div key={i} className="record-review-item wide">
      <i aria-hidden="true">€</i><span>Pagamento proposto<strong>{methodTitle(payment)}</strong></span>
    </div>)}
  </>;
}

export default function ProformaSummary({summary}: Props) {
  return <div className="record-detail-status-strip income-detail-data-strip pf-summary">
    <div className="income-detail-total"><span>Totale</span><strong>{euroCents(summary.gross)}</strong></div>
    <div><span>Prezzi unitari</span><strong>IVA {summary.data.included ? 'inclusa' : 'esclusa'}</strong></div>
    <div><span>Imponibile</span><strong>{euroCents(summary.net)}</strong></div>
    <div><span>IVA</span><strong>{euroCents(summary.vat)}</strong></div>
    {summary.rows.map((row, i) => <div className="pf-detail-line" key={i}>
      <span><b className="income-description-text">{row.description}</b>{lineDetails(row)}</span>
      <strong>{euroCents(row.gross)}</strong>
    </div>)}
    {summary.data.payments?.map((payment,i) => <div className="pf-detail-line" key={'payment-'+i}>
      <span><b>{methodTitle(payment)}</b>
        {payment.fields.map(field => field.label+': '+field.value).join(' · ')}
        {payment.notes && <> · {payment.notes}</>}
      </span>
    </div>)}
  </div>;
}
