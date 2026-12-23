/**
 * Blinkit / Zomato-style quick-add control on a service card.
 *
 * Zero-state: a single "+" pill. Tap opens the pro-selection sheet (SVC-416)
 * for the service's first variant: the one `cart.add(service)` picks when
 * called with no variant, and the one the backend would fall back to anyway
 * (SVC-232). The line lands in the cart only when an SP is picked there.
 * Users who want a specific variant open the service sheet, which is the
 * tap-on-card path.
 *
 * In-cart state: a horizontal stepper — [-] [n] [+] — driven by
 * `updateQuantity`. Decrement past 1 removes the line entirely, same shape
 * as `updateQuantity`'s own semantics. The stepper never reopens the sheet:
 * the line keeps the SP and quote it was added with.
 *
 * Sits inside a clickable parent (a ServiceCard row that opens the service
 * sheet on tap). Every button here stops event propagation so tapping the
 * control does not also open the sheet — the two hit targets deliberately
 * do different things, as they do in Blinkit / Zomato.
 *
 * The control renders nothing when the service has no active variants: a
 * catalogue row without a variant cannot be added (see `cart.add` which
 * falls through to `undefined` in that case), so an ADD button would be a
 * button that appears to work and silently doesn't.
 */
import { Minus, Plus } from "lucide-react";
import { useCart } from "@/lib/cart-context";
import { useProSelection } from "@/lib/pro-selection-context";
import { isTileUnbookable, useTileState } from "@/hooks/useTileState";
import type { Service } from "@/lib/mock-data";

/**
 * SVC-531: every target here is a 36 px box whose `::after` sticks out 4 px
 * a side, so the hit area is 44×44 while the control still looks 36 px.
 * `pressable` gives the Spec's press feedback and drops it under
 * prefers-reduced-motion (styles.css).
 */
const STEP_BUTTON =
  "pressable relative flex h-9 w-9 items-center justify-center hover:bg-primary/85 after:absolute after:-inset-1 after:content-['']";

interface QuickAddButtonProps {
  service: Service;
  /** Compact removes the "ADD" label from the zero-state so the control
   *  fits inside a small rail card. Off by default. */
  compact?: boolean;
}

export function QuickAddButton({ service, compact = false }: QuickAddButtonProps) {
  const cart = useCart();
  const { openProSelection } = useProSelection();
  // SVC-536: read before the early return below so the hook order never
  // changes. An offline / coming-soon tile shows Notify me, not ADD.
  const tile = useTileState(service);

  if (service.variants.length === 0) return null;

  const line = cart.items.find((i) => i.serviceId === service.id);
  const qty = line?.quantity ?? 0;

  const handleAdd = (event: React.MouseEvent) => {
    // The card wrapping this control opens the service sheet on tap — the
    // control does something different, so it must not also fire the card's
    // handler.
    event.stopPropagation();
    event.preventDefault();
    // SVC-398's "that landed" haptic fires in the sheet, when an SP is picked
    // and the line actually lands. Opening the sheet adds nothing.
    openProSelection(service, service.variants[0].id);
  };

  const handleDecrement = (event: React.MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
    cart.updateQuantity(service.id, qty - 1);
  };

  const handleIncrement = (event: React.MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
    cart.updateQuantity(service.id, qty + 1);
  };

  if (qty === 0) {
    // SVC-536: no ADD where the tile can't be booked; NotifyMeButton shows
    // there on the same condition. SVC-419's tile_coming_soon_tapped now
    // comes only from the tile tap: ADD exists only on priced tiles. Once
    // the service is in the cart the stepper below stays in every state, so
    // the customer can still take it out.
    if (isTileUnbookable(tile)) return null;
    return (
      <button
        type="button"
        onClick={handleAdd}
        aria-label={`Add ${service.name} to cart`}
        className={`pressable relative flex h-9 items-center justify-center gap-1 rounded-lg border border-primary bg-primary/5 font-semibold text-primary after:absolute after:-inset-1 after:content-[''] hover:bg-primary/10 ${
          compact ? "w-9" : "min-w-[72px] px-3 text-xs"
        }`}
      >
        {compact ? (
          <Plus className="h-4 w-4" />
        ) : (
          <>
            ADD
            <Plus className="h-3.5 w-3.5" />
          </>
        )}
      </button>
    );
  }

  return (
    <div
      // Fixed width so incrementing 1→10 doesn't jitter the surrounding
      // layout on rails where every pixel of width is fought over.
      // No overflow-hidden here: it would clip the −/+ hit-area pads.
      className={`flex h-9 items-center justify-between rounded-lg bg-primary text-primary-foreground ${
        compact ? "w-24" : "w-28"
      }`}
    >
      <button
        type="button"
        onClick={handleDecrement}
        aria-label={qty === 1 ? `Remove ${service.name} from cart` : `Decrease quantity`}
        className={`${STEP_BUTTON} rounded-l-lg`}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="min-w-6 text-center text-sm font-semibold tabular-nums">{qty}</span>
      <button
        type="button"
        onClick={handleIncrement}
        aria-label={`Increase quantity`}
        className={`${STEP_BUTTON} rounded-r-lg`}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
