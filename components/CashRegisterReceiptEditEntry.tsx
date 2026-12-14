'use client';

import {useRouter} from 'next/navigation';
import CashRegisterReceiptEditModal from '@/components/CashRegisterReceiptEditModal';

export default function CashRegisterReceiptEditEntry({receiptId, returnTo}: {receiptId: number; returnTo: string}) {
  const router = useRouter();
  return <CashRegisterReceiptEditModal receiptId={receiptId} onClose={() => router.push(returnTo)}/>;
}
