/**
 * The consumer tracking screen's Call button (SVC-360 + SVC-386). Pinned:
 *
 * - a provider_phone from the backend becomes a Call link with exactly that
 *   tel: href, and the number never shows as text;
 * - null (backend withheld it) and absent (older backend) both mean no
 *   button at all — not a greyed-out one, not a placeholder number.
 *
 * Rendered at the route, not just at the component, because the whole
 * route → mapper → `WhoIsComingCard` → `ProTrustCard` path is what should
 * decide whether the button exists. Bookings go through the real mapBooking
 * so the mapper → button path is tested end to end.
 *
 * SVC-386 moved the Call affordance into `ProTrustCard`, which labels it
 * "Call {proName}" (e.g. "Call Rohan Kumar") rather than the older generic
 * "Call provider" — a /^Call / match covers both historical and current
 * labels without pinning us to one phrasing.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const { booking, auth } = vi.hoisted(() => ({
  booking: { value: undefined as unknown, loading: false },
  auth: { user: { id: "c1" } as { id: string } | null },
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: object) => ({
    ...opts,
    useParams: () => ({ bookingId: "b1" }),
  }),
  useNavigate: () => vi.fn(),
  Link: ({ children, to, ...rest }: React.ComponentProps<"a"> & { to: string }) => (
    <a {...rest} href={to}>
      {children}
    </a>
  ),
}));

// Leaflet does not survive jsdom. A bare marker stands in so the order test
// can find where the map sits.
vi.mock("@/components/tracking/TrackingMap", () => ({
  TrackingMap: () => <div data-testid="tracking-map" />,
}));
vi.mock("@/components/tracking/TipSection", () => ({ TipSection: () => null }));
vi.mock("@/components/ReviewSheet", () => ({
  ReviewSheet: ({
    open,
    onSubmit,
  }: {
    open: boolean;
    onSubmit: (rating: number, comment: string) => Promise<void>;
  }) =>
    open ? (
      <div>
        Rate your service
        <button type="button" onClick={() => void onSubmit(5, "")}>
          Submit review
        </button>
      </div>
    ) : null,
}));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => auth }));
vi.mock("@/hooks/useApi", async (importOriginal) => {
  const idle = () => ({ mutateAsync: vi.fn(), isPending: false });
  return {
    ...(await importOriginal<typeof import("@/hooks/useApi")>()),
    useBooking: () => ({
      data: booking.value,
      isLoading: booking.loading,
      isError: false,
      refetch: vi.fn(),
    }),
    useCancelBooking: idle,
    useSubmitReview: idle,
    useCreatePaymentOrder: idle,
    useVerifyPayment: idle,
  };
});

import { mapBooking } from "@/hooks/useApi";
import { Route } from "@/routes/tracking.$bookingId";

const TrackingPage = (Route as unknown as { component: () => React.ReactElement }).component;

const item = {
  id: "i1",
  service_id: "s1",
  service_name: "Deep Clean",
  quantity: 1,
  unit_price: 500,
  total_price: 500,
};

// The smallest BookingResponse the mapper accepts, with a Pro assigned.
const apiBooking = (over: Record<string, unknown> = {}) =>
  ({
    id: "b1",
    consumer_id: "c1",
    status: "accepted",
    provider_id: "sp1",
    service_amount: 500,
    created_at: "2026-10-15T10:00:00Z",
    scheduled_at: null,
    payment_method: "cash",
    payment_status: "pending",
    professional: {
      id: "p1",
      display_name: "Rohan Kumar",
      profile_photo_url: null,
      is_self: false,
    },
    items: [item],
    ...over,
  }) as unknown as Parameters<typeof mapBooking>[0];

const show = (over: Record<string, unknown> = {}) => {
  booking.value = mapBooking(apiBooking(over));
  render(<TrackingPage />);
};

beforeEach(() => {
  booking.value = undefined;
  booking.loading = false;
  auth.user = { id: "c1" };
  localStorage.clear();
});

describe("the header's back arrow (SVC-555)", () => {
  // FAILURE CAUGHT: an icon with no name, which a screen reader says as "link".
  it("is a link named Back, to the bookings", () => {
    show();
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/bookings");
  });
});

describe("cancelling", () => {
  // FAILURE CAUGHT (SVC-557): cancelling on the provider looks like a safe tap.
  it("asks first, with a destructive confirm", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Cancel Booking" }));
    expect(screen.getByRole("button", { name: "Yes, cancel" })).toHaveClass("bg-destructive");
  });
});

describe("Call provider", () => {
  it("dials exactly the backend's provider_phone", () => {
    show({ provider_phone: "+919876500001" });
    const call = screen.getByRole("link", { name: /^Call / });
    expect(call.getAttribute("href")).toBe("tel:+919876500001");
  });

  it("never shows the number as text", () => {
    show({ provider_phone: "+919876500001" });
    expect(screen.queryByText(/9876500001/)).toBeNull();
  });

  it("renders no button when the backend sends null", () => {
    show({ provider_phone: null });
    expect(screen.queryByRole("link", { name: /^Call / })).toBeNull();
  });

  it("renders no button when the field is absent (older backend)", () => {
    show();
    expect(screen.queryByRole("link", { name: /^Call / })).toBeNull();
    expect(document.body.innerHTML).not.toContain("910000000000");
  });
});

// SVC-397: the full-screen spinner became the page's own frame, with the
// cards it will hold drawn as skeletons — and still announced as loading.
describe("while the booking loads", () => {
  it("shows the header and an announced skeleton, not a verdict on the booking", () => {
    booking.loading = true;
    render(<TrackingPage />);

    expect(screen.getByText("Booking Status")).toBeInTheDocument();
    const region = screen.getByRole("status");
    expect(region).toHaveAttribute("aria-busy", "true");
    expect(region).toHaveTextContent("Loading…");
    expect(screen.queryByText("Booking not found.")).not.toBeInTheDocument();
  });

  // FAILURE CAUGHT: anything besides "Loading…" inside the region (TalkBack
  // once read the trust strip's claims as part of the announcement), or the
  // skeleton still drawing the trust strip, which then vanishes when the
  // booking lands (SVC-534).
  it("announces only 'Loading…' and draws no trust strip", () => {
    booking.loading = true;
    render(<TrackingPage />);

    expect(screen.getByRole("status").textContent).toBe("Loading…");
    expect(screen.queryByText(/background-verified/i)).toBeNull();
  });
});

// SVC-534: the screen answers "where is my pro?" first.
describe("what the screen leads with", () => {
  // FAILURE CAUGHT: the trust strip coming back above the stepper on tracking
  // (the ticket's acceptance). Home and the service sheet keep theirs.
  it("opens on the stepper, with no trust strip", () => {
    show({ status: "completed", payment_status: "paid" });
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.queryByText(/background-verified/i)).toBeNull();
  });

  // FAILURE CAUGHT: a block moved back out of order: the map or OTP below the
  // pro card, the pro card below the details, or anything above the stepper.
  // The OTP sits before the map so it stays on the first screen on EN_ROUTE.
  it("orders an EN_ROUTE booking stepper, OTP, map, pro card, details, payment", () => {
    show({ status: "en_route", doorstep_otp: "4821" });
    const inOrder = [
      screen.getByText("En Route"),
      screen.getByText("4821"),
      screen.getByTestId("tracking-map"),
      screen.getByText("Rohan Kumar"),
      screen.getByRole("heading", { name: "Deep Clean" }),
      screen.getByText("Payment"),
    ];
    for (let i = 1; i < inOrder.length; i++) {
      expect(
        inOrder[i - 1].compareDocumentPosition(inOrder[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  });

  // FAILURE CAUGHT: the service summary staying a grey caption under the pro
  // card (so it vanishes whenever the pro card does, e.g. while searching), or
  // the "+ N more" being dropped and hiding the rest of the cart.
  it.each([
    ["completed", "completed"],
    ["searching", "requested"],
  ])("titles the details card with the whole cart on a %s booking", (_, status) => {
    show({
      status,
      items: [
        { ...item, id: "i1" },
        { ...item, id: "i2", service_id: "s2", service_name: "Sofa Clean" },
      ],
    });
    const title = screen.getByRole("heading", { name: "Deep Clean + 1 more" });
    expect(title).toHaveClass("text-base", "font-semibold");
    expect(title.closest("div")).toHaveTextContent("Service Address");
  });
});

// SVC-393: "Save for next time" on a COMPLETED booking.
describe("Save for next time prompt", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("renders on a COMPLETED booking the user has not already favorited", () => {
    show({ status: "completed", payment_status: "paid" });
    expect(screen.getByText(/book this service again next time/i)).toBeInTheDocument();
  });

  it("does not render on an active booking", () => {
    show({ status: "accepted" });
    expect(screen.queryByText(/book this service again next time/i)).not.toBeInTheDocument();
  });

  it("records the favorite under the sc_ prefix so clearSession sweeps it", async () => {
    const userEvent = (await import("@testing-library/user-event")).default;
    show({ status: "completed", payment_status: "paid" });

    await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

    // The service id goes into `sc_favorites_v1_<userId>`. The exact key is
    // read by `hasFavorite` in `favorites.ts` — we assert on the prefix so a
    // version bump doesn't require this test to change.
    const key = Object.keys(window.localStorage).find((k) => k.startsWith("sc_favorites_v1_"));
    expect(key).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem(key!)!)).toEqual(["s1"]);
    // After saving, the prompt flips to the confirmed state.
    expect(screen.getByText(/saved for next time/i)).toBeInTheDocument();
  });

  it("'Not now' dismisses the prompt for this booking without saving", async () => {
    const userEvent = (await import("@testing-library/user-event")).default;
    show({ status: "completed", payment_status: "paid" });

    await userEvent.click(screen.getByRole("button", { name: /not now/i }));

    expect(screen.queryByText(/book this service again next time/i)).not.toBeInTheDocument();
    expect(window.localStorage.length).toBe(0);
  });
});

// A Pro can open the job they did on this same screen. Only the customer who
// booked may rate it: the backend refuses anyone else ("You can only review
// your own bookings"), so the Pro must never be offered the sheet.
describe("the review sheet on a completed booking", () => {
  it("opens for the customer who booked", () => {
    show({ status: "completed" });
    expect(screen.getByText("Rate your service")).toBeInTheDocument();
  });

  it("never opens for anyone else, such as the Pro who did the job", () => {
    auth.user = { id: "pro-user" };
    show({ status: "completed" });
    expect(screen.queryByText("Rate your service")).toBeNull();
  });
});

// SVC-523: the "Thank you for your feedback!" box after a review. Its text was
// `text-success` on `bg-success/10` over the page background: 4.39:1, below
// AA. The ticket's banner rule: words in text-foreground, the tone on the icon.
describe("the review-submitted box", () => {
  // FAILURE CAUGHT: the thank-you line going back to tone-coloured text
  // (4.39:1 in light mode), or losing the success icon that carries the tone.
  it("reads in text-foreground with a success-coloured icon", async () => {
    const userEvent = (await import("@testing-library/user-event")).default;
    show({ status: "completed" });

    await userEvent.click(screen.getByRole("button", { name: "Submit review" }));

    const line = await screen.findByText("Thank you for your feedback!");
    expect(line).toHaveClass("text-foreground");
    expect(line.className).not.toMatch(/\btext-success\b/);
    const box = line.closest("[data-testid='tone-banner']")!;
    expect(box).toHaveClass("bg-success/10");
    expect(box.querySelector("svg")).toHaveClass("text-success");
  });
});
