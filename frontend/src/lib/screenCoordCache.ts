/**
 * Phase 3: temporary screen-space coordinate cache for overlay rendering.
 *
 * Anchors in the store remain absolute Unix time + price. This cache only
 * memoizes time/price → canvas pixel conversion for the current projection
 * generation (pan/zoom/TF/resize/price-scale). Never persist pixel coords.
 */

export type ScreenPt = { x: number; y: number };

export type ScreenCoordCacheStats = {
  hits: number;
  misses: number;
  clears: number;
  size: number;
};

export class ScreenCoordCache {
  private map = new Map<string, ScreenPt | null>();
  private mapX = new Map<string, number | null>();
  private mapY = new Map<string, number | null>();
  private generation = 0;
  hits = 0;
  misses = 0;
  clears = 0;

  /** Bump generation and drop all entries (projection changed or new paint frame policy). */
  clear(): void {
    if (this.map.size > 0) this.map.clear();
    if (this.mapX.size > 0) this.mapX.clear();
    if (this.mapY.size > 0) this.mapY.clear();
    this.generation += 1;
    this.clears += 1;
  }

  /**
   * Collision-safe key: use the full JS number stringification (exact float bits as decimal).
   * Avoid toFixed() rounding that could map two distinct anchors onto one entry.
   */
  static key(time: number, price: number): string {
    return `${time}:${price}`;
  }


  /** Cache time → x only (shared by toXY and timeToX). */
  getOrComputeX(time: number, compute: () => number | null): number | null {
    const k = `x:${time}`;
    if (this.mapX.has(k)) {
      this.hits += 1;
      return this.mapX.get(k) ?? null;
    }
    this.misses += 1;
    const v = compute();
    this.mapX.set(k, v);
    return v;
  }

  /** Cache price → y only (shared across position levels and drawings). */
  getOrComputeY(price: number, compute: () => number | null): number | null {
    const k = `y:${price}`;
    if (this.mapY.has(k)) {
      this.hits += 1;
      return this.mapY.get(k) ?? null;
    }
    this.misses += 1;
    const v = compute();
    this.mapY.set(k, v);
    return v;
  }

  getOrCompute(time: number, price: number, compute: () => ScreenPt | null): ScreenPt | null {
    const k = ScreenCoordCache.key(time, price);
    if (this.map.has(k)) {
      this.hits += 1;
      return this.map.get(k) ?? null;
    }
    // Prefer composing from axis caches when both axes already resolved this generation.
    const kx = `x:${time}`;
    const ky = `y:${price}`;
    if (this.mapX.has(kx) && this.mapY.has(ky)) {
      this.hits += 1;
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
    this.misses += 1;
    const v = compute();
    this.map.set(k, v);
    if (v) {
      if (!this.mapX.has(kx)) this.mapX.set(kx, v.x);
      if (!this.mapY.has(ky)) this.mapY.set(ky, v.y);
    }
    return v;
  }

  get generationId(): number {
    return this.generation;
  }

  stats(): ScreenCoordCacheStats {
    return {
      hits: this.hits,
      misses: this.misses,
      clears: this.clears,
      size: this.map.size + this.mapX.size + this.mapY.size,
    };
  }

  /** Test helper: reset counters without implying a projection change semantics beyond clear. */
  resetStats(): void {
    this.hits = 0;
    this.misses = 0;
    this.clears = 0;
  }
}
