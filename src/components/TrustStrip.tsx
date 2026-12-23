/**
 * The persistent trust strip (SVC-387).
 *
 * Three (or two, or four) credibility claims rendered as a tight horizontal
 * row — "Background-verified pros · Full refund guarantee · Support 10am-10pm".
 * Mounted on Home below the hero (compact variant, one 36px line with the
 * short labels: "Verified pros · Refund guarantee · Help 10am–10pm") and on
 * the service sheet (full variant, long labels).
 *
 * ## Why 3 claims and not 4
 *
 * The ticket enumerates four candidates including "₹10,000 damage cover".
 * We don't ship that claim — it needs a real insurance partnership and we
 * don't have one yet. The hard rule the ticket calls out is "only ship
 * claims we can back"; bluffing it would be worse than omitting it. A
 * follow-up ticket tracks adding the damage claim once the partner lands.
 *
 * ## Compact: short labels, icons always, one line (SVC-529 option A)
 *
 * The long labels need about 440 px on one line, so Home used to hide the
 * icons under 400 px and still wrapped (SVC-525). The compact strip now uses
 * short labels and always shows the icons. Measured in Inter 500 at 12 px,
 * the three claims need about 326 px at font scale 0.9 and 354 px at 1.0, so
 * they fit one line on a 360 px phone. A label never wraps or truncates
 * ("Background-veri..." is not credible); at large font scales, where even
 * the short claims are wider than the screen, a whole claim moves to a second
 * row instead of overlapping its neighbour.
 *
 * The full variant keeps its icons, stacked above each label, and lets a word
 * wider than its box break inside it (SVC-536): at large font scales a single
 * word can outgrow a third of a narrow strip.
 */
import { ArrowLeftRight, FileCheck2, Headphones, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

type TrustClaim = {
  id: "verified" | "refund" | "support" | "damage";
  label: string;
  /** Home's compact strip (SVC-529). Same claim, fewer words. */
  shortLabel: string;
  icon: typeof ShieldCheck;
};

/**
 * All four candidate claims, ordered so `.slice(0, 3)` yields the shipping
 * set and `damage` sits last — the one we add back when insurance lands.
 */
export const trustClaims: TrustClaim[] = [
  {
    id: "verified",
    label: "Background-verified pros",
    shortLabel: "Verified pros",
    icon: ShieldCheck,
  },
  {
    id: "refund",
    label: "Full refund guarantee",
    shortLabel: "Refund guarantee",
    icon: ArrowLeftRight,
  },
  { id: "support", label: "Support 10am–10pm", shortLabel: "Help 10am–10pm", icon: Headphones },
  {
    id: "damage",
    label: "₹10,000 damage cover",
    shortLabel: "₹10,000 damage cover",
    icon: FileCheck2,
  },
];

export type TrustStripVariant = "compact" | "full";

type TrustStripProps = {
  claims?: TrustClaim[];
  variant?: TrustStripVariant;
  className?: string;
};

export function TrustStrip({
  claims = trustClaims.slice(0, 3),
  variant = "compact",
  className,
}: TrustStripProps) {
  const compact = variant === "compact";
  return (
    <div
      aria-label="Service guarantees"
      className={cn(
        "flex w-full items-center justify-around gap-1 bg-accent text-accent-foreground",
        compact
          ? "min-h-9 flex-wrap border-y border-border/60 px-1 py-1"
          : "min-h-10 rounded-xl border border-border/70 px-3 py-2",
        className,
      )}
    >
      {claims.map((claim, index) => {
        const Icon = claim.icon;
        return (
          <div
            key={claim.id}
            className={cn(
              "flex flex-1 items-center justify-center text-center text-xs font-medium leading-tight tracking-[-0.01em] text-muted-foreground",
              // Compact (SVC-529): a claim never shrinks below its one-line label;
              // the row wraps a whole claim instead (large font scales only).
              // Full (SVC-525): claims shrink and wrap rather than run past the
              // screen edge.
              compact ? "gap-1 whitespace-nowrap" : "min-w-0 gap-1.5",
              // Full variant: the icon goes above the label and a word may break
              // inside its box (SVC-536). At font scale 1.3 on a 339 px phone
              // "Background-" alone is 95 px in a 91 px claim, so moving the
              // icon is not enough. hyphens-auto breaks words at a syllable where
              // it can, but Chrome does not hyphenate "Background" next to its
              // hard hyphen, so wrap-anywhere is the backstop. Never add
              // break-words beside it: same property, later in the built CSS,
              // so it wins and the word overruns again.
              variant === "full" && "flex-col gap-1 hyphens-auto wrap-anywhere",
              index > 0 && compact && "border-l border-border/70",
            )}
          >
            <Icon aria-hidden="true" className="size-3.5 shrink-0 text-primary" strokeWidth={1.8} />
            <span>{compact ? claim.shortLabel : claim.label}</span>
          </div>
        );
      })}
    </div>
  );
}
