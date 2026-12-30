// Zero-dependency replacement for the old tools/envmap.exe (Windows-only
// binary that used to live in git). Converts a Radiance HDR equirectangular
// environment image into the texture format the PBR shader consumes:
//
//   * an octahedral-mapped LogLuv atlas PNG (W x 2W, mip levels stacked
//     per the layout baked into directionToUV()/toUVMipmap() in
//     src/render/shaders/glsl/pbr.glsl), and
//   * the 27 spherical-harmonics coefficients (9 vec3) printed in the
//     `sph: [...]` format used by ShaderPBR.environments.
//
// Direction convention (matches the SH basis in pbr.glsl):
//   equirect u (left->right)  <-> phi = (u - 0.5) * 2PI, phi = atan2(x, z)
//   equirect v (top->bottom)  <-> theta = v * PI from +Y
// so the image centre looks along +Z, +X is right of centre, +Y is up.
//
// Usage:
//   node tools/gen-envmap.mjs input.hdr [-s 512] [-o out.png]
//       [--exposure 1.0] [--sph-only]
//
// The shipped app/resources/environments/*.png were produced by the old
// binary; this script is for regenerating/adding environments. Note the
// old tool's axis convention could not be verified against its (absent)
// HDR sources — PNG and SH from this script are mutually consistent,
// which is what the shader requires.

import { deflateSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// ---------------------------------------------------------------------------
// Radiance HDR (.hdr / RGBE) parsing
// ---------------------------------------------------------------------------

export function parseHDR(buffer) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  // Header: text lines until a blank line, then the resolution line.
  let pos = 0;
  const readLine = () => {
    const start = pos;
    while (pos < bytes.length && bytes[pos] !== 0x0a) pos += 1;
    const line = bytes.toString('ascii', start, pos).replace(/\r$/, '');
    pos += 1; // skip '\n'
    return line;
  };
  let line = readLine();
  if (!line.startsWith('#?')) {
    throw new Error('not a Radiance HDR file (missing #? header)');
  }
  while (line !== '') {
    line = readLine();
    if (pos > bytes.length) throw new Error('unexpected EOF in HDR header');
  }
  const resLine = readLine().trim().split(/\s+/);
  if (resLine.length !== 4) {
    throw new Error(`bad HDR resolution line: "${resLine.join(' ')}"`);
  }
  // Supported orientations: rows first (-Y .. +Y or +Y .. -Y). Rotated
  // (X-first) files are rejected; convert them with another tool first.
  let flipRows = false;
  let flipCols = false;
  let width;
  let height;
  if (resLine[0] === '-Y' && resLine[2] === '+X') {
    height = Number(resLine[1]);
    width = Number(resLine[3]);
  } else if (resLine[0] === '+Y' && resLine[2] === '+X') {
    height = Number(resLine[1]);
    width = Number(resLine[3]);
    flipRows = true;
  } else if (resLine[0] === '-Y' && resLine[2] === '-X') {
    height = Number(resLine[1]);
    width = Number(resLine[3]);
    flipCols = true;
  } else {
    throw new Error(`unsupported HDR orientation "${resLine.join(' ')}" (expected "-Y <h> +X <w>")`);
  }
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error(`bad HDR dimensions ${width}x${height}`);
  }

  const rgbe = new Uint8Array(width * height * 4);
  const scanline = new Uint8Array(width * 4);
  for (let y = 0; y < height; y += 1) {
    const rowStart = pos;
    const isRLE = width >= 8 && width < 32768
      && bytes[pos] === 2 && bytes[pos + 1] === 2
      && !(bytes[pos + 2] & 0x80)
      && ((bytes[pos + 2] << 8) | bytes[pos + 3]) === width;
    if (isRLE) {
      pos += 4;
      for (let channel = 0; channel < 4; channel += 1) {
        let x = 0;
        while (x < width) {
          const count = bytes[pos];
          pos += 1;
          if (count > 128) {
            const value = bytes[pos];
            pos += 1;
            for (let i = 0; i < count - 128; i += 1) scanline[(x + i) * 4 + channel] = value;
            x += count - 128;
          } else {
            for (let i = 0; i < count; i += 1) {
              scanline[(x + i) * 4 + channel] = bytes[pos];
              pos += 1;
            }
            x += count;
          }
        }
      }
    } else {
      pos = rowStart;
      scanline.set(bytes.subarray(pos, pos + width * 4));
      pos += width * 4;
    }
    rgbe.set(scanline, y * width * 4);
  }

  const data = new Float32Array(width * height * 3);
  for (let i = 0; i < width * height; i += 1) {
    const e = rgbe[i * 4 + 3];
    if (e === 0) continue; // stays black
    const f = Math.pow(2, e - 136); // (m + 0.5)/256 * 2^(e-128)
    data[i * 3] = (rgbe[i * 4] + 0.5) * f;
    data[i * 3 + 1] = (rgbe[i * 4 + 1] + 0.5) * f;
    data[i * 3 + 2] = (rgbe[i * 4 + 2] + 0.5) * f;
  }

  if (flipRows || flipCols) {
    const flipped = new Float32Array(data.length);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const sx = flipCols ? width - 1 - x : x;
        const sy = flipRows ? height - 1 - y : y;
        const from = (sy * width + sx) * 3;
        const to = (y * width + x) * 3;
        flipped[to] = data[from];
        flipped[to + 1] = data[from + 1];
        flipped[to + 2] = data[from + 2];
      }
    }
    return { width, height, data: flipped };
  }
  return { width, height, data };
}

// ---------------------------------------------------------------------------
// Equirectangular sampling + direction conversions
// ---------------------------------------------------------------------------

export function equirectUVFromDirection(x, y, z) {
  const u = Math.atan2(x, z) / (2 * Math.PI) + 0.5;
  const v = Math.acos(Math.max(-1, Math.min(1, y))) / Math.PI;
  return [u - Math.floor(u), v];
}

export function directionFromEquirectUV(u, v) {
  const phi = (u - 0.5) * 2 * Math.PI;
  const theta = v * Math.PI;
  const sinTheta = Math.sin(theta);
  return [sinTheta * Math.sin(phi), Math.cos(theta), sinTheta * Math.cos(phi)];
}

function sampleEquirect(img, u, v) {
  const { width, height, data } = img;
  let x = u * width - 0.5;
  let y = v * height - 0.5;
  x -= Math.floor(x / width) * width; // wrap horizontally
  y = Math.max(0, Math.min(height - 1, y)); // clamp vertically (poles)
  const x0 = Math.floor(x) % width;
  const x1 = (x0 + 1) % width;
  const y0 = Math.floor(y);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = x - Math.floor(x);
  const fy = y - y0;
  const out = [0, 0, 0];
  const corners = [
    [x0, y0, (1 - fx) * (1 - fy)],
    [x1, y0, fx * (1 - fy)],
    [x0, y1, (1 - fx) * fy],
    [x1, y1, fx * fy]
  ];
  for (const [cx, cy, w] of corners) {
    const o = (cy * width + cx) * 3;
    out[0] += data[o] * w;
    out[1] += data[o + 1] * w;
    out[2] += data[o + 2] * w;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Octahedral mapping (exact inverse of directionToUV() in pbr.glsl)
// ---------------------------------------------------------------------------

export function octahedralDecode(u, v) {
  let x = u * 2 - 1;
  let y = v * 2 - 1;
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) {
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    x = (1 - ay) * Math.sign(x);
    y = (1 - ax) * Math.sign(y);
  }
  const len = Math.hypot(x, y, z);
  return [x / len, y / len, z / len];
}

// Mirrors the shader's encode; exported for round-trip tests.
export function octahedralEncode(x, y, z) {
  const sx = Math.sign(x);
  const sy = Math.sign(y);
  const sz = Math.sign(z);
  const d = x * sx + y * sy + z * sz;
  let ox = x / d;
  let oy = y / d;
  const oz = z / d;
  if (oz < 0) {
    const tx = sx * (1 - Math.abs(oy));
    const ty = sy * (1 - Math.abs(ox));
    ox = tx;
    oy = ty;
  }
  return [ox * 0.5 + 0.5, oy * 0.5 + 0.5];
}

// ---------------------------------------------------------------------------
// LogLuv encoding (inverse of decodeLUV() in pbr.glsl)
// NOTE: GLSL mat3() fills column-major, so the row-major matrix below is
// [[6.0013,-1.332,0.3007],[-2.700,3.1029,-1.088],[-1.7995,-5.772,5.6268]].
// ---------------------------------------------------------------------------

const LUV_MATRIX = [
  6.0013, -1.332, 0.3007,
  -2.700, 3.1029, -1.088,
  -1.7995, -5.7720, 5.6268
];

function invert3(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [
    A / det, (c * h - b * i) / det, (b * f - c * e) / det,
    B / det, (a * i - c * g) / det, (c * d - a * f) / det,
    C / det, (b * g - a * h) / det, (a * e - b * d) / det
  ];
}

const LUV_MATRIX_INV = invert3(LUV_MATRIX);

const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));

export function encodeLogLuv(r, g, b) {
  const m = LUV_MATRIX_INV;
  const xp0 = m[0] * r + m[1] * g + m[2] * b;
  const xp1 = m[3] * r + m[4] * g + m[5] * b;
  const xp2 = m[6] * r + m[7] * g + m[8] * b;
  const luminance = Math.max(xp1, 1e-12);
  // For RGB >= 0, xp2 >= xp0 and xp2 >= xp1 always (row 3 of the inverse
  // dominates), so zp = xp2 keeps both ratios in [0, 1] and reproduces
  // the input exactly up to byte quantization.
  const zp = Math.max(xp2, 1e-12);
  let le = 2 * Math.log2(luminance) + 127;
  le = Math.max(0, Math.min(255.999, le));
  const leInt = Math.floor(le);
  const leFrac = leInt >= 255 ? 0 : clampByte((le - leInt) * 255);
  return [
    clampByte((xp0 / zp) * 255),
    clampByte((xp1 / zp) * 255),
    leInt,
    leFrac
  ];
}

// Mirrors decodeLUV() in pbr.glsl; exported for round-trip tests.
export function decodeLogLuv(bytes) {
  const le = bytes[2] + bytes[3] / 255;
  const y = Math.pow(2, (le - 127) / 2);
  if (bytes[1] === 0) return [0, 0, 0];
  const zp = y / (bytes[1] / 255);
  const xp = [(bytes[0] / 255) * zp, y, zp];
  const out = [0, 0, 0];
  for (let row = 0; row < 3; row += 1) {
    out[row] = Math.max(0,
      LUV_MATRIX[row * 3] * xp[0]
      + LUV_MATRIX[row * 3 + 1] * xp[1]
      + LUV_MATRIX[row * 3 + 2] * xp[2]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Spherical harmonics projection (basis of sphericalHarmonics() in
// pbr.glsl, unnormalized there; projected here onto the orthonormal basis
// and rescaled by the per-basis constants).
// ---------------------------------------------------------------------------

const SH_K = [
  1 / (2 * Math.sqrt(Math.PI)),
  Math.sqrt(3 / (4 * Math.PI)),
  Math.sqrt(3 / (4 * Math.PI)),
  Math.sqrt(3 / (4 * Math.PI)),
  Math.sqrt(15 / (4 * Math.PI)),
  Math.sqrt(15 / (4 * Math.PI)),
  Math.sqrt(5 / (16 * Math.PI)),
  Math.sqrt(15 / (4 * Math.PI)),
  Math.sqrt(15 / (16 * Math.PI))
];

function shBasis(x, y, z) {
  // Orthonormal basis in shader order: [1, y, z, x, xy, yz, 3z^2-1, zx, x^2-y^2]
  // scaled by 1/k so that result[i] * SH_K[i] gives the unnormalized term.
  // We instead return orthonormal values directly:
  return [
    SH_K[0],
    SH_K[1] * y,
    SH_K[2] * z,
    SH_K[3] * x,
    SH_K[4] * x * y,
    SH_K[5] * y * z,
    SH_K[6] * (3 * z * z - 1),
    SH_K[7] * z * x,
    SH_K[8] * (x * x - y * y)
  ];
}

export function computeSPH(img, exposure = 1) {
  const { width, height, data } = img;
  const coeff = new Array(9).fill(null).map(() => [0, 0, 0]);
  const dTheta = Math.PI / height;
  const dPhi = (2 * Math.PI) / width;
  for (let py = 0; py < height; py += 1) {
    const v = (py + 0.5) / height;
    const theta = v * Math.PI;
    const weight = Math.sin(theta) * dTheta * dPhi;
    for (let px = 0; px < width; px += 1) {
      const u = (px + 0.5) / width;
      const o = (py * width + px) * 3;
      const r = data[o] * exposure;
      const g = data[o + 1] * exposure;
      const b = data[o + 2] * exposure;
      if (r === 0 && g === 0 && b === 0) continue;
      const [x, y, z] = directionFromEquirectUV(u, v);
      const basis = shBasis(x, y, z);
      for (let i = 0; i < 9; i += 1) {
        const w = basis[i] * weight;
        coeff[i][0] += r * w;
        coeff[i][1] += g * w;
        coeff[i][2] += b * w;
      }
    }
  }
  const flat = [];
  for (let i = 0; i < 9; i += 1) {
    // Rescale orthonormal coefficients to the shader's unnormalized basis.
    flat.push(coeff[i][0] * SH_K[i], coeff[i][1] * SH_K[i], coeff[i][2] * SH_K[i]);
  }
  return flat;
}

// ---------------------------------------------------------------------------
// Atlas rendering
// ---------------------------------------------------------------------------

function resizeBilinear(src, sw, sh, dw, dh) {
  const out = new Float32Array(dw * dh * 3);
  for (let y = 0; y < dh; y += 1) {
    const sy = ((y + 0.5) * sh) / dh - 0.5;
    const y0 = Math.max(0, Math.floor(sy));
    const y1 = Math.min(sh - 1, y0 + 1);
    const fy = Math.max(0, Math.min(1, sy - y0));
    for (let x = 0; x < dw; x += 1) {
      const sx = ((x + 0.5) * sw) / dw - 0.5;
      const x0 = Math.max(0, Math.floor(sx));
      const x1 = Math.min(sw - 1, x0 + 1);
      const fx = Math.max(0, Math.min(1, sx - x0));
      const o00 = (y0 * sw + x0) * 3;
      const o10 = (y0 * sw + x1) * 3;
      const o01 = (y1 * sw + x0) * 3;
      const o11 = (y1 * sw + x1) * 3;
      const o = (y * dw + x) * 3;
      for (let c = 0; c < 3; c += 1) {
        const top = src[o00 + c] * (1 - fx) + src[o10 + c] * fx;
        const bottom = src[o01 + c] * (1 - fx) + src[o11 + c] * fx;
        out[o + c] = top * (1 - fy) + bottom * fy;
      }
    }
  }
  return out;
}

// Renders one octahedral level (content only, size x size, row 0 = bottom
// in uv space to match the shader's v direction).
function renderLevel(img, size, exposure) {
  const out = new Float32Array(size * size * 3);
  for (let j = 0; j < size; j += 1) { // j from bottom (v=0) to top
    const v = (j + 0.5) / size;
    for (let i = 0; i < size; i += 1) {
      const u = (i + 0.5) / size;
      const [x, y, z] = octahedralDecode(u, v);
      const [eu, ev] = equirectUVFromDirection(x, y, z);
      const rgb = sampleEquirect(img, eu, ev);
      const o = (j * size + i) * 3;
      out[o] = rgb[0] * exposure;
      out[o + 1] = rgb[1] * exposure;
      out[o + 2] = rgb[2] * exposure;
    }
  }
  return out;
}

// Builds the full atlas as LogLuv RGBA bytes in t-space (row 0 = t=0,
// i.e. the PNG's bottom row), W x 2W. Layout per level L (w = W>>L,
// content c = w-2): content at x=1, t=H-2w+1 .. H-2w+c, with the 1px
// block frame filled by edge replication; levels 0..5.
export function renderAtlas(img, atlasWidth = 512, exposure = 1) {
  const W = atlasWidth;
  const H = W * 2;
  const atlasFloat = new Float32Array(W * H * 3);
  let prevContent = null;
  let prevSize = 0;
  for (let level = 0; level <= 5; level += 1) {
    const w = W >> level;
    if (w < 4) break;
    const c = w - 2;
    let content;
    if (level === 0) {
      content = renderLevel(img, c, exposure);
    } else {
      content = resizeBilinear(prevContent, prevSize, prevSize, c, c);
    }
    prevContent = content;
    prevSize = c;
    const x0 = 1;
    const t0 = H - 2 * w + 1;
    for (let by = -1; by <= c; by += 1) {
      const cy = Math.max(0, Math.min(c - 1, by));
      for (let bx = -1; bx <= c; bx += 1) {
        const cx = Math.max(0, Math.min(c - 1, bx));
        const ax = x0 + bx;
        const at = t0 + by;
        if (ax < 0 || ax >= W || at < 0 || at >= H) continue;
        const src = (cy * c + cx) * 3;
        const dst = (at * W + ax) * 3;
        atlasFloat[dst] = content[src];
        atlasFloat[dst + 1] = content[src + 1];
        atlasFloat[dst + 2] = content[src + 2];
      }
    }
  }
  const out = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i += 1) {
    const [b0, b1, b2, b3] = encodeLogLuv(
      atlasFloat[i * 3], atlasFloat[i * 3 + 1], atlasFloat[i * 3 + 2]);
    out[i * 4] = b0;
    out[i * 4 + 1] = b1;
    out[i * 4 + 2] = b2;
    out[i * 4 + 3] = b3;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Minimal PNG writer (RGBA8, filter 0 rows — valid, just less compressed)
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  typeBytes.copy(out, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

// Encodes t-space RGBA into a PNG file (rows flipped: PNG row 0 = top).
export function encodePNG(rgbaTspace, width, height) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let row = 0; row < height; row += 1) {
    const tRow = height - 1 - row;
    const dst = row * (width * 4 + 1);
    raw[dst] = 0; // filter: none
    raw.set(rgbaTspace.subarray(tRow * width * 4, (tRow + 1) * width * 4), dst + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function usage() {
  return [
    'Usage: node tools/gen-envmap.mjs <input.hdr> [options]',
    '  -s, --size <n>       atlas width W (power of two, default 512;',
    '                       output PNG is W x 2W with 6 mip levels)',
    '  -o, --output <path>  output PNG (default: input with .png extension)',
    '  --exposure <f>       multiply HDR values before encoding (default 1)',
    '  --sph-only           only print SH coefficients, write no PNG',
    '  -h, --help           this text'
  ].join('\n');
}

function main(argv) {
  const args = argv.slice(2);
  let input = null;
  let size = 512;
  let output = null;
  let exposure = 1;
  let sphOnly = false;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '-h' || arg === '--help') {
      console.log(usage());
      return 0;
    } else if (arg === '-s' || arg === '--size') {
      size = Number(args[++i]);
    } else if (arg === '-o' || arg === '--output') {
      output = args[++i];
    } else if (arg === '--exposure') {
      exposure = Number(args[++i]);
    } else if (arg === '--sph-only') {
      sphOnly = true;
    } else if (arg.startsWith('-')) {
      console.error(`unknown option: ${arg}\n${usage()}`);
      return 2;
    } else if (input === null) {
      input = arg;
    } else {
      console.error(`unexpected argument: ${arg}`);
      return 2;
    }
  }
  if (input === null || !Number.isFinite(size) || !Number.isFinite(exposure)) {
    console.error(usage());
    return 2;
  }
  if (size < 8 || (size & (size - 1)) !== 0) {
    console.error(`--size must be a power of two >= 8 (got ${size})`);
    return 2;
  }
  if (!output) output = input.replace(/\.[^.]*$/, '.png');

  const img = parseHDR(readFileSync(input));
  const sph = computeSPH(img, exposure);
  const formatted = sph.map((v) => Number(v.toFixed(6)));
  console.log(`// ${img.width}x${img.height} HDR, exposure ${exposure}`);
  console.log(`sph: [${formatted.join(', ')}],`);

  if (!sphOnly) {
    const atlas = renderAtlas(img, size, exposure);
    writeFileSync(output, encodePNG(atlas, size, size * 2));
    console.log(`wrote ${output} (${size}x${size * 2}, octahedral LogLuv, 6 levels)`);
  }
  return 0;
}

const isMain = process.argv[1]
  && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  try {
    process.exitCode = main(process.argv);
  } catch (err) {
    console.error(`gen-envmap: ${err.message}`);
    process.exitCode = 1;
  }
}
