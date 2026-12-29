import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Utils from '../src/misc/Utils.js';

describe('Utils power-of-two helpers', () => {
  it('isPowerOfTwo', () => {
    for (const x of [1, 2, 4, 16, 1024]) assert.equal(Utils.isPowerOfTwo(x), true, `${x}`);
    for (const x of [0, 3, 5, 100]) assert.equal(Utils.isPowerOfTwo(x), false, `${x}`);
  });
  it('nextHighestPowerOfTwo', () => {
    assert.equal(Utils.nextHighestPowerOfTwo(1), 1);
    assert.equal(Utils.nextHighestPowerOfTwo(16), 16);
    assert.equal(Utils.nextHighestPowerOfTwo(17), 32);
    assert.equal(Utils.nextHighestPowerOfTwo(100), 128);
  });
});

describe('Utils sRGB conversions', () => {
  it('endpoints are fixed points', () => {
    assert.equal(Utils.linearToSRGB1(0), 0);
    assert.ok(Math.abs(Utils.linearToSRGB1(1) - 1) < 1e-12); // 1.055 - 0.055 in float
    assert.equal(Utils.sRGBToLinear1(0), 0);
    assert.ok(Math.abs(Utils.sRGBToLinear1(1) - 1) < 1e-12);
  });
  it('round-trips within float tolerance', () => {
    for (const x of [0.001, 0.01, 0.1, 0.25, 0.5, 0.75]) {
      const back = Utils.sRGBToLinear1(Utils.linearToSRGB1(x));
      assert.ok(Math.abs(back - x) < 1e-9, `${x} -> ${back}`);
    }
  });
  it('uses the linear segment near black', () => {
    assert.equal(Utils.linearToSRGB1(0.001), 0.001 * 12.92);
  });
});

describe('Utils array helpers', () => {
  it('tidy sorts and de-duplicates', () => {
    const a = [3, 1, 3, 2, 1];
    Utils.tidy(a);
    assert.deepEqual(a, [1, 2, 3]);
  });
  it('removeElement swaps in the last element', () => {
    const a = [1, 2, 3, 4];
    Utils.removeElement(a, 2);
    assert.deepEqual(a, [1, 4, 3]);
  });
  it('removeElement of a missing value is a no-op', () => {
    const a = [1, 2];
    Utils.removeElement(a, 99);
    assert.deepEqual(a, [1, 2]);
  });
  it('replaceElement replaces the first match only', () => {
    const a = [1, 2, 2];
    Utils.replaceElement(a, 2, 9);
    assert.deepEqual(a, [1, 9, 2]);
  });
  it('intersectionArrays keeps common elements', () => {
    assert.deepEqual(Utils.intersectionArrays([1, 2, 3], [2, 3, 4]), [2, 3]);
    assert.deepEqual(Utils.intersectionArrays([1], [2]), []);
  });
});

describe('Utils binary readers', () => {
  it('ab2str decodes bytes (latin-1 semantics: one byte per char)', () => {
    assert.equal(Utils.ab2str(new TextEncoder().encode('hello').buffer), 'hello');
    assert.equal(Utils.ab2str(new Uint8Array([0x63, 0x61, 0x66, 0xe9]).buffer), 'caf\xe9');
  });
  it('getUint32 reads little endian', () => {
    // bytes of 0x12345678 in little-endian order, as a latin-1 string
    assert.equal(Utils.getUint32('\x78\x56\x34\x12', 0), 0x12345678);
  });
  it('getFloat32 reads 1.0', () => {
    // IEEE-754 1.0 = 00 00 80 3F
    assert.equal(Utils.getFloat32('\x00\x00\x80\x3f', 0), 1);
  });
});
