// FrameProfiler: opt-in timing of the render passes (matrices/
// sort, contour, opaque, transparent, merge, FXAA, gizmo, whole
// frame). Enable with ?profile in the URL; stats are shown in a
// small HUD chip and exposed as window.__frameProfiler for
// console/probe access. The render loop wraps pass timings with
// begin()/end() tokens; when disabled, begin() returns 0 and
// end()/record() are no-ops.
//
// Pass zones are measured on the GPU via
// EXT_disjoint_timer_query_webgl2 when the extension is
// available (results are polled non-blockingly a frame later);
// without it they fall back to CPU submit times (performance.now
// around the GL calls) — still useful for JS-side costs but not
// representative of GPU-bound passes. 'matrices' and 'frame'
// always stay CPU (no GL work inside them).

import getOptionsURL from 'misc/getOptionsURL';

var enabled = false;
var attached = false;
var gpuOk = false;
var timerExt = null;
var pending = []; // { zone, query, gl } awaiting readback
var stamps = []; // recent applyRender start times (ms), for cadence fps
var cpuZones = {}; // name -> { count, total, max, last }
var gpuZones = {};

function now() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function begin(gl, useGpu) {
  if (!enabled)
    return 0;
  var token = { t: now(), q: null, gl: gl || null };
  if (useGpu && gpuOk && gl && timerExt) {
    try {
      token.q = gl.createQuery();
      gl.beginQuery(timerExt.TIME_ELAPSED_EXT, token.q);
    } catch {
      token.q = null;
      gpuOk = false;
    }
  }
  return token;
}

function accumulator(map, zone) {
  return map[zone] || (map[zone] = { count: 0, total: 0, max: 0, last: 0 });
}

function addSample(map, zone, ms) {
  var z = accumulator(map, zone);
  z.count++;
  z.total += ms;
  z.last = ms;
  if (ms > z.max) z.max = ms;
}

function record(zone, ms) {
  if (enabled)
    addSample(cpuZones, zone, ms);
}

function end(token, zone) {
  if (!token || typeof token !== 'object')
    return; // 0 = disabled sentinel
  if (token.q) {
    try {
      token.gl.endQuery(timerExt.TIME_ELAPSED_EXT);
      pending.push({ zone: zone, query: token.q, gl: token.gl });
      return;
    } catch {
      gpuOk = false;
    }
  }
  record(zone, now() - token.t);
}

// Non-blocking readback of finished GPU zone queries; called at
// the start of each applyRender. Samples from disjoint periods
// are discarded.
function pollGpu() {
  if (!pending.length)
    return;
  var keep = [];
  for (var i = 0; i < pending.length; ++i) {
    var p = pending[i];
    var gl = p.gl;
    try {
      if (!gl.getQueryParameter(p.query, gl.QUERY_RESULT_AVAILABLE)) {
        keep.push(p);
        continue;
      }
      if (!gl.getParameter(timerExt.GPU_DISJOINT_EXT)) {
        var ns = gl.getQueryParameter(p.query, gl.QUERY_RESULT);
        addSample(gpuZones, p.zone, ns / 1e6);
      }
      gl.deleteQuery(p.query);
    } catch {
      gpuOk = false;
      keep = [];
      break;
    }
  }
  pending = keep;
}

// Called at the start of every applyRender; fps in snapshot()
// is the cadence of these stamps (renders/sec while actively
// interacting), not 1/submit-time.
function frameTick() {
  if (!enabled)
    return;
  stamps.push(now());
  if (stamps.length > 120)
    stamps.shift();
}

function cadenceFps() {
  if (stamps.length < 2)
    return 0;
  var span = stamps[stamps.length - 1] - stamps[0];
  return span > 0 ? (stamps.length - 1) / (span / 1000) : 0;
}

function round3(x) {
  return Math.round(x * 1000) / 1000;
}

function zoneOut(z, source) {
  return {
    count: z.count,
    total: round3(z.total),
    avg: z.count ? round3(z.total / z.count) : 0,
    max: round3(z.max),
    last: round3(z.last),
    source: source
  };
}

function snapshot() {
  var out = {};
  var name;
  for (name in cpuZones)
    out[name] = zoneOut(cpuZones[name], 'cpu');
  for (name in gpuZones)
    out[name] = zoneOut(gpuZones[name], 'gpu'); // GPU wins where measured
  var frame = cpuZones.frame;
  return {
    enabled: enabled,
    gpuTimer: gpuOk,
    frames: frame ? frame.count : 0,
    fps: round3(cadenceFps()),
    zones: out
  };
}

function reset() {
  cpuZones = {};
  gpuZones = {};
  pending = [];
  stamps = [];
}

var HUD_ORDER = ['frame', 'matrices', 'contour', 'opaque', 'transparent', 'contourComposite', 'merge', 'fxaa', 'gizmo'];

function hudText() {
  var snap = snapshot();
  var parts = [snap.fps.toFixed(1) + ' fps'];
  for (var i = 0; i < HUD_ORDER.length; ++i) {
    var z = snap.zones[HUD_ORDER[i]];
    if (z)
      parts.push(HUD_ORDER[i] + ' ' + z.avg.toFixed(1) + 'ms' + (z.source === 'gpu' ? '*' : ''));
  }
  return parts.join(' | ');
}

function attach() {
  if (attached || typeof document === 'undefined')
    return;
  attached = true;
  var el = document.createElement('div');
  el.id = 'frame-profiler';
  var st = el.style;
  st.position = 'fixed';
  st.left = '8px';
  st.bottom = '8px';
  st.zIndex = '9999';
  st.padding = '4px 8px';
  st.background = 'rgba(0,0,0,0.65)';
  st.color = '#7f7';
  st.font = '11px monospace';
  st.pointerEvents = 'none';
  st.whiteSpace = 'pre';
  document.body.appendChild(el);
  setInterval(function () { el.textContent = hudText(); }, 500);
}

// Enables profiling; with a gl context, GPU timer queries are
// used when EXT_disjoint_timer_query_webgl2 is present.
function enable(gl) {
  if (enabled)
    return enabled;
  if (gl && typeof gl.getExtension === 'function') {
    try {
      timerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    } catch {
      timerExt = null;
    }
  }
  gpuOk = !!timerExt;
  enabled = true;
  if (typeof window !== 'undefined')
    window.__frameProfiler = FrameProfiler;
  return enabled;
}

function disable() {
  for (var i = 0; i < pending.length; ++i) {
    try { pending[i].gl.deleteQuery(pending[i].query); } catch { /* already gone */ }
  }
  pending = [];
  timerExt = null;
  gpuOk = false;
  enabled = false;
}

// Reads ?profile from the URL options; enables + attaches the HUD
// and exposes the profiler on window for probes. Returns whether
// profiling is on. Safe to call repeatedly.
function enableFromUrl(gl) {
  if (!getOptionsURL().profile)
    return enabled;
  enable(gl);
  attach();
  return enabled;
}

var FrameProfiler = {
  begin: begin,
  end: end,
  record: record,
  pollGpu: pollGpu,
  frameTick: frameTick,
  enable: enable,
  disable: disable,
  snapshot: snapshot,
  reset: reset,
  enableFromUrl: enableFromUrl,
  attach: attach,
  get enabled() { return enabled; },
  set enabled(v) { enabled = !!v; },
  get gpuTimer() { return gpuOk; }
};

export default FrameProfiler;
