// Minimal browser globals so pure-logic modules (mesh data, file parsers)
// can be imported in Node. Import this FIRST in a test file, before any
// src/ import — ESM evaluates imports in order.
//
// Deliberately NOT a DOM emulation: only the handful of properties the
// module graph touches at load time (window.location via getOptionsURL).
// `window` on the real app is the browser global object.

const makeElement = () => ({
  style: {},
  classList: { add() {}, remove() {}, toggle() {} },
  children: [],
  addEventListener() {},
  appendChild() {},
  removeChild() {},
  setAttribute() {},
  getContext: () => null,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 })
});

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.requestAnimationFrame = () => 0;
globalThis.location = { href: 'http://localhost:8080/', search: '', pathname: '/' };
globalThis.document = {
  createElement: makeElement,
  getElementById: makeElement,
  addEventListener() {},
  body: makeElement()
};
