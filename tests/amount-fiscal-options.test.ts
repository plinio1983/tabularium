import {testIntl, testServerIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const exports: any = {};
const code = ts.transpileModule(readFileSync(new URL('../components/AmountFiscalOptions.tsx', import.meta.url), 'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX}
}).outputText;
runInNewContext(code, {exports, require: (name: string) => name === 'next-intl' ? testIntl : name === 'next-intl/server' ? testServerIntl : name === '@/components/FormControls' ? {FormField: 'FormField'} : require(name)});
function nodes(tree: any): any[] {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}

for (const mobile of [false, true]) {
  test(`${mobile ? 'mobile' : 'desktop'} fiscal controls expose current state and update fiscal status and VAT`, () => {
    const changes: unknown[] = [];
    const render = (fiscal: boolean, vatRate: string | number, disabled = false) => exports.default({mobile, fiscal, vatRate, disabled,
      onFiscalChange: (value: boolean) => changes.push(value), onVatChange: (value: string) => changes.push(value)});
    let tree = render(true, 10);
    const buttons = nodes(tree).filter(node => node.type === 'button');
    assert.equal(buttons.length, 6);
    if (mobile) {
      assert.equal(nodes(tree).find(node => node.type === 'FormField').props.label, 'Aliquota');
      assert.ok(buttons.slice(2).every(node => node.props.className.includes('btn-lg')));
      assert.equal(nodes(tree).some(node => node.props?.className === 'btn-group'), false);
    }
    assert.equal(buttons[0].props['aria-pressed'], true);
    assert.equal(buttons[4].props['aria-pressed'], true);
    buttons[0].props.onClick();
    assert.deepEqual(changes, []);
    buttons[1].props.onClick();
    buttons[5].props.onClick();
    assert.deepEqual(changes, [false, '22']);
    tree = render(false, '22');
    const nonFiscal = nodes(tree).filter(node => node.type === 'button');
    assert.equal(nonFiscal[1].props['aria-pressed'], true);
    assert.equal(nonFiscal[2].props['aria-pressed'], true);
    assert.equal(nonFiscal[5].props['aria-pressed'], false);
    assert.ok(nonFiscal.slice(2).every(node => node.props.disabled));
    nonFiscal[5].props.onClick();
    assert.deepEqual(changes, [false, '22']);
    const disabledButtons = nodes(render(true, '22', true)).filter(node => node.type === 'button');
    assert.ok(disabledButtons.every(node => node.props.disabled));
    disabledButtons[1].props.onClick();
    disabledButtons[2].props.onClick();
    assert.deepEqual(changes, [false, '22']);
    if (!mobile) assert.equal(tree.props.label, 'Aliquota IVA');
  });
}
