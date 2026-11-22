/**
 * Pure geometry validation for drawing commit (no DOM / React).
 * Prevents degenerate commits without imposing large minimum sizes.
 */

export type AnchorPt = { time: number; price: number };

export function isValidAnchor(p: AnchorPt | null | undefined): p is AnchorPt {
  return (
    !!p &&
    typeof p.time === "number" &&
    typeof p.price === "number" &&
    Number.isFinite(p.time) &&
    Number.isFinite(p.price)
  );
}

/** True when two anchors are effectively the same (zero-length segment). */
export function isDegenerateTwoPoint(a: AnchorPt, b: AnchorPt): boolean {
  if (!isValidAnchor(a) || !isValidAnchor(b)) return true;
  const dt = Math.abs(a.time - b.time);
  const dp = Math.abs(a.price - b.price);
  // Time is unix seconds (integer-ish); identical timestamps only.
  // Price: relative epsilon so tiny legitimate moves remain valid.
  const priceEps = Math.max(1e-9, Math.abs(a.price) * 1e-12, Math.abs(b.price) * 1e-12);
  return dt < 1e-9 && dp < priceEps;
}

/**
 * Whether a two-point tool may commit anchors a→b.
 * Invalid coordinates or zero-length geometry → false.
 */
export function canCommitTwoPoint(a: AnchorPt | null | undefined, b: AnchorPt | null | undefined): boolean {
  if (!isValidAnchor(a) || !isValidAnchor(b)) return false;
  return !isDegenerateTwoPoint(a, b);
}

/**
 * Channel needs a non-degenerate baseline (a–b); width point c may equal a or b
 * only if baseline itself is valid (user can still adjust later via drag).
 */
export function canCommitChannel(
  a: AnchorPt | null | undefined,
  b: AnchorPt | null | undefined,
  c: AnchorPt | null | undefined
): boolean {
  if (!isValidAnchor(a) || !isValidAnchor(b) || !isValidAnchor(c)) return false;
  return !isDegenerateTwoPoint(a, b);
}
