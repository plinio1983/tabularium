import test from 'node:test';
import assert from 'node:assert/strict';
import {installMenuDismissGuard} from '../lib/menu-dismiss';

function setup() {
  const listeners = new Map<string, Function>();
  let focused = 0, dismissed = 0;
  const trigger = {isConnected: true, focus() {focused++;}, setAttribute() {}};
  const menu = {open: true, visibility: 'visible', tagName: 'DETAILS', getClientRects: () => [{}], closest: () => null,
    removeAttribute() {menu.open = false;}, classList: {remove() {}}, querySelector: () => trigger,
    dispatchEvent() {dismissed++;},
  };
  const cleanup = installMenuDismissGuard({getComputedStyle: () => ({visibility: menu.visibility}), addEventListener: (type: string, handler: Function) => listeners.set(type, handler), removeEventListener: (type: string) => listeners.delete(type)} as unknown as Window,
    {querySelectorAll: () => menu.open ? [menu] : []} as unknown as Document);
  function send(type: string, options: Record<string, unknown> = {}) {
    const event = {isTrusted: true, button: 0, clientX: 10, clientY: 10, prevented: false, stopped: false, composedPath: () => [], preventDefault() {this.prevented = true;}, stopImmediatePropagation() {this.stopped = true;}, ...options};
    listeners.get(type)!(event);
    return event;
  }
  return {menu, send, cleanup, listeners, get focused() {return focused;}, get dismissed() {return dismissed;}};
}
test('outside click is consumed before delegates and dismisses once without activating its target', () => {
  const app = setup();
  const down = app.send('pointerdown');
  assert.equal(down.prevented, false, 'native panning remains possible');
  assert.equal(down.stopped, true);
  assert.equal(app.menu.open, true, 'menu stays mounted until the click is consumed');
  assert.equal(app.send('mousedown').prevented, true, 'outside inputs and backdrops do not receive focus/mousedown');
  const click = app.send('click');
  assert.equal(click.prevented && click.stopped, true);
  assert.equal(app.dismissed, 1);
  assert.equal(app.focused, 1);
});
test('inside activation and deliberately forwarded programmatic actions still run', () => {
  const app = setup();
  assert.equal(app.send('pointerdown', {composedPath: () => [app.menu]}).stopped, false);
  assert.equal(app.send('click', {composedPath: () => [app.menu]}).prevented, false);
  assert.equal(app.send('click', {isTrusted: false}).prevented, false);
  assert.equal(app.menu.open, true);
});
test('a pan is never cancelled or turned into an outside activation', () => {
  const app = setup();
  app.send('pointerdown');
  assert.equal(app.send('pointermove', {clientY: 100}).prevented, false);
  app.send('pointercancel');
  assert.equal(app.menu.open, true);
  app.send('pointerdown');
  assert.equal(app.send('click').prevented, true, 'the following real tap dismisses normally');
});
test('Escape closes the menu and does not also dismiss its parent modal', () => {
  const app = setup();
  const escape = app.send('keydown', {key: 'Escape'});
  assert.equal(escape.prevented && escape.stopped, true);
  assert.equal(app.dismissed, 1);
  assert.equal(app.focused, 1);
  app.cleanup();
  assert.equal(app.listeners.size, 0);
});


test('menus hidden with CSS visibility do not intercept page interactions', () => {
  const app = setup();
  app.menu.visibility = 'hidden';
  assert.equal(app.send('pointerdown').stopped, false);
  assert.equal(app.send('click').prevented, false);
  assert.equal(app.dismissed, 0);
});

test('keyboard navigation clears an unfinished outside pointer gesture', () => {
  const app = setup();
  app.send('pointerdown');
  app.send('pointermove', {clientY: 100});
  assert.equal(app.send('keydown', {key: 'Tab'}).prevented, false);
  const keyboardClick = app.send('click', {detail: 0, composedPath: () => [app.menu]});
  assert.equal(keyboardClick.prevented, false);
  assert.equal(app.menu.open, true);
});
