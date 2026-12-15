import test from 'node:test';
import assert from 'node:assert/strict';
import {compile} from 'sass';
import postcss from 'postcss';

test('mobile roots clip horizontal overflow without creating a second vertical scroller', () => {
  const css = postcss.parse(compile(new URL('../app/globals.scss', import.meta.url).pathname).css);
  function overflowX(selector: string, width: number) {
    let value = '';
    css.walkRules(rule => {
      if (!rule.selector.split(',').map(part => part.trim()).includes(selector)) return;
      let parent = rule.parent;
      while (parent && parent.type !== 'root') {
        if (parent.type === 'atrule' && (parent as postcss.AtRule).name === 'media') {
          const media = (parent as postcss.AtRule).params;
          const max = media.match(/max-width:\s*(\d+)px/);
          const min = media.match(/min-width:\s*(\d+)px/);
          if (max && width > Number(max[1]) || min && width < Number(min[1])) return;
        }
        parent = parent.parent;
      }
      rule.nodes.forEach(node => {if (node.type === 'decl' && node.prop === 'overflow-x') value = node.value;});
    });
    return value;
  }
  for (const width of [320, 390, 576, 600, 760]) {
    assert.equal(overflowX('html', width), 'clip', `html at ${width}px`);
    assert.equal(overflowX('body', width), 'clip', `body at ${width}px`);
  }
  assert.equal(overflowX('html', 1280), 'hidden');
  assert.equal(overflowX('body', 1280), 'hidden');
});
