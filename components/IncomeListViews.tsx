import type {ComponentProps} from 'react';
import IncomesList from '@/components/IncomesList';
import MobileIncomesList from '@/components/MobileIncomesList';
import ResponsiveIncomeList from '@/components/ResponsiveIncomeList';
import type {IncomeReceiptItem} from '@/components/IncomeReceiptGroup';

export default function IncomeListViews({receipts, ...props}: ComponentProps<typeof IncomesList> & {receipts: IncomeReceiptItem[]}) {
  return <ResponsiveIncomeList
    desktop={<IncomesList {...props} receipts={receipts}/>}
    mobile={<MobileIncomesList {...props} receipts={receipts}/>}
  />;
}
