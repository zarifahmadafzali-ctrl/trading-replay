// Regression tests for the 2027-01 audit fixes. Compiles the REAL
// src/lib/riskModel.ts with tsc (no inline re-implementation).
import { execFileSync } from "node:child_process";
import { mkdtempSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const out = mkdtempSync(join(tmpdir(), "audit-tests-"));
const tscJs = join(root, "node_modules", "typescript", "lib", "tsc.js");
execFileSync(
  process.execPath,
  [tscJs, "--outDir", out, "--module", "commonjs", "--target", "es2020",
   "--lib", "es2020,dom", "--skipLibCheck", join(root, "src", "lib", "riskModel.ts")],
  { stdio: "inherit" }
);
writeFileSync(join(out, "package.json"), JSON.stringify({ type: "commonjs" }));
const require = createRequire(import.meta.url);
const R = require(join(out, "riskModel.js"));

let failed = 0;
const ok = (name, cond, extra = "") => {
  if (cond) console.log("PASS", name);
  else { console.error("FAIL", name, extra); failed++; }
};
const acct = (over = {}) => R.defaultAccount({ balance: 5000, leverage: 20, ...over });

// 1. Sub-minimum risk lot must block, not size at margin maximum.
//    $5,000, 1% risk = $50; US30 SL 10,000 pts -> raw lot 0.005 < min 0.01.
{
  const r = R.calculateRisk({
    account: acct(), instrument: R.defaultInstrument("US30"),
    riskPercent: 1, entryPrice: 39000, stopPrice: 29000, side: "long",
  });
  ok("sub-min risk lot blocked", r.insufficientVolume === true && !r.finalLot,
     JSON.stringify({ finalLot: r.finalLot, actualRiskAmount: r.actualRiskAmount }));
}
// 2. Zero risk % must block.
{
  const r = R.calculateRisk({
    account: acct(), instrument: R.defaultInstrument("US30"),
    riskPercent: 0, entryPrice: 39000, stopPrice: 38900, side: "long",
  });
  ok("zero risk blocked", r.insufficientVolume === true && !r.finalLot);
}
// 3. Fixed lot below minimum must block.
{
  const r = R.calculateRisk({
    account: acct(), instrument: R.defaultInstrument("US30"),
    riskPercent: 1, entryPrice: 39000, stopPrice: 38900, side: "long",
    riskMode: "fixed_lot", fixedLot: 0.001,
  });
  ok("sub-min fixed lot blocked", r.insufficientVolume === true && !r.finalLot);
}
// 4. Instrument point values: currency per 1.0 price move per lot.
ok("XAUUSD pointValue 100", R.defaultInstrument("XAUUSD").pointValue === 100);
ok("EURUSD pointValue 100000", R.defaultInstrument("EURUSD").pointValue === 100000);
ok("US30 pointValue 1", R.defaultInstrument("US30").pointValue === 1);
ok("BTCUSD pointValue 1", R.defaultInstrument("BTCUSD").pointValue === 1);
// 5. Gold sizing sanity: $50 risk, $10 SL distance, $100/point/lot -> 0.05 lot.
{
  const r = R.calculateRisk({
    account: acct(), instrument: R.defaultInstrument("XAUUSD"),
    riskPercent: 1, entryPrice: 2000, stopPrice: 1990, side: "long",
  });
  ok("gold lot 0.05", Math.abs((r.finalLot ?? 0) - 0.05) < 1e-9, String(r.finalLot));
  ok("gold actual risk $50", Math.abs((r.actualRiskAmount ?? 0) - 50) < 1e-6,
     String(r.actualRiskAmount));
}
// 6. PnL immune to SL moved after fill: entry 100, SL moved 90 -> 99,
//    exit 110, lot 1, pointValue 1. True PnL +$10 (R vs final SL = 10,
//    frozen risk $10; R x risk would wrongly give +$100).
{
  const pnl = R.currencyPnLFromTradeFields({
    rMultiple: 10, actualRiskAmount: 10, pnlPoints: 10, finalLot: 1, pointValue: 1,
  });
  ok("pnl after SL move = 10", pnl === 10, String(pnl));
}

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log("\nAll audit-fix tests PASS");
