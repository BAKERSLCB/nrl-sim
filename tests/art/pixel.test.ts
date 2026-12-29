import { describe, it, expect } from 'vitest';
import { PixelBuffer, fromGrid, shade, mix, hexToInt, noise2, bayer, isoDiamond } from '../../src/art/pixel';

describe('PixelBuffer', () => {
  it('set/get round-trips colour and ignores out-of-bounds writes', () => {
    const b = new PixelBuffer(4, 4);
    b.set(1, 2, 0x123456);
    b.set(-1, 0, 0xffffff);
    b.set(4, 4, 0xffffff);
    expect(b.get(1, 2)).toEqual({ color: 0x123456, alpha: 255 });
    expect(b.opaqueCount()).toBe(1);
  });

  it('fillPoly fills a diamond symmetric about its centre', () => {
    const b = new PixelBuffer(16, 8);
    b.fillPoly([{ x: 8, y: 0 }, { x: 16, y: 4 }, { x: 8, y: 8 }, { x: 0, y: 4 }], 0xff0000);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        expect(b.get(x, y).alpha).toBe(b.get(15 - x, y).alpha);
      }
    }
    expect(b.get(8, 4).alpha).toBe(255);
    expect(b.get(0, 0).alpha).toBe(0);
  });

  it('fills fractional rectangles with the same clipped pixels and blending as individual writes', () => {
    const b = new PixelBuffer(4, 5);
    const expected = new PixelBuffer(4, 5);
    const rects = [
      { x: -1.5, y: 1.2, w: 7.4, h: 2.9, color: 0x4723b1, alpha: 1 },
      { x: 1.2, y: -2.5, w: 7, h: 8.5, color: 0xe47209, alpha: 0.37 },
      { x: 3.2, y: 4.8, w: 0.2, h: 3, color: 0x106347, alpha: 1 },
    ];
    for (const { x, y, w, h, color, alpha } of rects) {
      b.fillRect(x, y, w, h, color, alpha);
      for (let yy = Math.floor(y); yy < Math.floor(y + h); yy++) {
        for (let xx = Math.floor(x); xx < Math.floor(x + w); xx++) expected.set(xx, yy, color, alpha);
      }
    }
    expect(b.data).toEqual(expected.data);
  });

  it('gives solid and constant-shaded fills the same coverage through clipped concave spans', () => {
    const points = [{ x: -2, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 },
      { x: 3, y: 1 }, { x: 1, y: 4 }, { x: -2, y: 5 }];
    const solid = new PixelBuffer(5, 5);
    const shaded = new PixelBuffer(5, 5);
    solid.fillPoly(points, 0xc28335);
    shaded.fillPoly(points, 0, () => 0xc28335);
    expect(solid.data).toEqual(shaded.data);
  });

  it('blits opaque, transparent and translucent pixels across a clipped edge', () => {
    const src = new PixelBuffer(4, 2);
    src.set(0, 0, 0xffffff);
    src.set(1, 0, 0xabcdef);
    src.set(2, 0, 0xe496b2, 0);
    src.set(3, 0, 0xffffff, 0.5);
    src.set(2, 1, 0x123456, 0.5);
    const dest = new PixelBuffer(3, 2);
    dest.set(1, 0, 0xfedcba);
    dest.set(2, 0, 0x000000);
    dest.blit(src, -1, 0);
    expect(dest.get(0, 0)).toEqual({ color: 0xabcdef, alpha: 255 });
    expect(dest.get(1, 0)).toEqual({ color: 0xfedcba, alpha: 255 });
    expect(dest.get(2, 0)).toEqual({ color: 0x808080, alpha: 255 });
    expect(dest.get(1, 1)).toEqual({ color: 0x123456, alpha: 128 });
    expect(dest.opaqueCount()).toBe(4);
  });

  it('sprite maps palette chars, treats . as transparent, and can flip', () => {
    const b = fromGrid(['ab.', '..b'], { a: 0x111111, b: 0x222222 });
    expect(b.w).toBe(3);
    expect(b.get(0, 0).color).toBe(0x111111);
    expect(b.get(2, 0).alpha).toBe(0);
    const f = fromGrid(['ab.'], { a: 0x111111, b: 0x222222 }, true);
    expect(f.get(2, 0).color).toBe(0x111111);
  });

  it('outline adds edge pixels only around opaque pixels', () => {
    const b = new PixelBuffer(5, 5);
    b.set(2, 2, 0xffffff);
    b.outline(0x000000);
    expect(b.opaqueCount()).toBe(5);
    expect(b.get(2, 1).color).toBe(0x000000);
    expect(b.get(1, 1).alpha).toBe(0);
  });

  it('outlines partial opacity without wrapping past the row edge or growing outward', () => {
    const b = new PixelBuffer(4, 3);
    b.set(3, 0, 0xfabcda, 0.5);
    b.outline(0x123456);
    expect(b.get(3, 0)).toEqual({ color: 0xfabcda, alpha: 128 });
    expect(b.get(2, 0)).toEqual({ color: 0x123456, alpha: 255 });
    expect(b.get(3, 1)).toEqual({ color: 0x123456, alpha: 255 });
    expect(b.get(0, 1).alpha).toBe(0);
    expect(b.opaqueCount()).toBe(3);
  });

  it('line covers both endpoints', () => {
    const b = new PixelBuffer(10, 10);
    b.line(1, 1, 8, 5, 0xabcdef);
    expect(b.get(1, 1).alpha).toBe(255);
    expect(b.get(8, 5).alpha).toBe(255);
  });
});

describe('colour + noise helpers', () => {
  it('shade/mix/hexToInt behave', () => {
    expect(shade(0x808080, 0.5)).toBe(0x404040);
    expect(shade(0xf0f0f0, 2)).toBe(0xffffff);
    expect(mix(0x000000, 0xffffff, 0.5)).toBe(0x808080);
    expect(hexToInt('#0af')).toBe(0x00aaff);
    expect(hexToInt('nope')).toBe(0xffffff);
  });

  it('noise2 is deterministic and in [0,1)', () => {
    for (let i = 0; i < 100; i++) {
      const v = noise2(i, i * 3, 7);
      expect(v).toBe(noise2(i, i * 3, 7));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(noise2(1, 2, 3)).not.toBe(noise2(2, 1, 3));
  });

  it('bayer thresholds cover 16 distinct levels', () => {
    const s = new Set<number>();
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) s.add(bayer(x, y));
    expect(s.size).toBe(16);
  });

  it('isoDiamond matches the 2:1 projection for a footprint', () => {
    const d = isoDiamond(64, 0, 2, 1, 64, 32);
    expect(d.right).toEqual({ x: 128, y: 32 });
    expect(d.left).toEqual({ x: 32, y: 16 });
    expect(d.bottom).toEqual({ x: 96, y: 48 });
  });
});
