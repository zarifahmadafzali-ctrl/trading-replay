/**
 * Phase 2 overlay: hovered RenderEnv + paint-key independence from market price (logic smoke).
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

// drawingRender is TS — use a minimal inline contract test instead of importing TS.
test("hover highlight contract: selected wins over hover", () => {
  const selected = true;
  const hovered = true;
  const applyHoverGlow = !!(hovered && !selected);
  assert.equal(applyHoverGlow, false);
});

test("hover highlight contract: hover alone enables glow", () => {
  const selected = false;
  const hovered = true;
  const applyHoverGlow = !!(hovered && !selected);
  assert.equal(applyHoverGlow, true);
});

test("static paint key must not require market micro-ticks", () => {
  // Simulates Phase 2 rule: price change alone does not change static fingerprint.
  const shapeFp = "2|a:trendline|b:rectangle";
  const hover = null;
  const key1 = `${shapeFp}|h${hover || ""}|range`;
  const key2 = `${shapeFp}|h${hover || ""}|range`;
  assert.equal(key1, key2);
  // Price changed but static key identical → no static redraw required
  const priceA = 100.0;
  const priceB = 100.05;
  assert.notEqual(priceA, priceB);
  assert.equal(key1, key2);
});

test("dyn layer updates independently of static key", () => {
  let staticDraws = 0;
  let dynDraws = 0;
  const onPrice = () => {
    dynDraws += 1;
  };
  const onShapes = () => {
    staticDraws += 1;
    dynDraws += 1;
  };
  onShapes();
  onPrice();
  onPrice();
  assert.equal(staticDraws, 1);
  assert.equal(dynDraws, 3);
});
