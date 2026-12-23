/**
 * The floating cart pill: "N items · ₹X" and "View cart", one link to /cart.
 *
 * Shows on the browsing screens, Home and the category page, where items get
 * added (SVC-532), and sits 8 px above the bottom nav. After an Add there, the
 * Cart tab's badge alone was too quiet a signal. Where and when it shows is
 * `useCartPillVisible`, which the pages also pad from, so the last card always
 * scrolls clear of it.
 *
 * Renders nothing when the cart is empty: a "View cart" with nothing inside
 * leads nowhere useful. No progress bar or "add ₹X more": there's no minimum
 * order.
 */
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useCart } from "@/lib/cart-context";
import { CART_PILL_BOTTOM, useCartPillVisible } from "@/hooks/useCartPillVisible";
import { formatRupees } from "@/lib/currency";
import { useT } from "@/i18n/LanguageProvider";

export function CartFab() {
  const { totalQuantity, subtotal, needsProCount } = useCart();
  const shouldShow = useCartPillVisible();
  const reduceMotion = useReducedMotion();
  const { t } = useT();

  // Under reduced motion it fades in place instead of springing up.
  const hidden = reduceMotion ? { opacity: 0 } : { y: 100, opacity: 0 };

  return (
    <AnimatePresence>
      {shouldShow && (
        <motion.div
          key="cart-fab"
          initial={hidden}
          animate={{ y: 0, opacity: 1 }}
          exit={hidden}
          transition={{ type: "spring", damping: 25, stiffness: 300 }}
          style={{ bottom: CART_PILL_BOTTOM }}
          // Under the sheets (z-50) that open over Home; capped like the app.
          className="fixed inset-x-0 z-30 mx-auto max-w-md px-4"
        >
          <Link
            to="/cart"
            className="flex h-14 items-center justify-between gap-3 rounded-2xl bg-primary px-4 text-primary-foreground shadow-lg transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
          >
            <span className="min-w-0 truncate text-sm font-semibold tabular-nums">
              <span>{t("cartPill.items", { count: totalQuantity })}</span>
              {" · "}
              {/* SVC-417: a line without a pro has no price yet, so any total
                  here would be wrong (all-unpriced reads as ₹0). */}
              <span>{needsProCount > 0 ? t("cartPill.choosePro") : formatRupees(subtotal)}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1 text-sm font-semibold">
              {t("cartPill.viewCart")}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </span>
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
