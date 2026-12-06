import assert from "node:assert/strict";
import test from "node:test";

class TextMeasureCache {
  constructor(maxSize = 512) {
    this.map = new Map();
    this.maxSize = maxSize < 1 ? 512 : maxSize;
    this.hits = 0;
    this.misses = 0;
    this.evictions = 0;
  }
  static key(text, font) {
    return `${font}\0${text}`;
  }
  measure(ctx, text, font) {
    const f = font ?? ctx.font;
    const k = TextMeasureCache.key(text, f);
    const cached = this.map.get(k);
    if (cached != null) {
      this.hits += 1;
      this.map.delete(k);
      this.map.set(k, cached);
      return cached;
    }
    this.misses += 1;
    if (font != null) ctx.font = font;
    const w = ctx.measureText(text).width;
    this.map.set(k, w);
    if (this.map.size > this.maxSize) {
      const oldest = this.map.keys().next().value;
      if (oldest != null) {
        this.map.delete(oldest);
        this.evictions += 1;
      }
    }
    return w;
  }
  clear() {
    this.map.clear();
  }
}

function mockCtx(font = "12px sans-serif") {
  return {
    font,
    measureText(t) {
      const bold = String(this.font).includes("bold") ? 1000 : 0;
      return { width: String(t).length * 7 + bold };
    },
  };
}

test("hit on repeated text+font", () => {
  const c = new TextMeasureCache();
  const ctx = mockCtx();
  const a = c.measure(ctx, "Hello");
  const b = c.measure(ctx, "Hello");
  assert.equal(a, b);
  assert.equal(c.hits, 1);
  assert.equal(c.misses, 1);
});

test("different fonts do not share widths", () => {
  const c = new TextMeasureCache();
  const ctx = mockCtx("12px sans-serif");
  const w1 = c.measure(ctx, "Qty 1.5", "12px sans-serif");
  const w2 = c.measure(ctx, "Qty 1.5", "bold 12px sans-serif");
  assert.notEqual(w1, w2);
  assert.equal(c.misses, 2);
});

test("LRU eviction bounds size", () => {
  const c = new TextMeasureCache(4);
  const ctx = mockCtx();
  for (let i = 0; i < 6; i++) c.measure(ctx, `t${i}`);
  assert.ok(c.map.size <= 4);
  assert.ok(c.evictions >= 2);
});

test("clear empties cache", () => {
  const c = new TextMeasureCache();
  const ctx = mockCtx();
  c.measure(ctx, "a");
  c.clear();
  assert.equal(c.map.size, 0);
});
