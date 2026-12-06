/**
 * Phase 5: canvas text measurement cache.
 * Keys include the full font string so different sizes/weights never share widths.
 * Bounded LRU eviction prevents unbounded growth across long sessions.
 */

export type TextMeasureCacheStats = {
  hits: number;
  misses: number;
  size: number;
  evictions: number;
};

const DEFAULT_MAX = 512;

export class TextMeasureCache {
  private map = new Map<string, number>();
  private maxSize: number;
  hits = 0;
  misses = 0;
  evictions = 0;

  constructor(maxSize = DEFAULT_MAX) {
    // Allow small sizes in tests; production uses DEFAULT_MAX.
    this.maxSize = maxSize < 1 ? DEFAULT_MAX : maxSize;
  }

  static key(text: string, font: string): string {
    return `${font}\0${text}`;
  }

  measure(ctx: CanvasRenderingContext2D, text: string, font?: string): number {
    const f = font ?? ctx.font;
    const k = TextMeasureCache.key(text, f);
    const cached = this.map.get(k);
    if (cached != null) {
      this.hits += 1;
      // refresh LRU order
      this.map.delete(k);
      this.map.set(k, cached);
      return cached;
    }
    this.misses += 1;
    if (font != null && ctx.font !== font) ctx.font = font;
    const w = ctx.measureText(text).width;
    this.map.set(k, w);
    if (this.map.size > this.maxSize) {
      const oldest = this.map.keys().next().value as string | undefined;
      if (oldest != null) {
        this.map.delete(oldest);
        this.evictions += 1;
      }
    }
    return w;
  }

  clear(): void {
    this.map.clear();
  }

  stats(): TextMeasureCacheStats {
    return {
      hits: this.hits,
      misses: this.misses,
      size: this.map.size,
      evictions: this.evictions,
    };
  }

  resetStats(): void {
    this.hits = 0;
    this.misses = 0;
    this.evictions = 0;
  }
}

/** Shared module-level cache for overlay painters (cleared with projection generation from Chart). */
export const sharedTextMeasureCache = new TextMeasureCache(512);
