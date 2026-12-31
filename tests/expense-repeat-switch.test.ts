import {testIntl, testServerIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const nodes = (tree: any): any[] => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];
function load(file: string) {
  const state: any[] = []; let index = 0;
  const exports: any = {};
  runInNewContext(ts.transpileModule(readFileSync(new URL(`../components/${file}.tsx`, import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText, {
    exports, window: {requestAnimationFrame() {}, matchMedia: () => ({matches: true})}, require: (name: string) => {
   if (name === 'next-intl') return testIntl;
   if (name === 'next-intl/server') return testServerIntl;
      if (name === 'react') return {useSyncExternalStore: (_subscribe: unknown, snapshot: () => boolean) => snapshot(), useId: () => 'notes', useState(initial: any) {const i = index++; if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial; return [state[i], (value: any) => {state[i] = typeof value === 'function' ? value(state[i]) : value;}];}, useRef: (initial: any) => ({current: initial}), useEffect() {}, useMemo: (fn: Function) => fn(), useCallback: (fn: Function) => fn};
      if (name === 'next/navigation') return {useRouter: () => ({refresh() {}})};
      if (name.endsWith('CompanyTimeZoneProvider')) return {useCompanyTimeZone: () => 'Europe/Rome'};
      if (name.endsWith('FormControls')) return {DateField: 'DateField', FormField: 'FormField', MonthField: 'MonthField', SelectField: 'SelectField'};
      if (name.endsWith('InvoiceControls')) return {InvoiceStatusButtons: 'InvoiceStatusButtons', InvoiceTypeSwitch: 'InvoiceTypeSwitch'};
      if (name.endsWith('CurrencyInput')) return {CurrencyInput: 'CurrencyInput'};
      if (name.startsWith('@/lib/')) return require(name.replace('@/', '../'));
      if (name.startsWith('@/components/') || name.startsWith('./')) return {__esModule: true, default: name};
      return require(name);
    },
  });
  return (props: any) => {index = 0; return exports.default(props);};
}
const options = {categories: [], banks: [], paymentMethods: [], suppliers: [], employees: [], expenseAction: '/api/expenses', recurringAction: '/api/recurring-expenses'};
const formNode = (tree: any) => nodes(tree).find(node => node.type === '@/components/ExpenseForm' || node.type === '@/components/RecurringExpenseForm');
for (const [type, field] of [['single', 'receivedDate'], ['tax', 'receivedDate'], ['payroll', 'payrollPeriodStart']] as const) {
  test(`${type}: Ripeti uses its requested date position and is absent from the type-choice screen`, () => {
    const switcher = load('ExpenseCreationSwitcher');
    const tree = switcher({...options, initialType: type});
    const typeStep = nodes(tree).find(node => node.type === './EntryTypeStep');
    assert.equal(nodes(typeStep).some(node => node.props?.className?.includes('expense-recurring-definition-toggle')), false);
    const form = formNode(tree);
    assert.equal(form.props.mobileStepOffset, 1);
    const control = form.props.recurrenceControl;
    assert.equal(nodes(control).find(node => node.type === 'input').props['aria-label'], 'Ripeti');
    assert.equal(nodes(control).some(node => node.type === 'p'), false);
    const rendered = load('ExpenseForm')({...form.props, taxAuthorities: []});
    const dates = nodes(rendered).find(node => node.type === 'details' && node.props.className.includes('expense-wizard-dates-section'));
    const content = nodes(dates).filter(node => node.type === 'DateField' || node.props.children === control);
    const target = content.findIndex(node => node.type === 'DateField' && node.props.name === field);
    assert.ok(target >= 0);
    const position = type === 'payroll' ? target - 1 : target + 1;
    assert.ok(content[position].props.className.includes('hidden-md-up'));
    assert.equal(content[position].props.children, control);
  });
}
test('enabling and disabling Ripeti preserves the dates entered before switching forms', () => {
  const render = load('ExpenseCreationSwitcher');
  const props = {...options, initialType: 'single'};
  let form = formNode(render(props));
  const dates: Record<string, string> = {receivedDate: '2026-10-14', dueDate: '2026-10-21'};
  nodes(form.props.recurrenceControl).find(node => node.type === 'input').props.onChange({currentTarget: {checked: true, form: {elements: {namedItem: (name: string) => dates[name] === undefined ? null : {value: dates[name]}}}}});
  form = formNode(render(props));
  assert.equal(form.type, '@/components/RecurringExpenseForm');
  assert.equal(form.props.initialExpense.startDate, '2026-10-14');
  const recurring = load('RecurringExpenseForm')(form.props);
  const content = nodes(recurring);
  const start = content.findIndex(node => node.type === 'DateField' && node.props.name === 'startDate');
  assert.ok(content[start + 1].props.className.includes('hidden-md-up'));
  nodes(form.props.recurrenceControl).find(node => node.type === 'input').props.onChange({currentTarget: {checked: false, form: {elements: {namedItem: (name: string) => name === 'startDate' ? {value: '2026-10-14'} : null}}}});
  form = formNode(render(props));
  assert.equal(form.type, '@/components/ExpenseForm');
  assert.equal(form.props.initialExpense.receivedDate, '2026-10-14');
  assert.equal(form.props.initialExpense.dueDate, '2026-10-21');
});


test('recurring payroll keypad follows net amount and updates that amount', () => {
  const render = load('RecurringExpenseForm');
  const props = {...options, action: '/api/recurring-expenses', initialExpense: {expenseType: 'PAYROLL', payrollNetAmount: '100.00', payrollExtraCompensation: '20.00'}};
  let content = nodes(render(props));
  const layout = content.find(node => node.props?.className?.includes('recurring-wizard-amount') && node.props.className.includes('amount-vat-row'));
  const children = require('react').Children.toArray(layout.props.children).filter((node: any) => !(node.type === 'input' && node.props.type === 'hidden'));
  assert.ok(children[0].props.className.includes('recurring-wizard-amount-entry'));
  assert.equal(children[1].props.className, 'app-amount-keypad full');
  const one = nodes(children[1]).find(node => node.type === 'button' && node.props.children === '1');
  one.props.onClick();
  content = nodes(render(props));
  assert.equal(content.find(node => node.props?.name === 'payrollNetAmount').props.value, '1000.01');
  assert.equal(content.find(node => node.props?.name === 'amount').props.value, '1020.01');
});

for (const [expenseType, entityKey, id] of [['STANDARD', 'supplierId', 17], ['PAYROLL', 'employeeId', 23]] as const) {
  test(`${entityKey}: contextual creation hides every type selector while keeping Ripeti available`, () => {
    const render = load('ExpenseCreationSwitcher');
    const props = {...options, skipTypeStep: true, initialExpense: {expenseType, [entityKey]: id}};
    let tree = render(props);
    assert.equal(nodes(tree).some(node => node.type === './EntryTypeStep'), false);
    let form = formNode(tree);
    assert.equal(form.props.initialExpense.expenseType, expenseType);
    assert.equal(form.props.initialExpense[entityKey], id);
    assert.equal(form.props.mobileStepOffset, 0);
    assert.equal(form.props.onBackToType, undefined);
    assert.equal(form.props.hideTypeChoice, true);
    let content = nodes(load('ExpenseForm')(form.props));
    assert.equal(content.some(node => typeof node.type === 'string' && node.type.endsWith('ExpenseTypeChoice')), false);
    assert.ok(content.some(node => node.props['aria-label'] === 'Ripeti'));
    const toggle = nodes(form.props.recurrenceControl).find(node => node.type === 'input');
    toggle.props.onChange({currentTarget: {checked: true, form: null}});
    tree = render(props); form = formNode(tree);
    assert.equal(form.type, '@/components/RecurringExpenseForm');
    assert.equal(form.props.hideTypeChoice, true);
    assert.equal(form.props.initialExpense.expenseType, expenseType);
    assert.equal(form.props.initialExpense[entityKey], id);
    content = nodes(load('RecurringExpenseForm')(form.props));
    assert.equal(content.some(node => typeof node.type === 'string' && node.type.endsWith('ExpenseTypeChoice')), false);
    assert.ok(content.some(node => node.props['aria-label'] === 'Ripeti'));
  });
}

for (const shortcut of [{openNewPayment: true, initialMobileStep: 4}, {focusAttachments: true, initialMobileStep: 7}]) {
  test(`partial invoice stays editable from the ${shortcut.openNewPayment ? 'payment' : 'attachment'} shortcut`, () => {
    const render = load('ExpenseForm');
    const props = {...options, ...shortcut, action: options.expenseAction, taxAuthorities: [],
      initialExpense: {id: 1, amount: '1000.00', isDeclared: true, hasElectronicInvoice: true,
        invoiceStatus: 'PARZIALE', invoicedAmount: null}};
    const accounting = () => nodes(render(props)).find(node => node.type === '@/components/ExpenseAccountingFields').props;
    assert.equal(accounting().partialAmount.props.preserveMissing, true);
    accounting().onInvoiceChange(true, 'IN_ATTESA');
    assert.equal(accounting().partialAmount, false);
    accounting().onInvoiceChange(true, 'PARZIALE');
    assert.equal(accounting().partialAmount.props.preserveMissing, false);
    accounting().partialAmount.props.onChange('600,00');
    assert.equal(accounting().partialAmount.props.value, '600,00');
  });
}

for (const form of ['ExpenseForm', 'RecurringExpenseForm']) {
  test(`${form}: payroll fiscal switch precedes additional amounts and respects the saved choice`, () => {
    const render = load(form);
    const props = {...options, initialExpense: {expenseType: 'PAYROLL', affectsFiscalProfit: false}};
    const content = nodes(render(props));
    const amount = content.find(node => node.props.className?.includes('amount-vat-row'));
    const fields = nodes(amount);
    const controls = fields.filter(node => node.type === '@/components/ExpenseProfitControl');
    assert.equal(controls.length, 1);
    assert.ok(fields.indexOf(controls[0]) < fields.findIndex(node => node.props.name === 'payrollExtraCompensation'));
    const control = load('ExpenseProfitControl');
    const inputs = nodes(control(controls[0].props));
    assert.equal(inputs.find(node => node.props.name === 'affectsFiscalProfit').props.value, 'false');
    inputs.find(node => node.props.role === 'switch').props.onChange({currentTarget: {checked: true}});
    const updated = nodes(render(props)).find(node => node.type === '@/components/ExpenseProfitControl');
    assert.equal(nodes(control(updated.props)).find(node => node.props.name === 'affectsFiscalProfit').props.value, 'true');
  });
}

test('mobile income creation shows order mode only on the first step, before both dates', () => {
  const renderStep = (initialMobileStep: number) => nodes(load('IncomeForm')({
    ...options, salesChannels: [], customers: [], initialMobileStep
  }));
  const first = renderStep(1);
  const mode = first.findIndex(node => node.props?.className === 'pf-mode');
  assert.ok(mode >= 0);
  for (const name of ['orderDate', 'dueDate']) {
    assert.ok(first.findIndex(node => node.props?.name === name) > mode);
  }
  assert.equal(renderStep(2).some(node => node.props?.className === 'pf-mode'), false);
});

test('income creation keeps the current form until the new selection is confirmed', () => {
    const render = load('IncomeCreationSwitcher');
    const find = (name: string) => nodes(render({})).find(node => node.type === name)?.props;
    const choice = () => find('./IncomeTypeChoice');
    const confirm = () => find('./MobileFormStickyActions').onNext();
    assert.equal(choice().selected, 'single');
    assert.equal(find('./EntryTypeStep').totalSteps, 8);
    confirm();
    const single = find('@/components/IncomeForm');
    assert.equal(single.mobileStepOffset, 1);
    assert.equal(single.hideMobileActions, false);
    single.onBackToType();
    choice().onSelectCounter();
    assert.equal(choice().selected, 'counter');
    assert.equal(find('@/components/IncomeForm').hideMobileActions, true);
    choice().onSelect('recurring');
    assert.equal(find('./EntryTypeStep').totalSteps, 6);
    assert.equal(find('@/components/RecurringIncomeForm'), undefined);
    confirm();
    const recurring = find('@/components/RecurringIncomeForm');
    assert.equal(recurring.hideMobileActions, false);
    recurring.onBackToType();
    assert.equal(choice().selected, 'recurring');
});

test('direct recurring income and copies retain their original steps', () => {
    for (const props of [{initialType: 'recurring'}, {skipTypeStep: true}]) {
        const form = load('IncomeCreationSwitcher')(props);
        assert.equal(form.props.mobileStepOffset, 0);
        assert.equal(form.props.hideMobileActions, false);
        assert.equal(form.props.onBackToType, undefined);
    }
});
