import itExports from '../messages/it/exports.json';
import enExports from '../messages/en/exports.json';
import itAuth from '../messages/it/auth.json';
import enAuth from '../messages/en/auth.json';
import {notificationMessage} from '../lib/notification-message';
import {trackingMessage} from '../lib/tracking-message';
import itTracking from '../messages/it/tracking.json';
import enTracking from '../messages/en/tracking.json';
import itSettings from '../messages/it/settings.json';
import enSettings from '../messages/en/settings.json';
import itRecords from '../messages/it/records.json';
import enRecords from '../messages/en/records.json';
import itAnalytics from '../messages/it/analytics.json';
import enAnalytics from '../messages/en/analytics.json';
import test from 'node:test';
import assert from 'node:assert/strict';
import {currencyDecimal, currencyFromPaste, currencyValueToCents} from '../lib/currency-input';
import {euro, monthName} from '../lib/money';
import {listMonthLabel} from '../lib/list-month-groups';
import {formatCompactDate, listDateFormatters} from '../lib/date-format';
import {createTranslator} from 'next-intl';
import {availableLanguages, isAvailableLanguage, languages, resolveLanguage} from '../i18n/config';
import itNavigation from '../messages/it/navigation.json';
import enNavigation from '../messages/en/navigation.json';
import itCommon from '../messages/it/common.json';
import enCommon from '../messages/en/common.json';
import itAccount from '../messages/it/account.json';
import enAccount from '../messages/en/account.json';

test('la lingua del profilo prevale sul cookie e le lingue non disponibili ricadono in italiano', () => {
  const prior = process.env.ENABLE_MULTILINGUAL;
  try {
    process.env.ENABLE_MULTILINGUAL = 'true';
    assert.deepEqual(availableLanguages(), ['it', 'en']);
    assert.equal(resolveLanguage('it', 'en'), 'it');
    assert.equal(resolveLanguage('en', 'it'), 'en');
    assert.equal(resolveLanguage(null, 'en'), 'en');
    assert.equal(resolveLanguage('xx'), 'it');
    assert.equal(resolveLanguage(), 'it');
    assert.equal(isAvailableLanguage('__proto__'), false);
    assert.equal(isAvailableLanguage('en-GB'), false);
    process.env.ENABLE_MULTILINGUAL = 'false';
    assert.deepEqual(availableLanguages(), ['it']);
    assert.equal(isAvailableLanguage('en'), false);
    assert.equal(resolveLanguage('en', 'en'), 'it');
  } finally {
    if (prior === undefined) delete process.env.ENABLE_MULTILINGUAL;
    else process.env.ENABLE_MULTILINGUAL = prior;
  }
});

test('i dizionari hanno le stesse chiavi e gestiscono i plurali delle sessioni', () => {
  const catalogs = {
    it: {exports: itExports, auth: itAuth, tracking: itTracking, settings: itSettings, records: itRecords, analytics: itAnalytics, navigation: itNavigation, common: itCommon, account: itAccount},
    en: {exports: enExports, auth: enAuth, tracking: enTracking, settings: enSettings, records: enRecords, analytics: enAnalytics, navigation: enNavigation, common: enCommon, account: enAccount}
  };
  for (const language of availableLanguages(true)) {
    const messages = catalogs[language];
    for (const namespace of ['common', 'account', 'navigation', 'analytics', 'records', 'settings', 'tracking', 'auth', 'exports'] as const) {
      assert.deepEqual(Object.keys(messages[namespace]).sort(), Object.keys(catalogs.it[namespace]).sort());
      assert.ok(Object.values(messages[namespace]).every(label => label.trim()));
    }
    const t = createTranslator({locale: languages[language].locale, messages, onError(error) {throw error;}});
    assert.equal(t('account.count', {count: 1}), language === 'it' ? '1 sessione' : '1 session');
    assert.equal(t('account.count', {count: 2}), language === 'it' ? '2 sessioni' : '2 sessions');
    assert.match(t('account.revoked', {count: 0}), /0/);
  }
});

test('la lingua cambia il formato e conserva i centesimi anche per gli importi incollati', () => {
  assert.equal(euro(1250.5, 'en-GB'), '€1,250.50');
  assert.equal(euro(1250.5, 'it-IT').replace(/\s/g, ' '), '1.250,50 €');
  assert.equal(currencyDecimal('it-IT'), ',');
  assert.equal(currencyDecimal('en-GB'), '.');
  for (const locale of ['it-IT', 'en-GB']) {
    for (const value of ['1.250,50 €', '€1,250.50', '1250.50', '1250,50', '1 250,50']) {
      assert.equal(currencyValueToCents(currencyFromPaste(value, locale)), 125050);
    }
    assert.equal(currencyFromPaste(locale === 'en-GB' ? '1,250' : '1.250', locale), '1250,00');
  }
});

test('la data contabile resta nello stesso mese anche in inglese', () => {
  assert.equal(monthName(7, 'en-GB'), 'July');
  assert.equal(listMonthLabel('2026-07', 'en-GB'), 'July 2026');
  assert.equal(formatCompactDate('2026-07-01', 'en-GB'), '01 Jul 2026');
  const date = new Date('2026-07-01T00:00:00Z');
  assert.equal(listDateFormatters('en-GB').compactDateTableLabel(date), '01 Jul');
  assert.equal(listDateFormatters('it-IT').mobileDateLabel(date), '1 lug');
});

test('le bandiere distinguono le lingue e i report mantengono gli stessi parametri ICU', () => {
  assert.equal(languages.it.flag, '🇮🇹');
  assert.equal(languages.en.flag, '🇬🇧');
  const parameters = (message: string) => message.match(/\{\w+\}/g)?.sort() ?? [];
  for (const key of Object.keys(itAnalytics) as (keyof typeof itAnalytics)[]) {
    assert.deepEqual(parameters(itAnalytics[key]), parameters(enAnalytics[key]), key);
  }
  for (const [locale, analytics] of [['it-IT', itAnalytics], ['en-GB', enAnalytics]] as const) {
    const t = createTranslator({locale, messages: {analytics}, namespace: 'analytics', onError(error) {throw error;}});
    assert.equal(t('quarterNumber', {v0: 2}), locale === 'it-IT' ? '2° trimestre' : 'Q2');
    assert.equal(t('vatPayableF24'), locale === 'it-IT' ? 'Importo IVA da versare (F24)' : 'VAT payable (F24)');
  }
});

test('Home e Dashboard mantengono lo stesso nome in italiano e inglese', () => {
  for (const navigation of [itNavigation, enNavigation]) {
    assert.equal(navigation.home, 'Home');
    assert.equal(navigation.dashboard, 'Dashboard');
  }
  for (const analytics of [itAnalytics, enAnalytics]) assert.equal(analytics.dashboard, 'Dashboard');
});

test('le traduzioni dei movimenti conservano i parametri e i codici dei filtri', async () => {
  const {recordPeriodOptions, quickPeriodLabel} = await import('../lib/period-selector');
  const {bulkConfirmationContent} = await import('../lib/bulk-confirmation');
  const parameters = (message: string) => new Set(message.match(/(?<!one )(?<!other )\{\w+(?=\}|,)/g) ?? []);
  for (const key of Object.keys(itRecords) as (keyof typeof itRecords)[]) {
    assert.deepEqual(parameters(itRecords[key]), parameters(enRecords[key]), key);
  }
  const translations = ([['it-IT', itRecords], ['en-GB', enRecords]] as const).map(([locale, records]) =>
    createTranslator({locale, messages: {records}, namespace: 'records', onError(error) {throw error;}}));
  for (const kind of ['expense', 'income'] as const) {
    const [it, en] = translations.map(tr => recordPeriodOptions(tr, kind));
    for (const key of ['quickDateOptions', 'quickBillingPeriodOptions'] as const) {
      assert.deepEqual(it[key].map(([value]) => value), en[key].map(([value]) => value));
    }
  }
  const [italian, english] = translations;
  assert.equal(italian('openOrders', {count: 1}), 'ordine aperto');
  assert.equal(english('openOrders', {count: 0}), 'open orders');
  assert.equal(english('linkedIncomeEntries', {count: 1}), 'linked income entry');
  assert.equal(english('linkedIncomeEntries', {count: 2}), 'linked income entries');
  assert.equal(quickPeriodLabel('previous_quarter', new Date(2026, 0, 15), english), 'Q4');
  assert.equal(bulkConfirmationContent(english, 'delete', 2).confirmLabel, 'Delete 2 expenses');
  assert.match(bulkConfirmationContent(english, 'invoice_emitted', 2, 1).message, /2 require an invoice/);
});

test('il registratore traduce gli errori SUB e i dati di anteprima senza modificare i nomi', async () => {
  const {receiptMessage} = await import('../lib/receipt-message');
  const {reduceReceiptLines} = await import('../lib/cash-register-lines');
  const tr = createTranslator({locale: 'en-GB', messages: {records: enRecords}, namespace: 'records', onError(error) {throw error;}});
  const lines = [{amount: 10, isFiscal: true, vatRate: 22}];
  const percent = reduceReceiptLines(lines, 10000, true);
  const fixed = reduceReceiptLines(lines, 1000, false);
  assert.ok(percent.error && fixed.error);
  assert.equal(receiptMessage(percent.error, tr), 'The percentage must be below 100%.');
  assert.equal(receiptMessage(fixed.error, tr), 'The discount must leave a positive amount.');
  assert.equal(receiptMessage('Banca non trovato o ambiguo: Cassa Roma. Configuralo prima di importare.', tr),
    'Bank “Cassa Roma” is missing or ambiguous. Check its settings before importing.');
  assert.equal(receiptMessage('Virgolette non valide alla riga 4.', tr), 'Invalid quotation marks on row 4.');
  assert.equal(tr('confirmImportOfReceipts', {count: 1}), 'Confirm import of 1 receipt');
  assert.equal(tr('confirmImportOfReceipts', {count: 2}), 'Confirm import of 2 receipts');
});

test('le impostazioni traducono tutti i permessi e i messaggi dei moduli aziendali', async () => {
  const {grantKeys, grants} = await import('../lib/access-profile');
  const {companyMessage} = await import('../lib/company-message');
  const {parseReceivingMethods} = await import('../lib/company-receiving-methods');
  const tr = createTranslator({locale: 'en-GB', messages: {settings: enSettings}, namespace: 'settings', onError(error) {throw error;}});
  for (const key of grantKeys) {
    assert.equal(itSettings[`grant_${key}`], grants[key][0]);
    assert.equal(itSettings[`help_${key}`], grants[key][1]);
    assert.ok(tr(`grant_${key}`));
    assert.ok(tr(`help_${key}`));
  }
  const form = new FormData();
  form.set('receiving', '0');
  const result = parseReceivingMethods(form);
  assert.ok(result.error);
  assert.equal(companyMessage(result.error, tr), 'Select an incoming payment method.');
  assert.equal(companyMessage('Inserisci nome e indirizzo della sede aggiuntiva 2 oppure rimuovila.', tr),
    'Enter a name and address for additional location 2 or remove it.');
  assert.equal(tr('usageIncome', {count: 1}), 'income entry');
  assert.equal(tr('usageIncome', {count: 3}), 'income entries');
});

test('shared notices use recipient language and preserve names and unrecognised messages', () => {
  const t = createTranslator({locale: 'en-GB', messages: {navigation: enNavigation}, namespace: 'navigation', onError(error) {throw error;}});
  const notice = {type: 'EXPENSE_OVERDUE', title: 'Spesa scaduta', message: 'Ditta: Uno: 1.250,50 €, scaduta da 1 giorni.'};
  assert.deepEqual(notificationMessage(notice, t, 'en-GB'), {title: 'Expense overdue', message: 'Ditta: Uno: €1,250.50, overdue by 1 day.'});
  assert.equal(notificationMessage(notice, t, 'it-IT').message, notice.message);
  assert.equal(notificationMessage({...notice, message: 'Testo libero'}, t, 'en-GB').message, 'Testo libero');
  assert.equal(notificationMessage({...notice, title: 'Altra scadenza'}, t, 'en-GB').message, notice.message);
  assert.equal(notificationMessage({type: 'INCOME_DUE_SOON', title: 'Entrata in scadenza', message: 'Demo: 12,00 €, scadenza tra 3 giorni.'}, t, 'en-GB').message, 'Demo: €12.00, due in 3 days.');
  assert.equal(notificationMessage({type: 'AUTOMATIC_CREDIT_COMPLETED', title: 'Accredito automatico registrato', message: 'Registrato l’accredito automatico dell’entrata #12.'}, t, 'en-GB').message, 'Automatic credit recorded for income #12.');
});

test('tracking validation translates file errors without changing the file name', () => {
  const t = createTranslator({locale: 'en-GB', messages: {tracking: enTracking}, namespace: 'tracking', onError(error) {throw error;}});
  assert.equal(trackingMessage('Il documento fattura 1.pdf è vuoto.', t), 'The file fattura 1.pdf is empty.');
  assert.equal(trackingMessage('La data fattura è obbligatoria per ogni fattura.', t), 'Each invoice requires an invoice date.');
  assert.equal(trackingMessage('External error', t), 'External error');
});

test('known recurring income errors translate while preserving the original description', () => {
  const t = createTranslator({locale: 'en-GB', messages: {navigation: enNavigation}, namespace: 'navigation'});
  const notice = {type: 'RECURRING_JOB_FAILED', title: 'Generazione entrata ricorrente non riuscita',
    message: 'Cliente: Rossi: Metodo di accredito o banca predefinita mancanti'};
  assert.equal(notificationMessage(notice, t, 'en-GB').message, 'Cliente: Rossi: Missing credit method or default bank');
});
