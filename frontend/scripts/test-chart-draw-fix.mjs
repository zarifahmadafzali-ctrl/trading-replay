import { spawnSync } from "child_process";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const here = dirname(fileURLToPath(import.meta.url));

function run(modPath, code) {
  const mod = join(here, modPath);
  const r = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "-e", code],
    { stdio: "inherit" }
  );
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run("../src/lib/chartProjection.ts", `
import { timeToLogical, logicalToTime, projectionPeriod } from ${JSON.stringify(join(here, "../src/lib/chartProjection.ts"))};
function assert(c, m) { if (!c) throw new Error(m); }
const bars = [
  { time: 1000 }, { time: 2000 }, { time: 3000 }, { time: 4000 }, { time: 5000 },
  { time: 6000 }, { time: 7000 }, { time: 8000 }, { time: 9000 }, { time: 10000 },
];
const period = 1000;
assert(timeToLogical(bars, 3000, period) === 2, "exact bar index");
const frac = timeToLogical(bars, 3500, period);
assert(frac !== null, "fractional not null");
assert(Math.abs(frac - 2.5) < 1e-9, "fractional is 2.5");
const before = timeToLogical(bars, 500, period);
assert(before !== null && before < 0, "before first bar is negative");
const after = timeToLogical(bars, 10500, period);
assert(after !== null && after > 9, "after last bar is > 9");
for (let t = 500; t <= 10500; t += 37) {
  const l = timeToLogical(bars, t, period);
  const t2 = logicalToTime(bars, l, period);
  const l2 = timeToLogical(bars, t2, period);
  assert(Math.abs(l - l2) < 1e-6, "round-trip logical stable at t=" + t);
}
assert(projectionPeriod(60) === 60, "period 60");
assert(projectionPeriod(null, 300) === 300, "period fallback");
assert(projectionPeriod(undefined, undefined) === 60, "period default 60");
console.log("test-chart-draw-fix: projection math PASS");
`);

run("../src/lib/chartProjection.ts", `
import { timeToLogical, logicalToTime } from ${JSON.stringify(join(here, "../src/lib/chartProjection.ts"))};
function assert(c, m) { if (!c) throw new Error(m); }
const bars = [
  { time: 1000 }, { time: 2000 }, { time: 3000 }, { time: 4000 }, { time: 5000 },
  { time: 6000 }, { time: 7000 }, { time: 8000 }, { time: 9000 }, { time: 10000 },
];
const period = 1000;
function mockLogicalToCoordinate(i) {
  if (i < 0 || i > 9) return null;
  return 100 + i * 100;
}
function toXYInterpolated(time) {
  const logical = timeToLogical(bars, time, period);
  if (logical === null) return null;
  const i0 = Math.floor(logical);
  const i1 = Math.ceil(logical);
  const c0 = mockLogicalToCoordinate(i0);
  const c1 = mockLogicalToCoordinate(i1);
  if (c0 === null || c1 === null) return null;
  return c0 + (logical - i0) * (c1 - c0);
}
assert(toXYInterpolated(3000) === 300, "exact bar 3000 -> px 300");
assert(toXYInterpolated(3500) === 350, "between bars 3500 -> px 350");
assert(toXYInterpolated(3750) === 375, "between bars 3750 -> px 375");
function oldBrokenToXY(time) {
  const logical = timeToLogical(bars, time, period);
  if (logical === null) return null;
  const isInteger = Number.isInteger(logical);
  return isInteger ? mockLogicalToCoordinate(logical) : 0;
}
assert(oldBrokenToXY(3500) === 0, "OLD BROKEN: between bars pinned to 0");
assert(oldBrokenToXY(1000) === 100, "OLD BROKEN: exact bar works (px 100)");
console.log("test-chart-draw-fix: interpolation PASS");
`);

run("../src/lib/chartProjection.ts", `
import { timeToLogical, logicalToTime, continuousLogicalAt } from ${JSON.stringify(join(here, "../src/lib/chartProjection.ts"))};
function assert(c, m) { if (!c) throw new Error(m); }
const bars = [
  { time: 1000 }, { time: 2000 }, { time: 3000 }, { time: 4000 }, { time: 5000 },
  { time: 6000 }, { time: 7000 }, { time: 8000 }, { time: 9000 }, { time: 10000 },
];
const period = 1000;
function mockCoordinateToLogical(x) {
  const floatIndex = (x - 100) / 100;
  return Math.ceil(floatIndex);
}
function mockLogicalToCoordinateStrict(i) {
  if (!Number.isInteger(i)) return 0;
  if (i < 0 || i > 9) return null;
  return 100 + i * 100;
}
function fromXY(x) {
  const l = mockCoordinateToLogical(x);
  if (l === null) return null;
  const i0 = Math.round(l);
  const c0 = mockLogicalToCoordinateStrict(i0);
  const c1 = mockLogicalToCoordinateStrict(i0 + 1);
  if (c0 === null || c1 === null) return l;
  const px = c1 - c0;
  if (!(Math.abs(px) > 1e-6)) return l;
  return i0 + (x - c0) / px;
}
function oldToXY(logical) {
  const c = mockLogicalToCoordinateStrict(logical);
  return c;
}
function newToXY(logical) {
  const i0 = Math.floor(logical);
  const i1 = Math.ceil(logical);
  const c0 = mockLogicalToCoordinateStrict(i0);
  const c1 = mockLogicalToCoordinateStrict(i1);
  if (c0 === null || c1 === null) return null;
  return c0 + (logical - i0) * (c1 - c0);
}
let roundTripOk = true;
for (let x = 100; x <= 900; x += 37) {
  const logical = fromXY(x);
  if (logical === null) continue;
  const time = logicalToTime(bars, logical, period);
  const logical2 = timeToLogical(bars, time, period);
  const x2 = newToXY(logical2);
  if (x2 === null) continue;
  const err = Math.abs(x - x2);
  if (err >= 1.5) { roundTripOk = false; console.log("round-trip fail x=" + x + " -> " + x2 + " err=" + err); }
}
assert(roundTripOk, "round-trip x <-> time <-> x within tolerance");
let bugConfirmed = false;
for (let x = 140; x <= 860; x += 100) {
  const logical = fromXY(x);
  if (logical === null) continue;
  const oldX = oldToXY(logical);
  if (oldX === 0 && logical % 1 !== 0) bugConfirmed = true;
}
assert(bugConfirmed, "old behavior confirmed broken: fractional logical pinned to 0");
console.log("test-chart-draw-fix: round-trip PASS");
`);

console.log("test-chart-draw-fix: ALL TESTS PASS");