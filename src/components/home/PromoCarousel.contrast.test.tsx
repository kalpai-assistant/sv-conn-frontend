/**
 * Promo card text must clear WCAG AA (4.5:1) at every point of the card's
 * gradient, in light and in dark (SVC-514).
 *
 * The card is `bg-gradient-to-br from-primary to-primary/NN` over the page,
 * with `text-primary-foreground` text, the body at its own alpha. The faded
 * end is the weakest point: at /70 with an /85 body the body text measured
 * 2.99:1 in light and 3.25:1 in dark. This reads the classes the component
 * actually renders and paints them with the tokens styles.css ships, so it
 * fails whether the regression is a class (a lower stop, a fainter body) or a
 * token (a lighter primary, a paler label).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { appThemes, contrastOf, over, paint, type Tokens } from "@/test/contrast";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
vi.mock("@/lib/cart-context", () => ({ useCart: () => ({ items: [], addMany: vi.fn() }) }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ user: { id: "u" } }) }));
vi.mock("@/hooks/useApi", () => ({ useServices: () => ({ data: undefined }) }));
vi.mock("@/hooks/useCoupons", () => ({
  // Every coupon available, so every banner the strip can show is rendered.
  useAvailableCoupons: () => ({ data: [{ code: "EXPO25" }, { code: "FIRST100" }] }),
}));

import { PromoCarousel } from "@/components/home/PromoCarousel";

const { light, dark } = appThemes();

/** The alpha a `<utility>-primary(/NN)` class gives, or null when the class is absent. */
function stopAlpha(cls: string, utility: "from" | "via" | "to"): number | null {
  const m = cls.match(new RegExp(`(?:^|\\s)${utility}-([\\w-]+?)(?:/(\\d+))?(?:\\s|$)`));
  if (!m) return null;
  // Only primary stops are modelled; any other colour must be added here first.
  expect(m[1], `${utility}- stop colour`).toBe("primary");
  return m[2] ? Number(m[2]) / 100 : 1;
}

/** The alpha of a `text-primary-foreground(/NN)` class, or null when absent. */
function textAlpha(cls: string): number | null {
  const m = cls.match(/(?:^|\s)text-primary-foreground(?:\/(\d+))?(?:\s|$)/);
  return m ? (m[1] ? Number(m[1]) / 100 : 1) : null;
}

/** Each card, its gradient stop alphas, and each line of text with the alpha it renders at. */
function cards() {
  render(<PromoCarousel />);
  return [...document.querySelectorAll<HTMLElement>('[class*="bg-gradient-to-br"]')].map((card) => {
    const stops = (["from", "via", "to"] as const)
      .map((u) => stopAlpha(card.className, u))
      .filter((a): a is number => a !== null);
    const cardAlpha = textAlpha(card.className);
    const lines = [...card.querySelectorAll<HTMLElement>("p, div")]
      .filter((el) => el.textContent?.trim())
      .map((el) => ({ text: el.textContent!.trim(), alpha: textAlpha(el.className) ?? cardAlpha }));
    return { stops, cardAlpha, lines };
  });
}

let rendered: ReturnType<typeof cards>;
beforeEach(() => {
  rendered = cards();
});

describe("promo card contrast (SVC-514)", () => {
  // FAILURE CAUGHT: the test passing vacuously because the strip rendered no
  // cards, or the card markup moved off the classes this test reads.
  it("renders every banner with primary stops and primary-foreground text", () => {
    expect(rendered.length).toBeGreaterThanOrEqual(2);
    for (const card of rendered) {
      expect(card.stops.length).toBeGreaterThanOrEqual(2);
      expect(card.cardAlpha).not.toBeNull();
      expect(card.lines.length).toBeGreaterThanOrEqual(2);
    }
  });

  // FAILURE CAUGHT: the faded end of the gradient (to-primary/70) and the
  // body's own alpha (/85) taking the text below AA: 2.99:1 light, 3.25:1 dark.
  it.each([
    ["light", light],
    ["dark", dark],
  ] as [string, Tokens][])("every line clears 4.5:1 at every gradient stop, %s", (_t, tk) => {
    const page = paint(tk.get("background")!);
    const primary = paint(tk.get("primary")!);
    const label = paint(tk.get("primary-foreground")!);
    for (const card of rendered) {
      for (const stop of card.stops) {
        const surface = over(primary, stop, page);
        for (const line of card.lines) {
          const ratio = contrastOf(over(label, line.alpha!, surface), surface);
          expect(ratio, `"${line.text}" at stop ${stop}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});
