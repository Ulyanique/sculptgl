// Touch gesture recognition on Pointer Events.
//
// Replaces hammerjs (unmaintained since 2.0.8), which SculptGL used for
// exactly four recognizers: pan (any pointer count), pinch (2 pointers,
// simultaneous with pan), double-tap (1 pointer) and double-tap
// (2 pointers). This module emits the same callback-shaped events the
// handlers in SculptGL.js were written against:
//
//   { center: {x, y}, pointers: [{x, y}, ...], pointerType, scale? }
//
// - `panstart` fires on the first move of a press, then `panmove` on
//   every subsequent move, and `panend` when the last pointer lifts.
//   `pointers.length` therefore changes mid-gesture (1 -> 2 -> 1),
//   which SculptGL.onPanMove relies on to switch actions.
// - `pinchstart` fires when the second pointer lands (scale = 1);
//   `pinch` then fires on moves with scale = distance / start distance.
// - A press of <= 250 ms with <= 5 px movement counts as a tap; two
//   taps of the same pointer count within 450 ms and 50 px emit
//   `doubletap` / `doubletap2fingers`.
//
// Mouse pointers are ignored entirely: SculptGL handles the mouse with
// its own listeners, and reacting to both would double-fire actions.
// Pen pointers are treated like touch, as they were under Hammer.
// Requires Pointer Events (Safari >= 13); see the browserslist field.

var TAP_MAX_PRESS_TIME = 250;
var TAP_MAX_MOVE = 5;
var DOUBLE_TAP_MAX_INTERVAL = 450;
var DOUBLE_TAP_MAX_DISTANCE = 50;

class TouchGestures {

  constructor(element, callbacks) {
    this._element = element;
    this._callbacks = callbacks || {};
    this._pointers = new Map(); // pointerId -> {x, y, pointerType}
    this._panStarted = false;
    this._pinchStarted = false;
    this._pinchStartDistance = 0;

    // gesture bookkeeping for tap detection: movement and press time
    // are tracked per pointer (fingers land one by one, so aggregate
    // center movement would count the landing shift as movement)
    this._pressMaxMove = 0;
    this._pressMaxDuration = 0;
    this._pressCenter = null;
    this._pressPointerCount = 0;
    this._lastTap = null;

    // Without this the browser claims touch gestures for scrolling/zooming
    // and pointermove stops firing (hammerjs set the same property).
    element.style.touchAction = 'none';

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onPointerCancel = this._onPointerUp.bind(this);

    element.addEventListener('pointerdown', this._onPointerDown, false);
    element.addEventListener('pointermove', this._onPointerMove, false);
    element.addEventListener('pointerup', this._onPointerUp, false);
    element.addEventListener('pointercancel', this._onPointerCancel, false);
  }

  destroy() {
    var element = this._element;
    element.removeEventListener('pointerdown', this._onPointerDown, false);
    element.removeEventListener('pointermove', this._onPointerMove, false);
    element.removeEventListener('pointerup', this._onPointerUp, false);
    element.removeEventListener('pointercancel', this._onPointerCancel, false);
  }

  _position(event) {
    return {
      x: event.pageX !== undefined ? event.pageX : event.clientX,
      y: event.pageY !== undefined ? event.pageY : event.clientY
    };
  }

  _center() {
    var x = 0, y = 0;
    this._pointers.forEach(function (pointer) {
      x += pointer.x;
      y += pointer.y;
    });
    var n = this._pointers.size;
    return n ? { x: x / n, y: y / n } : { x: 0, y: 0 };
  }

  _pointersDistance() {
    var points = Array.from(this._pointers.values());
    if (points.length < 2) return 0;
    var dx = points[0].x - points[1].x;
    var dy = points[0].y - points[1].y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  _emit(name, scale, center) {
    var callback = this._callbacks[name];
    if (!callback) return;
    var pointers = Array.from(this._pointers.values());
    callback({
      // center override: at release time the pointer set is already empty
      center: center || this._center(),
      pointers: pointers,
      pointerType: pointers.length ? pointers[0].pointerType : undefined,
      scale: scale
    });
  }

  _onPointerDown(event) {
    if (event.pointerType === 'mouse') return;
    var pos = this._position(event);
    this._pointers.set(event.pointerId, {
      x: pos.x, y: pos.y, pointerType: event.pointerType,
      downX: pos.x, downY: pos.y, downTime: Date.now()
    });

    if (this._pointers.size === 1) {
      this._pressMaxMove = 0;
      this._pressMaxDuration = 0;
      this._pressPointerCount = 0;
    }
    this._pressPointerCount = Math.max(this._pressPointerCount, this._pointers.size);
    this._pressCenter = this._center();

    if (this._pointers.size === 2 && !this._pinchStarted) {
      this._pinchStarted = true;
      this._pinchStartDistance = this._pointersDistance();
      this._emit('pinchstart', 1);
    }
  }

  _onPointerMove(event) {
    if (event.pointerType === 'mouse') return;
    if (!this._pointers.has(event.pointerId)) return;
    var pos = this._position(event);
    var pointer = this._pointers.get(event.pointerId);
    pointer.x = pos.x;
    pointer.y = pos.y;

    if (event.cancelable && event.preventDefault) event.preventDefault();

    if (!this._panStarted) {
      this._panStarted = true;
      this._emit('panstart');
    }
    this._emit('panmove');

    if (this._pinchStarted && this._pointers.size >= 2 && this._pinchStartDistance > 0) {
      this._emit('pinch', this._pointersDistance() / this._pinchStartDistance);
    }
  }

  _onPointerUp(event) {
    if (event.pointerType === 'mouse') return;
    if (!this._pointers.has(event.pointerId)) return;

    var isCancel = event.type === 'pointercancel';
    var centerAtRelease = this._center();
    var released = this._pointers.get(event.pointerId);
    var upPos = this._position(event);
    var moveDx = upPos.x - released.downX;
    var moveDy = upPos.y - released.downY;
    this._pressMaxMove = Math.max(this._pressMaxMove, Math.sqrt(moveDx * moveDx + moveDy * moveDy));
    this._pressMaxDuration = Math.max(this._pressMaxDuration, Date.now() - released.downTime);
    this._pointers.delete(event.pointerId);

    if (this._pointers.size < 2)
      this._pinchStarted = false;

    if (this._pointers.size > 0)
      return;

    // last pointer lifted: the press is over
    if (this._panStarted) {
      this._panStarted = false;
      this._emit('panend', undefined, centerAtRelease);
    }
    if (!isCancel)
      this._detectTap(this._pressCenter);

    this._pressCenter = null;
    this._pressPointerCount = 0;
  }

  _detectTap(center) {
    if (!center) return;
    if (this._pressMaxDuration > TAP_MAX_PRESS_TIME) return;
    if (this._pressMaxMove > TAP_MAX_MOVE) return;

    var count = this._pressPointerCount;
    if (count !== 1 && count !== 2) return;

    var now = Date.now();
    var last = this._lastTap;
    if (last && last.count === count && now - last.time <= DOUBLE_TAP_MAX_INTERVAL) {
      var tdx = center.x - last.x;
      var tdy = center.y - last.y;
      if (Math.sqrt(tdx * tdx + tdy * tdy) <= DOUBLE_TAP_MAX_DISTANCE) {
        this._lastTap = null;
        this._emit(count === 1 ? 'doubletap' : 'doubletap2fingers', undefined, center);
        return;
      }
    }
    this._lastTap = { x: center.x, y: center.y, time: now, count: count };
  }
}

export default TouchGestures;
