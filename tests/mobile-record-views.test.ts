import {testIntl, testServerIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {resetRecordListHref} from '../lib/linked-record-list';

const require = createRequire(import.meta.url);
function render(query: string, pathname = '/expenses', kind = 'expense', linkedListHref?: string) {
  const history: Array<{method: string; href: string}> = [];
  const exports: any = {};
  const source = ts.transpileModule(readFileSync(new URL('../components/MobileRecordViews.tsx', import.meta.url), 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}
  }).outputText;
  runInNewContext(source, {exports, URLSearchParams, require: (name: string) => {
   if (name === 'next-intl') return testIntl;
   if (name === 'next-intl/server') return testServerIntl;
    if (name === 'react') return {useState: () => [true, () => {}], useRef: (value: unknown) => ({current: value}), useEffect() {}, useLayoutEffect() {}};
    if (name === 'next/navigation') return {usePathname: () => pathname, useSearchParams: () => new URLSearchParams(query), useRouter: () => ({replace: (href: string) => history.push({method: 'router-replace', href})})};
    if (name === 'next/link') return {default: 'a'};
    if (name.startsWith('@/lib/')) return require(name.replace('@/', '../'));
    return require(name);
  }, window: {scrollY: 180, location: {search: query}, history: {
    pushState: (_: unknown, __: string, href: string) => history.push({method: 'push', href}),
    replaceState: (_: unknown, __: string, href: string) => history.push({method: 'replace', href})
  }}});
  const tree = exports.default({summary: 'Riepilogo', children: 'Lista', title: kind === 'income' ? 'Lista entrate' : 'Lista spese', count: 12, kind, linkedListHref});
  return {tree, history, closeButton: exports.MobileRecordCloseButton()};
}

test('apertura conserva filtri ripetuti e ordinamento e aggiunge uno stato alla cronologia', () => {
  const {tree, history} = render('category=1&category=2&mobileSort=amount_desc');
  const link = tree.props.children[0].props.children[1];
  let prevented = false;
  link.props.onClick({preventDefault() {prevented = true;}});
  assert.equal(prevented, true);
  assert.equal(history[0].method, 'push');
  const query = new URL(history[0].href, 'http://localhost').searchParams;
  assert.deepEqual(query.getAll('category'), ['1', '2']);
  assert.equal(query.get('mobileSort'), 'amount_desc');
  assert.equal(query.get('mobileList'), '1');
});

test('chiusura di un accesso diretto resta sulle spese e mantiene i filtri', () => {
  const {tree, history, closeButton} = render('mobileList=1&residual=open');
  assert.equal(tree.props['data-list-open'], true);
  closeButton.props.onClick();
  assert.deepEqual(history, [{method: 'replace', href: '/expenses?residual=open'}]);
});

test('il link permette apertura in altra scheda', () => {
  const {tree, history} = render('');
  tree.props.children[0].props.children[1].props.onClick({ctrlKey: true, preventDefault() {assert.fail();}});
  assert.equal(history.length, 0);
});

test('incassi: apertura e chiusura mantengono ricerca e ordinamento sulla pagina corretta', () => {
  const {tree, history, closeButton} = render('customerQuick=Cliente&mobileSort=amount_desc&mobileList=1', '/incomes', 'income');
  const link = tree.props.children[0].props.children[1];
  assert.match(link.props.className, /is-income/);
  assert.equal(link.props.children[0].props.children[0], 'Visualizza entrate');
  link.props.onClick({preventDefault() {}});
  assert.equal(history[0].href, '/incomes?customerQuick=Cliente&mobileSort=amount_desc&mobileList=1');
  closeButton.props.onClick();
  assert.equal(history[1].href, '/incomes?customerQuick=Cliente&mobileSort=amount_desc');
});

for (const [pathname, kind] of [['/suppliers/7', 'expense'], ['/employees/8', 'expense'], ['/clients/9', 'income'], ['/expenses/payments', 'expense'], ['/incomes/credits', 'income'], ['/incomes/cash-register/receipts', 'income'], ['/recurring-expenses/10', 'expense'], ['/recurring-incomes/11', 'income']]) {
  test(`${pathname}: apertura e chiusura dei movimenti collegati conservano il ritorno al dettaglio`, () => {
    const params = new URLSearchParams({returnTo: '/expenses?mobileList=1&supplierQuick=Test', mobileList: '1', page: '2', sort: 'date', direction: 'desc'});
    const {tree, history, closeButton} = render(params.toString(), pathname, kind);
    tree.props.children[0].props.children[1].props.onClick({preventDefault() {}});
    const opened = new URL(history[0].href, 'http://localhost');
    assert.equal(opened.pathname, pathname);
    assert.equal(opened.searchParams.get('mobileList'), '1');
    closeButton.props.onClick();
    const closed = new URL(history[1].href, 'http://localhost');
    assert.equal(closed.pathname, pathname);
    assert.equal(closed.searchParams.has('mobileList'), false);
    assert.equal(closed.searchParams.get('returnTo'), params.get('returnTo'));
    for (const key of ['page', 'sort', 'direction']) {
      assert.equal(opened.searchParams.get(key), params.get(key));
      assert.equal(closed.searchParams.get(key), params.get(key));
    }
  });
}


test('Report scontrini returns to the register on close, including after resetting filters', () => {
  const filters = {mobileList: '1', incomeType: 'receipts', listReturnTo: '/incomes/cash-register', amount: '25'};
  const reset = new URL(resetRecordListHref('/incomes', filters, true), 'http://localhost');
  assert.equal(reset.searchParams.get('incomeType'), 'receipts');
  assert.equal(reset.searchParams.has('amount'), false);
  for (const query of [new URLSearchParams(filters).toString(), reset.search]) {
    const {tree, closeButton, history} = render(query, '/incomes', 'income');
    assert.equal(tree.props['data-list-open'], true);
    closeButton.props.onClick();
    assert.deepEqual(history, [{method: 'router-replace', href: '/incomes/cash-register'}]);
  }
});

test('linked details navigate to the main list instead of revealing their embedded mobile list', () => {
  const href = '/expenses?mobileList=1&supplierId=7&dateQuick=all&listReturnTo=%2Fsuppliers%2F7';
  const {tree, history} = render('mobileList=1', '/suppliers/7', 'expense', href);
  assert.equal(tree.props['data-list-open'], false);
  assert.equal(tree.props['data-external-list'], true);
  const link = tree.props.children[0].props.children[1];
  assert.equal(link.props.href, href);
  link.props.onClick({preventDefault() {assert.fail('Next Link must handle the navigation');}});
  assert.equal(history.length, 0);
  assert.equal(tree.props.children[1].props.children, 'Lista', 'desktop embedded content is preserved');
});

for (const [pathname, detail] of [['/expenses', '/suppliers/7?returnTo=%2Fsuppliers%3Fq%3DTest'], ['/expenses', '/employees/8'], ['/expenses/payments', '/employees/8?returnTo=%2Femployees'], ['/expenses/payments', '/suppliers/7'], ['/incomes/credits', '/clients/9'], ['/incomes', '/clients/9']]) {
  test(`closing ${pathname} returns to ${detail} rather than the list summary`, () => {
    const {closeButton, history} = render(new URLSearchParams({mobileList: '1', listReturnTo: detail}).toString(), pathname);
    assert.equal(closeButton.props['aria-label'], 'Chiudi lista e torna al dettaglio');
    assert.equal(closeButton.props['data-page-transition-back'], detail);
    closeButton.props.onClick();
    assert.deepEqual(history, [{method: 'router-replace', href: detail}]);
  });
}

test('la chiusura dei dati di pagamento torna alla scheda azienda', () => {
  const {tree, closeButton, history} = render('mobileList=1', '/settings/company', 'company');
  assert.equal(tree.props['data-list-open'], true);
  assert.equal(closeButton.props['aria-label'], 'Torna ai dati azienda');
  closeButton.props.onClick();
  assert.deepEqual(history, [{method:'replace', href:'/settings/company'}]);
});
