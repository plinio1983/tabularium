import {testIntl, testServerIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import * as cadence from '../lib/recurring-cadence';
const require = createRequire(import.meta.url);
const nodes = (tree: any): any[] => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];
const exports: any = {};
runInNewContext(ts.transpileModule(readFileSync('components/RecurringScheduleChoices.tsx', 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX}}).outputText, {
  exports, require: (id: string) => id === 'next-intl' ? testIntl : id === 'next-intl/server' ? testServerIntl : id.endsWith('FormControls') ? {FormField: 'Field'} : id.endsWith('recurring-cadence') ? cadence : require(id),
});
test('cadence buttons preserve all stored values and indicate the selected option', () => {
  let selected = 'MONTHLY';
  const render = () => nodes(exports.CadenceChoices({value: selected, onChange: (value: string) => {selected = value;}}));
  assert.equal(render().find(node => node.type === 'input').props.name, 'cadence');
  const buttons = render().filter(node => node.type === 'button');
  assert.deepEqual(buttons.map(node => node.props.children), ['Settimana', 'Mese', '2 mesi', '3 mesi', '6 mesi', 'Anno', '2 anni']);
  for (const [index, value] of ['WEEKLY', 'MONTHLY', 'EVERY_2_MONTHS', 'EVERY_3_MONTHS', 'EVERY_6_MONTHS', 'YEARLY', 'EVERY_2_YEARS'].entries()) {
    buttons[index].props.onClick();
    assert.equal(render().find(node => node.type === 'input').props.value, value);
    assert.equal(render().filter(node => node.type === 'button' && node.props['aria-pressed']).length, 1);
    assert.match(render().filter(node => node.type === 'button')[index].props.className, /btn-primary/);
  }
});
for (const name of ['dueDay', 'creditDay']) {
  test(`${name}: weekday group has complete accessible labels and submits ISO weekdays`, () => {
    let selected = '4';
    const render = () => nodes(exports.WeekdayChoices({name, value: selected, onChange: (value: string) => {selected = value;}}));
    assert.match(render().find(node => node.props.role === 'group').props.className, /btn-group/);
    for (const [index, option] of cadence.weekdayOptions.entries()) {
      const button = render().filter(node => node.type === 'button')[index];
      assert.equal(button.props['aria-label'], option.label);
      assert.equal(nodes(button).find(node => node.props.className === 'hidden-md-up').props.children, option.label[0]);
      assert.equal(nodes(button).find(node => node.props.className === 'hidden-md-down').props.children, option.label.slice(0, 3));
      button.props.onClick();
      assert.equal(render().find(node => node.type === 'input').props.name, name);
      assert.equal(render().find(node => node.type === 'input').props.value, String(option.value));
      assert.equal(render().filter(node => node.type === 'button' && node.props['aria-pressed']).length, 1);
    }
  });
}
