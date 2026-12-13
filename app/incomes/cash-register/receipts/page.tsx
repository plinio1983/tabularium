import {redirect} from 'next/navigation';

// Keep saved links working after removing the dedicated receipts section.
export default function FormerReceiptsPage() {
  redirect('/incomes?incomeType=receipts');
}
