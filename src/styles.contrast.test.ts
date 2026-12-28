/**
 * Brand-colour contrast, read straight from the theme tokens the builds ship.
 *
 * `--primary` does two jobs: it is the fill behind `--primary-foreground`
 * (every primary button) and the colour of `text-primary` on every surface.
 * Both must clear WCAG AA (4.5:1) in light and in dark. The dark value once
 * shipped at 4.08:1 for button labels and 4.25:1 for primary text on cards,
 * under a comment claiming it cleared AA. Nobody measured it until a device
 * pass did. This test measures it on every edit, for the app (styles.css) and
 * for eazyserv.com, whose marketing-theme.css overrides those tokens in its own
 * light and dark blocks (SVC-514).
 *
 * The maths lives in src/test/contrast.ts (shared with the promo-card test).
 */
import { describe, expect, it } from "vitest";
import {
  blockAfter,
  contrast,
  contrastOf,
  darkMediaRule,
  layer,
  over,
  paint,
  readRepoFile,
  rule,
} from "@/test/contrast";

const app = readRepoFile("src/styles.css");
const marketing = readRepoFile("src/marketing/marketing-theme.css");

const appLight = rule(app, /^:root\s*\{/m);
const appDark = darkMediaRule(app, /^\s+:root\s*\{/m);
const mkRoot = rule(marketing, /^:root\s*\{/m);
const mkLight = rule(marketing, /^\.light\s*\{/m);
const mkDark = rule(marketing, /^\.dark\s*\{/m);
const mkOsDark = darkMediaRule(marketing, /^\s+:root:not\(\.light\)\s*\{/m);

const SURFACES = ["background", "card", "popover", "muted", "secondary", "accent"];
const NEEDED = ["primary", "primary-foreground", ...SURFACES];

// Each entry is what one real page resolves to: the blocks the cascade applies,
// and the block whose own declarations must be present (so a renamed selector
// can't leave the test reading only the layers underneath it).
const THEMES = [
  ["app, light", appLight, appLight],
  ["app, dark (OS)", appDark, appDark],
  ["eazyserv.com, light (OS)", layer(appLight, mkRoot), mkRoot],
  ["eazyserv.com, .light toggle", layer(appLight, mkRoot, mkLight), mkLight],
  ["eazyserv.com, .dark toggle", layer(appLight, appDark, mkRoot, mkDark), mkDark],
  ["eazyserv.com, dark (OS)", layer(appLight, appDark, mkRoot, mkOsDark), mkOsDark],
] as const;

describe.each(THEMES)("%s: primary contrast", (_theme, t, own) => {
  // FAILURE CAUGHT: the test passing vacuously after a refactor of a theme
  // file (block renamed, tokens moved to hex or var()), so it no longer reads
  // the values the page actually ships.
  it("finds the block and every token it checks", () => {
    expect(own.size, "the block's own declarations").toBeGreaterThan(0);
    for (const name of NEEDED) expect(t.has(name), `--${name}`).toBe(true);
  });

  // FAILURE CAUGHT: a primary button whose label fails AA, as the dark
  // white-on-oklch(0.6 0.2 262) pair did at 4.08:1 (app, then eazyserv.com).
  it("button labels on --primary clear 4.5:1", () => {
    const ratio = contrast(t.get("primary-foreground")!, t.get("primary")!);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  // FAILURE CAUGHT: fixing the buttons by darkening --primary, which sinks
  // `text-primary` on dark cards and chips below AA (0.6 was already 4.25:1
  // on --card and 3.35:1 on --accent).
  it.each(SURFACES)("text-primary on --%s clears 4.5:1", (surface) => {
    const ratio = contrast(t.get("primary")!, t.get(surface)!);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
});

// SVC-524: the splash paints white text on --brand-navy in both themes.
describe("splash: white on --brand-navy", () => {
  const white = paint([1, 0, 0]);
  const navy = () => {
    const value = appLight.get("brand-navy");
    expect(value, "--brand-navy in light :root").toBeDefined();
    return paint(value!);
  };

  // FAILURE CAUGHT: --brand-navy missing from :root, or its --color-* entry
  // missing from @theme inline. Either way `bg-brand-navy` paints nothing and
  // the app shows through the splash.
  it("the token exists and Tailwind maps it to bg-brand-navy", () => {
    navy();
    const themeInline = blockAfter(app, app.search(/^@theme inline\s*\{/m));
    expect(themeInline).toMatch(/--color-brand-navy:\s*var\(--brand-navy\);/);
  });

  // FAILURE CAUGHT: a lighter navy that drops the wordmark, or the 14 px
  // tagline painted at 75 % opacity, below AA.
  it("the wordmark and the 75 % tagline clear 4.5:1", () => {
    expect(contrastOf(white, navy())).toBeGreaterThanOrEqual(4.5);
    expect(contrastOf(over(white, 0.75, navy()), navy())).toBeGreaterThanOrEqual(4.5);
  });

  // FAILURE CAUGHT: a dark value for --brand-navy. The splash is the brand
  // moment and stays the same navy in both themes (SVC-524).
  it("the dark block leaves --brand-navy alone", () => {
    expect(appDark.has("brand-navy")).toBe(false);
  });
});

/**
 * Status tones (SVC-521): `success` (done, paid, online) and `warning`
 * (pending, attention); `destructive` since SVC-522. Each is a solid fill under its `-foreground`, a text
 * colour on the app's surfaces, and text on a 10 % tint of itself
 * (`bg-success/10 text-success`, as on ServiceSheet and InUseBadge). App only:
 * eazyserv.com doesn't override these tokens.
 */
// SVC-522: `destructive` joins them. It is the CANCELLED status pill
// (`bg-destructive/10 text-destructive`) and every destructive button. Its
// previous values read 3.99:1 (light) and 3.67:1 (dark) on that pill, and
// dark buttons 4.40:1.
const TONES = ["success", "warning", "destructive"] as const;
const TONE_SURFACES = ["background", "card", "muted"];
const APP_THEMES = [
  ["app, light", appLight],
  ["app, dark (OS)", appDark],
] as const;

describe.each(APP_THEMES)("%s: status-tone contrast", (_theme, t) => {
  // FAILURE CAUGHT: a token renamed or dropped (or `--warning` never added),
  // so every case below reads undefined instead of the shipped value.
  it("finds every status-tone token it checks", () => {
    for (const tone of TONES) {
      for (const name of [tone, `${tone}-foreground`, ...TONE_SURFACES]) {
        expect(t.has(name), `--${name}`).toBe(true);
      }
    }
  });

  // FAILURE CAUGHT: unreadable labels on a solid status fill, as white on the
  // old success did (2.88:1 light, 2.59:1 dark).
  it.each(TONES)("%s: its -foreground on its solid fill clears 4.5:1", (tone) => {
    const ratio = contrast(t.get(`${tone}-foreground`)!, t.get(tone)!);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  // FAILURE CAUGHT: status text below AA on a page surface. The old light
  // green was 2.88:1 on cards, and the ticket's first value (L 0.52) still
  // missed on --muted at 4.33:1.
  it.each(TONES.flatMap((tone) => TONE_SURFACES.map((s) => [tone, s])))(
    "text-%s on --%s clears 4.5:1",
    (tone, surface) => {
      const ratio = contrast(t.get(tone)!, t.get(surface)!);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    },
  );

  // FAILURE CAUGHT (SVC-557): "Late by …" on a job row dropping below AA while
  // the row is hovered or pressed (`hover:bg-accent`). Light has almost no
  // margin: 4.52:1 when this was written.
  it("text-warning on --accent clears 4.5:1", () => {
    expect(contrast(t.get("warning")!, t.get("accent")!)).toBeGreaterThanOrEqual(4.5);
  });

  // FAILURE CAUGHT: text on its own `bg-x/10` chip over a card falling below
  // AA while the opaque pairs pass (L 0.52 success: 4.36:1). Tailwind 4 paints
  // /10 as the tone at 10 % alpha, which the browser composites in sRGB: over().
  it.each(TONES)("%s: text on its own /10 tint over --card clears 4.5:1", (tone) => {
    const fg = paint(t.get(tone)!);
    const ratio = contrastOf(fg, over(fg, 0.1, paint(t.get("card")!)));
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
});

/**
 * The status pill's other two tones (SVC-522). Warning, success and
 * destructive on their /10 tints are asserted above. Every pill sits on a
 * card: the customer Bookings list, the SP list and Live Jobs, Pro home and
 * Pro jobs.
 */
describe.each(APP_THEMES)("%s: status pill contrast", (_theme, t) => {
  // FAILURE CAUGHT: ACCEPTED / EN_ROUTE / IN_PROGRESS pill text below AA on
  // its tint, after a --primary or --card change that the opaque
  // text-primary-on-card check above still passes.
  it("primary: text on its own /10 tint over --card clears 4.5:1", () => {
    const fg = paint(t.get("primary")!);
    expect(contrastOf(fg, over(fg, 0.1, paint(t.get("card")!)))).toBeGreaterThanOrEqual(4.5);
  });

  // FAILURE CAUGHT: the EXPIRED / unknown pill (`bg-muted
  // text-muted-foreground`) going grey-on-grey below AA.
  it("muted: --muted-foreground on --muted clears 4.5:1", () => {
    expect(contrast(t.get("muted-foreground")!, t.get("muted")!)).toBeGreaterThanOrEqual(4.5);
  });
});

// FAILURE CAUGHT: `--warning` defined but never mapped into Tailwind's theme,
// so bg-warning, text-warning, bg-warning/10 and border-warning/30 generate
// nothing and a component silently paints no colour.
it("maps the warning tokens into Tailwind's @theme", () => {
  const theme = blockAfter(app, app.search(/^@theme inline\s*\{/m));
  expect(theme).toMatch(/--color-warning:\s*var\(--warning\);/);
  expect(theme).toMatch(/--color-warning-foreground:\s*var\(--warning-foreground\);/);
});

/**
 * SVC-523: what the palette sweep paints on a tone's 10 % tint.
 *
 * Banners (ToneBanner) put their title in `text-foreground` and their second
 * line in `text-muted-foreground`, with only the icon in the tone. That is the
 * ticket's layout, and the reason is measured: `text-success` on its own tint
 * over the page background reads 4.39:1 (the tracking review and payment boxes
 * shipped exactly that). Chips that do keep tone-coloured text on a tint are
 * warning, destructive and primary, so those pairs are locked over both
 * surfaces a chip can sit on. Success chips use `text-foreground` instead.
 */
const BANNER_TONES = ["success", "warning", "destructive", "primary"] as const;
const TINT_SURFACES = ["background", "card"] as const;
const TONE_TEXT_CHIPS = ["warning", "destructive", "primary"] as const;

describe.each(APP_THEMES)("%s: text on a tone's /10 tint", (_theme, t) => {
  const tint = (tone: string, surface: string) =>
    over(paint(t.get(tone)!), 0.1, paint(t.get(surface)!));

  // FAILURE CAUGHT: a token edit that sinks a banner's second line. The
  // muted-foreground pair has the least margin (4.68:1 on light
  // destructive/10 over the background when this was written).
  it.each(
    BANNER_TONES.flatMap((tone) =>
      TINT_SURFACES.flatMap((s) => [
        [tone, s, "foreground"],
        [tone, s, "muted-foreground"],
      ]),
    ),
  )("%s/10 over --%s: banner text-%s clears 4.5:1", (tone, surface, text) => {
    const ratio = contrastOf(paint(t.get(text)!), tint(tone, surface));
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  // FAILURE CAUGHT: a chip that keeps its tone-coloured text (the payout
  // "Awaiting" pill, the CANCELLED pill, a primary chip) dropping below AA
  // on the page background, where a tint is darker than over a card.
  // Destructive failed here at 3.72:1 (light) before SVC-522's token change.
  it.each(TONE_TEXT_CHIPS.flatMap((tone) => TINT_SURFACES.map((s) => [tone, s])))(
    "text-%s on its own /10 tint over --%s clears 4.5:1",
    (tone, surface) => {
      const ratio = contrastOf(paint(t.get(tone)!), tint(tone, surface));
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    },
  );

  // FAILURE CAUGHT: a banner's right-hand text button ("Turn on location",
  // "Verify now") in text-primary becoming unreadable on a warning or
  // destructive tint after a --primary or tone token change.
  it.each(BANNER_TONES.flatMap((tone) => TINT_SURFACES.map((s) => [tone, s])))(
    "text-primary action on %s/10 over --%s clears 4.5:1",
    (tone, surface) => {
      const ratio = contrastOf(paint(t.get("primary")!), tint(tone, surface));
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    },
  );
});
