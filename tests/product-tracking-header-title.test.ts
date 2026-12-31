import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);

test('tracking header uses the full title whenever its actual available width permits', () => {
  let available = 300, full = false, resize = () => {};
  const container = {get clientWidth() {return available;}};
  const text = {closest: () => container, getBoundingClientRect: () => ({width: 260})};
  const exports: any = {};
  const source = ts.transpileModule(readFileSync(new URL('../components/ProductTrackingHeaderTitle.tsx', import.meta.url), 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}
  }).outputText;
  runInNewContext(source, {exports, ResizeObserver: class {constructor(callback: () => void) {resize = callback;} observe() {} disconnect() {}}, require: (name: string) => {
    if (name === 'next-intl') return testIntl;
    if (name === 'react') return {useRef: () => ({current: text}), useState: () => [full, (value: boolean) => {full = value;}], useLayoutEffect: (fn: Function) => fn()};
    return require(name);
  }});
  const label = () => exports.default().props.children.props.children[1];
  label();
  assert.equal(label(), 'Tracciamento prodotti');
  available = 230; resize();
  assert.equal(label(), 'Tracciamento');
  available = 280; resize();
  assert.equal(label(), 'Tracciamento prodotti');
});
