// Tests for FrameProfiler: zone accumulation (avg/max/last/count),
// nested begin/end tokens, fps derivation from the frame zone,
// disabled no-op behavior, reset, and URL opt-in. The clock is
// performance.now, stubbed with a manually advanced fake.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it, afterEach } from 'node:test';
import FrameProfiler from '../src/render/FrameProfiler.js';

let nowValue = 0;
const realNow = performance.now;

function fakeClock() {
  nowValue = 1000; // nonzero base: token 0 is the disabled sentinel
  performance.now = () => nowValue;
}
function restore() {
  performance.now = realNow;
  FrameProfiler.disable();
  FrameProfiler.reset();
}

afterEach(restore);

describe('FrameProfiler', () => {
  it('is disabled by default: begin returns 0 and nothing records', () => {
    assert.equal(FrameProfiler.enabled, false);
    assert.equal(FrameProfiler.begin(), 0);
    FrameProfiler.record('opaque', 12);
    FrameProfiler.end(123, 'opaque');
    const snap = FrameProfiler.snapshot();
    assert.equal(snap.enabled, false);
    assert.equal(snap.frames, 0);
    assert.equal(snap.fps, 0);
    assert.deepEqual(snap.zones, {});
  });

  it('accumulates count/total/max/last per zone', () => {
    fakeClock();
    FrameProfiler.enabled = true;
    FrameProfiler.record('opaque', 10);
    FrameProfiler.record('opaque', 30);
    FrameProfiler.record('opaque', 20);
    const z = FrameProfiler.snapshot().zones.opaque;
    assert.equal(z.count, 3);
    assert.equal(z.total, 60);
    assert.equal(z.avg, 20);
    assert.equal(z.max, 30);
    assert.equal(z.last, 20);
  });

  it('begin/end tokens measure elapsed time, nested zones included', () => {
    fakeClock();
    FrameProfiler.enabled = true;
    const tFrame = FrameProfiler.begin(); // t=1000
    nowValue += 10;
    const tInner = FrameProfiler.begin();
    nowValue += 30;
    FrameProfiler.end(tInner, 'opaque'); // 30ms
    nowValue += 60;
    FrameProfiler.end(tFrame, 'frame'); // 100ms
    const snap = FrameProfiler.snapshot();
    assert.equal(snap.zones.opaque.avg, 30);
    assert.equal(snap.zones.frame.avg, 100);
    assert.equal(snap.frames, 1);
  });

  it('fps is the cadence of frameTick stamps, not submit time', () => {
    fakeClock();
    FrameProfiler.enabled = true;
    FrameProfiler.frameTick();
    nowValue += 16;
    FrameProfiler.frameTick();
    nowValue += 16;
    FrameProfiler.frameTick();
    assert.equal(FrameProfiler.snapshot().fps, 62.5);
    // a long submit time does not change the cadence fps
    FrameProfiler.record('frame', 500);
    assert.equal(FrameProfiler.snapshot().fps, 62.5);
  });

  it('reset clears all zones', () => {
    FrameProfiler.enabled = true;
    FrameProfiler.record('frame', 16);
    FrameProfiler.reset();
    const snap = FrameProfiler.snapshot();
    assert.deepEqual(snap.zones, {});
    assert.equal(snap.fps, 0);
    assert.equal(snap.frames, 0);
  });

  it('disabling stops recording but keeps accumulated data', () => {
    FrameProfiler.enabled = true;
    FrameProfiler.record('opaque', 5);
    FrameProfiler.enabled = false;
    FrameProfiler.record('opaque', 99);
    const snap = FrameProfiler.snapshot();
    assert.equal(snap.zones.opaque.count, 1);
    assert.equal(snap.zones.opaque.avg, 5);
  });

  it('gpu zones record via timer queries when the extension is present', () => {
    const ext = { TIME_ELAPSED_EXT: 0x88bf, GPU_DISJOINT_EXT: 0x8fbb };
    const calls = [];
    const gl = {
      TIME_ELAPSED_EXT: 0x88bf, GPU_DISJOINT_EXT: 0x8fbb,
      QUERY_RESULT_AVAILABLE: 0x93f1, QUERY_RESULT: 0x8866,
      getExtension: (n) => (n === 'EXT_disjoint_timer_query_webgl2' ? ext : null),
      createQuery: () => { calls.push('createQuery'); return {}; },
      beginQuery: () => calls.push('beginQuery'),
      endQuery: () => calls.push('endQuery'),
      getQueryParameter: (q, pname) => (pname === gl.QUERY_RESULT_AVAILABLE ? true : 16000000),
      getParameter: () => false,
      deleteQuery: () => calls.push('deleteQuery')
    };
    FrameProfiler.enable(gl);
    assert.equal(FrameProfiler.snapshot().gpuTimer, true);
    const tok = FrameProfiler.begin(gl, true);
    assert.ok(tok.q);
    FrameProfiler.end(tok, 'opaque');
    FrameProfiler.pollGpu();
    const z = FrameProfiler.snapshot().zones.opaque;
    assert.equal(z.source, 'gpu');
    assert.equal(z.avg, 16);
    assert.ok(calls.includes('beginQuery') && calls.includes('endQuery') && calls.includes('deleteQuery'));
  });

  it('enableFromUrl stays off without ?profile (test URL has none)', () => {
    assert.equal(FrameProfiler.enableFromUrl(), false);
    assert.equal(FrameProfiler.enabled, false);
  });
});
