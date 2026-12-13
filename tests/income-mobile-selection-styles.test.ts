import test from 'node:test';
import assert from 'node:assert/strict';
import {compile} from 'sass';
import postcss from 'postcss';

const css = postcss.parse(compile(new URL('../app/globals.scss', import.meta.url).pathname).css);

test('mobile income selection only draws decoration and cannot change record geometry', () => {
  const selectionRules: postcss.Rule[] = [];
  css.walkRules(rule => {
    if (rule.selector.includes('.income-page-content .mobile-record-item:has(')) selectionRules.push(rule);
  });
  assert.ok(selectionRules.length > 0);
  for (const rule of selectionRules) {
    const declarations: string[] = [];
    rule.walkDecls(declaration => {declarations.push(declaration.prop);});
    assert.ok(declarations.every(property => ['outline', 'outline-offset', 'box-shadow'].includes(property)), declarations.join(', '));
    assert.ok(rule.selector.includes('input[name=ids]:checked') || rule.selector.includes("input[name='ids']:checked"));
    assert.ok(rule.selector.includes('[data-receipt-group-ids]'));
    assert.ok(rule.selector.includes(':indeterminate'));
    assert.equal(rule.parent?.type, 'atrule');
    assert.equal((rule.parent as postcss.AtRule).params, '(max-width: 760px)');
  }
  css.walkRules(rule => {
    if (rule.selector.includes('.mobile-record-item') && rule.selector.includes(':checked')) {
      let changesBorder = false;
      rule.walkDecls('border', () => {changesBorder = true;});
      if (changesBorder) assert.ok(rule.selector.includes(':not(.income-page-content .mobile-record-item)'), 'generic selected border must exclude income rows');
    }
  });
});

test('inactive action bars stay hidden despite the global important flex declaration', () => {
  let hidden = false, globalFlex = false;
  css.walkRules(rule => {
    rule.walkDecls('display', declaration => {
      if (rule.selector === '.bulk-actions-bar' && declaration.value === 'flex' && declaration.important) globalFlex = true;
      if (rule.selector.includes('.incomes-list-shared .bulk-actions-bar[hidden]') && declaration.value === 'none' && declaration.important) hidden = true;
    });
  });
  assert.equal(globalFlex, true);
  assert.equal(hidden, true);
});

test('changing action sets reserves a single grid slot and cannot alter the list offset', () => {
  let slot: postcss.Rule | undefined, hidden: postcss.Rule | undefined, forms: postcss.Rule | undefined;
  css.walkRules(rule => {
    if (rule.selector === '.incomes-list-shared .income-action-bar-slot') slot = rule;
    if (rule.selector === '.incomes-list-shared .income-action-bar-slot > .bulk-actions-bar[hidden]') hidden = rule;
    if (rule.selector === '.incomes-list-shared .income-action-bar-slot > .bulk-actions-bar') forms = rule;
  });
  const declarations = (rule: postcss.Rule | undefined) => {
    assert.ok(rule);
    return Object.fromEntries(rule.nodes.filter((node): node is postcss.Declaration => node.type === 'decl').map(node => [node.prop, node.value]));
  };
  assert.equal(declarations(slot).display, 'grid');
  assert.equal(declarations(forms)['grid-area'].replace(/\s/g, ''), '1/1');
  assert.equal(declarations(forms).margin, '0');
  assert.equal(declarations(forms).padding, '0');
  assert.equal(declarations(hidden).display, 'flex');
  assert.equal(declarations(hidden).visibility, 'hidden');
  assert.equal(declarations(hidden)['pointer-events'], 'none');
});

test('shared loading styles preserve table geometry and honor hidden states', () => {
  let pending: postcss.Rule | undefined, hidden: postcss.Rule | undefined;
  css.walkRules(rule => {
    if (rule.selector.startsWith("html[data-ui-scripted") && rule.selector.includes('table[data-sortable-table]:not(') && !rule.selector.includes('::after')) pending = rule;
    if (rule.selector.startsWith('[hidden]:not(')) hidden = rule;
  });
  assert.ok(pending); assert.ok(hidden);
  const props: Record<string, string> = {};
  pending.walkDecls(declaration => {props[declaration.prop] = declaration.value;});
  assert.equal(props.visibility, 'hidden');
  assert.equal(props.display, undefined, 'loading must retain the measured table size');
  assert.equal(props.height, undefined);
  assert.equal(props.width, undefined);
  const display = hidden.nodes.find(node => node.type === 'decl' && node.prop === 'display') as postcss.Declaration;
  assert.equal(display.value, 'none');
  assert.equal(display.important, true);
});
