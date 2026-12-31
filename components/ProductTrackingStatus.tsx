import {useTranslations} from 'next-intl';
import {badgeClass} from '@/lib/expense-ui';
import {trackingFlags, type TrackingSummaryRecord} from '@/lib/product-tracking';
export default function ProductTrackingStatus({record, cutoff, showMissing = true, showOldDocument = true}: {record: TrackingSummaryRecord; cutoff: Date; showMissing?: boolean; showOldDocument?: boolean}) {
  const tr = useTranslations('tracking');
  const flags = trackingFlags(record, cutoff);
  return <div className="record-detail-badge-row">
    {showMissing && flags.missingInvoice && <span className={badgeClass('tone-warning')}>{tr('missingInvoice')}</span>}
    {showMissing && flags.missingTracking && <span className={badgeClass('tone-warning')}>{tr('missingTrackingDocument')}</span>}
    {flags.oldInvoice && <span className={badgeClass('tone-warning')}>{tr('latestInvoiceOver6MonthsOld')}</span>}
    {showOldDocument && flags.oldDocument && <span className={badgeClass('tone-warning')}>{tr('trackingDocumentOver6MonthsOld')}</span>}
    {flags.oldEntry && <span className={badgeClass('tone-warning')}>{tr('arrivalOver6MonthsAgo')}</span>}
  </div>;
}
