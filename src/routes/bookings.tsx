import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { RotateCcw } from "lucide-react";
import type { BookingStatus, Booking } from "@/lib/mock-data";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { PullToRefreshIndicator } from "@/components/PullToRefreshIndicator";
import { EmptyState } from "@/components/EmptyState";
import { BookingsEmptyIllustration } from "@/components/EmptyStateIllustrations";
import { ErrorState } from "@/components/ErrorState";
import { StatusPill } from "@/components/StatusPill";
import { BookingCardSkeleton } from "@/components/skeletons/BookingCardSkeleton";
import { useBookings, useServices } from "@/hooks/useApi";
import { AccountAvatar } from "@/components/AccountAvatar";
import { Segmented } from "@/components/Segmented";
import { WhoIsComingLine } from "@/components/booking/WhoIsComing";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { useSelectedAddress } from "@/hooks/useSelectedAddress";
import { formatRupees } from "@/lib/currency";
import { formatSlot } from "@/lib/format-slot";
import { useT } from "@/i18n/LanguageProvider";
import { prepareRebook } from "@/lib/rebook";
import { setRebookAddressConfirm } from "@/lib/rebook-address-confirm";

export const Route = createFileRoute("/bookings")({
  head: () => ({
    meta: [
      { title: "My Bookings — EazyServ" },
      { name: "description", content: "View your active and past service bookings." },
    ],
  }),
  component: BookingsPage,
});

const activeStatuses: BookingStatus[] = ["REQUESTED", "ACCEPTED", "EN_ROUTE", "IN_PROGRESS"];

export function BookingsPage() {
  const [tab, setTab] = useState<"active" | "past">("active");
  const { data: allBookings, isLoading, isError, refetch } = useBookings();
  const { user } = useAuth();
  const { data: catalogue } = useServices();
  const { addresses } = useSelectedAddress();
  const { addMany } = useCart();
  const navigate = useNavigate();
  const { t } = useT();
  const slotWords = {
    today: t("myBookings.slot.today"),
    tomorrow: t("myBookings.slot.tomorrow"),
    yesterday: t("myBookings.slot.yesterday"),
  };

  const bookings: Booking[] = allBookings || [];
  const active = bookings.filter((b) => activeStatuses.includes(b.status as BookingStatus));
  const past = bookings.filter((b) => !activeStatuses.includes(b.status as BookingStatus));
  const list = tab === "active" ? active : past;

  const { pull, refreshing, armed } = usePullToRefresh(refetch);

  // SVC-393: one-tap rebook. Pure decision in `prepareRebook`; the UI
  // branches on the verdict. The in-flight collision read uses `active`
  // (already filtered above) rather than walking `bookings` again.
  const handleRebook = (booking: Booking) => {
    const outcome = prepareRebook({
      booking,
      catalogue: catalogue ?? [],
      addresses,
      activeBookings: active,
    });

    if (outcome.kind === "in-flight") {
      toast.info(t("myBookings.toast.inFlight", { service: outcome.serviceName }));
      return;
    }

    if (outcome.kind === "all-deprecated") {
      // Browse-similar when we can place the category; a cold catalogue
      // (nothing cached) is the degraded case — toast and stay put.
      if (outcome.categoryId) {
        toast(t("myBookings.toast.unavailable"), {
          action: {
            label: t("myBookings.toast.browseSimilar"),
            onClick: () => void navigate({ to: `/category/${outcome.categoryId}` }),
          },
        });
      } else {
        toast(t("myBookings.toast.unavailable"));
      }
      return;
    }

    // outcome.kind === "ok" — act on it.
    addMany(outcome.items);
    for (const dropped of outcome.skipped) {
      toast.message(t("myBookings.toast.skipped", { name: dropped.name }));
    }
    if (outcome.address.fellBack) {
      // Hand the cart the context it needs to render the sticky
      // "please confirm" row. The address itself is already the user's
      // default via `useSelectedAddress`'s own fallback, so there is no
      // explicit setSelectedId call here.
      setRebookAddressConfirm(user?.id, outcome.address.previousLabel ?? "");
    }
    void navigate({ to: "/cart" });
  };

  return (
    <div className="min-h-screen pb-20">
      <PullToRefreshIndicator pull={pull} refreshing={refreshing} armed={armed} />
      <div className="sticky top-0 z-30 border-b border-border bg-card px-4 pt-4">
        {/* SVC-273: Profile moved to the account avatar, so it rides along on
            every tab header — otherwise reaching it from here means going back
            to Home first, which the Profile tab never required. On the title
            row rather than beside the toggle below, which is content. */}
        <div className="mb-3 flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold text-foreground">My Bookings</h1>
          <AccountAvatar to="/profile" name={user?.name} />
        </div>
        {/* The shared view switch (SVC-526 F1), the same control as the
            provider and Pro lists, so the gesture means the same on every side
            of the app. */}
        <Segmented
          value={tab}
          onValueChange={setTab}
          label="My Bookings"
          options={[
            { value: "active", label: "Active" },
            { value: "past", label: "Past" },
          ]}
        />
      </div>

      <div className="px-4 pt-4 flex flex-col gap-3">
        {isLoading ? (
          <>
            <BookingCardSkeleton />
            <BookingCardSkeleton />
            <BookingCardSkeleton />
          </>
        ) : isError ? (
          // Without this branch, a failed /bookings request falls through to
          // the "No X bookings" empty state below — masking a real error as
          // "you have no bookings". Bit the beta hard when the DB drifted
          // behind and /bookings 500'd for everyone.
          <ErrorState message="Couldn't load your bookings." onRetry={refetch} />
        ) : list.length === 0 ? (
          <EmptyState
            illustration={<BookingsEmptyIllustration />}
            title={
              tab === "active" ? t("myBookings.empty.activeTitle") : t("myBookings.empty.pastTitle")
            }
            description={
              tab === "active" ? t("myBookings.empty.activeBody") : t("myBookings.empty.pastBody")
            }
            action={
              tab === "active" ? { label: t("myBookings.empty.activeAction"), to: "/" } : undefined
            }
          />
        ) : (
          list.map((b) => (
            <div key={b.id} className="rounded-xl border border-border bg-card p-4">
              <Link to="/tracking/$bookingId" params={{ bookingId: b.id }} className="block">
                <div className="flex items-start justify-between gap-3">
                  {/* min-w-0 so the truncate above actually clamps: a flex
                      item defaults to min-width:auto and refuses to shrink
                      below its content, which would let a long name push
                      the card taller and break the skeleton's height
                      match. */}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {b.service.name}
                    </p>
                    <WhoIsComingLine booking={b} />
                  </div>
                  <StatusPill status={b.status} audience="customer" />
                </div>
                {/* SVC-530: the slot in IST. Start only: a booking carries no
                    duration (the catalogue's is today's value, not what was
                    booked). Upcoming slots are what the customer plans around,
                    so the active tab gives them body weight; past ones are a
                    caption. */}
                <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span
                    className={
                      tab === "active"
                        ? "text-sm font-medium text-foreground"
                        : "text-xs text-muted-foreground"
                    }
                  >
                    {formatSlot(b.scheduledAt, undefined, { words: slotWords })}
                  </span>
                  <span className="tabular-nums font-semibold text-foreground">
                    {formatRupees(b.totalAmount)}
                  </span>
                </div>
              </Link>
              {/* SVC-393: one-tap rebook. Rendered only on COMPLETED past
                  bookings — a CANCELLED booking has nothing to rebook,
                  and surfacing the CTA there would read as "retry what
                  I just cancelled". Button sits outside the <Link> so a
                  tap on it does not also navigate to tracking. */}
              {b.status === "COMPLETED" && (
                <button
                  type="button"
                  onClick={() => handleRebook(b)}
                  aria-label={`Book ${b.service.name} again`}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-primary/50 bg-primary/5 px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Book again
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
