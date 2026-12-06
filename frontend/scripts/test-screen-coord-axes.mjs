import assert from "node:assert/strict";
import test from "node:test";

class ScreenCoordCache {
  constructor() {
    this.map = new Map();
    this.mapX = new Map();
    this.mapY = new Map();
    this.hits = 0;
    this.misses = 0;
  }
  clear() {
    this.map.clear();
    this.mapX.clear();
    this.mapY.clear();
  }
  static key(time, price) {
    return `${time}:${price}`;
  }
  getOrComputeX(time, compute) {
    const k = `x:${time}`;
    if (this.mapX.has(k)) {
      this.hits++;
      return this.mapX.get(k) ?? null;
    }
    this.misses++;
    const v = compute();
    this.mapX.set(k, v);
    return v;
  }
  getOrComputeY(price, compute) {
    const k = `y:${price}`;
    if (this.mapY.has(k)) {
      this.hits++;
      return this.mapY.get(k) ?? null;
    }
    this.misses++;
    const v = compute();
    this.mapY.set(k, v);
    return v;
  }
  getOrCompute(time, price, compute) {
    const k = ScreenCoordCache.key(time, price);
    if (this.map.has(k)) {
      this.hits++;
      return this.map.get(k) ?? null;
    }
    const kx = `x:${time}`;
    const ky = `y:${price}`;
    if (this.mapX.has(kx) && this.mapY.has(ky)) {
      this.hits++;
      const x = this.mapX.get(kx);
      const y = this.mapY.get(ky);
      if (x == null || y == null) {
        this.map.set(k, null);
        return null;
      }
      const composed = { x, y };
      this.map.set(k, composed);
      return composed;
    }
    this.misses++;
    const v = compute();
    this.map.set(k, v);
    if (v) {
      if (!this.mapX.has(kx)) this.mapX.set(kx, v.x);
      if (!this.mapY.has(ky)) this.mapY.set(ky, v.y);
    }
    return v;
  }
}

test("timeToX path shares X cache across calls", () => {
  const c = new ScreenCoordCache();
  let n = 0;
  const x1 = c.getOrComputeX(100, () => {
    n++;
    return 42;
  });
  const x2 = c.getOrComputeX(100, () => {
    n++;
    return 99;
  });
  assert.equal(x1, 42);
  assert.equal(x2, 42);
  assert.equal(n, 1);
});

test("compose XY from axis caches without full recompute", () => {
  const c = new ScreenCoordCache();
  c.getOrComputeX(10, () => 5);
  c.getOrComputeY(20, () => 7);
  let compute = 0;
  const pt = c.getOrCompute(10, 20, () => {
    compute++;
    return { x: 0, y: 0 };
  });
  assert.deepEqual(pt, { x: 5, y: 7 });
  assert.equal(compute, 0);
});

test("clear invalidates X/Y and XY", () => {
  const c = new ScreenCoordCache();
  c.getOrComputeX(1, () => 1);
  c.getOrComputeY(2, () => 2);
  c.getOrCompute(1, 2, () => ({ x: 1, y: 2 }));
  c.clear();
  let n = 0;
  c.getOrComputeX(1, () => {
    n++;
    return 3;
  });
  assert.equal(n, 1);
});
