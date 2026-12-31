'use client';

import { useState } from 'react';
import {useTranslations} from 'next-intl';
import EntryTypeStep from './EntryTypeStep';
import IncomeTypeChoice, {openCashRegister, type IncomeCreationType, type IncomeSelection} from './IncomeTypeChoice';
import MobileFormStickyActions from './MobileFormStickyActions';
import IncomeForm from '@/components/IncomeForm';
import RecurringIncomeForm from '@/components/RecurringIncomeForm';

type Option = { id: number; name: string; icon?: string | null; isFallback?: boolean | null; isPrimary?: boolean; kind?: string; isIncomeDefault?: boolean };
type Entity = { id: number; code: string; name: string; icon?: string | null; isDefault?: boolean; isFallback?: boolean };
type Customer = { id: number; businessName: string; alias?: string | null; systemRole?: string | null; defaultSalesChannelId?: number | null };
type Props = {
  banks: Option[]; paymentMethods: Option[]; salesChannels: Entity[]; customers: Customer[];
  incomeAction: string; recurringAction: string; initialIncome?: Parameters<typeof IncomeForm>[0]['initialIncome'];
  skipTypeStep?: boolean; initialType?: IncomeCreationType; onCancel?: () => void; cancelHref?: string; title?: string; submitLabel?: string;
  onTypeChange?: (type: IncomeSelection) => void;
};

export default function IncomeCreationSwitcher(props: Props) {
  const tr = useTranslations('records');
  const [type, setType] = useState<IncomeCreationType>(props.initialType ?? 'single');
  const [selected, setSelected] = useState<IncomeSelection>(type);
  const [skipTypeStep] = useState(() => Boolean(props.skipTypeStep || props.initialType === 'recurring'));
  const [confirmed, setConfirmed] = useState(skipTypeStep);
  const cancelHref = props.cancelHref ?? '/incomes';

  function selectType(next: IncomeSelection) {
    setSelected(next);
    props.onTypeChange?.(next);
  }

  function changeType(next: IncomeCreationType) {
    setType(next);
    selectType(next);
  }

  function confirmType() {
    if (selected === 'counter') return openCashRegister();
    setType(selected);
    setConfirmed(true);
  }

  const wizard = {
    onCancel: props.onCancel, cancelHref,
    mobileStepOffset: skipTypeStep ? 0 : 1,
    onBackToType: skipTypeStep ? undefined : () => setConfirmed(false),
    hideMobileActions: !confirmed,
  };
  const form = type === 'recurring'
    ? <RecurringIncomeForm {...wizard} action={props.recurringAction} channels={props.salesChannels}
        customers={props.customers} methods={props.paymentMethods} banks={props.banks} onSwitchToSingle={() => changeType('single')} />
    : <IncomeForm {...wizard} initialIncome={props.initialIncome} action={props.incomeAction} title={props.title}
        submitLabel={props.submitLabel} banks={props.banks} paymentMethods={props.paymentMethods}
        salesChannels={props.salesChannels} customers={props.customers} onSwitchToRecurring={() => changeType('recurring')} />;

  if (skipTypeStep) return form;
  return <div className={confirmed ? 'expense-creation-stage is-confirmed' : 'expense-creation-stage'}>
    <EntryTypeStep title={tr('incomeType')} totalSteps={selected === 'single' ? 8 : selected === 'recurring' ? 6 : 1} confirmed={confirmed}>
      <IncomeTypeChoice title={tr('selectIncomeType')} selected={selected} onSelect={selectType} onSelectCounter={() => selectType('counter')} />
      {!confirmed && <MobileFormStickyActions currentStep={1} submitStep={2} onBack={() => undefined}
        onNext={confirmType} onCancel={props.onCancel} cancelHref={cancelHref} submitLabel={tr('next')} />}
    </EntryTypeStep>
    <div className="expense-creation-form-stage">{form}</div>
  </div>;
}
