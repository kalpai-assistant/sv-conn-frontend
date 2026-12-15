/**
 * Rating-star gold (SVC-523).
 *
 * A filled rating star is the conventional gold, not a status: it means
 * neither "warning" nor "pending", so it doesn't borrow `--warning`. It's
 * art, like the category tints, so it lives here as one typed value instead
 * of a palette class, and reads the same on light and dark grounds (the old
 * classes were amber-400 in light, amber-300 in dark).
 */
import type { CSSProperties } from "react";

// design-rule: decorative tint
export const STAR_FILL = "oklch(0.83 0.17 84)";

/** Outline and fill of a filled star: `style={STAR_STYLE}`. */
export const STAR_STYLE: CSSProperties = { color: STAR_FILL, fill: STAR_FILL };
