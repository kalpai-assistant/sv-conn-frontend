/**
 * The brand blue as an sRGB hex, for the two places the theme tokens can't
 * reach (SVC-527):
 *
 * - the native Android StatusBar (`StatusBar.setBackgroundColor`), which
 *   takes a hex string, not a CSS colour;
 * - the boot fallback in main.mobile.tsx, which paints when React or a lazy
 *   chunk failed, so Tailwind classes and `var(--primary)` may not resolve.
 *   This module is a static import of the entry file, so it ships in the
 *   entry chunk and is there whenever the fallback runs.
 *
 * It must equal the light `--primary` token, oklch(0.5 0.2 262) in
 * src/styles.css. native-brand.test.ts fails if they drift, and also pins the
 * copies outside src/ (capacitor.config.ts, index.mobile.html, vite.config.ts,
 * public/offline.html).
 */
export const NATIVE_BRAND_PRIMARY = "#1957D2";
