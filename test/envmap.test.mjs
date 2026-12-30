// Tests for tools/gen-envmap.mjs (HDR -> octahedral LogLuv atlas + SH).
// The math is validated against the shader it feeds: directionToUV() /
// decodeLUV() / sphericalHarmonics() in src/render/shaders/glsl/pbr.glsl.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import {
  parseHDR,
  octahedralDecode,
  octahedralEncode,
  encodeLogLuv,
  decodeLogLuv,
  computeSPH,
  renderAtlas,
  encodePNG
} from '../tools/gen-envmap.mjs';

// Deterministic PRNG (mulberry32) so failures reproduce.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('octahedral encode/decode round-trips random directions', () => {
  const rand = rng(42);
  let checked = 0;
  while (checked < 300) {
    const v = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1];
    const len = Math.hypot(...v);
    if (len < 0.2) continue;
    const [x, y, z] = v.map((c) => c / len);
    // Avoid exact axis/plane degeneracies of sign() in the shader encode.
    if (Math.min(Math.abs(x), Math.abs(y), Math.abs(z)) < 0.02) continue;
    const [u, vv] = octahedralEncode(x, y, z);
    const [dx, dy, dz] = octahedralDecode(u, vv);
    const err = Math.hypot(dx - x, dy - y, dz - z);
    assert.ok(err < 1e-9, `dir (${x},${y},${z}) round-trip err ${err}`);
    checked += 1;
  }
});

test('LogLuv round-trip preserves representative colors', () => {
  const colors = [
    [0, 0, 0],
    [0.5, 0.5, 0.5],
    [2, 1, 0.5],
    [0.01, 0.2, 0.8],
    [0.8, 0.3, 0.1],
    [5, 5, 5],
    [0.001, 0.002, 0.004],
    [10, 8, 6]
  ];
  for (const rgb of colors) {
    const decoded = decodeLogLuv(encodeLogLuv(...rgb));
    for (let c = 0; c < 3; c += 1) {
      const err = Math.abs(decoded[c] - rgb[c]);
      const rel = err / (1 + Math.abs(rgb[c]));
      assert.ok(rel < 0.03, `rgb ${rgb} channel ${c}: got ${decoded[c]} (rel err ${rel.toFixed(4)})`);
    }
  }
});

test('LogLuv round-trip on random colors (moderate saturation)', () => {
  const rand = rng(7);
  let maxRel = 0;
  for (let i = 0; i < 500; i += 1) {
    const base = [rand() * 4, rand() * 4, rand() * 4];
    const lo = Math.min(...base);
    const hi = Math.max(...base);
    if (hi === 0 || lo / hi < 0.05) continue; // extreme saturation: 8-bit LogLuv is lossy there
    const decoded = decodeLogLuv(encodeLogLuv(...base));
    for (let c = 0; c < 3; c += 1) {
      maxRel = Math.max(maxRel, Math.abs(decoded[c] - base[c]) / (1 + base[c]));
    }
  }
  assert.ok(maxRel < 0.05, `max relative error ${maxRel.toFixed(4)}`);
});

function rgbeOf(r, g, b) {
  const v = Math.max(r, g, b);
  if (v < 1e-32) return [0, 0, 0, 0];
  const e = Math.ceil(Math.log2(v));
  const scale = Math.pow(2, e) / 256;
  const enc = (c) => Math.max(0, Math.min(255, Math.round(c / scale)));
  return [enc(r), enc(g), enc(b), e + 128];
}

function hdrBuffer(width, height, pixels, { rle = false } = {}) {
  const header = Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`, 'ascii');
  const body = [];
  if (!rle) {
    for (const p of pixels) body.push(...rgbeOf(...p));
  } else {
    // One scanline; width must be >= 8. Emit literal runs per channel.
    for (let ch = 0; ch < 4; ch += 1) {
      let i = 0;
      while (i < width) {
        const runLen = Math.min(127, width - i);
        body.push(runLen);
        for (let k = 0; k < runLen; k += 1) body.push(rgbeOf(...pixels[i + k])[ch]);
        i += runLen;
      }
    }
    body.unshift(2, 2, (width >> 8) & 0xff, width & 0xff);
  }
  return Buffer.concat([header, Buffer.from(body)]);
}

test('HDR parser reads flat (width < 8) files', () => {
  const pixels = [[1, 0.5, 0.25], [0, 0, 0], [2, 2, 2], [0.1, 0.9, 0.3]];
  const img = parseHDR(hdrBuffer(2, 2, pixels));
  assert.equal(img.width, 2);
  assert.equal(img.height, 2);
  for (let i = 0; i < 4; i += 1) {
    for (let c = 0; c < 3; c += 1) {
      const got = img.data[i * 3 + c];
      const want = pixels[i][c];
      assert.ok(Math.abs(got - want) < 0.02 * (1 + want), `pixel ${i} ch ${c}: ${got} vs ${want}`);
    }
  }
});

test('HDR parser reads RLE scanlines', () => {
  const width = 16;
  const pixels = [];
  for (let i = 0; i < width; i += 1) pixels.push([i / 8, 0.25, 1]);
  const img = parseHDR(hdrBuffer(width, 1, pixels, { rle: true }));
  assert.equal(img.width, width);
  for (let i = 0; i < width; i += 1) {
    assert.ok(Math.abs(img.data[i * 3] - i / 8) < 0.02 * (1 + i / 8), `x=${i} r=${img.data[i * 3]}`);
    assert.ok(Math.abs(img.data[i * 3 + 2] - 1) < 0.03, `x=${i} b=${img.data[i * 3 + 2]}`);
  }
});

test('HDR parser rejects garbage', () => {
  assert.throws(() => parseHDR(Buffer.from('not an hdr file at all\n\n-Y 1 +X 1\n')));
});

test('SH of a constant environment is the constant in c0, zero elsewhere', () => {
  const w = 64;
  const h = 32;
  const data = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i += 1) {
    data[i * 3] = 0.5;
    data[i * 3 + 1] = 0.25;
    data[i * 3 + 2] = 1.0;
  }
  const sph = computeSPH({ width: w, height: h, data });
  assert.equal(sph.length, 27);
  const expect0 = [0.5, 0.25, 1.0];
  for (let c = 0; c < 3; c += 1) {
    assert.ok(Math.abs(sph[c] - expect0[c]) < 0.005, `c0[${c}]=${sph[c]} want ${expect0[c]}`);
  }
  for (let i = 3; i < 27; i += 1) {
    assert.ok(Math.abs(sph[i]) < 0.002, `sph[${i}]=${sph[i]} should be ~0`);
  }
});

test('SH of a +Z(cd centre) bright spot has dominant +z coefficient', () => {
  const w = 128;
  const h = 64;
  const data = new Float32Array(w * h * 3);
  // Bright patch around u=0.5 (phi=0 => +Z), v=0.5 (horizon).
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const du = Math.abs(x - w / 2);
      const dv = Math.abs(y - h / 2);
      if (du < 6 && dv < 4) {
        const o = (y * w + x) * 3;
        data[o] = 4;
        data[o + 1] = 4;
        data[o + 2] = 4;
      }
    }
  }
  const sph = computeSPH({ width: w, height: h, data });
  const cz = sph[2 * 3]; // coefficient index 2 (z basis), red channel
  const cy = sph[1 * 3];
  const cx = sph[3 * 3];
  assert.ok(cz > 0, `expected positive z coeff, got ${cz}`);
  assert.ok(cz > Math.abs(cy) && cz > Math.abs(cx),
    `z coeff ${cz} should dominate y ${cy} and x ${cx}`);
});

function decodePNGFilter0(png) {
  // Minimal reader for encodePNG output (single IDAT, RGBA8, filter 0).
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  let pos = 8;
  let w = 0;
  let h = 0;
  const idat = [];
  while (pos < png.length) {
    const len = png.readUInt32BE(pos);
    const type = png.toString('ascii', pos + 4, pos + 8);
    if (type === 'IHDR') {
      w = png.readUInt32BE(pos + 8);
      h = png.readUInt32BE(pos + 12);
    } else if (type === 'IDAT') {
      idat.push(png.subarray(pos + 8, pos + 8 + len));
    }
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * 4 + 1;
  const pixels = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    assert.equal(raw[y * stride], 0, 'filter byte must be 0');
    pixels.set(raw.subarray(y * stride + 1, (y + 1) * stride), y * w * 4);
  }
  return { width: w, height: h, pixels };
}

test('atlas+PNG: centre texel decodes back to the +Z equirect colour', () => {
  const w = 64;
  const h = 32;
  const data = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const o = (y * w + x) * 3;
      data[o] = x / w * 2;
      data[o + 1] = y / h;
      data[o + 2] = 0.75;
    }
  }
  const img = { width: w, height: h, data };
  const size = 64;
  const atlas = renderAtlas(img, size, 1);
  const png = encodePNG(atlas, size, size * 2);
  const decoded = decodePNGFilter0(png);
  assert.equal(decoded.width, size);
  assert.equal(decoded.height, size * 2);
  // Level-0 centre in t-space is the middle of the content block:
  // content starts at t=1 and spans size-2 texels; centre texel:
  const c = size - 2;
  const tx = 1 + Math.floor(c / 2);
  const tt = 1 + Math.floor(c / 2);
  const pngRow = (size * 2 - 1) - tt;
  const o = (pngRow * size + tx) * 4;
  const texel = [...decoded.pixels.subarray(o, o + 4)];
  const rgb = decodeLogLuv(texel);
  // +Z direction => equirect u=0.5, v=0.5 => (1.0, 0.5, 0.75)
  const want = [1.0, 0.5, 0.75];
  for (let ch = 0; ch < 3; ch += 1) {
    assert.ok(Math.abs(rgb[ch] - want[ch]) < 0.12 * (1 + want[ch]),
      `centre texel ch${ch}: got ${rgb[ch]} want ~${want[ch]}`);
  }
});
