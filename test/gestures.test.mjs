import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import TouchGestures from '../src/misc/TouchGestures.js';

// Minimal canvas stand-in: an EventTarget with a style object.
class FakeCanvas extends EventTarget {
  constructor() {
    super();
    this.style = {};
  }
}

class FakePointerEvent extends Event {
  constructor(type, { pointerId = 1, pointerType = 'touch', pageX = 0, pageY = 0 } = {}) {
    super(type, { cancelable: true });
    this.pointerId = pointerId;
    this.pointerType = pointerType;
    this.pageX = pageX;
    this.pageY = pageY;
  }
}

const setup = () => {
  const canvas = new FakeCanvas();
  const calls = [];
  const record = (name) => (e) => calls.push({ name, e });
  const gestures = new TouchGestures(canvas, {
    panstart: record('panstart'),
    panmove: record('panmove'),
    panend: record('panend'),
    doubletap: record('doubletap'),
    doubletap2fingers: record('doubletap2fingers'),
    pinchstart: record('pinchstart'),
    pinch: record('pinch')
  });
  const fire = (type, opts) => canvas.dispatchEvent(new FakePointerEvent(type, opts));
  const names = () => calls.map((c) => c.name);
  return { canvas, gestures, calls, fire, names };
};

describe('TouchGestures construction', () => {
  it('claims the touch-action property like hammerjs did', () => {
    const { canvas } = setup();
    assert.equal(canvas.style.touchAction, 'none');
  });
});

describe('TouchGestures pan', () => {
  it('ignores mouse pointers entirely', () => {
    const { fire, names } = setup();
    fire('pointerdown', { pointerType: 'mouse', pageX: 10, pageY: 10 });
    fire('pointermove', { pointerType: 'mouse', pageX: 20, pageY: 20 });
    fire('pointerup', { pointerType: 'mouse', pageX: 20, pageY: 20 });
    assert.deepEqual(names(), []);
  });

  it('emits panstart on first move, panmove after, panend on release', () => {
    const { fire, names, calls } = setup();
    fire('pointerdown', { pageX: 10, pageY: 10 });
    assert.deepEqual(names(), [], 'no pan before movement');
    fire('pointermove', { pageX: 20, pageY: 12 });
    fire('pointermove', { pageX: 30, pageY: 12 });
    fire('pointerup', { pageX: 30, pageY: 12 });
    assert.deepEqual(names(), ['panstart', 'panmove', 'panmove', 'panend']);
    assert.deepEqual(calls[0].e.center, { x: 20, y: 12 });
    assert.equal(calls[0].e.pointers.length, 1);
    assert.equal(calls.at(-1).e.pointers.length, 0, 'panend reports no remaining pointers');
    assert.equal(calls[0].e.pointerType, 'touch');
  });

  it('a plain tap (no move) emits nothing', () => {
    const { fire, names } = setup();
    fire('pointerdown', { pageX: 5, pageY: 5 });
    fire('pointerup', { pageX: 5, pageY: 5 });
    assert.deepEqual(names(), []);
  });
});

describe('TouchGestures pinch', () => {
  it('second finger starts pinch; moving apart scales > 1', () => {
    const { fire, names, calls } = setup();
    fire('pointerdown', { pointerId: 1, pageX: 0, pageY: 0 });
    fire('pointermove', { pointerId: 1, pageX: 0, pageY: 0 }); // panstart
    fire('pointerdown', { pointerId: 2, pageX: 100, pageY: 0 }); // pinchstart, dist 100
    fire('pointermove', { pointerId: 2, pageX: 200, pageY: 0 }); // scale 2
    fire('pointerup', { pointerId: 2, pageX: 200, pageY: 0 });
    fire('pointerup', { pointerId: 1, pageX: 0, pageY: 0 });

    assert.deepEqual(names(), ['panstart', 'panmove', 'pinchstart', 'panmove', 'pinch', 'panend']);
    const pinchStart = calls.find((c) => c.name === 'pinchstart');
    assert.equal(pinchStart.e.scale, 1);
    assert.equal(pinchStart.e.pointers.length, 2);
    const pinch = calls.find((c) => c.name === 'pinch');
    assert.equal(pinch.e.scale, 2);
    assert.deepEqual(pinch.e.center, { x: 100, y: 0 });
  });

  it('pinch can restart after lifting to one finger and landing again', () => {
    const { fire, names } = setup();
    fire('pointerdown', { pointerId: 1, pageX: 0, pageY: 0 });
    fire('pointerdown', { pointerId: 2, pageX: 10, pageY: 0 });
    fire('pointerup', { pointerId: 2, pageX: 10, pageY: 0 });
    fire('pointerdown', { pointerId: 3, pageX: 10, pageY: 0 });
    assert.equal(names().filter((n) => n === 'pinchstart').length, 2);
  });
});

describe('TouchGestures double-tap', () => {
  const tap = (fire, id, x, y) => {
    fire('pointerdown', { pointerId: id, pageX: x, pageY: y });
    fire('pointerup', { pointerId: id, pageX: x, pageY: y });
  };

  it('two quick 1-finger taps emit one doubletap with the tap center', () => {
    const { fire, names, calls } = setup();
    tap(fire, 1, 40, 40);
    tap(fire, 2, 45, 42); // within 450 ms and 50 px of the first
    assert.deepEqual(names(), ['doubletap']);
    assert.deepEqual(calls[0].e.center, { x: 45, y: 42 });
  });

  it('a third tap does not re-emit (pair consumed)', () => {
    const { fire, names } = setup();
    tap(fire, 1, 40, 40);
    tap(fire, 2, 40, 40);
    tap(fire, 3, 40, 40);
    assert.deepEqual(names(), ['doubletap']);
  });

  it('two quick 2-finger taps emit doubletap2fingers', () => {
    const { fire, names } = setup();
    const twoFingerTap = () => {
      fire('pointerdown', { pointerId: 1, pageX: 0, pageY: 0 });
      fire('pointerdown', { pointerId: 2, pageX: 20, pageY: 0 });
      fire('pointerup', { pointerId: 1, pageX: 0, pageY: 0 });
      fire('pointerup', { pointerId: 2, pageX: 20, pageY: 0 });
    };
    twoFingerTap();
    twoFingerTap();
    assert.equal(names().filter((n) => n === 'doubletap2fingers').length, 1);
    assert.equal(names().filter((n) => n === 'doubletap').length, 0);
  });

  it('a press that moves too far is not a tap', () => {
    const { fire, names } = setup();
    fire('pointerdown', { pointerId: 1, pageX: 0, pageY: 0 });
    fire('pointermove', { pointerId: 1, pageX: 30, pageY: 0 });
    fire('pointerup', { pointerId: 1, pageX: 30, pageY: 0 });
    tap(fire, 2, 30, 0);
    assert.deepEqual(names().filter((n) => n === 'doubletap'), []);
  });
});

describe('TouchGestures lifecycle', () => {
  it('pointercancel ends the pan like pointerup', () => {
    const { fire, names } = setup();
    fire('pointerdown', { pageX: 0, pageY: 0 });
    fire('pointermove', { pageX: 10, pageY: 0 });
    fire('pointercancel', { pageX: 10, pageY: 0 });
    assert.deepEqual(names(), ['panstart', 'panmove', 'panend']);
  });

  it('destroy detaches all listeners', () => {
    const { fire, names, gestures } = setup();
    gestures.destroy();
    fire('pointerdown', { pageX: 0, pageY: 0 });
    fire('pointermove', { pageX: 10, pageY: 0 });
    assert.deepEqual(names(), []);
  });
});
