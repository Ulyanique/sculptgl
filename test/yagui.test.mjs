// Tests for the vendored yagui BaseContainer.addButton shortcut
// hint (sidebar panels use BaseContainer buttons, unlike topbar
// MenuButtons which always supported a hint span). The vendored
// patch mirrors MenuButton: an optional 4th `shortcut` argument is
// rendered as <span class="shortcut"> inside the button.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import BaseContainer from '../lib/yagui/containers/BaseContainer.js';

function makeEl(tag) {
  return {
    tagName: tag.toUpperCase(), style: {}, className: '', innerHTML: '', textContent: '',
    children: [],
    classList: { add() {}, remove() {}, toggle() {} },
    appendChild(c) { this.children.push(c); return c; },
    addEventListener() {}, setAttribute() {}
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
