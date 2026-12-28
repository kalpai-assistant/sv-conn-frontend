/** Whether a booking has a real slot (SVC-557). */
import { expect, it } from "vitest";
import { mapBooking } from "@/hooks/useApi";

const api = (scheduled_at: string | null) =>
  ({
    id: "b1",
    status: "accepted",
    created_at: "2026-12-28T10:00:00Z",
    scheduled_at,
    items: [],
  }) as unknown as Parameters<typeof mapBooking>[0];

// FAILURE CAUGHT: "book now" bookings marked as having a slot (they would all
// turn "Late by 5 min"), booked ones not marked (none ever would), or
// scheduledAt itself changed, which the customer's bookings list shows.
it("marks a slot only when the customer chose one, and leaves scheduledAt alone", () => {
  expect(mapBooking(api(null))).toMatchObject({
    hasSlot: false,
    scheduledAt: "2026-12-28T10:00:00Z",
  });
  expect(mapBooking(api("2026-12-29T09:00:00Z"))).toMatchObject({
    hasSlot: true,
    scheduledAt: "2026-12-29T09:00:00Z",
  });
});
