import { createFileRoute, redirect } from "@tanstack/react-router";

// SVC-528: the Activity tab is gone. It listed the same bookings as Bookings,
// and its rows couldn't be opened. The route stays so old links and stored
// URLs land on Bookings instead of a 404. `replace` keeps /activity out of the
// history, so Back from Bookings doesn't come back here and bounce (the router
// replaces on a beforeLoad redirect anyway; the flag says so where it's read).
export const Route = createFileRoute("/activity")({
  beforeLoad: () => {
    throw redirect({ to: "/bookings", replace: true });
  },
});
