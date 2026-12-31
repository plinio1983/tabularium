import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const compile = (file: string) => ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText;

for (const className of ['', 'month-report-mode-toggle']) {
  test(`report mode ${className || 'mobile'} moves immediately through the shared navigation switch`, () => {
    let selected: string | undefined, navigate: (() => void) | undefined;
    const routes: string[] = [];
    const pending = {current: null};
    const exports: any = {};
    runInNewContext(compile('../components/ReportPeriodTypeSwitch.tsx'), {exports,
      setTimeout: (callback: () => void) => {navigate = callback; return 1;}, clearTimeout() {}, window: {matchMedia: () => ({matches: false})},
      require: (name: string) => {
      if (name === 'next-intl') return testIntl;
        if (name === 'react') return {useState: (initial: string) => [selected ?? initial, (value: string) => {selected = value;}], useRef: () => pending, useEffect() {}};
        if (name === 'next/navigation') return {useRouter: () => ({push: (url: string) => routes.push(url)})};
        if (name === 'next/link') return {default: 'Link'};
        return require(name);
      }
    });
    const props = {value: 'overall', className, options: [{value: 'overall', label: 'Complessivo', href: '/months/2026/1?mode=overall&period=year'}, {value: 'fiscal', label: 'Fiscale', href: '/months/2026/1?mode=fiscal&period=year'}, {value: 'vat', label: 'IVA', href: '/months/2026/1?mode=vat&period=year'}]};
    const render = () => exports.default(props);
    render().props.children[1].props.onClick({button: 0, preventDefault() {}});
    assert.equal(render().props.children[1].props['aria-current'], 'page');
    assert.equal(routes.length, 0, 'feedback does not wait for the page response');
    navigate!();
    assert.deepEqual(routes, ['/months/2026/1?mode=fiscal&period=year']);
    render().props.children[2].props.onClick({button: 0, preventDefault() {}});
    assert.equal(render().props.children[2].props['aria-current'], 'page');
    navigate!();
    assert.equal(routes.at(-1), '/months/2026/1?mode=vat&period=year');
  });
}

test('mobile mode selector delegates to the shared switch and retains the period and return destination', () => {
  const exports: any = {};
  runInNewContext(compile('../components/ReportMobileModeSwitch.tsx'), {exports, URLSearchParams, require: (name: string) => {
      if (name === 'next-intl') return testIntl;
    if (name === './ReportPeriodTypeSwitch') return {default: 'SharedSwitch'};
    if (name === 'next/navigation') return {usePathname: () => '/months/2026/10', useSearchParams: () => new URLSearchParams('mode=overall&period=quarter&returnTo=%2F')};
    return require(name);
  }});
  const tree = exports.default();
  assert.equal(tree.type, 'SharedSwitch');
  const target = new URL(tree.props.options[1].href, 'http://localhost');
  assert.equal(target.searchParams.get('mode'), 'fiscal');
  assert.equal(target.searchParams.get('period'), 'quarter');
  assert.equal(target.searchParams.get('returnTo'), '/');
  const vat = tree.props.options[2];
  assert.equal(vat.label, 'IVA');
  assert.equal(vat.href, '/months/2026/10?mode=vat&period=quarter&returnTo=%2F');
});
