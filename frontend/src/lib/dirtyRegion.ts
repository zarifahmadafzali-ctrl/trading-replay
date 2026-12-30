/**
 * Phase 6: dirty-region helpers for static overlay partial redraws.
 * Screen-space only. Never store these rects on drawing models.
 */

export type DirtyRect = { x: number; y: number; w: number; h: number };

export type BoundsBox = { x0: number; y0: number; x1: number; y1: number };

export function boxToRect(b: BoundsBox, pad = 0): DirtyRect {
  const x0 = Math.min(b.x0, b.x1) - pad;
  const y0 = Math.min(b.y0, b.y1) - pad;
  const x1 = Math.max(b.x0, b.x1) + pad;
  const y1 = Math.max(b.y0, b.y1) + pad;
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}

export function inflateRect(r: DirtyRect, pad: number): DirtyRect {
  return {
    x: r.x - pad,
    y: r.y - pad,
    w: r.w + pad * 2,
    h: r.h + pad * 2,
  };
}

export function unionRect(a: DirtyRect | null, b: DirtyRect | null): DirtyRect | null {
  if (!a) return b;
  if (!b) return a;
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const x1 = Math.max(a.x + a.w, b.x + b.w);
  const y1 = Math.max(a.y + a.h, b.y + b.h);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function intersectsRect(a: DirtyRect, b: DirtyRect): boolean {
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}

export function clipRectToCanvas(r: DirtyRect, canvasW: number, canvasH: number): DirtyRect | null {
  const x0 = Math.max(0, r.x);
  const y0 = Math.max(0, r.y);
  const x1 = Math.min(canvasW, r.x + r.w);
  const y1 = Math.min(canvasH, r.y + r.h);
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Prefer full redraw when the dirty area covers most of the surface. */
export function shouldFullRedraw(
  dirty: DirtyRect | null,
  canvasW: number,
  canvasH: number,
  areaRatioThreshold = 0.65
): boolean {
  if (!dirty) return true;
  const area = Math.max(0, dirty.w) * Math.max(0, dirty.h);
  const total = Math.max(1, canvasW * canvasH);
  return area / total >= areaRatioThreshold;
}

/**
 * Split a composite overlay paint key into projection vs content parts.
 * Expected format ends with: range|vVer|pm|pane|preview|drag|selected|size
 * Leading segment is shape fingerprint (+ optional hover).
 */
export function splitPaintKey(paintKey: string): { projection: string; content: string } {
  const parts = paintKey.split("|");
  if (parts.length < 8) {
    return { projection: paintKey, content: paintKey };
  }
  // last 7 segments: range, vVer, pm, pane, preview, drag, selected+size may be combined
  // Actual key: `${fp}|${range}|v${dataVersion}|${pm}|${paneKey}|${preview}|${dragKey}|${selected}|${size}`
  // → parts: [fp..., range, vVer, pm, pane, preview, drag, selected, size]
  const size = parts[parts.length - 1] ?? "";
  const selected = parts[parts.length - 2] ?? "";
  const drag = parts[parts.length - 3] ?? "";
  const preview = parts[parts.length - 4] ?? "";
  const pane = parts[parts.length - 5] ?? "";
  const pm = parts[parts.length - 6] ?? "";
  const vVer = parts[parts.length - 7] ?? "";
  const range = parts[parts.length - 8] ?? "";
  const fp = parts.slice(0, parts.length - 8).join("|");
  return {
    projection: `${range}|${vVer}|${pm}|${pane}|${size}`,
    content: `${fp}|${preview}|${drag}|${selected}`,
  };
}
