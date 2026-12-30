// Characterization tests for src/editing/tools/SculptBase.js: the
// stroke lifecycle (start/preUpdate/update/sculptStroke/makeStroke
// dispatch), lock-position mode, buffer updates, vertex math
// (front-vertex culling, weighted area normal/center, proxy sync,
// laplacian smoothing incl. edge rules), dynamic-topology routing
// and masked-vertex filtering.
// Written against the original class before decomposition, so the
// refactor must keep them green. Subclasses override stroke();
// dispatch through the instance is part of the pinned contract.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import SculptBase from '../src/editing/tools/SculptBase.js';
import ImportOBJ from '../src/files/ImportOBJ.js';
import Enums from '../src/misc/Enums.js';
import Utils from '../src/misc/Utils.js';

const cubeOBJ = [
  'v -1 -1 -1', 'v 1 -1 -1', 'v 1 1 -1', 'v -1 1 -1',
  'v -1 -1 1', 'v 1 -1 1', 'v 1 1 1', 'v -1 1 1',
  'f 1 4 3 2', 'f 5 6 7 8', 'f 1 2 6 5', 'f 2 3 7 6', 'f 3 4 8 7', 'f 4 1 5 8'
].join('\n');

const approx = (a) => Array.from(a).map((x) => Math.round(x * 1e4) / 1e4);
const round3 = (a) => Array.from(a).map((x) => Math.round(x * 1e3) / 1e3);

function fakePicking(rec, tag) {
  return {
    _tag: tag,
    _mesh: null,
    _hitMesh: null,
    _r2: 42,
    intersectionMouseMeshes() {
      rec.push(tag + '.intersectAll');
      this._mesh = this._hitMesh;
      return this._hitMesh !== null;
    },
    intersectionMouseMesh(m, x, y) {
      rec.push([tag + '.intersectMesh', m && m._tag, x, y]);
      this._mesh = this._hitMesh;
    },
    getMesh() { return this._mesh; },
    initAlpha() { rec.push(tag + '.initAlpha'); },
    getLocalRadius2() { return this._r2; },
    setLocalRadius2(v) { rec.push([tag + '.setR2', v]); this._r2 = v; },
    pickVerticesInSphere(r) { rec.push([tag + '.pickVerts', r]); },
    computePickedNormal() { rec.push(tag + '.pickNormal'); },
    getPickedVertices() { return this._verts || []; },
    getPickedFace() { return 7; },
    getIntersectionPoint() { return [1, 2, 3]; }
  };
}

function fakeMain(rec) {
  const picking = fakePicking(rec, 'pick');
  const pickingSym = fakePicking(rec, 'sym');
  const stateManager = {
    pushStateGeometry(m) { rec.push(['pushStateGeometry', m && m._tag]); },
    pushVertices(v) { rec.push(['pushVertices', Array.from(v)]); },
    pushFaces(f) { rec.push(['pushFaces', Array.from(f)]); },
    getCurrentState() { return { undo: () => rec.push('undo') }; }
  };
  return {
    _mouseX: 0, _mouseY: 0, _action: Enums.Action.NOTHING,
    _picking: picking, _pickingSym: pickingSym, _mesh: null, _symmetry: false,
    _stateManager: stateManager,
    getPicking() { return picking; },
    getPickingSymmetry() { return pickingSym; },
    getSculptManager() { return { getSymmetry: () => this._symmetry }; },
    getStateManager() { return stateManager; },
    getMesh() { return this._mesh; },
    setOrUnsetMesh(m, ctrl) {
      rec.push(['setOrUnsetMesh', m && m._tag, ctrl]);
      this._mesh = m;
      return m;
    },
    setCanvasCursor(c) { rec.push(['cursor', c]); },
    getPixelRatio() { return 2; },
    render() { rec.push('main.render'); }
  };
}

function fakeMesh(tag, opts = {}) {
  return Object.assign({
    _tag: tag,
    isDynamic: false,
    balanceOctree() { this._balanced = (this._balanced || 0) + 1; },
    updateBuffers() { this._ub = (this._ub || 0) + 1; },
    updateGeometryBuffers() { this._ugb = (this._ugb || 0) + 1; }
  }, opts);
}

describe('SculptBase construction and mesh access', () => {
  it('stores main, zeroes mouse state, binds the continuous callback', () => {
    const rec = [];
    const main = fakeMain(rec);
    const tool = new SculptBase(main);
    assert.equal(tool._main, main);
    assert.deepEqual([tool._lastMouseX, tool._lastMouseY], [0, 0]);
    assert.equal(typeof tool._cbContinuous, 'function');
    // the bound callback drives updateContinuous (makeStroke + render)
    let strokes = 0;
    tool.makeStroke = () => { strokes++; return true; };
    let renders = 0;
    tool.updateRender = () => { renders++; };
    tool._cbContinuous();
    assert.equal(strokes, 1);
    assert.equal(renders, 1);
  });

  it('getMesh prefers the forced tool mesh over main.getMesh()', () => {
    const main = fakeMain([]);
    const tool = new SculptBase(main);
    const a = fakeMesh('A');
    const b = fakeMesh('B');
    main._mesh = a;
    assert.equal(tool.getMesh(), a);
    tool.setToolMesh(b);
    assert.equal(tool.getMesh(), b);
    assert.equal(tool._forceToolMesh, b);
  });

  it('getScreenRadius is (_radius || 1) * pixelRatio, including the 0 quirk', () => {
    const tool = new SculptBase(fakeMain([]));
    assert.equal(tool.getScreenRadius(), 2);
    tool._radius = 0;
    assert.equal(tool.getScreenRadius(), 2);
    tool._radius = 50;
    assert.equal(tool.getScreenRadius(), 100);
  });
});

describe('SculptBase.start', () => {
  it('returns false on picking miss without touching selection or state', () => {
    const rec = [];
    const main = fakeMain(rec);
    main._picking._hitMesh = null;
    const tool = new SculptBase(main);
    assert.equal(tool.start(true), false);
    assert.deepEqual(rec, ['pick.intersectAll']);
  });

  it('returns false when setOrUnsetMesh yields no mesh', () => {
    const rec = [];
    const main = fakeMain(rec);
    main._picking._hitMesh = fakeMesh('M');
    main.setOrUnsetMesh = () => null;
    const tool = new SculptBase(main);
    assert.equal(tool.start(false), false);
    assert.deepEqual(rec, ['pick.intersectAll']);
    assert.equal(tool._lastMouseX, 0);
  });

  it('hit path: select, init alphas, symmetry pick, push state, startSculpt', () => {
    const rec = [];
    const main = fakeMain(rec);
    main._symmetry = true;
    main._mouseX = 11;
    main._mouseY = 22;
    const mesh = fakeMesh('M');
    main._picking._hitMesh = mesh;
    main._pickingSym._hitMesh = fakeMesh('S');
    const tool = new SculptBase(main);
    const origStartSculpt = tool.startSculpt.bind(tool);
    const seen = [];
    tool.startSculpt = () => { seen.push('startSculpt'); origStartSculpt(); };
    let strokeCalls = 0;
    tool.sculptStroke = () => { strokeCalls++; };

    assert.equal(tool.start(true), true);
    assert.deepEqual(rec, [
      'pick.intersectAll',
      ['setOrUnsetMesh', 'M', true],
      'pick.initAlpha',
      ['sym.intersectMesh', 'M', undefined, undefined],
      'sym.initAlpha',
      ['pushStateGeometry', 'M']
    ]);
    assert.deepEqual([tool._lastMouseX, tool._lastMouseY], [11, 22]);
    assert.deepEqual(seen, ['startSculpt']);
    assert.equal(strokeCalls, 1); // via startSculpt -> sculptStroke (stubbed)
  });

  it('without symmetry the symmetry picking is never touched', () => {
    const rec = [];
    const main = fakeMain(rec);
    main._picking._hitMesh = fakeMesh('M');
    const tool = new SculptBase(main);
    tool.startSculpt = () => {};
    assert.equal(tool.start(undefined), true);
    assert.ok(!rec.some((r) => String(Array.isArray(r) ? r[0] : r).startsWith('sym')));
  });

  it('ends the stroke by balancing the octree of the current mesh only', () => {
    const main = fakeMain([]);
    const tool = new SculptBase(main);
    tool.end(); // no mesh: silent no-op
    const m = fakeMesh('M');
    tool.setToolMesh(m);
    tool.end();
    assert.equal(m._balanced, 1);
  });

  it('startSculpt skips sculptStroke when locked, delegates otherwise', () => {
    const tool = new SculptBase(fakeMain([]));
    let calls = 0;
    tool.sculptStroke = () => { calls++; };
    tool.startSculpt();
    assert.equal(calls, 1);
    tool._lockPosition = true;
    tool.startSculpt();
    assert.equal(calls, 1);
  });

  it('pushState forwards the resolved mesh to the state manager', () => {
    const rec = [];
    const main = fakeMain(rec);
    const tool = new SculptBase(main);
    const m = fakeMesh('M');
    tool.setToolMesh(m);
    tool.pushState();
    assert.deepEqual(rec, [['pushStateGeometry', 'M']]);
  });
});

describe('SculptBase.preUpdate', () => {
  it('sculpting + non-continuous returns immediately (no picking at all)', () => {
    const rec = [];
    const main = fakeMain(rec);
    main._action = Enums.Action.SCULPT_EDIT;
    new SculptBase(main).preUpdate(false);
    new SculptBase(main).preUpdate(undefined);
    assert.deepEqual(rec, []);
  });

  it('sculpting + continuous re-picks the single current mesh only', () => {
    const rec = [];
    const main = fakeMain(rec);
    main._action = Enums.Action.SCULPT_EDIT;
    main._picking._hitMesh = fakeMesh('M');
    new SculptBase(main).preUpdate(true);
    assert.deepEqual(rec, [['pick.intersectMesh', undefined, undefined, undefined]]);
  });

  it('not sculpting picks all meshes; symmetry follows with the picked mesh', () => {
    const rec = [];
    const main = fakeMain(rec);
    main._symmetry = true;
    main._picking._hitMesh = fakeMesh('M');
    new SculptBase(main).preUpdate(false);
    assert.deepEqual(rec, [
      'pick.intersectAll',
      ['sym.intersectMesh', 'M', undefined, undefined]
    ]);
  });

  it('no symmetry intersection when picking missed', () => {
    const rec = [];
    const main = fakeMain(rec);
    main._symmetry = true;
    main._picking._hitMesh = null;
    new SculptBase(main).preUpdate(false);
    assert.deepEqual(rec, ['pick.intersectAll']);
  });
});

describe('SculptBase stroke throttling (sculptStroke/update)', () => {
  function strokeTool() {
    const rec = [];
    const main = fakeMain(rec);
    const tool = new SculptBase(main);
    tool._radius = 50; // minSpacing = 0.15 * 50 * pixelRatio(2) = 15
    const strokes = [];
    tool.makeStroke = (x, y, p, ps) => { strokes.push([x, y, ps]); return true; };
    let renders = 0;
    tool.updateRender = () => { renders++; };
    return { main, tool, strokes, renders: () => renders, rec };
  }

  it('interpolates evenly spaced sub-strokes along the mouse path', () => {
    const { main, tool, strokes, renders } = strokeTool();
    main._mouseX = 30;
    main._mouseY = 40; // dist 50 -> floor(50/15)=3 sub-strokes
    tool.sculptStroke();
    assert.deepEqual(strokes.map((s) => round3(s.slice(0, 2))), [[10, 13.333], [20, 26.667], [30, 40]]);
    assert.equal(renders(), 1);
    assert.deepEqual([tool._lastMouseX, tool._lastMouseY], [30, 40]);
  });

  it('passes the symmetry picking (or null) through to makeStroke', () => {
    const { main, tool, strokes } = strokeTool();
    main._mouseX = 30;
    tool.sculptStroke();
    assert.ok(strokes.every((s) => s[2] === null));
    strokes.length = 0;
    main._symmetry = true;
    tool._lastMouseX = 0;
    tool._lastMouseY = 0;
    tool.sculptStroke();
    assert.ok(strokes.every((s) => s[2] === main._pickingSym));
  });

  it('breaks the interpolation loop on first miss but still renders and advances', () => {
    const { main, tool, renders } = strokeTool();
    let n = 0;
    tool.makeStroke = () => { n++; return n < 2; };
    main._mouseX = 30;
    main._mouseY = 40;
    tool.sculptStroke();
    assert.equal(n, 2);
    assert.equal(renders(), 1);
    assert.deepEqual([tool._lastMouseX, tool._lastMouseY], [30, 40]);
  });

  it('below min spacing does nothing and keeps the last position', () => {
    const { main, tool, strokes, renders } = strokeTool();
    tool._lastMouseX = 30;
    tool._lastMouseY = 40;
    main._mouseX = 35;
    main._mouseY = 40;
    tool.sculptStroke();
    assert.equal(strokes.length, 0);
    assert.equal(renders(), 0);
    assert.deepEqual([tool._lastMouseX, tool._lastMouseY], [30, 40]);
  });

  it('update() routes to updateSculptLock when locked, sculptStroke otherwise', () => {
    const { tool } = strokeTool();
    const seen = [];
    tool.updateSculptLock = (c) => seen.push(['lock', c]);
    tool.sculptStroke = () => seen.push(['stroke']);
    tool._lockPosition = true;
    tool.update(true);
    tool.update(false);
    tool._lockPosition = false;
    tool.update(true);
    assert.deepEqual(seen, [['lock', true], ['lock', false], ['stroke']]);
  });
});

describe('SculptBase lock-position mode', () => {
  it('non-continuous undo, epsilon makeStroke along direction, radius restored', () => {
    const rec = [];
    const main = fakeMain(rec);
    const tool = new SculptBase(main);
    tool._radius = 77;
    tool._lockPosition = true;
    tool._lastMouseX = 0;
    tool._lastMouseY = 0;
    main._mouseX = 3;
    main._mouseY = 4; // dist 5, unit (0.6, 0.8)
    const args = [];
    tool.makeStroke = (x, y) => { args.push([x, y]); return true; };
    let ur = 0;
    tool.updateRender = () => { ur++; };
    tool.updateSculptLock(false);
    assert.deepEqual(approx(args[0]), [0.0006, 0.0008]);
    assert.equal(tool._radius, 77);
    assert.equal(ur, 1);
    assert.deepEqual(rec, ['undo', ['cursor', 'default']]);

    rec.length = 0;
    tool.updateSculptLock(true);
    assert.deepEqual(rec, [['cursor', 'default']]); // continuous: no undo
  });

  it('updateContinuous delegates to update(true) when locked', () => {
    const tool = new SculptBase(fakeMain([]));
    tool._lockPosition = true;
    const seen = [];
    tool.update = (c) => seen.push(c);
    tool.updateContinuous();
    assert.deepEqual(seen, [true]);
  });

  it('updateContinuous strokes at the live mouse position otherwise', () => {
    const rec = [];
    const main = fakeMain(rec);
    main._mouseX = 9;
    main._mouseY = 8;
    const tool = new SculptBase(main);
    const args = [];
    tool.makeStroke = (x, y, p, ps) => { args.push([x, y, p === main._picking, ps]); return true; };
    let ur = 0;
    tool.updateRender = () => { ur++; };
    tool.updateContinuous();
    assert.deepEqual(args, [[9, 8, true, null]]);
    assert.equal(ur, 1);
  });
});

describe('SculptBase.makeStroke dispatch', () => {
  function setup(main, mesh, symMesh) {
    const tool = new SculptBase(main);
    main._mesh = mesh;
    main._picking._hitMesh = mesh;
    if (symMesh) main._pickingSym._hitMesh = symMesh;
    const order = [];
    tool.stroke = (p, sym) => order.push(['stroke', sym, p._tag]);
    return { tool, order };
  }

  it('static mesh: pick sphere, sculpt main, then symmetry sculpt', () => {
    const rec = [];
    const main = fakeMain(rec);
    main._symmetry = true;
    const { tool, order } = setup(main, fakeMesh('M'), fakeMesh('S'));
    const ret = tool.makeStroke(5, 6, main._picking, main._pickingSym);
    assert.ok(ret);
    assert.deepEqual(rec, [
      ['pick.intersectMesh', 'M', 5, 6],
      ['pick.pickVerts', 42],
      'pick.pickNormal',
      ['sym.intersectMesh', 'M', 5, 6],
      ['sym.setR2', 42],
      ['sym.pickVerts', 42],
      'sym.pickNormal'
    ]);
    assert.deepEqual(order, [['stroke', false, 'pick'], ['stroke', true, 'sym']]);
  });

  it('dynamic mesh: main sculpt happens before symmetry picking (dyn topo)', () => {
    const rec = [];
    const main = fakeMain(rec);
    main._symmetry = true;
    const { tool, order } = setup(main, fakeMesh('M', { isDynamic: true }), fakeMesh('S'));
    tool.stroke = (p, sym) => { order.push(['stroke', sym, p._tag]); rec.push(['stroke', sym]); };
    tool.makeStroke(5, 6, main._picking, main._pickingSym);
    const strokeIdx = rec.findIndex((r) => Array.isArray(r) && r[0] === 'stroke' && r[1] === false);
    const symIdx = rec.findIndex((r) => Array.isArray(r) && r[0] === 'sym.intersectMesh');
    assert.ok(strokeIdx >= 0 && symIdx > strokeIdx);
    assert.deepEqual(order, [['stroke', false, 'pick'], ['stroke', true, 'sym']]);
  });

  it('locked position disables the dynamic early-sculpt ordering', () => {
    const rec = [];
    const main = fakeMain(rec);
    main._symmetry = true;
    const { tool, order } = setup(main, fakeMesh('M', { isDynamic: true }), fakeMesh('S'));
    tool._lockPosition = true;
    tool.stroke = (p, sym) => { order.push(['stroke', sym, p._tag]); rec.push(['stroke', sym]); };
    tool.makeStroke(5, 6, main._picking, main._pickingSym);
    const strokeIdx = rec.findIndex((r) => Array.isArray(r) && r[0] === 'stroke' && r[1] === false);
    const symIdx = rec.findIndex((r) => Array.isArray(r) && r[0] === 'sym.intersectMesh');
    assert.ok(strokeIdx > symIdx);
    assert.deepEqual(order, [['stroke', false, 'pick'], ['stroke', true, 'sym']]);
  });

  it('miss on both pickings: no stroke, no sphere picking, falsy return', () => {
    const rec = [];
    const main = fakeMain(rec);
    const mesh = fakeMesh('M');
    main._mesh = mesh;
    main._picking._hitMesh = null;
    main._pickingSym._hitMesh = null;
    const tool = new SculptBase(main);
    let strokes = 0;
    tool.stroke = () => { strokes++; };
    const ret = tool.makeStroke(0, 0, main._picking, main._pickingSym);
    assert.ok(!ret);
    assert.equal(strokes, 0);
    assert.ok(!rec.some((r) => String(Array.isArray(r) ? r[0] : r).includes('pickVerts')));
  });

  it('updateMeshBuffers routes dynamic vs static meshes; updateRender renders', () => {
    const rec = [];
    const main = fakeMain(rec);
    const tool = new SculptBase(main);
    const dyn = fakeMesh('D', { isDynamic: true });
    tool.setToolMesh(dyn);
    tool.updateMeshBuffers();
    assert.equal(dyn._ub, 1);
    assert.equal(dyn._ugb, undefined);
    const sta = fakeMesh('S');
    tool.setToolMesh(sta);
    tool.updateMeshBuffers();
    assert.equal(sta._ugb, 1);
    assert.equal(sta._ub, undefined);

    let buffers = 0;
    tool.updateMeshBuffers = () => { buffers++; };
    tool.updateRender();
    assert.equal(buffers, 1);
    assert.deepEqual(rec, ['main.render']);
  });
});

describe('SculptBase vertex math', () => {
  function toolWith(mesh) {
    const tool = new SculptBase({ getMesh: () => mesh });
    return tool;
  }

  it('getFrontVertices keeps normals facing away from the eye dir (dot <= 0)', () => {
    const mesh = {
      getNormals: () => new Float32Array([
        0, 0, 1, // toward eye -> excluded
        0, 0, -1, // away -> kept
        1, 0, 0, // perpendicular (dot 0) -> kept
        0, 1, 0
      ])
    };
    const out = toolWith(mesh).getFrontVertices([0, 1, 2, 3], [0, 0, 1]);
    assert.ok(out instanceof Uint32Array);
    assert.deepEqual(Array.from(out), [1, 2, 3]);
  });

  it('areaNormal is the material-weighted normalized normal sum; zero -> undefined', () => {
    const mesh = {
      getNormals: () => new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, -1]),
      getMaterials: () => new Float32Array([0, 0, 1, 0, 0, 3, 0, 0, 0])
    };
    const tool = toolWith(mesh);
    // (1*[1,0,0] + 3*[0,1,0]) / |(1,3,0)| = [0.3162, 0.9487, 0]
    assert.deepEqual(approx(tool.areaNormal([0, 1])), [0.3162, 0.9487, 0]);
    assert.equal(tool.areaNormal([2]), undefined); // zero weight -> zero vector
  });

  it('areaCenter is the material-weighted centroid', () => {
    const mesh = {
      getVertices: () => new Float32Array([3, 0, 0, 0, 6, 0, 0, 0, 9]),
      getMaterials: () => new Float32Array([0, 0, 1, 0, 0, 3, 0, 0, 0])
    };
    assert.deepEqual(approx(toolWith(mesh).areaCenter([0, 1])), [0.75, 4.5, 0]);
  });

  it('updateProxy copies only vertices not yet flagged with STATE_FLAG', () => {
    const mesh = {
      _proxy: new Float32Array(9),
      _flags: new Uint8Array([Utils.STATE_FLAG, 0, Utils.STATE_FLAG]),
      getVertices: () => new Float32Array([3, 0, 0, 0, 6, 0, 0, 0, 9]),
      getVerticesProxy: () => mesh._proxy,
      getVerticesStateFlags: () => mesh._flags
    };
    toolWith(mesh).updateProxy([0, 1, 2]);
    assert.deepEqual(Array.from(mesh._proxy), [0, 0, 0, 0, 6, 0, 0, 0, 0]);
    assert.deepEqual(Array.from(mesh._flags), [Utils.STATE_FLAG, 0, Utils.STATE_FLAG]); // flags untouched
  });

  it('updateProxy is a no-op when proxy aliases the vertex array', () => {
    const verts = new Float32Array([1, 2, 3]);
    let flagsRead = false;
    const mesh = {
      getVertices: () => verts,
      getVerticesProxy: () => verts,
      getVerticesStateFlags: () => { flagsRead = true; return new Uint8Array(1); }
    };
    toolWith(mesh).updateProxy([0]);
    assert.equal(flagsRead, false);
    assert.deepEqual(Array.from(verts), [1, 2, 3]);
  });

  it('laplacianSmooth on a real cube averages ring neighbors (flat ring branch)', () => {
    const [cube] = ImportOBJ.importOBJ(cubeOBJ, null);
    cube.init();
    const tool = toolWith(cube);
    const out = new Float32Array(cube.getNbVertices() * 3);
    const all = Array.from({ length: cube.getNbVertices() }, (_, i) => i);
    tool.laplacianSmooth(all, out);
    const v = cube.getVertices();
    const find = (x, y, z) => {
      for (let i = 0; i < cube.getNbVertices(); i++)
        if (v[i * 3] === x && v[i * 3 + 1] === y && v[i * 3 + 2] === z) return i;
      return -1;
    };
    // corner (-1,1,-1): neighbors (1,1,-1),(-1,-1,-1),(-1,1,1) -> avg (-1/3, 1/3, -1/3)
    const i0 = find(-1, 1, -1);
    assert.ok(i0 >= 0);
    assert.deepEqual(approx(out.slice(i0 * 3, i0 * 3 + 3)), [-0.3333, 0.3333, -0.3333]);
    const i1 = find(-1, -1, -1);
    assert.deepEqual(approx(out.slice(i1 * 3, i1 * 3 + 3)), [-0.3333, -0.3333, -0.3333]);
  });

  it('laplacianSmooth ring-array branch: small rings pass through, edge rule applies', () => {
    const mesh = {
      _verts: new Float32Array([0, 0, 0, 3, 0, 0, 0, 4, 0, 0, 0, 5]),
      _rings: [[1, 2], [0], [0, 1, 3], [0, 1, 2]],
      _onEdge: new Uint8Array([0, 1, 1, 1]),
      getVertices: () => mesh._verts,
      getVerticesRingVert: () => mesh._rings,
      getVerticesRingVertStartCount: () => new Uint32Array(0),
      getVerticesOnEdge: () => mesh._onEdge
    };
    const out = new Float32Array(12);
    toolWith(mesh).laplacianSmooth([0, 1, 2, 3], out);
    // v0 ring size 2 -> passthrough; v1 ring size 1 -> passthrough
    assert.deepEqual(approx(out.slice(0, 3)), [0, 0, 0]);
    assert.deepEqual(approx(out.slice(3, 6)), [3, 0, 0]);
    // v2 on edge: edge neighbors among ring = v1,v3 -> avg(3,0,0; 0,0,5) = (1.5, 0, 2.5)
    assert.deepEqual(approx(out.slice(6, 9)), [1.5, 0, 2.5]);
    // v3 on edge: edge neighbors = v1,v2 -> avg(3,0,0; 0,4,0) = (1.5, 2, 0)
    assert.deepEqual(approx(out.slice(9, 12)), [1.5, 2, 0]);
  });

  it('laplacianSmooth edge vertex with <2 edge neighbors falls back to full average', () => {
    const mesh = {
      _verts: new Float32Array([0, 0, 0, 3, 0, 0, 0, 4, 0, 0, 0, 5]),
      _rings: [[1, 2], [0], [0, 1, 3], [0, 1, 2]],
      _onEdge: new Uint8Array([0, 0, 1, 1]),
      getVertices: () => mesh._verts,
      getVerticesRingVert: () => mesh._rings,
      getVerticesRingVertStartCount: () => new Uint32Array(0),
      getVerticesOnEdge: () => mesh._onEdge
    };
    const out = new Float32Array(12);
    toolWith(mesh).laplacianSmooth([2, 3], out);
    // v2: only v3 is on-edge (1 < 2) -> full ring avg of v0,v1,v3 = (1, 0, 5/3)
    assert.deepEqual(approx(out.slice(0, 3)), [1, 0, 1.6667]);
    // v3: only v2 is on-edge (1 < 2) -> full ring avg of v0,v1,v2 = (1, 4/3, 0)
    assert.deepEqual(approx(out.slice(3, 6)), [1, 1.3333, 0]);
  });

  it('laplacianSmooth reads from vField when provided', () => {
    const mesh = {
      _verts: new Float32Array([0, 0, 0, 3, 0, 0, 0, 4, 0, 0, 0, 5]),
      _rings: [[1, 2, 3], [0], [0], [0]],
      _onEdge: new Uint8Array([0, 0, 0, 0]),
      getVertices: () => mesh._verts,
      getVerticesRingVert: () => mesh._rings,
      getVerticesRingVertStartCount: () => new Uint32Array(0),
      getVerticesOnEdge: () => mesh._onEdge
    };
    const field = new Float32Array([0, 0, 0, 30, 0, 0, 0, 40, 0, 0, 0, 50]);
    const out = new Float32Array(3);
    toolWith(mesh).laplacianSmooth([0], out, field);
    assert.deepEqual(approx(out), [10, 13.3333, 16.6667]);
  });
});

describe('SculptBase.dynamicTopology', () => {
  function dynSetup(rec, opts) {
    const main = fakeMain(rec);
    const dyn = fakeMesh('D', Object.assign({
      isDynamic: true,
      getSubdivisionFactor: () => opts.sub,
      getDecimationFactor: () => opts.dec,
      getVerticesFromFaces(f) { rec.push(['fromFaces', Array.from(f)]); return [10, 11, 12]; },
      getFacesFromVertices(v) { rec.push(['facesFromVerts', Array.from(v)]); return [20, 21]; },
      subdivide(f, c, r2, d2m, sm) { rec.push(['subdivide', Array.from(f), c, r2, d2m, sm === main.getStateManager()]); return [30]; },
      decimate(f, c, r2, d2m, sm) { rec.push(['decimate', Array.from(f), c, r2, d2m, sm === main.getStateManager()]); return [40, 41]; },
      getVerticesSculptFlags: () => ({ 10: Utils.SCULPT_FLAG, 11: 0, 12: Utils.SCULPT_FLAG }),
      updateTopology(f, v) { rec.push(['updTopo', Array.from(f), Array.from(v)]); },
      updateGeometry(f, v) { rec.push(['updGeom', Array.from(f), Array.from(v)]); }
    }, opts.mesh || {}));
    const tool = new SculptBase(main);
    tool.setToolMesh(dyn);
    return { tool, dyn, main, picking: (verts) => ({
      getPickedVertices: () => verts,
      getPickedFace: () => 7,
      getLocalRadius2: () => 100,
      getIntersectionPoint: () => [1, 2, 3]
    }) };
  }

  it('non-dynamic mesh: picked vertices returned untouched', () => {
    const rec = [];
    const main = fakeMain(rec);
    const tool = new SculptBase(main);
    tool.setToolMesh(fakeMesh('S'));
    const verts = [1, 2, 3];
    const out = tool.dynamicTopology({ getPickedVertices: () => verts });
    assert.equal(out, verts);
    assert.deepEqual(rec, []);
  });

  it('dynamic mesh with zero factors: picked vertices returned untouched', () => {
    const rec = [];
    const { tool, picking } = dynSetup(rec, { sub: 0, dec: 0 });
    const verts = [5, 6];
    assert.equal(tool.dynamicTopology(picking(verts)), verts);
    assert.deepEqual(rec, []);
  });

  it('subdivide then decimate with derived radii; returns sculpt-flagged subset', () => {
    const rec = [];
    const { tool, picking } = dynSetup(rec, { sub: 0.5, dec: 0.25 });
    const out = tool.dynamicTopology(picking([]));
    assert.deepEqual(Array.from(out), [10, 12]);
    // d2Max = 100 * (1.1 - 0.5) * 0.2 = 12.000000000000002 (float), d2Min = d2Max/4.2025*0.25
    assert.deepEqual(rec, [
      ['fromFaces', [7]],
      ['pushVertices', [10, 11, 12]],
      ['facesFromVerts', [10, 11, 12]],
      ['pushFaces', [20, 21]],
      ['subdivide', [20, 21], [1, 2, 3], 100, 12.000000000000002, true],
      ['decimate', [30], [1, 2, 3], 100, 0.713860797144557, true],
      ['fromFaces', [40, 41]],
      ['updTopo', [40, 41], [10, 11, 12]],
      ['updGeom', [40, 41], [10, 11, 12]]
    ]);
  });

  it('non-empty picks skip the face fallback; sub-only skips decimate', () => {
    const rec = [];
    const { tool, picking } = dynSetup(rec, { sub: 0.5, dec: 0 });
    const out = tool.dynamicTopology(picking([10, 11, 12]));
    assert.deepEqual(Array.from(out), [10, 12]);
    assert.ok(!rec.some((r) => Array.isArray(r) && r[0] === 'pushVertices'));
    assert.ok(!rec.some((r) => Array.isArray(r) && r[0] === 'decimate'));
    assert.ok(rec.some((r) => Array.isArray(r) && r[0] === 'subdivide'));
  });

  it('dec-only skips subdivide and derives d2Min from the sub radius formula', () => {
    const rec = [];
    const { tool, picking } = dynSetup(rec, { sub: 0, dec: 0.5 });
    tool.dynamicTopology(picking([10, 11, 12]));
    const dec = rec.find((r) => Array.isArray(r) && r[0] === 'decimate');
    assert.ok(dec);
    // d2Max = 100 * 1.1 * 0.2 = 22; d2Min = 22/4.2025*0.5
    assert.ok(Math.abs(dec[4] - (22 / 4.2025) * 0.5) < 1e-9);
    assert.ok(!rec.some((r) => Array.isArray(r) && r[0] === 'subdivide'));
  });
});

describe('SculptBase masked vertices', () => {
  const masks = [0, 0.5, 1, 0.999, 2, -1];
  function maskedTool() {
    const mesh = {
      getMaterials: () => new Float32Array(masks.flatMap((m) => [0, 0, m])),
      getNbVertices: () => masks.length
    };
    return new SculptBase({ getMesh: () => mesh });
  }

  it('getUnmaskedVertices: mask in (0, +inf)', () => {
    assert.deepEqual(Array.from(maskedTool().getUnmaskedVertices()), [1, 2, 3, 4]);
  });

  it('getMaskedVertices: mask in (-inf, 1)', () => {
    assert.deepEqual(Array.from(maskedTool().getMaskedVertices()), [0, 1, 3, 5]);
  });

  it('filterMaskedVertices uses strict bounds on both sides', () => {
    assert.deepEqual(Array.from(maskedTool().filterMaskedVertices(0.25, 1.5)), [1, 2, 3]);
    assert.deepEqual(Array.from(maskedTool().filterMaskedVertices(0.5, 0.999)), []);
  });
});

describe('SculptBase misc delegation', () => {
  it('postRender forwards (main) to the selection renderer', () => {
    const main = fakeMain([]);
    const tool = new SculptBase(main);
    const seen = [];
    tool.postRender({ render: (m) => seen.push(m === main) });
    assert.deepEqual(seen, [true]);
  });

  it('addSculptToScene is a no-op hook', () => {
    const tool = new SculptBase(fakeMain([]));
    assert.equal(tool.addSculptToScene(), undefined);
  });
});
