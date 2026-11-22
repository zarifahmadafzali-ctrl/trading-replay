import { spawnSync } from "child_process";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const here = dirname(fileURLToPath(import.meta.url));
const mod = join(here, "../src/lib/drawingGeometry.ts");
const r = spawnSync(
  process.execPath,
  [
    "--experimental-strip-types",
    "-e",
    `
import {
  isValidAnchor,
  isDegenerateTwoPoint,
  canCommitTwoPoint,
  canCommitChannel,
} from ${JSON.stringify(mod)};

function assert(c, m) { if (!c) throw new Error(m); }

assert(!isValidAnchor(null), "null invalid");
assert(!isValidAnchor({ time: NaN, price: 1 }), "nan time");
assert(!isValidAnchor({ time: 1, price: Infinity }), "inf price");
assert(isValidAnchor({ time: 1700000000, price: 44850.5 }), "ok anchor");

const a = { time: 100, price: 10 };
const same = { time: 100, price: 10 };
const nearPrice = { time: 100, price: 10 + 1e-15 };
const distinctT = { time: 101, price: 10 };
const distinctP = { time: 100, price: 10.01 };

assert(isDegenerateTwoPoint(a, same), "identical degenerate");
assert(isDegenerateTwoPoint(a, nearPrice), "eps price degenerate");
assert(!isDegenerateTwoPoint(a, distinctT), "time delta ok");
assert(!isDegenerateTwoPoint(a, distinctP), "price delta ok — small still valid");

assert(!canCommitTwoPoint(a, same), "reject identical commit");
assert(canCommitTwoPoint(a, distinctP), "allow small distinct");
assert(!canCommitTwoPoint(null, a), "reject missing");

assert(!canCommitChannel(a, same, distinctP), "channel needs baseline");
assert(canCommitChannel(a, distinctT, a), "channel baseline ok");

console.log("test-drawing-geometry: PASS");
`,
  ],
  { stdio: "inherit" }
);
process.exit(r.status ?? 1);
