import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {bulkConfirmationContent} from '../lib/bulk-confirmation';

const tr = testIntl.useTranslations('records');

function setup() {
  const nodes: Node[] = [];
  let submissions = 0;
  let submitted: Node | undefined;
  class Node extends EventTarget {
    children: Node[] = [];
    attributes = new Map<string, string>();
    isConnected = true;
    focusCount = 0;
    disabled = false;
    name = '';
    value = '';
    action = '';
    method = '';
    target = '';
    constructor(public tag: string) {super(); nodes.push(this);}
    append(...items: Node[]) {this.children.push(...items);}
    setAttribute(name: string, value: string) {this.attributes.set(name, value);}
    getAttribute(name: string) {return this.attributes.get(name) ?? null;}
    focus() {this.focusCount++;}
    showModal() {}
    close() {this.dispatchEvent(new Event('close'));}
    remove() {this.isConnected = false;}
    requestSubmit() {submissions++; submitted = this;}
  }
  const previous = new Node('button');
  const document = {activeElement: previous, body: new Node('body'), createElement: (tag: string) => new Node(tag)};
  const exports: any = {};
  const source = readFileSync(new URL('../components/bulk-confirmation-dialog.ts', import.meta.url), 'utf8');
  runInNewContext(ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText, {
    exports, require: () => ({bulkConfirmationContent}), document, HTMLElement: Node,
    window: {setTimeout: () => 0},
    FormData: class {
      values: Array<[string, string]> = [['ids', '1'], ['ids', '1'], ['token', 'keep']];
      delete(name: string) {this.values = this.values.filter(([key]) => key !== name);}
      append(name: string, value: string) {this.values.push([name, value]);}
      set(name: string, value: string) {this.delete(name); this.append(name, value);}
      [Symbol.iterator]() {return this.values[Symbol.iterator]();}
    },
  });
  return {exports, nodes, previous, Node, get submissions() {return submissions;}, get submitted() {return submitted;}};
}

test('Conferma: annullamento, Escape e smontaggio non approvano; focus ripristinato', async () => {
  for (const mode of ['cancel', 'escape', 'abort']) {
    const env = setup();
    const controller = new AbortController();
    const result = env.exports.confirmBulkOperation(tr, 'delete', 2, controller.signal);
    const dialog = env.nodes.find(node => node.tag === 'dialog')!;
    const cancel = dialog.children[2].children[0];
    assert.equal(cancel.focusCount, 1);
    if (mode === 'cancel') cancel.dispatchEvent(new Event('click'));
    if (mode === 'escape') dialog.dispatchEvent(new Event('cancel', {cancelable: true}));
    if (mode === 'abort') controller.abort();
    assert.equal(await result, false);
    assert.equal(dialog.isConnected, false);
    assert.equal(env.previous.focusCount, 1);
    assert.equal(env.submissions, 0);
  }
});

test('Conferma: doppio clic completa la richiesta una sola volta', async () => {
  const env = setup();
  const result = env.exports.confirmBulkOperation(tr, 'delete', 2, new AbortController().signal);
  let approvals = 0;
  result.then((approved: boolean) => {if (approved) approvals++;});
  const dialog = env.nodes.find(node => node.tag === 'dialog')!;
  const confirm = dialog.children[2].children[1];
  confirm.dispatchEvent(new Event('click'));
  confirm.dispatchEvent(new Event('click'));
  assert.equal(await result, true);
  assert.equal(approvals, 1);
  assert.equal(confirm.disabled, true);
});

test('Invio: snapshot ID univoci, azione, endpoint e metodo del pulsante export', () => {
  const env = setup();
  const form = new env.Node('form');
  form.action = '/api/expenses/bulk'; form.method = 'post';
  const button = new env.Node('button');
  button.setAttribute('formaction', '/api/exports/expenses');
  button.setAttribute('formmethod', 'post');
  const ids = ['81', '82', '81'];
  const execute = env.exports.snapshotBulkSubmission(form, button, ids, 'export_csv');
  ids.push('99');
  button.setAttribute('formaction', '/wrong');
  assert.equal(env.submissions, 0);
  execute();
  assert.equal(env.submissions, 1);
  assert.equal(env.submitted?.action, '/api/exports/expenses');
  assert.equal(env.submitted?.method, 'post');
  assert.deepEqual(env.submitted?.children.map(node => [node.name, node.value]), [
    ['token', 'keep'], ['ids', '81'], ['ids', '82'], ['bulkAction', 'export_csv'],
  ]);
});

test('Testi distinguono cancellazione, modifica e ricerca completa', () => {
  assert.equal(bulkConfirmationContent(tr, 'delete', 1).destructive, true);
  assert.match(bulkConfirmationContent(tr, 'invoice_emitted', 3).message, /3 spese/);
  assert.match(bulkConfirmationContent(tr, 'export_search', 0).message, /tutti i risultati/);
});

test('la conferma mista distingue spese incluse ed escluse', () => {
  const content = bulkConfirmationContent(tr, 'invoice_emitted', 2, 1);
  assert.match(content.message, /3 spese/);
  assert.match(content.message, /2 prevedono fattura, 1 no/);
  assert.match(content.message, /altre resteranno invariate/);
  assert.equal(content.confirmLabel, 'Conferma per 2 spese');
});
