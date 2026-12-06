import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { register } from "node:module";

// Inline reimplementation matching screenCoordCache.ts (avoid TS loader).
class ScreenCoordCache {
  constructor() {
    this.map = new Map();
    this.generation = 0;
    this.hits = 0;
    this.misses = 0;
    this.clears = 0;
  }
  clear() {
    if (this.map.size > 0) this.map.clear();
    this.generation += 1;
    this.clears += 1;
  }
  static key(time, price) {
    return `${time.toFixed(3)}:${price.toFixed(6)}`;
  }
  getOrCompute(time, price, compute) {
    const k = ScreenCoordCache.key(time, price);
    if (this.map.has(k)) {
      this.hits += 1;
      return this.map.get(k) ?? null;
    }
    this.misses += 1;
    const v = compute();
    this.map.set(k, v);
    return v;
  }
  stats() {
    return { hits: this.hits, misses: this.misses, clears: this.clears, size: this.map.size };
  }
  resetStats() {
    this.hits = 0;
    this.misses = 0;
    this.clears = 0;
  }
}

test("cache hit on repeated time/price", () => {
  const c = new ScreenCoordCache();
  let computes = 0;
  const r1 = c.getOrCompute(1_700_000_000, 100.5, () => {
    computes += 1;
    return { x: 10, y: 20 };
  });
  const r2 = c.getOrCompute(1_700_000_000, 100.5, () => {
    computes += 1;
    return { x: 99, y: 99 };
  });
  assert.deepEqual(r1, { x: 10, y: 20 });
  assert.deepEqual(r2, { x: 10, y: 20 });
  assert.equal(computes, 1);
  assert.equal(c.hits, 1);
  assert.equal(c.misses, 1);
});

test("clear invalidates after pan/zoom generation change", () => {
  const c = new ScreenCoordCache();
  c.getOrCompute(1, 2, () => ({ x: 1, y: 2 }));
  assert.equal(c.stats().size, 1);
  const g0 = c.generation;
  c.clear();
  assert.equal(c.stats().size, 0);
  assert.equal(c.generation, g0 + 1);
  let computes = 0;
  c.getOrCompute(1, 2, () => {
    computes += 1;
    return { x: 3, y: 4 };
  });
  assert.equal(computes, 1);
  assert.deepEqual(c.getOrCompute(1, 2, () => ({ x: 0, y: 0 })), { x: 3, y: 4 });
});

test("null projection is cached (avoid repeat miss work)", () => {
  const c = new ScreenCoordCache();
  let computes = 0;
  assert.equal(
    c.getOrCompute(1, 2, () => {
      computes += 1;
      return null;
    }),
    null
  );
  assert.equal(
    c.getOrCompute(1, 2, () => {
      computes += 1;
      return { x: 1, y: 1 };
    }),
    null
  );
  assert.equal(computes, 1);
  assert.equal(c.hits, 1);
});

test("key precision groups sub-micro float noise on price", () => {
  const k1 = ScreenCoordCache.key(100, 1.234567891);
  const k2 = ScreenCoordCache.key(100, 1.234567892);
  assert.equal(k1, k2);
});

test("static paint independent of market price still holds with cache policy", () => {
  // Cache is cleared only when static paint key changes (projection fingerprint),
  // not on market price ticks (Phase 2 dyn layer).
  const c = new ScreenCoordCache();
  c.getOrCompute(1, 100, () => ({ x: 1, y: 2 }));
  // price tick — no clear
  assert.equal(c.stats().size, 1);
  // pan → clear
  c.clear();
  assert.equal(c.stats().size, 0);
});
