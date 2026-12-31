import type {useTranslations} from 'next-intl';
import {euro} from './money';

type Translator = ReturnType<typeof useTranslations<'navigation'>>;

// Stored notices are shared between recipients. Match only known producer templates.
const titles = [
  ['EXPENSE_OVERDUE', 'Spesa scaduta', 'expenseLate'],
  ['EXPENSE_DUE_SOON', 'Spesa in scadenza oggi', 'expenseToday'],
  ['EXPENSE_DUE_SOON', 'Spesa in scadenza', 'expenseSoon'],
  ['INCOME_OVERDUE', 'Entrata scaduta', 'incomeLate'],
  ['INCOME_DUE_SOON', 'Entrata in scadenza oggi', 'incomeToday'],
  ['INCOME_DUE_SOON', 'Entrata in scadenza', 'incomeSoon'],
  ['RECURRING_EXPENSE_CREATED', 'Spesa ricorrente creata', 'expenseCreated'],
  ['RECURRING_INCOME_CREATED', 'Entrata ricorrente creata', 'incomeCreated'],
  ['AUTOMATIC_PAYMENT_COMPLETED', 'Pagamento automatico registrato', 'autoPaymentDone'],
  ['AUTOMATIC_CREDIT_COMPLETED', 'Accredito automatico registrato', 'autoCreditDone'],
  ['AUTOMATIC_PAYMENT_FAILED', 'Pagamento automatico non riuscito', 'autoPaymentFailed'],
  ['AUTOMATIC_CREDIT_FAILED', 'Accredito automatico non riuscito', 'autoCreditFailed'],
  ['RECURRING_JOB_FAILED', 'Generazione spesa ricorrente non riuscita', 'expenseFailed'],
  ['RECURRING_JOB_FAILED', 'Generazione entrata ricorrente non riuscita', 'incomeFailed'],
] as const;

export function notificationMessage({type, title, message}: {type: string; title: string; message: string}, t: Translator, locale: string) {
  const match = titles.find(([kind, original]) => kind === type && original === title);
  if (!match || locale === 'it-IT') return {title, message};
  return {title: t(match[2]), message: translateBody(type, message, t, locale)};
}

function translateBody(type: string, message: string, t: Translator, locale: string) {
  switch (type) {
    case 'EXPENSE_OVERDUE':
    case 'INCOME_OVERDUE':
    case 'EXPENSE_DUE_SOON':
    case 'INCOME_DUE_SOON': {
      const due = /^([\s\S]*): (-?[\d.]+,\d{2})\s*€(?:, (scadenza tra|scaduta da) (\d+) giorn[oi])?\.$/.exec(message);
      if (!due) break;
      const [, name, raw, status, days] = due;
      const value = Number(raw.replaceAll('.', '').replace(',', '.'));
      if (!Number.isFinite(value)) break;
      const amount = euro(value, locale);
      if (!status) return name + ': ' + amount + '.';
      return t(status === 'scadenza tra' ? 'noticeDue' : 'noticeLate', {name, amount, days: Number(days)});
    }
    case 'RECURRING_EXPENSE_CREATED':
      return message.replace(/^([\s\S]*): generata la spesa (\d{4}-\d{2}(?:-\d{2})?)\.$/, (_, name, period) => t('noticeExpense', {name, period}));
    case 'RECURRING_INCOME_CREATED':
      return message.replace(/^Generata l’entrata (\d{4}-\d{2}(?:-\d{2})?): ([\s\S]*)\.$/, (_, period, name) => t('noticeIncome', {name, period}));
    case 'AUTOMATIC_PAYMENT_COMPLETED':
      return message.replace(/^([\s\S]*): registrato il pagamento automatico della spesa #(\d+)\.$/, (_, name, id) => t('noticePayment', {name, id}));
    case 'AUTOMATIC_CREDIT_COMPLETED':
      return message.replace(/^Registrato l’accredito automatico dell’entrata #(\d+)\.$/, (_, id) => t('noticeCredit', {id}));
    case 'AUTOMATIC_PAYMENT_FAILED':
      return message.replace(/^([\s\S]*): metodo di pagamento automatico mancante\.$/, (_, name) => t('noticeNoPayment', {name}));
    case 'RECURRING_JOB_FAILED':
      return message.replace(/^([\s\S]*): Metodo di accredito o banca predefinita mancanti$/, (_, name) => name + ': ' + t('noticeNoBank'));
    case 'AUTOMATIC_CREDIT_FAILED':
      if (message === 'Metodo di accredito automatico o banca mancanti') return t('noticeNoCredit');
      if (message === 'Metodo di accredito o banca predefinita mancanti') return t('noticeNoBank');
  }
  return message;
}
