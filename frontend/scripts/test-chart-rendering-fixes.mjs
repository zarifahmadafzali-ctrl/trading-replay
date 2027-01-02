/**
 * Regression tests for chart rendering fixes (drawing drift + crosshair freeze):
 * - nearestBarIndex (binary-search magnet) matches brute force, incl. gaps/edges.
 * - Source guards: exact paint key, cache invalidation on range change, fresh pane
 *   info, unified DPR cap, rAF-coalesced drag/placement pointermove, hover skip
 *   while panning.
 * Run: node --experimental-strip-types scripts/test-chart-rendering-fixes.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const P = await import(join(here, "../src/lib/chartProjection.ts"));
let pass = 0, fail = 0;
const ok = (n, c, e = "") => { if (c) pass++; else { fail++; console.log("FAIL:", n, e); } };

// nearestBarIndex vs brute force on gapped bars
const bars = [];
for (let i = 0; i < 500; i++) bars.push({ time: 1000000 + i * 60 });
for (let i = 0; i < 500; i++) bars.push({ time: 1000000 + 500 * 60 + 172800 + i * 60 });
const brute = (t) => bars.reduce((bi, b, i) => (Math.abs(b.time - t) < Math.abs(bars[bi].time - t) ? i : bi), 0);
let mismatch = 0;
for (let t = bars[0].time - 5000; t <= bars[bars.length - 1].time + 5000; t += 137) {
  // ties may pick the earlier bar; accept either equidistant neighbour
  const got = P.nearestBarIndex(bars, t);
  if (Math.abs(bars[got].time - t) !== Math.abs(bars[brute(t)].time - t)) mismatch++;
}
ok("nearestBarIndex matches brute force (gaps, before first, after last)", mismatch === 0, String(mismatch));
ok("nearestBarIndex empty/bad -> -1", P.nearestBarIndex([], 5) === -1 && P.nearestBarIndex(bars, NaN) === -1);
ok("nearestBarIndex exact bar time", P.nearestBarIndex(bars, bars[777].time) === 777);

const chart = readFileSync(join(here, "../src/components/Chart.tsx"), "utf8");
ok("paint key uses exact range + probe pixels + axis width",
  chart.includes("r.from.toFixed(6)") && chart.includes("logicalToCoordinate(r.from") && chart.includes('priceScale("right").width()'));
ok("range change invalidates screen-coord cache before repaint",
  /const onRange = \(\) => \{\s*\/\/ Pan\/zoom[^\n]*\n\s*screenCoordCacheRef\.current\.clear\(\);/.test(chart));
ok("pane info is not served from a 250ms cache", !chart.includes("now - cached.time < 250"));
ok("overlay DPR capped consistently at 2 (no uncapped redraw sizing)",
  !chart.includes("const dpr = window.devicePixelRatio || 1;") &&
  !chart.includes("const dpr0 = window.devicePixelRatio || 1;"));
ok("drag/placement pointermove coalesced to one rAF, latest wins",
  chart.includes("pendingMove = ev;") && chart.includes("moveRaf = requestAnimationFrame"));
ok("pending move flushed before pointerup release logic", chart.includes("flushPendingMove(); // apply the final"));
ok("hover hit-test skipped while panning (button pressed)",
  chart.includes("if (ev.buttons !== 0) return; // panning/zooming"));
ok("magnet uses binary search, not a linear scan over all bars",
  chart.includes("nearestBarIndex(data, point.time)") && !chart.includes("let bestDt"));

console.log(`chart-rendering-fixes: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
