import {testIntl, testServerIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import * as rules from '../lib/record-conversion';

const require = createRequire(import.meta.url);
const choiceModule: any = {};
runInNewContext(ts.transpileModule(readFileSync(new URL('../components/ExpenseTypeChoice.tsx', import.meta.url), 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}
}).outputText, {exports: choiceModule, require: (id: string) => id === 'next-intl' ? testIntl : require(id)});
const ExpenseTypeChoice = choiceModule.default;
const source = ts.transpileModule(readFileSync(new URL('../components/RecordConversionForm.tsx', import.meta.url), 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true}
}).outputText;
function nodes(tree: any): any[] {
    if (!tree || typeof tree !== 'object') return [];
    if (Array.isArray(tree)) return tree.flatMap(nodes);
    return [tree, ...nodes(tree.props?.children)];
}
function setup(kind: 'expenses' | 'incomes' = 'expenses', overrides: Record<string, unknown> = {}, respond?: (data: FormData) => Promise<{ok: boolean; json: () => Promise<unknown>}>) {
    const state: any[] = [], refs: any[] = [], navigation: any[] = [];
    let stateIndex = 0, refIndex = 0;
    const exports: any = {};
    runInNewContext(source, {exports, FormData, requestAnimationFrame: (callback: () => void) => callback(), fetch: async (_url: string, {body}: {body: FormData}) => respond ? respond(body) : {ok: true, json: async () => ({saved: true})}, require: (name: string) => {
   if (name === 'next-intl') return testIntl;
   if (name === 'next-intl/server') return testServerIntl;
        if (name === 'react') return {
            useState: (initial: unknown) => {
                const index = stateIndex++;
                if (!(index in state)) state[index] = initial;
                return [state[index], (value: unknown) => {state[index] = value;}];
            },
            useRef: (initial: unknown) => refs[refIndex++] ?? (refs[refIndex - 1] = {current: initial})
        };
        if (name === 'next/navigation') return {useRouter: () => ({replace: (...args: any[]) => navigation.push(args), push: (...args: any[]) => navigation.push(args), refresh() {}})};
        if (name === '@/lib/record-conversion') return rules;
        if (name === 'react/jsx-runtime') return require(name);
        return {__esModule: true, default: name};
    }});
    return {navigation, render() {
        stateIndex = 0; refIndex = 0;
        return exports.default({kind, id: 12, snapshot: 'snapshot', sourceType: 'STANDARD', returnHref: '/expenses/12?returnTo=%2Fexpenses', formProps: {
            initialExpense: {id: 12, amount: '123', expenseType: 'STANDARD', payments: [{id: 5, amount: '10'}]},
            categories: [], banks: [], paymentMethods: [], suppliers: []
        }, ...overrides});
    }};
}

test('conversion opens in a modal, requires a target and preserves form data when returning to the choice', () => {
    const app = setup();
    let tree = app.render();
    assert.equal(tree.type, './RecordConversionModal');
    let all = nodes(tree);
    assert.equal(all.some(node => node.type === 'select'), false);
    const choice = all.find(node => node.type === './ExpenseTypeChoice');
    assert.deepEqual([...choice.props.availableTypes], ['single', 'payroll', 'tax', 'counter']);
    assert.deepEqual([...choice.props.disabledTypes], ['single']);
    assert.equal(choice.props.showCounter, true);
    assert.equal(all.find(node => node.type === './MobileFormStickyActions').props.nextDisabled, true);
    choice.props.onSelect('payroll');
    all = nodes(app.render());
    // Desktop exposes the fields immediately; only the mobile stylesheet gates the stage.
    assert.equal(all.find(node => node.type === 'fieldset').props.hidden, undefined);
    assert.equal(all.find(node => node.props?.className?.includes('expense-creation-stage')).props.className.includes('is-confirmed'), false);
    const next = all.find(node => node.type === './MobileFormStickyActions');
    assert.equal(next.props.nextDisabled, false);
    next.props.onNext();
    all = nodes(app.render());
    assert.equal(all.find(node => node.type === './EntryTypeStep').props.hidden, undefined);
    const form = all.find(node => node.type === '@/components/ExpenseForm');
    assert.equal(form.props.initialExpense.expenseType, 'PAYROLL');
    assert.equal(form.props.initialExpense.payrollNetAmount, '123');
    assert.equal(form.props.initialExpense.payments[0].id, 5);
    assert.equal(form.props.preserveLinkedRecords, true);
    assert.equal(form.props.hideMobileActions, false);
    assert.equal(form.props.mobileStepOffset, 1);
    form.props.onBackToType();
    all = nodes(app.render());
    assert.equal(all.find(node => node.type === './ExpenseTypeChoice').props.selected, 'payroll');
    assert.equal(all.find(node => node.type === '@/components/ExpenseForm').props.hideMobileActions, true);
    form.props.onCancel();
    assert.equal(app.navigation[0][0], '/expenses/12?returnTo=%2Fexpenses');
    assert.equal(app.navigation[0][1].scroll, false);
});

test('shared type cards filter conversion targets without changing the creation selector', () => {
    const conversion = renderToStaticMarkup(createElement(ExpenseTypeChoice, {availableTypes: ['payroll', 'tax'], showCounter: false, onSelect() {}}));
    assert.match(conversion, /Stipendio/);
    assert.match(conversion, /Imposte/);
    assert.doesNotMatch(conversion, /Saldo IVA|Da banco|Spesa occasionale/);
    const creation = renderToStaticMarkup(createElement(ExpenseTypeChoice, {selected: 'single', onSelect() {}}));
    assert.match(creation, /Saldo IVA/);
    assert.match(creation, /Da banco/);
    assert.match(creation, /Spesa occasionale/);
});

test('income conversion retains its existing page and selector', () => {
    const tree = setup('incomes').render();
    assert.equal(tree.type, 'div');
    assert.ok(nodes(tree).some(node => node.type === 'select'));
});

test('da banco usa il form dedicato e conserva soltanto il primo pagamento nel prefill', () => {
    const app = setup();
    nodes(app.render()).find(node => node.type === './ExpenseTypeChoice').props.onSelectCounter();
    const all = nodes(app.render());
    const form = all.find(node => node.type === './CounterExpenseForm');
    assert.equal(form.props.initialExpense.amount, '123');
    assert.equal(form.props.initialExpense.payments.length, 1);
    assert.equal(form.props.initialExpense.payments[0].id, 5);
    assert.equal(form.props.lockPayment, true);
    assert.equal(form.props.lockPaymentDate, false);
    assert.equal(form.props.submitLabel, 'Verifica conversione');
    assert.equal(all.some(node => node.type === '@/components/ExpenseForm'), false);
});

test('conversion launched inline closes and saves without navigating to the detail', async () => {
    let closed = 0, saved = 0;
    const app = setup('expenses', {onClose: () => closed++, onSaved: () => saved++});
    nodes(app.render()).find(node => node.type === './ExpenseTypeChoice').props.onSelect('payroll');
    const form = nodes(app.render()).find(node => node.type === '@/components/ExpenseForm');
    form.props.onCancel();
    assert.equal(closed, 1);
    form.props.onSubmitData(new FormData());
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(saved, 1);
    assert.equal(app.navigation.length, 0);
});

test('inline income conversion uses the modal and closes without navigation', () => {
    let closed = false;
    const app = setup('incomes', {onClose: () => {closed = true;}});
    const tree = app.render();
    assert.equal(tree.type, './RecordConversionModal');
    tree.props.onClose();
    assert.equal(closed, true);
    assert.equal(app.navigation.length, 0);
});

test('movimento generato: mostra ambito della conversione e condizioni da banco senza alterare la ricorrenza nel form', () => {
    const app = setup('expenses', {generatedFromRecurrence: true});
    let all = nodes(app.render());
    assert.ok(all.some(node => typeof node.props?.children === 'string' && node.props.children.includes('prossime occorrenze manterranno')));
    all.find(node => node.type === './ExpenseTypeChoice').props.onSelectCounter();
    all = nodes(app.render());
    assert.ok(all.some(node => typeof node.props?.children === 'string' && node.props.children.includes('unico pagamento già registrato')));
    assert.equal(all.find(node => node.type === './CounterExpenseForm').props.lockPaymentDate, true);
    all.find(node => node.type === './ExpenseTypeChoice').props.onSelect('payroll');
    const form = nodes(app.render()).find(node => node.type === '@/components/ExpenseForm');
    assert.equal(form.props.initialExpense.isRecurring, false);
    assert.equal(form.props.preserveLinkedRecords, true);
});

test('mobile payroll summary saves once with the verified form, without opening a second review', async () => {
    const requests: Record<string, FormDataEntryValue>[] = [];
    let saved = 0;
    const app = setup('expenses', {onSaved: () => saved++}, async data => {
        requests.push(Object.fromEntries(data));
        return {ok: true, json: async () => requests.length === 1
            ? {saved: false, reviewToken: 'validated', changes: []}
            : {saved: true}};
    });
    nodes(app.render()).find(node => node.type === './ExpenseTypeChoice').props.onSelect('payroll');
    nodes(app.render()).find(node => node.type === './MobileFormStickyActions').props.onNext();
    const form = nodes(app.render()).find(node => node.type === '@/components/ExpenseForm');
    const data = new FormData();
    data.set('employeeId', '7');
    form.props.mobileConversion.onSave(data);
    form.props.mobileConversion.onSave(data);
    await new Promise(resolve => setImmediate(resolve));
    const common = {employeeId: '7', targetType: 'PAYROLL', snapshot: 'snapshot'};
    assert.deepEqual(requests, [{...common, confirmed: 'false'}, {...common, confirmed: 'true', reviewToken: 'validated'}]);
    assert.equal(saved, 1);
    assert.ok(!nodes(app.render()).some(node => node.props?.className?.includes('record-conversion-review')));
});

test('mobile expense conversion keeps Save locked after success until navigation unmounts the form', async () => {
    let requests = 0;
    const app = setup('expenses', {}, async () => {
        requests++;
        return {ok: true, json: async () => ({saved: true})};
    });
    nodes(app.render()).find(node => node.type === './ExpenseTypeChoice').props.onSelect('payroll');
    nodes(app.render()).find(node => node.type === './MobileFormStickyActions').props.onNext();
    const conversion = () => nodes(app.render()).find(node => node.type === '@/components/ExpenseForm').props.mobileConversion;
    conversion().onSave(new FormData());
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(app.navigation.length, 1);
    assert.equal(conversion().busy, true);
    conversion().onSave(new FormData());
    assert.equal(requests, 1);
});

test('failed mobile confirmation stays on the expense form and retries with a fresh verification', async () => {
    let calls = 0, saved = 0;
    const app = setup('expenses', {onSaved: () => saved++}, async data => {
        calls++;
        if (calls === 2) return {ok: false, json: async () => ({error: 'Dati modificati'})};
        if (calls === 4) assert.equal(data.get('reviewToken'), 'token-3');
        return {ok: true, json: async () => ({saved: calls === 4, reviewToken: 'token-' + calls, changes: []})};
    });
    nodes(app.render()).find(node => node.type === './ExpenseTypeChoice').props.onSelect('payroll');
    nodes(app.render()).find(node => node.type === './MobileFormStickyActions').props.onNext();
    const currentForm = () => nodes(app.render()).find(node => node.type === '@/components/ExpenseForm');
    currentForm().props.mobileConversion.onSave(new FormData());
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(saved, 0);
    assert.equal(nodes(app.render()).find(node => node.props?.role === 'alert').props.children, 'Dati modificati');
    assert.equal(currentForm().props.hideMobileActions, false);
    assert.equal(currentForm().props.mobileConversion.busy, false);
    currentForm().props.mobileConversion.onSave(new FormData());
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(saved, 1);
});

test('desktop verification still waits for explicit confirmation', async () => {
    const app = setup('expenses', {}, async () => ({ok: true, json: async () => ({saved: false, reviewToken: 'verified', changes: []})}));
    nodes(app.render()).find(node => node.type === './ExpenseTypeChoice').props.onSelect('payroll');
    const form = nodes(app.render()).find(node => node.type === '@/components/ExpenseForm');
    form.props.onSubmitData(new FormData());
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(nodes(app.render()).some(node => node.props?.className?.includes('record-conversion-review')));
});
