import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import * as currency from '../lib/currency-input';
import * as lines from '../lib/cash-register-lines';
import * as time from '../lib/company-time';
import {euro} from '../lib/money';
const require = createRequire(import.meta.url);
const nodes = (tree: any): any[] => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];
function setup(mode = 'create', initialReceipt: any = null, returnTo = '/incomes', overrides = {}) {
  const states: any[] = [], refs: any[] = [], posts: any[] = [];
  const listeners = new Map<string, Function>();
  let index = 0, refIndex = 0, fail = false;
  const exports: any = {};
  const src = ts.transpileModule(readFileSync(new URL('../components/CashRegister.tsx', import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText;
  runInNewContext(src, {exports, document: {body: {}}, window: {addEventListener: (name: string, fn: Function) => listeners.set(name, fn), removeEventListener() {}}, requestAnimationFrame: (fn: Function) => fn(), crypto: {randomUUID: () => '619f9a97-725a-4f30-8b03-ab9427c51d3b'}, fetch: async (_url: string, options: any) => {posts.push(JSON.parse(options.body)); return {ok: !fail, json: async () => fail ? {error: 'DB non disponibile'} : {receipt: {id: 1}}};}, require: (name: string) => {
    if (name === 'next-intl') return testIntl;
    if (name === 'react') return {useState(initial: any) {const i = index++; if (!(i in states)) states[i] = i === 13 ? true : i === 12 ? '619f9a97-725a-4f30-8b03-ab9427c51d3b' : typeof initial === 'function' ? initial() : initial; return [states[i], (value: any) => {states[i] = typeof value === 'function' ? value(states[i]) : value;}];}, useRef(initial: any) {const i = refIndex++; return refs[i] ?? (refs[i] = {current: initial});}, useMemo: (fn: Function) => fn(), useEffect(fn: Function) {if (fn.toString().includes('window.addEventListener')) fn();}};
    if (name === './FloatingFeedback') return {default: 'FloatingFeedback'};
    if (name === 'react-dom') return {createPortal: (tree: any) => tree};
    if (name === 'next/link') return {default: 'Link'};
    if (name === 'next/navigation') return {useRouter: () => ({push() {}, refresh() {}})};
    if (name.endsWith('CompanyTimeZoneProvider')) return {useCompanyTimeZone: () => 'Europe/Rome'};
    if (name.endsWith('date-format')) return require('../lib/date-format');
    if (name.endsWith('currency-input')) return currency;
    if (name.endsWith('receipt-message')) return require('../lib/receipt-message');
    if (name.endsWith('cash-register-lines')) return lines;
    if (name.endsWith('company-time')) return time;
    if (name.endsWith('FormControls')) return {SelectField: 'SelectField'};
    if (name.endsWith('money')) return {euro};
    return require(name);
  }});
  const props = {methods: [{id: 1, name: 'Cash', systemRole: 'CASH', icon: '€', defaultBankId: 1, bankRules: []}, {id: 2, name: 'Carta', systemRole: null, icon: '▣', defaultBankId: 2, bankRules: []}], banks: [{id: 1, name: 'Cassa'}], channels: [{id: 1, name: 'Negozio'}], categories: [{id: 1, name: 'Vendite'}], defaultCategoryId: 1, defaultChannelId: 1, primaryMethodId: 2, initialDate: '2026-10-14', mode, initialReceipt, returnTo, ...overrides};
  const render = () => {index = 0; refIndex = 0; return nodes(exports.default(props));};
  const button = (label: string) => render().find(node => node.type === 'button' && (node.props.children === label || node.props['aria-label'] === label || Array.isArray(node.props.children) && (node.props.children.includes(label) || node.props.children.filter((part: any) => typeof part === 'string' || typeof part === 'number').join('').trim() === label)));
  return {render, button, posts, key(key: string, modifiers: Record<string, boolean> = {}) {const target = {matches: () => false, closest: () => null, focus() {}}; render().find(node => node.type === 'input' && node.props.readOnly).props.ref.current = target; listeners.get('keydown')!({key, target, ...modifiers, preventDefault() {}});}, setFail() {fail = true;}, type(value: string) {for (const digit of value) button(digit).props.onClick();}};
}

test('Report scontrini opens the mobile list filtered to receipts', () => {
  const link = setup().render().find(node => node.props.children === 'Report scontrini');
  const url = new URL(link.props.href, 'http://localhost');
  assert.equal(url.pathname, '/incomes');
  assert.equal(url.searchParams.get('incomeType'), 'receipts');
  assert.equal(url.searchParams.get('listReturnTo'), '/incomes/cash-register');
  assert.equal(url.searchParams.get('mobileList'), '1');
});

test('cash register adds multiple rates, returns from methods on typing, and retains the basket on clear', () => {
  const app = setup();
  assert.equal(app.button('Aggiungi').props.disabled, true);
  assert.equal(app.button('Non Fisc.').props.disabled, true);
  app.type('1220'); app.button('Aggiungi').props.onClick();
  assert.equal(app.render().find(node => node.props.className === 'cash-register-panel-slider').props['data-methods-open'], true);
  app.type('1100');
  assert.equal(app.render().find(node => node.props.className === 'cash-register-panel-slider').props['data-methods-open'], false);
  app.button('10%').props.onClick(); app.button('Aggiungi').props.onClick();
  app.type('500'); app.button('Non Fisc.').props.onClick(); app.button('Aggiungi').props.onClick();
  assert.equal(app.button('Carta').props.disabled, true);
  app.type('100'); app.button('Azzera importo').props.onClick();
  assert.equal(app.render().find(node => node.props.className === 'cash-register-panel-slider').props['data-methods-open'], true);
  assert.equal(app.render().find(node => node.props['aria-label'] === 'Importo da aggiungere').props.value, '28,20');
  app.button('Indietro').props.onClick();
  assert.equal(app.render().find(node => node.props['aria-label'] === 'Importo da aggiungere').props.value, '5,00');
  assert.equal(app.button('Non Fisc.').props['aria-pressed'], true);
});

test('confirmation cancels without clearing amounts and final receipt has one request with all lines', async () => {
  const app = setup(); app.type('1220'); app.button('Aggiungi').props.onClick();
  app.button('Cash').props.onClick();
  assert.ok(app.render().some(node => node.props.role === 'dialog'));
  app.button('Annulla e torna al registratore').props.onClick();
  assert.equal(app.render().some(node => node.props.role === 'dialog'), false);
  app.button('Cash').props.onClick();
  assert.ok(app.button('INCASSA').props.className.includes('btn-success'));
  assert.equal(app.button('INCASSA').props.className.includes('btn-primary'), false);
  assert.ok(nodes(app.button('INCASSA')).some(node => node.props['aria-hidden'] === 'true' && node.props.children === '✓'));
  const submit = app.button('INCASSA').props.onClick;
  submit(); submit();
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(app.posts.length, 1);
  assert.equal(app.posts[0].lines.length, 1);
  assert.equal(app.posts[0].lines[0].amount, 12.2);
  assert.equal(app.render().some(node => node.props.role === 'dialog'), false);
});

test('failed receipt submission keeps the confirmation and every amount for retry', async () => {
  const app = setup(); app.type('1220'); app.button('Aggiungi').props.onClick(); app.button('Cash').props.onClick(); app.setFail();
  app.button('INCASSA').props.onClick(); await new Promise(resolve => setTimeout(resolve, 10));
  assert.ok(app.render().some(node => node.props.role === 'dialog'));
  assert.ok(app.render().some(node => node.props.role === 'alert' && node.props.children === 'DB non disponibile'));
  assert.equal(app.posts[0].lines[0].amount, 12.2);
});

test('computer keyboard adds a default VAT line with Enter and clearing a draft returns to methods', () => {
  const app = setup();
  for (const digit of '1220') app.key(digit);
  app.key('Enter');
  assert.ok(app.render().some(node => node.props.id === 'cash-register-keyboard-title' && node.props.children === 'Seleziona reparto IVA'));
  app.key('Enter');
  assert.equal(app.render().find(node => node.props.className === 'cash-register-panel-slider').props['data-methods-open'], true);
  app.key('1');
  assert.equal(app.render().find(node => node.props.className === 'cash-register-panel-slider').props['data-methods-open'], false);
  app.key('Escape');
  assert.equal(app.render().find(node => node.props.className === 'cash-register-panel-slider').props['data-methods-open'], true);
});

test('editing and copying existing receipts load all lines without flattening their VAT', () => {
  const receipt = {id: 9, amount: 23.2, isFiscal: true, vatRate: 0, incomeCategoryId: 1, salesChannelId: 1, bankId: 1, paymentMethodId: 1, description: 'Originale', receiptLines: [{amount: 12.2, isFiscal: true, vatRate: 22}, {amount: 11, isFiscal: true, vatRate: 10}]};
  for (const mode of ['edit', 'copy']) {
    const app = setup(mode, receipt);
    app.button('Cash').props.onClick();
    if (mode === 'edit') app.button('Conferma modifiche').props.onClick();
    const list = app.render().find(node => node.props['aria-label'] === 'Importi inseriti');
    assert.equal(nodes(list).filter(node => node.type === 'li').length, 2);
    assert.ok(app.render().some(node => node.type === 'strong' && node.props.children === euro(23.2)));
  }
});

test('editing preselects the saved payment method and opens confirmation only through the confirmation button', () => {
  const app = setup('edit', {id: 9, amount: 12.2, isFiscal: true, vatRate: 22, incomeCategoryId: 1, salesChannelId: 1, bankId: 1, paymentMethodId: 2});
  assert.equal(app.button('Carta').props['aria-pressed'], true);
  assert.equal(app.render().some(node => node.props.role === 'dialog'), false);
  app.button('Cash').props.onClick();
  assert.equal(app.button('Cash').props['aria-pressed'], true);
  assert.equal(app.button('Carta').props['aria-pressed'], false);
  assert.equal(app.render().some(node => node.props.role === 'dialog'), false);
  app.button('Conferma modifiche').props.onClick();
  assert.ok(app.render().some(node => node.props.role === 'dialog'));
  app.button('Annulla e torna al registratore').props.onClick();
  assert.equal(app.button('Cash').props['aria-pressed'], true);
});


test('keyboard shortcuts do not enter amounts', () => {
  const app = setup();
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey', 'isComposing']) app.key('5', {[modifier]: true});
  assert.equal(app.button('Aggiungi').props.disabled, true);
  app.key('5');
  assert.equal(app.button('Aggiungi').props.disabled, false);
});

test('undoing an imported line preserves its description and a successful checkout permits a new basket', async () => {
  const app = setup('copy', {id: 9, amount: 12.2, isFiscal: true, vatRate: 22, incomeCategoryId: 1, salesChannelId: 1, bankId: 1, paymentMethodId: 1, receiptLines: [{amount: 12.2, isFiscal: true, vatRate: 22, description: 'Articolo originale'}]});
  app.button('Indietro').props.onClick();
  app.button('Aggiungi').props.onClick();
  app.button('Cash').props.onClick();
  app.button('INCASSA').props.onClick();
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(app.posts[0].lines[0].description, 'Articolo originale');
  assert.equal(app.button('Aggiungi').props.disabled, true);
  app.type('200'); app.button('Aggiungi').props.onClick();
  assert.equal(app.render().find(node => node.props['aria-label'] === 'Importo da aggiungere').props.value, '2,00');
});


test('cancel receipt clears the current basket and returns to VAT entry', () => {
  const app = setup();
  app.type('1220'); app.button('Aggiungi').props.onClick();
  app.type('500'); app.button('Aggiungi').props.onClick();
  app.button('Annulla scontrino').props.onClick();
  assert.equal(app.button('Aggiungi').props.disabled, true);
  assert.equal(app.render().find(node => node.props.className === 'cash-register-panel-slider').props['data-methods-open'], false);
  assert.ok(app.render().some(node => node.type === 'strong' && node.props.children === euro(0)));
  assert.equal(app.posts.length, 0);
});


test('cash register does not expose the technical income category', () => {
  const app = setup();
  assert.equal(app.render().some(node => node.props['aria-label'] === 'Categoria'), false);
  app.type('1220'); app.button('Aggiungi').props.onClick(); app.button('Cash').props.onClick();
  assert.equal(app.render().some(node => node.type === 'dt' && node.props.children === 'Categoria'), false);
});


test('keyboard VAT modal follows the current department and applies the arrow selection to the line', async () => {
  const app = setup(); app.type('1220');
  app.key('Enter');
  const sheet = () => app.render().find(node => node.props.className === 'cash-register-method-modal cash-register-keyboard-choice-modal');
  assert.ok(nodes(sheet()).some(node => node.type === 'button' && node.props.children === 'Rep. 22%' && node.props['aria-pressed']));
  app.key('ArrowLeft');
  assert.ok(nodes(sheet()).some(node => node.type === 'button' && node.props.children === 'Rep. 10%' && node.props['aria-pressed']));
  app.key('Enter');
  assert.equal(sheet(), undefined);
  app.key('Enter');
  assert.ok(app.render().some(node => node.props.id === 'cash-register-keyboard-title' && node.props.children === 'Seleziona metodo di pagamento'));
  app.key('ArrowLeft'); app.key('Enter');
  assert.ok(app.button('INCASSA'));
  app.key('Enter'); app.key('Enter');
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(app.posts.length, 1);
  assert.equal(app.posts[0].lines[0].vatRate, 10);
  assert.equal(app.posts[0].paymentMethodId, 1);
});

test('keyboard escape and cancellation preserve drafts and added lines', () => {
  const app = setup(); app.type('500'); app.button('Non Fisc.').props.onClick();
  app.key('Enter');
  const sheet = () => app.render().find(node => node.props.className === 'cash-register-method-modal cash-register-keyboard-choice-modal');
  assert.ok(nodes(sheet()).some(node => node.type === 'button' && node.props.children === 'Non Fisc.' && node.props['aria-pressed']));
  app.key('Escape');
  assert.equal(sheet(), undefined);
  assert.equal(app.render().find(node => node.props['aria-label'] === 'Importo da aggiungere').props.value, '5,00');
  app.key('Enter'); app.key('Enter'); app.key('Enter');
  assert.equal(nodes(sheet()).filter(node => node.props['aria-pressed'] !== undefined).length, 1);
  app.key('Escape');
  assert.equal(sheet(), undefined);
  assert.equal(app.render().find(node => node.props['aria-label'] === 'Importo da aggiungere').props.value, '5,00');
  app.key('Enter'); app.key('Enter'); app.key('Enter'); app.key('Enter');
  app.key('ArrowDown'); app.key('Enter');
  assert.equal(app.render().some(node => node.props.role === 'dialog'), false);
  assert.ok(app.render().some(node => node.type === 'strong' && node.props.children === euro(5)));
  app.key('Enter'); app.key('Enter'); app.key('Escape');
  assert.equal(app.render().some(node => node.props.role === 'dialog'), false);
  assert.equal(app.posts.length, 0);
});

test('keyboard empty input and repeated Enter cannot advance or create extra receipt lines', () => {
  const app = setup(); app.key('Enter');
  assert.equal(app.render().some(node => node.props.role === 'dialog'), false);
  app.type('100'); app.key('Enter'); app.key('Enter', {repeat: true});
  assert.ok(app.render().some(node => node.props.id === 'cash-register-keyboard-title'));
  app.key('Enter'); app.key('Enter', {repeat: true});
  assert.equal(app.render().some(node => node.props.role === 'dialog'), false);
  assert.equal(app.render().find(node => node.props['aria-label'] === 'Importo da aggiungere').props.value, '1,00');
});

test('main display shows the basket total during payment selection and the draft while entering a new amount', () => {
  const app = setup();
  const display = () => app.render().find(node => node.props['aria-label'] === 'Importo da aggiungere').props.value;
  app.type('1220'); app.button('Aggiungi').props.onClick();
  assert.equal(display(), '12,20');
  app.type('100');
  assert.equal(display(), '1,00');
  app.button('Azzera importo').props.onClick();
  assert.equal(display(), '12,20');
  app.type('1100'); app.button('Aggiungi').props.onClick();
  assert.equal(display(), '23,20');
  app.button('Indietro').props.onClick();
  assert.equal(display(), '11,00');
});


test('Escape at payment selection restores the last amount and VAT, in the register and keyboard modal', () => {
  for (const openModal of [false, true]) {
    const app = setup();
    app.type('1220'); app.button('Aggiungi').props.onClick();
    app.type('1100'); app.button('10%').props.onClick(); app.button('Aggiungi').props.onClick();
    if (openModal) app.key('Enter');
    app.key('Escape');
    assert.equal(app.render().some(node => node.props.role === 'dialog'), false);
    assert.equal(app.render().find(node => node.props['aria-label'] === 'Importo da aggiungere').props.value, '11,00');
    assert.equal(app.button('10%').props['aria-pressed'], true);
    assert.ok(app.render().some(node => node.props.className === 'text-success' && node.props.children === euro(10)));
    assert.equal(app.render().find(node => node.props.className === 'cash-register-panel-slider').props['data-methods-open'], false);
    assert.equal(app.posts.length, 0);
  }
});

test('editing clears the displayed stored total locally and replaces it only on save', async () => {
  const receipt = {id: 9, amount: 23.2, isFiscal: true, vatRate: 0, salesChannelId: 1, incomeCategoryId: 1, paymentMethodId: 1, bankId: 1, description: 'Vendita originale', receiptLines: [{amount: 12.2, isFiscal: true, vatRate: 22}, {amount: 11, isFiscal: true, vatRate: 10}]};
  const app = setup('edit', receipt);
  const display = () => app.render().find(node => node.props['aria-label'] === 'Importo da aggiungere').props.value;
  assert.equal(display(), '23,20');
  app.button('Azzera importo').props.onClick();
  assert.ok(['', '0,00'].includes(display()));
  assert.equal(app.button('Cash').props.disabled, true);
  assert.equal(app.posts.length, 0);
  app.type('500'); app.button('Aggiungi').props.onClick();
  app.type('200'); app.button('Azzera importo').props.onClick();
  assert.equal(display(), '5,00');
  app.button('Cash').props.onClick();
  app.button('Conferma modifiche').props.onClick();
  app.button('SALVA MODIFICHE').props.onClick();
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(app.posts.length, 1);
  assert.equal(app.posts[0].lines.length, 1);
  assert.equal(app.posts[0].lines[0].amount, 5);
  assert.equal(app.posts[0].description, 'Vendita originale');
});


test('closing a new receipt returns to the originating receipt view with its filters', () => {
  for (const returnTo of ['/incomes', '/incomes/cash-register/receipts?fiscal=yes&dateQuick=this_month', '/incomes/cash-register/receipts?mobileList=1']) {
    const app = setup('create', null, returnTo);
    const close = app.render().find(node => node.props['aria-label'] === 'Chiudi');
    assert.equal(close.props.href, returnTo);
  }
});

function multiRegister() {
  const app = setup('create', null, '/incomes', {
    primaryMethodId: 3,
    methods: [
      {id: 2, name:'Carta', defaultBankId:2, bankRules:[{salesChannelId:1, bankId:3}]},
      {id: 1, name:'Cash', systemRole:'CASH', defaultBankId:1, bankRules:[]},
      {id: 3, name:'POS', defaultBankId:2, bankRules:[]}
    ],
    banks:[{id:1,name:'Cassa'}, {id:2,name:'Banca'}, {id:3,name:'Banca negozio'}]
  });
  app.type('1234');
  return app;
}

test('la freccia mostra tutti i metodi, rispetta il canale e torna al pannello dopo annullamento', async () => {
  const app = multiRegister();
  const more = () => app.button('Tutti i metodi di pagamento');
  app.button('Aggiungi').props.onClick();
  assert.ok(app.button('Cash') && app.button('POS'));
  assert.equal(app.button('Carta'), undefined);
  more().props.onClick();
  assert.equal(more().props['aria-expanded'], true);
  assert.ok(app.render().some(node => node.props.children === 'Banca negozio'));
  app.key('ArrowLeft'); app.key('ArrowDown'); app.key('Enter');
  assert.ok(app.button('INCASSA'));
  assert.ok(app.render().some(node => node.type === 'dd' && node.props.children === 'Banca negozio'));
  app.button('Torna ai metodi di pagamento').props.onClick();
  assert.equal(more().props['aria-expanded'], true);
  app.key('Escape');
  assert.equal(more().props['aria-expanded'], false);
  assert.equal(more().props.disabled, false);
  more().props.onClick();
  app.key('ArrowRight'); app.key('Enter');
  app.button('INCASSA').props.onClick();
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(app.posts.length, 1);
  assert.equal(app.posts[0].paymentMethodId, 2);
  assert.equal(app.posts[0].lines.length, 1);
  assert.equal(app.render().some(node => node.props.role === 'dialog'), false);
});

test('la freccia non serve con due metodi e i non fiscali restano limitati a Cash', () => {
  assert.equal(setup().button('Tutti i metodi di pagamento'), undefined);
  const app = multiRegister();
  app.button('Non Fisc.').props.onClick();
  app.button('Aggiungi').props.onClick();
  app.button('Tutti i metodi di pagamento').props.onClick();
  assert.equal(app.button('POS').props.disabled, true);
  app.key('ArrowRight'); app.key('Enter');
  assert.ok(app.render().some(node => node.type === 'dd' && node.props.children === 'Cash'));
});

test('SUB su bozza usa la digitazione naturale, conserva IVA e attende Aggiungi', () => {
  const app = setup();
  const display = () => app.render().find(node => node.type === 'input' && node.props.readOnly).props.value;
  assert.equal(app.button('SUB').props.disabled, true);
  assert.equal(app.button('%').props.disabled, true);
  app.type('5000'); app.button('10%').props.onClick();
  app.button('SUB').props.onClick();
  assert.equal(display(), 'SUB: ');
  assert.equal(app.button('SUB').props['aria-pressed'], true);
  assert.equal(app.button('Applica SUB').props.disabled, true);
  assert.equal(app.button('Aggiungi'), undefined);
  assert.equal(app.button('10%'), undefined);
  app.type('12,505');
  assert.equal(display(), 'SUB: 12,50');
  app.button('%').props.onClick();
  assert.equal(display(), 'SUB: 12,50%');
  app.button('Applica SUB').props.onClick();
  assert.equal(display(), '43,75');
  assert.equal(app.button('10%').props['aria-pressed'], true);
  assert.equal(app.button('SUB').props['aria-pressed'], false);
  assert.equal(app.button('%').props.disabled, true);
  app.button('SUB').props.onClick(); app.type('3,75'); app.button('Applica SUB').props.onClick();
  assert.equal(display(), '40,00');
  assert.equal(app.button('Aggiungi').props.disabled, false);
  assert.equal(app.posts.length, 0);
});

test('SUB da tastiera distingue bozza e totale, salva solo le righe ridotte e lascia intatte le aggiunte successive', async () => {
  const app = setup();
  const display = () => app.render().find(node => node.type === 'input' && node.props.readOnly).props.value;
  app.type('5000'); app.button('Aggiungi').props.onClick();
  app.type('4000'); app.button('10%').props.onClick();
  for (const digit of '-10') app.key(digit);
  app.key('Enter');
  assert.equal(display(), '30,00');
  app.button('Aggiungi').props.onClick();
  assert.equal(display(), '80,00');
  for (const digit of '-12.5/') app.key(digit);
  assert.equal(display(), 'SUB: 12,5%');
  assert.equal(app.button('Carta'), undefined);
  app.key('Enter');
  assert.equal(display(), '70,00');
  assert.equal(app.button('Carta').props.disabled, false);
  app.type('500'); app.button('Non Fisc.').props.onClick(); app.button('Aggiungi').props.onClick();
  assert.equal(app.button('Carta').props.disabled, true);
  app.button('Cash').props.onClick(); await app.button('INCASSA').props.onClick();
  assert.deepEqual(JSON.parse(JSON.stringify(app.posts[0].lines)), [
    {amount: 43.75, isFiscal: true, vatRate: 22},
    {amount: 26.25, isFiscal: true, vatRate: 10},
    {amount: 5, isFiscal: false, vatRate: 0}
  ]);
});

test('SUB in modifica annulla senza perdere lo scontrino e impedisce riduzioni eccessive', () => {
  const app = setup('edit', {id: 9, amount: 20, isFiscal: true, vatRate: 22, salesChannelId: 1, incomeCategoryId: 1, paymentMethodId: 1, bankId: 1});
  const display = () => app.render().find(node => node.type === 'input' && node.props.readOnly).props.value;
  app.key('-'); app.type('100'); app.key('/');
  assert.equal(app.button('Applica SUB').props.disabled, true);
  app.key('Enter'); assert.equal(display(), 'SUB: 100%');
  app.button('Azzera riduzione').props.onClick(); assert.equal(display(), 'SUB: ');
  app.type('50'); assert.equal(app.button('Applica SUB').props.disabled, true);
  app.key('/'); assert.equal(app.button('Applica SUB').props.disabled, false);
  app.key('Delete'); assert.equal(display(), 'SUB: ');
  app.key('Escape'); assert.equal(display(), '20,00');
  app.key('-'); app.type('10'); app.key('-'); assert.equal(display(), '20,00');
  app.key('-'); app.type('10'); app.key('Backspace'); app.key('Enter');
  assert.equal(display(), '19,00');
  assert.equal(app.button('Conferma modifiche').props.disabled, false);
  assert.equal(app.posts.length, 0);
});

test('SUB mantiene la dimensione del display attivando e disattivando la percentuale', () => {
  const app = setup();
  const size = () => app.render().find(node => node.props['aria-label'] === 'Riduzione').props.style?.fontSize;
  app.type('5000'); app.key('-');
  const initial = size();
  for (const digit of '20,25') {
    app.key(digit);
    app.key('/');
    assert.equal(size(), initial);
    app.key('/');
    assert.equal(size(), initial);
  }
});
