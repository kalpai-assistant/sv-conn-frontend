import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

interface ListRowBase {
  /** Leading icon, muted by default (`iconClassName` to recolour it). */
  icon?: LucideIcon;
  iconClassName?: string;
  /** Body step, medium weight. */
  label: ReactNode;
  /** One line at the Caption step, truncated. */
  caption?: ReactNode;
  /** Right-hand content before the chevron: a count, a status, a spinner. */
  trailing?: ReactNode;
  /** The "opens something" arrow. Defaults to on for tappable rows. */
  chevron?: boolean;
  /**
   * SVC-535, opt-in. `"fixed"`: the customer profile's 56 px row
   * (`min-h-14 px-4`; a caption row fits in it too). The default `p-4` is
   * what every other screen, the provider profile included, renders.
   */
  size?: "default" | "fixed";
  /** SVC-535, opt-in. `"destructive"`: label and icon in the destructive colour (Log out, Delete account). */
  tone?: "default" | "destructive";
  className?: string;
}

type ListRowProps = ListRowBase &
  (
    | { to: string; onClick?: never; disabled?: never }
    | { onClick: () => void; disabled?: boolean; to?: never }
    | { to?: never; onClick?: never; disabled?: never }
  );

/**
 * One row of a list (SVC-549 F5): leading icon, label + caption, trailing
 * slot. Plain on purpose, with no border or background: rows sit in a
 * `ListGroup` (Section.tsx), which owns the card and the dividers.
 *
 * `to` renders a router Link, `onClick` a `type="button"` button, neither a
 * static row. Tappable rows get `pressable` (press feedback, none under
 * reduced motion), a hover fill and the chevron; a static row gets none of
 * them, so nothing read-only looks tappable. Tappable rows also draw an
 * inset focus ring for keyboards. `p-4` around a 20 px icon makes
 * a 52 px row, above the 44 px minimum.
 */
export function ListRow(props: ListRowProps) {
  const { icon: Icon, iconClassName, label, caption, trailing, className } = props;
  const destructive = props.tone === "destructive";
  const tappable = props.to != null || props.onClick != null;
  const chevron = props.chevron ?? tappable;

  const body = (
    <>
      {Icon && (
        <Icon
          aria-hidden="true"
          className={cn(
            "h-5 w-5 shrink-0",
            destructive ? "text-destructive" : "text-muted-foreground",
            iconClassName,
          )}
        />
      )}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block text-sm font-medium",
            destructive ? "text-destructive" : "text-foreground",
          )}
        >
          {label}
        </span>
        {caption != null && (
          <span className="mt-0.5 block truncate text-xs font-medium text-muted-foreground">
            {caption}
          </span>
        )}
      </span>
      {trailing}
      {chevron && (
        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
      )}
    </>
  );

  const classes = cn(
    "flex w-full items-center gap-3 text-left",
    props.size === "fixed" ? "min-h-14 px-4 py-2" : "p-4",
    tappable && "pressable disabled:opacity-50",
    tappable && (destructive ? "hover:bg-destructive/10" : "hover:bg-secondary/50"),
    // Inset ring: ListGroup's overflow-hidden would clip the browser's own
    // outline, which is drawn outside the row, so keyboard focus vanished.
    tappable &&
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    className,
  );

  if (props.to != null) {
    return (
      <Link to={props.to} className={classes}>
        {body}
      </Link>
    );
  }
  if (props.onClick != null) {
    return (
      <button type="button" onClick={props.onClick} disabled={props.disabled} className={classes}>
        {body}
      </button>
    );
  }
  return <div className={classes}>{body}</div>;
}
