import assert from "node:assert/strict";
import test from "node:test";

function boxToRect(b, pad = 0) {
  const x0 = Math.min(b.x0, b.x1) - pad;
  const y0 = Math.min(b.y0, b.y1) - pad;
  const x1 = Math.max(b.x0, b.x1) + pad;
  const y1 = Math.max(b.y0, b.y1) + pad;
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}
function inflateRect(r, pad) {
  return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 };
}
function unionRect(a, b) {
  if (!a) return b;
  if (!b) return a;
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const x1 = Math.max(a.x + a.w, b.x + b.w);
  const y1 = Math.max(a.y + a.h, b.y + b.h);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function intersectsRect(a, b) {
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}
function clipRectToCanvas(r, canvasW, canvasH) {
  const x0 = Math.max(0, r.x);
  const y0 = Math.max(0, r.y);
  const x1 = Math.min(canvasW, r.x + r.w);
  const y1 = Math.min(canvasH, r.y + r.h);
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function shouldFullRedraw(dirty, canvasW, canvasH, areaRatioThreshold = 0.65) {
  if (!dirty) return true;
  const area = Math.max(0, dirty.w) * Math.max(0, dirty.h);
  const total = Math.max(1, canvasW * canvasH);
  return area / total >= areaRatioThreshold;
}
function splitPaintKey(paintKey) {
  const parts = paintKey.split("|");
  if (parts.length < 8) return { projection: paintKey, content: paintKey };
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

test("union expands to cover both rects", () => {
  const u = unionRect({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 });
  assert.deepEqual(u, { x: 0, y: 0, w: 15, h: 15 });
});

test("inflate adds padding on all sides", () => {
  assert.deepEqual(inflateRect({ x: 10, y: 10, w: 20, h: 20 }, 4), {
    x: 6,
    y: 6,
    w: 28,
    h: 28,
  });
});

test("intersects detects overlap and separation", () => {
  assert.equal(
    intersectsRect({ x: 0, y: 0, w: 10, h: 10 }, { x: 9, y: 9, w: 5, h: 5 }),
    true
  );
  assert.equal(
    intersectsRect({ x: 0, y: 0, w: 10, h: 10 }, { x: 11, y: 0, w: 5, h: 5 }),
    false
  );
});

test("clip keeps rect inside canvas", () => {
  assert.deepEqual(clipRectToCanvas({ x: -5, y: -5, w: 20, h: 20 }, 100, 50), {
    x: 0,
    y: 0,
    w: 15,
    h: 15,
  });
  assert.equal(clipRectToCanvas({ x: 200, y: 0, w: 10, h: 10 }, 100, 50), null);
});

test("shouldFullRedraw when dirty covers most of canvas", () => {
  assert.equal(shouldFullRedraw({ x: 0, y: 0, w: 90, h: 90 }, 100, 100), true);
  assert.equal(shouldFullRedraw({ x: 40, y: 40, w: 20, h: 20 }, 100, 100), false);
});

test("splitPaintKey separates projection from content", () => {
  const key =
    "2|a:trendline|range0:10|v3|pm|pane|prev|drag1:body|selA|800x600";
  const { projection, content } = splitPaintKey(key);
  assert.ok(projection.includes("range0:10"));
  assert.ok(projection.includes("800x600"));
  assert.ok(content.includes("trendline"));
  assert.ok(content.includes("drag1:body"));
  assert.ok(!content.includes("800x600"));
});

test("boxToRect pads and normalizes inverted corners", () => {
  assert.deepEqual(boxToRect({ x0: 20, y0: 30, x1: 10, y1: 5 }, 2), {
    x: 8,
    y: 3,
    w: 14,
    h: 29,
  });
});
