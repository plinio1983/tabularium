export function hasPartialResidual(amount: number, residual: number) {
  const cents = Math.round(residual * 100);
  return cents > 0 && cents < Math.round(amount * 100);
}

// Node and browsers can infer different minimums for compact currency labels.
export const compactEuro = new Intl.NumberFormat('it-IT', {
  style: 'currency', currency: 'EUR', notation: 'compact',
  minimumFractionDigits: 0, maximumFractionDigits: 1,
});

const compactEnglish = new Intl.NumberFormat('en-GB', {
  style: 'currency', currency: 'EUR', notation: 'compact',
  minimumFractionDigits: 0, maximumFractionDigits: 1,
});

export function compactEuroFor(locale: string) {
  return locale === 'en-GB' ? compactEnglish : compactEuro;
}

const currencyFormats = new Map<string, Intl.NumberFormat>();

export function euro(value: number | string | null | undefined, locale = 'it-IT') {
  let format = currencyFormats.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(locale, {style: 'currency', currency: 'EUR', useGrouping: true});
    currencyFormats.set(locale, format);
  }
  return format.format(Number(value ?? 0));
}

export function recordAmountTone(amount: number, tone: string) {
  return tone === 'tone-critical' ? moneyTone(amount) : tone;
}

export function moneyTone(value: number | string | null | undefined, extra = '') {
  const n = Number(value ?? 0);
  const tone = n < 0 ? 'money-negative' : n > 0 ? 'money-positive' : 'money-zero';
  return [tone, extra].filter(Boolean).join(' ');
}

export function monthName(month: number, locale = 'it-IT') {
  return new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(2026, month - 1, 1));
}

export function shortMonthName(month: number, locale: string) {
  const name = monthName(month, locale);
  return name.charAt(0).toUpperCase() + name.slice(1, 3);
}
