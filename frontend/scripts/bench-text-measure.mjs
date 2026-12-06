/**
 * Controlled micro-benchmark: text width lookups with/without cache.
 * Reports operation counts only — not wall FPS.
 */
import { performance } from "node:perf_hooks";

function mockCtx() {
  return {
    font: "12px sans-serif",
    measureText(t) {
      // simulate non-trivial work
      let s = 0;
      for (let i = 0; i < 20; i++) s += String(t).charCodeAt(i % t.length) || 0;
      return { width: s * 0.1 + t.length * 7 };
    },
  };
}

class Cache {
  constructor() {
    this.map = new Map();
    this.hits = 0;
    this.misses = 0;
  }
  measure(ctx, text) {
    const k = ctx.font + "\0" + text;
    if (this.map.has(k)) {
      this.hits++;
      return this.map.get(k);
    }
    this.misses++;
    const w = ctx.measureText(text).width;
    this.map.set(k, w);
    return w;
  }
}

const labels = [];
for (let i = 0; i < 40; i++) labels.push(`Target ${100 + (i % 5)}.00 (${(i % 7) + 1}.00%)`);
const ctx = mockCtx();
const N = 5000;

const t0 = performance.now();
for (let i = 0; i < N; i++) {
  for (const l of labels) ctx.measureText(l).width;
}
const rawMs = performance.now() - t0;

const cache = new Cache();
const t1 = performance.now();
for (let i = 0; i < N; i++) {
  for (const l of labels) cache.measure(ctx, l);
}
const cachedMs = performance.now() - t1;

console.log(
  JSON.stringify(
    {
      iterations: N,
      labels: labels.length,
      rawMs: +rawMs.toFixed(2),
      cachedMs: +cachedMs.toFixed(2),
      hits: cache.hits,
      misses: cache.misses,
      speedup: rawMs > 0 ? +(rawMs / Math.max(cachedMs, 0.001)).toFixed(2) : null,
    },
    null,
    2
  )
);
