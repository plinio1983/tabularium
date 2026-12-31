export function formatItalianCompactDate(value: string) {
  return formatCompactDate(value, 'it-IT');
}

export function formatCompactDate(value: string, locale: string) {
  if (!value) return '';
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return value;

  const parts = new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).formatToParts(new Date(year, month - 1, day, 12));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value ?? '';
  const monthLabel = part('month').replace('.', '');
  return `${part('day')} ${monthLabel.charAt(0).toUpperCase()}${monthLabel.slice(1)} ${part('year')}`;
}

// Billing dates in lists are calendar dates. Do not shift them into the browser's zone.
export function listDateFormatters(locale: string) {
  const short = new Intl.DateTimeFormat(locale, {day: 'numeric', month: 'short', timeZone: 'UTC'});
  const compact = new Intl.DateTimeFormat(locale, {day: '2-digit', month: 'short', timeZone: 'UTC'});
  return {
    mobileDateLabel: (date?: Date | null) => date ? short.format(date).replace('.', '') : '-',
    compactDateTableLabel: (date?: Date | null) => date
      ? compact.format(date).replaceAll('.', '').replace(/\b([a-zàèéìòù])/gu, letter => letter.toUpperCase())
      : '-',
  };
}
