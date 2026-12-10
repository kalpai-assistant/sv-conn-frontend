/**
 * The one banner layout (SVC-523, epic SVC-517 Spec "Tones").
 *
 * - Soft tone surface: `bg-<tone>/10 border-<tone>/30`, `rounded-xl p-4`.
 * - A 20 px icon in the tone colour. The icon carries the tone; the words
 *   don't.
 * - Title `text-sm font-semibold text-foreground`, then an optional detail
 *   line `text-sm text-muted-foreground`. Tone-coloured words fail AA on some
 *   tints (`text-success` on its tint over the page is 4.39:1); these two pass
 *   on every tone's tint in both themes (styles.contrast.test.ts).
 * - On the right, an optional `trailing` slot: a ChevronRight or one text
 *   button.
 *
 * With `onClick` the whole banner is one button (push off, account health).
 * Then `trailing` must be decorative, not a second button.
 */
import type { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Tone = "success" | "warning" | "destructive" | "primary";

// Literal class strings, so Tailwind's scanner generates every one of them.
const SURFACE: Record<Tone, string> = {
  success: "border-success/30 bg-success/10",
  warning: "border-warning/30 bg-warning/10",
  destructive: "border-destructive/30 bg-destructive/10",
  primary: "border-primary/30 bg-primary/10",
};

const PRESSED: Record<Tone, string> = {
  success: "hover:bg-success/15",
  warning: "hover:bg-warning/15",
  destructive: "hover:bg-destructive/15",
  primary: "hover:bg-primary/15",
};

const ICON: Record<Tone, string> = {
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
  primary: "text-primary",
};

interface ToneBannerProps {
  tone: Tone;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: ReactNode;
  detail?: ReactNode;
  /** Right-hand slot: a ChevronRight, or a single text button. */
  trailing?: ReactNode;
  /** Content under the text, inside the surface (e.g. a full-width button). */
  children?: ReactNode;
  /** Makes the whole banner one button. */
  onClick?: () => void;
  "aria-expanded"?: boolean;
  role?: "status" | "alert";
  className?: string;
}

export function ToneBanner({
  tone,
  icon: Icon,
  title,
  detail,
  trailing,
  children,
  onClick,
  "aria-expanded": ariaExpanded,
  role,
  className,
}: ToneBannerProps) {
  // Spans, not divs and p's: with onClick this sits inside a <button>, which
  // only allows phrasing content.
  const body = (
    <>
      <span className="flex items-start gap-3">
        <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", ICON[tone])} aria-hidden />
        <span className="block min-w-0 flex-1">
          <span className="block text-sm font-semibold text-foreground">{title}</span>
          {detail != null && (
            <span className="mt-0.5 block text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {detail}
            </span>
          )}
        </span>
        {trailing != null && (
          <span className="flex shrink-0 items-center self-center">{trailing}</span>
        )}
      </span>
      {children}
    </>
  );

  const surface = cn("block w-full rounded-xl border p-4 text-left", SURFACE[tone], className);

  if (onClick) {
    return (
      <button
        type="button"
        data-testid="tone-banner"
        onClick={onClick}
        aria-expanded={ariaExpanded}
        className={cn(surface, "transition-colors", PRESSED[tone])}
      >
        {body}
      </button>
    );
  }

  return (
    <div data-testid="tone-banner" role={role} className={surface}>
      {body}
    </div>
  );
}
