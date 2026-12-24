/**
 * Everything on SP Home that asks the SP to fix something, in one place
 * (SVC-538, audit SP3).
 *
 * Before this, up to three nudge cards stacked on Home. An SP mid-shift needs
 * the online state, the job in hand and the money first, so Home now renders
 * those, and then this block last:
 *
 * - no active nudge: nothing at all (an all-done SP has nothing to read);
 * - one: that nudge as it is, a single banner, no extra tap;
 * - two or more: one collapsed row, "N things need attention", that expands in
 *   place to each nudge with its own action. Collapsed every time Home mounts.
 *
 * The page owns each nudge's state and builds the list in priority order; this
 * only arranges them. Sheets the nudges open (InstallSheet, EmailSheet) stay
 * mounted on the page, outside the collapse, so they work whatever this shows.
 */
import { useId, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, ChevronDown } from "lucide-react";
import { useT } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

export type NudgeId = "push" | "checklist" | "email";

export interface Nudge {
  id: NudgeId;
  /** The nudge's own content and action, rendered as-is in every state. */
  node: ReactNode;
}

export function NeedsAttention({ nudges }: { nudges: Nudge[] }) {
  const { t } = useT("provider");
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const panelId = useId();

  if (nudges.length === 0) return null;

  if (nudges.length === 1) {
    return <div className="mt-6">{nudges[0].node}</div>;
  }

  return (
    <div className="mt-6">
      <button
        type="button"
        data-testid="needs-attention-row"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-left transition-colors hover:bg-warning/15"
      >
        <AlertCircle className="h-5 w-5 shrink-0 text-warning" aria-hidden />
        <span className="min-w-0 flex-1 text-sm font-semibold text-foreground">
          {t("home.needsAttention", { count: nudges.length })}
        </span>
        <ChevronDown
          className={cn(
            "h-5 w-5 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            key="panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-3 pt-3">
              {nudges.map((nudge) => (
                <div key={nudge.id}>{nudge.node}</div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
