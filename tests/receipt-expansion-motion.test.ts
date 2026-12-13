import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

function setup(reduced = false) {
  const exports: any = {};
  const source = ts.transpileModule(readFileSync(new URL('../lib/receipt-expansion-motion.ts', import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
  runInNewContext(source, {exports, window: {matchMedia: () => ({matches: reduced})}});
  const records = [0, 40, 80].map(top => ({top, visible: true, calls: [] as any[],
    getClientRects() {return this.visible ? [{}] : [];}, getBoundingClientRect() {return {top: this.top};}, getAnimations() {return [];},
    animate(frames: any, options: any) {this.calls.push({frames, options});},
  }));
  const container = {querySelectorAll: () => records};
  return {records, container, capture: exports.captureReceiptLayout, animate: exports.animateReceiptLayout};
}

test('expansion animates row movement and newly visible receipts without changing sizing properties', () => {
  const app = setup();
  app.records[1].visible = false;
  const before = app.capture(app.container);
  app.records[0].visible = false;
  app.records[1].visible = true;
  app.records[2].top = 120;
  app.animate(app.container, before);
  assert.equal(app.records[0].calls.length, 0);
  assert.equal(app.records[1].calls[0].frames[0].opacity, 0);
  assert.equal(app.records[2].calls[0].frames[0].transform, 'translateY(-40px)');
  for (const record of app.records) for (const call of record.calls) for (const frame of call.frames) {
    assert.ok(Object.keys(frame).every(key => ['opacity', 'transform'].includes(key)));
  }
});

test('reduced motion preference suppresses expansion and collapse animations', () => {
  const app = setup(true);
  const before = app.capture(app.container);
  app.records[2].top = 120;
  app.animate(app.container, before);
  assert.ok(app.records.every(record => record.calls.length === 0));
});
