import { useId, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Screen layout primitives (SVC-549 F5). A screen stacks `Sections`, each
 * `Section` is an optional header plus its content, and rows sit in a
 * `ListGroup`: one surface card with a divider between rows, the way a
 * settings screen reads, rather than one bordered card per row.
 *
 *   <Sections>
 *     <Section title="Settings" list>
 *       <ListRow … /> <ListRow … />
 *     </Section>
 *   </Sections>
 *
 * Spacing is the Spec's: `space-y-6` between sections, 12 px from header to
 * content, `gap-3` between the content's children.
 */

/** The vertical stack of a screen's sections: 24 px between them. */
export function Sections({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("space-y-6", className)}>{children}</div>;
}

/**
 * Rows grouped on one surface card (flat: surface level, no shadow).
 *
 * A caller may recolour the card (the Pro-app row's primary tint), but the
 * shape classes are applied last so a className can't drop the rounding, the
 * clipping of the rows' hover fill, or the dividers.
 */
export function ListGroup({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "border border-border bg-card divide-border",
        className,
        "divide-y overflow-hidden rounded-xl",
      )}
    >
      {children}
    </div>
  );
}

/**
 * One section of a screen.
 *
 * `title` renders at the Title step as an `h2` that also names the region, so
 * a screen reader can jump section to section. `action` sits at the right end
 * of the header row (a "See all" link, a small button). With neither, there
 * is no header at all, so an untitled section adds no empty 12 px.
 *
 * `list` wraps every child in a `ListGroup`. When a section mixes rows with a
 * component that brings its own card, use `ListGroup` inside it directly.
 *
 * `titleVariant="label"` (SVC-535, the customer profile's groups) draws the
 * title as a small muted label at the Caption step, 8 px above the content,
 * instead of the Title step. Still the `h2` that names the region. Opt-in:
 * the default is what the provider screens render. Sentence case, not the
 * ticket's `uppercase tracking-wide`: the design lint bans both (SVC-527 F2,
 * captions are sentence case).
 */
export function Section({
  title,
  titleVariant = "title",
  action,
  list = false,
  children,
  className,
}: {
  title?: ReactNode;
  titleVariant?: "title" | "label";
  action?: ReactNode;
  list?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  const hasTitle = title != null && title !== false;
  const hasHeader = hasTitle || action != null;
  const isLabel = titleVariant === "label";
  return (
    <section
      aria-labelledby={hasTitle ? id : undefined}
      className={cn("flex flex-col", isLabel ? "gap-2" : "gap-3", className)}
    >
      {hasHeader && (
        <div className="flex items-center justify-between gap-3">
          {hasTitle && (
            <h2
              id={id}
              className={
                isLabel
                  ? "px-1 text-xs font-medium text-muted-foreground"
                  : "text-base font-semibold text-foreground"
              }
            >
              {title}
            </h2>
          )}
          {action != null && <div className="ml-auto shrink-0">{action}</div>}
        </div>
      )}
      {list ? <ListGroup>{children}</ListGroup> : children}
    </section>
  );
}
