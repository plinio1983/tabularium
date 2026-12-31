import {calendarDateInput, calendarDayNumber, DEFAULT_COMPANY_TIME_ZONE} from '@/lib/company-time';

export function shortDueDate(value: Date | string, locale = 'it-IT') {
  const input = calendarDateInput(value);
  const date = new Date(`${input}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale, {timeZone: 'UTC', day: 'numeric', month: 'short'}).format(date)
    .replaceAll('.', '')
    .replace(/\b([a-zàèéìòù])/gu, character => character.toUpperCase());
}

export function dueStatusLabel({
  dueDate,
  isComplete,
  isPartial,
  completeLabel,
  pendingFallback,
  locale = 'it-IT', tr,
  timeZone = DEFAULT_COMPANY_TIME_ZONE
}: {
  dueDate?: Date | string | null;
  isComplete: boolean;
  isPartial: boolean;
  completeLabel: string;
  pendingFallback: string;
  locale?: string;
  tr?: ReturnType<typeof import('next-intl').useTranslations<'records'>>;
  timeZone?: string;
}) {
  if (isComplete) return completeLabel;
  if (!dueDate) return isPartial ? tr?.('partial') ?? 'Parziale' : pendingFallback;

  const dueDay = calendarDayNumber(dueDate, timeZone, true);
  const today = calendarDayNumber(new Date(), timeZone);
  if (dueDay === null || today === null) return isPartial ? tr?.('partial') ?? 'Parziale' : pendingFallback;

  const overdueDays = today - dueDay;
  if (overdueDays > 0) return tr?.('overdueDays', {days: overdueDays}) ?? `Scaduto +${overdueDays}gg`;

  const date = shortDueDate(dueDate, locale);
  if (tr) return isPartial ? tr('partialDate', {date}) : tr('byDate', {date});
  return isPartial ? `Parziale ${date}` : `Entro ${date}`;
}
