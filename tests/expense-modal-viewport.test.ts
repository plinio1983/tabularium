import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);

test('la modifica spesa misura il viewport prima del focus e segue la tastiera di sistema', () => {
  const values = new Map<string,string>();
  const modal = Object.assign(new EventTarget(), {style:{
    setProperty: values.set.bind(values), removeProperty: values.delete.bind(values)
  }});
  const viewport = Object.assign(new EventTarget(), {height:750,offsetTop:0});
  let frame!: () => void;
  let cleanup!: () => void;
  const window = Object.assign(new EventTarget(), {
    visualViewport:viewport, innerHeight:800,
    requestAnimationFrame(fn:()=>void) {frame=fn; return 1;},
    cancelAnimationFrame() {}
  });
  const react = {
    useRef: () => ({current:{closest:()=>modal}}),
    useState: () => [null,(host:unknown)=>assert.equal(host,modal)],
    useLayoutEffect(fn:()=>()=>void) {cleanup=fn();},
    useEffect() {}
  };
  const exports:Record<string,Function> = {};
  const code = readFileSync('components/MobileFormStickyActions.tsx','utf8');
  const compiled = ts.transpileModule(code,{compilerOptions:{
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022
  }});
  runInNewContext(compiled.outputText,{window,exports,require:(id:string) =>
    id === 'next-intl' ? testIntl : id === 'react' ? react : id === 'react/jsx-runtime' ? require(id) : {}});
  exports.default({currentStep:2,submitStep:6});
  const height = () => values.get('--expense-visible-height');
  assert.equal(height(),'750px');
  viewport.height=740;
  frame();
  assert.equal(height(),'740px');
  viewport.height=730;
  modal.dispatchEvent(new Event('animationend'));
  assert.equal(height(),'730px');
  viewport.height=360;
  viewport.dispatchEvent(new Event('resize'));
  assert.equal(height(),'360px');
  viewport.offsetTop=20;
  viewport.dispatchEvent(new Event('scroll'));
  assert.equal(values.get('--expense-visible-top'),'20px');
  viewport.height=730;
  viewport.offsetTop=0;
  window.dispatchEvent(new Event('resize'));
  assert.equal(height(),'730px');
  assert.equal(values.get('--expense-visible-top'),'0px');
  cleanup();
  viewport.dispatchEvent(new Event('resize'));
  assert.equal(values.size,0);
});
