/**
 * SVC-548: a short count for a summary line ("1.2k reviews").
 *
 * One decimal, floored, the ".0" dropped: 1 250 → "1.2k", 1 000 → "1k". It
 * floors so a count never claims more than the service has. Own code rather
 * than `Intl.NumberFormat`'s compact notation, which rounds, writes "1.2K"
 * and varies by WebView and locale; this one is the same on the iOS 15 floor.
 * The suffix is not translated (see the SVC-548 PR's assumptions).
 */
export function formatCompactCount(n: number): string {
  const count = Math.max(0, Math.trunc(n));
  if (count < 1000) return String(count);
  const [unit, suffix] = count < 1_000_000 ? [1000, "k"] : [1_000_000, "M"];
  // Integer maths: count * 10 / unit is exact, so no 1.1 * 10 = 11.0000…2.
  const tenths = Math.floor((count * 10) / unit);
  const whole = Math.floor(tenths / 10);
  const decimal = tenths % 10;
  return decimal === 0 ? `${whole}${suffix}` : `${whole}.${decimal}${suffix}`;
}
