import type {ComponentProps} from 'react';
import IncomesList from '@/components/IncomesList';
import MobileIncomesList from '@/components/MobileIncomesList';
import ResponsiveIncomeList from '@/components/ResponsiveIncomeList';
import type {IncomeReceiptItem} from '@/components/IncomeReceiptGroup';

export default function IncomeListViews({receipts, individualReceipts = false, ...props}: ComponentProps<typeof IncomesList> & {receipts: IncomeReceiptItem[]; individualReceipts?: boolean}) {
  return <ResponsiveIncomeList
    desktop={<IncomesList {...props} receipts={receipts} individualReceipts={individualReceipts}/>}
    mobile={<MobileIncomesList {...props} receipts={receipts} individualReceipts={individualReceipts}/>}
  />;
}
