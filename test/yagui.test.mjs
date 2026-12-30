// Tests for the vendored yagui BaseContainer.addButton shortcut
// hint (sidebar panels use BaseContainer buttons, unlike topbar
// MenuButtons which always supported a hint span). The vendored
// patch mirrors MenuButton: an optional 4th `shortcut` argument is
// rendered as <span class="shortcut"> inside the button.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import BaseContainer from '../lib/yagui/containers/BaseContainer.js';
import Menu from '../lib/yagui/containers/Menu.js';
import Color from '../lib/yagui/widgets/Color.js';
import GuiUtils from '../lib/yagui/utils/GuiUtils.js';

function makeEl(tag) {
  const classes = new Set();
  return {
    tagName: tag.toUpperCase(), style: {}, className: '', innerHTML: '', textContent: '',
    children: [], attrs: {}, listeners: {}, focused: false,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c) => { if (classes.has(c)) classes.delete(c); else classes.add(c); return classes.has(c); },
      contains: (c) => classes.has(c)
    },
    appendChild(c) { this.children.push(c); return c; },
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k]; },
    removeAttribute(k) { delete this.attrs[k]; },
    focus() { this.focused = true; },
    blur() { this.focused = false; },
    // test helper: dispatch an event to registered listeners
    fire(type, ev = {}) {
      ev.type = type;
      if (!ev.target) ev.target = this;
      if (!ev.preventDefault) ev.preventDefault = () => { ev.defaultPrevented = true; };
      if (!ev.stopPropagation) ev.stopPropagation = () => { ev.stopped = true; };
      for (const fn of this.listeners[type] || []) fn(ev);
      return ev;
    }
  };
}
document.createElement = makeEl;

function makeContainer() {
  const c = new BaseContainer();
  c.domUl = makeEl('ul');
  return c;
}

describe('yagui BaseContainer.addButton shortcut hint', () => {
  it('renders a .shortcut span inside the button when shortcut is given', () => {
    const c = makeContainer();
    const w = c.addButton('Remesh', { remesh() {} }, 'remesh', 'R');
    assert.equal(w.domButton.className, 'gui-button');
    assert.equal(w.domButton.innerHTML, 'Remesh');
    assert.equal(w.domButton.children.length, 1);
    const span = w.domButton.children[0];
    assert.equal(span.tagName, 'SPAN');
    assert.equal(span.className, 'shortcut');
    assert.equal(span.innerHTML, 'R');
    // line still wraps the button
    assert.equal(c.domUl.children[0].children[0], w.domButton);
  });

  it('no span is added when shortcut is omitted', () => {
    const c = makeContainer();
    const w = c.addButton('Remesh', { remesh() {} }, 'remesh');
    assert.equal(w.domButton.children.length, 0);
  });

  it('object-form and function-form callbacks still bind correctly', () => {
    const c = makeContainer();
    let objCalls = 0, fnCalls = 0;
    const obj = { act() { objCalls++; } };
    const w1 = c.addButton('A', obj, 'act', 'X');
    w1._onClick();
    assert.equal(objCalls, 1);
    const w2 = c.addButton('B', () => { fnCalls++; });
    w2._onClick();
    assert.equal(fnCalls, 1);
  });
});

describe('yagui keyboard accessibility', () => {
  it('Button is type=button (no form submit semantics)', () => {
    const c = makeContainer();
    const w = c.addButton('Go', () => {});
    assert.equal(w.domButton.type, 'button');
  });

  it('MenuButton rows are focusable menuitems activated by Enter/Space (which fallback too)', () => {
    const m = new Menu();
    let calls = 0;
    m.addButton('Reset', () => { calls++; });
    const row = m.domUl.children[0];
    assert.equal(m.domUl.getAttribute('role'), 'menu');
    assert.equal(row.tabIndex, 0);
    assert.equal(row.getAttribute('role'), 'menuitem');
    const evSpace = row.fire('keydown', { key: ' ' });
    assert.equal(calls, 1);
    assert.equal(evSpace.defaultPrevented, true);
    assert.equal(evSpace.stopped, true);
    row.fire('keydown', { key: 'Enter' });
    assert.equal(calls, 2);
    row.fire('keydown', { which: 13 });
    assert.equal(calls, 3);
    row.fire('keydown', { key: 'a' });
    assert.equal(calls, 3);
  });

  it('Slider bar is a keyboard-operable slider with synced aria values', () => {
    const c = makeContainer();
    let seen = null;
    const w = c.addSlider('Volume', 50, (v) => { seen = v; }, 0, 100, 5);
    assert.equal(w.domSlider.tabIndex, 0);
    assert.equal(w.domSlider.getAttribute('role'), 'slider');
    assert.equal(w.domSlider.getAttribute('aria-valuemin'), '0');
    assert.equal(w.domSlider.getAttribute('aria-valuemax'), '100');
    assert.equal(w.domSlider.getAttribute('aria-valuenow'), '50');
    assert.equal(w.domSlider.getAttribute('aria-label'), 'Volume');
    assert.equal(w.domInputText.getAttribute('aria-label'), 'Volume');
    const ev = w.domSlider.fire('keydown', { key: 'ArrowRight' });
    assert.equal(seen, 55);
    assert.equal(w.domSlider.getAttribute('aria-valuenow'), '55');
    assert.equal(ev.defaultPrevented, true);
    assert.equal(ev.stopped, true); // app shortcuts must not see slider keys
    w.domSlider.fire('keydown', { key: 'ArrowLeft' });
    assert.equal(seen, 50);
    w.domSlider.fire('keydown', { key: 'End' });
    assert.equal(seen, 100);
    w.domSlider.fire('keydown', { key: 'Home' });
    assert.equal(seen, 0);
    w.setValue(30);
    assert.equal(w.domSlider.getAttribute('aria-valuenow'), '30');
    w.setMax(200);
    assert.equal(w.domSlider.getAttribute('aria-valuemax'), '200');
  });

  it('container widgets get aria-labels from their names', () => {
    const c = makeContainer();
    const cb = c.addCheckbox('Wireframe', true, () => {});
    assert.equal(cb.domCheckbox.getAttribute('aria-label'), 'Wireframe');
    const combo = c.addCombobox('Language', 0, () => {}, ['english', 'deutsch']);
    assert.equal(combo.domSelect.getAttribute('aria-label'), 'Language');
    const combo2 = c.addCombobox('', 0, () => {}, ['a']);
    assert.equal(combo2.domSelect.getAttribute('aria-label'), undefined);
    const col = c.addColor('Background', [1, 0, 0], () => {});
    assert.equal(col.domInputColor.getAttribute('aria-label'), 'Background');
    const col2 = c.addColor('', [1, 0, 0], () => {});
    assert.equal(col2.domInputColor.getAttribute('aria-label'), 'Color');
  });

  it('Color hue/saturation/alpha pads are focusable and arrow-operable', () => {
    const w = new Color([0.8, 0.4, 0.4, 1], () => {}); // s=0.5: room to increase
    assert.equal(w.domHue.tabIndex, 0);
    assert.equal(w.domHue.getAttribute('role'), 'slider');
    assert.equal(w.domHue.getAttribute('aria-label'), 'Hue');
    assert.equal(w.domSaturation.tabIndex, 0);
    assert.equal(w.domSaturation.getAttribute('aria-label'), 'Saturation and brightness');
    assert.equal(w.domAlpha.tabIndex, 0);
    assert.equal(w.domAlpha.getAttribute('role'), 'slider');

    const before = w.getValue().slice();
    w.domHue.fire('keydown', { key: 'ArrowUp' });
    assert.notDeepEqual(w.getValue().slice(), before);

    const sat0 = GuiUtils.rgbToHsv(w.getValue().slice())[1];
    const ev = w.domSaturation.fire('keydown', { key: 'ArrowRight' });
    assert.ok(GuiUtils.rgbToHsv(w.getValue().slice())[1] > sat0);
    assert.equal(ev.stopped, true);

    const a0 = w.getValue()[3];
    w.domAlpha.fire('keydown', { key: 'ArrowDown' });
    assert.ok(w.getValue()[3] < a0);
  });

  it('Topbar trigger is focusable, toggles expanded state, ignores item clicks', async () => {
    // Topbar pulls in EditStyle, which reads document.styleSheets at
    // import time; stub it and import lazily.
    document.styleSheets = [];
    const { default: Topbar } = await import('../lib/yagui/containers/Topbar.js');
    const tb = new Topbar(() => {});
    const menu = tb.addMenu('File');
    const li = tb.domUl.children[0];
    assert.equal(li.tabIndex, 0);
    assert.equal(li.getAttribute('aria-haspopup'), 'true');
    assert.equal(li.getAttribute('aria-expanded'), 'false');
    assert.equal(li.getAttribute('role'), 'button');
    assert.equal(menu.domUl.getAttribute('role'), 'menu');

    li.fire('keydown', { key: 'Enter' });
    assert.equal(li.classList.contains('gui-menu-expanded'), true);
    assert.equal(li.getAttribute('aria-expanded'), 'true');
    li.fire('keydown', { key: 'Enter' });
    assert.equal(li.classList.contains('gui-menu-expanded'), false);
    assert.equal(li.getAttribute('aria-expanded'), 'false');

    li.fire('click', { target: li });
    assert.equal(li.classList.contains('gui-menu-expanded'), true);
    li.fire('click', { target: menu.domUl });
    assert.equal(li.classList.contains('gui-menu-expanded'), true); // unchanged

    li.fire('focusin', {});
    assert.equal(li.getAttribute('aria-expanded'), 'true');
    li.fire('focusout', { relatedTarget: null });
    assert.equal(li.getAttribute('aria-expanded'), 'true'); // class still open
  });
});
