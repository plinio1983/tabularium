'use client';

import {useTranslations} from 'next-intl';
import {useState} from 'react';
import {MonthField} from '@/components/FormControls';

export default function MonthComparisonPeriodField({initialValue}: {initialValue: string}) {
  const t = useTranslations('analytics');
  const [value, setValue] = useState(initialValue);
  return <MonthField
    className="month-comparison-period-field"
    label={t('monthToCompare')}
    name="compareMonth"
    value={value}
    onChange={setValue}
    required
  />;
}
