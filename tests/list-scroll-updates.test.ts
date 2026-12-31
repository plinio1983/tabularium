import {testIntl, testServerIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

test('list scroll batches floating visibility updates without resynchronizing selection', () => {
  const exports: any = {};
  const listeners = new Map<string, Function>();
  const frames = new Map<number, Function>();
  const queries: string[] = [];
  let nextFrame = 0, cleanup: Function;
  runInNewContext(ts.transpileModule(readFileSync(new URL('../components/BulkSelectionController.tsx', import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText, {
    exports, AbortController,
    require: (name: string) => name === 'next-intl' ? testIntl : name === 'next-intl/server' ? testServerIntl : name === 'react' ? {useLayoutEffect: (fn: Function) => {cleanup = fn();}} : name === 'next/navigation' ? {useSearchParams: () => new URLSearchParams()} : {},
    document: {querySelectorAll(selector: string) {queries.push(selector); return [];}, addEventListener() {}, removeEventListener() {}},
    window: {
      addEventListener(name: string, handler: Function) {listeners.set(name, handler);}, removeEventListener() {},
      requestAnimationFrame(fn: Function) {frames.set(++nextFrame, fn); return nextFrame;},
      cancelAnimationFrame(id: number) {frames.delete(id);},
    },
  });
  exports.default();
  function flush() {const current = [...frames.values()]; frames.clear(); current.forEach(fn => fn());}
  flush(); queries.length = 0;
  listeners.get('scroll')!(); listeners.get('scroll')!(); listeners.get('scroll')!();
  assert.equal(queries.length, 0, 'scroll handler must not synchronously read or mutate the list');
  assert.equal(frames.size, 1);
  flush();
  assert.deepEqual(queries, ['.bulk-actions-bar']);
  queries.length = 0;
  listeners.get('record-view-change')!();
  assert.ok(queries.includes('[data-bulk-direct-actions]'), 'view changes still synchronize selection and actions');
  listeners.get('scroll')!();
  cleanup!();
  assert.equal(frames.size, 0, 'unmount cancels pending scroll work');
});
