/**
 * The Pro trust card on tracking (SVC-386). The hard rules the ticket pins:
 *
 *   - `rating_count === 0` → "New pro" chip, NEVER "0.0 ⭐";
 *   - `bookings_completed_count > 99` → "99+", keeps the card tight;
 *   - `is_background_verified === false` → no Verified chip, do not bluff;
 *   - optional experience chips drop when the fields are absent, no "0 yrs";
 *   - missing/broken photo → initials fallback, never a broken-image icon;
 *   - the Call button is a real `tel:` anchor only when a phone is supplied.
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { ProTrustCard } from "@/components/tracking/ProTrustCard";

const base = {
  proName: "Rohan Kumar",
  businessName: "Sparkle Home",
  ratingAverage: 4.8,
  ratingCount: 42,
  // Below the 99 ceiling on purpose so the default case asserts the raw
  // number; the 99+ bounding gets its own tests below.
  bookingsCompletedCount: 42,
  isBackgroundVerified: true,
};

describe("rating pill vs new-pro chip", () => {
  it("renders the rating pill when ratingCount > 0", () => {
    // The pill is split across text nodes (star · 4.8 · · · 124 bookings)
    // so getByText-with-string won't match across nodes — use regex.
    render(<ProTrustCard {...base} />);
    expect(screen.getByText("4.8")).toBeInTheDocument();
    expect(screen.getByText("42 bookings")).toBeInTheDocument();
    expect(screen.queryByText("New pro")).not.toBeInTheDocument();
  });

  it("renders 'New pro' when ratingCount === 0 — never '0.0 ⭐'", () => {
    render(<ProTrustCard {...base} ratingAverage={0} ratingCount={0} />);
    expect(screen.getByText("New pro")).toBeInTheDocument();
    expect(screen.queryByText("0.0")).not.toBeInTheDocument();
    expect(screen.queryByText(/bookings$/)).not.toBeInTheDocument();
  });
});

describe("99+ bounding on bookings count", () => {
  it("prints the raw number up to 99", () => {
    render(<ProTrustCard {...base} bookingsCompletedCount={99} />);
    expect(screen.getByText("99 bookings")).toBeInTheDocument();
  });

  it("collapses anything above 99 to '99+' so the card stays tight", () => {
    render(<ProTrustCard {...base} bookingsCompletedCount={5312} />);
    expect(screen.getByText("99+ bookings")).toBeInTheDocument();
    expect(screen.queryByText(/5312/)).not.toBeInTheDocument();
  });
});

describe("background-verified claim", () => {
  it("renders the Verified chip when the backend says true", () => {
    render(<ProTrustCard {...base} isBackgroundVerified />);
    expect(screen.getByText("Background verified")).toBeInTheDocument();
  });

  it("drops the chip when false — do not bluff the trust claim", () => {
    render(<ProTrustCard {...base} isBackgroundVerified={false} />);
    expect(screen.queryByText("Background verified")).not.toBeInTheDocument();
  });
});

describe("optional experience chips", () => {
  it("renders the chips when the fields are defined", () => {
    render(<ProTrustCard {...base} yearsOfExperience={3} areaBookingsCount={15} />);
    expect(screen.getByText("3 yrs experience")).toBeInTheDocument();
    expect(screen.getByText("Serviced your area 15 times")).toBeInTheDocument();
  });

  it("drops both chips when the fields are undefined — no '0 yrs'", () => {
    render(<ProTrustCard {...base} />);
    expect(screen.queryByText(/yrs experience/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Serviced your area/)).not.toBeInTheDocument();
  });
});

// SVC-534: the card ended in an empty band. Its height is device-measured; what
// jsdom can see is the badge row rendering with nothing in it.
describe("the badge row", () => {
  // FAILURE CAUGHT: an empty badge row (and its top margin) under the rating
  // pill when the Pro has no badge — the most common card on beta.
  it("is not rendered when there is no badge", () => {
    render(<ProTrustCard {...base} isBackgroundVerified={false} />);
    const pill = screen.getByText("42 bookings").parentElement!;
    expect(pill.nextElementSibling).toBeNull();
  });

  // FAILURE CAUGHT: the fix over-reaching and hiding a real badge.
  it("is rendered when there is one", () => {
    render(<ProTrustCard {...base} isBackgroundVerified />);
    const pill = screen.getByText("42 bookings").parentElement!;
    expect(pill.nextElementSibling).toHaveTextContent("Background verified");
  });
});

describe("photo + initials fallback", () => {
  it("renders the initials when no photoUrl is provided", () => {
    render(<ProTrustCard {...base} />);
    expect(screen.getByText("RK")).toBeInTheDocument();
  });

  it("falls back to '?' when the name has no usable letters", () => {
    // A phone-number-as-name would otherwise render as "93", which reads
    // as data not a person. See initialsFrom in @/lib/initials.
    render(<ProTrustCard {...base} proName="93 54 21" />);
    expect(screen.getByText("?")).toBeInTheDocument();
  });
});

describe("call button", () => {
  it("renders a tel: anchor when phoneNumber is supplied", () => {
    render(<ProTrustCard {...base} phoneNumber="+919876500001" />);
    const call = screen.getByRole("link", { name: /^Call Rohan Kumar$/ });
    expect(call.getAttribute("href")).toBe("tel:+919876500001");
  });

  it("renders no button at all when no phone is supplied", () => {
    render(<ProTrustCard {...base} />);
    expect(screen.queryByRole("link", { name: /^Call / })).toBeNull();
  });

  it("never leaks the raw phone number into visible text", () => {
    render(<ProTrustCard {...base} phoneNumber="+919876500001" />);
    expect(screen.queryByText(/9876500001/)).toBeNull();
  });
});

describe("solo SPs", () => {
  it("drops the 'Professional at …' line when businessName is omitted", () => {
    render(<ProTrustCard {...base} businessName={undefined} />);
    expect(screen.queryByText(/Professional at/)).not.toBeInTheDocument();
    expect(screen.getByText("Rohan Kumar")).toBeInTheDocument();
  });
});

// SVC-552: the 44 px call button sat in the same flex row as the name, so a
// solo Pro's 24 px name row grew to the button's height and left ~18 px of
// empty space before the chip. jsdom has no layout, so these pin the
// structure that makes the row sized by its text: the button is a column of
// its own beside the text, and the chip comes straight after the name block.
describe("call button does not size the name row (SVC-552)", () => {
  const solo = { ...base, businessName: undefined, ratingAverage: 0, ratingCount: 0 };

  // FAILURE CAUGHT: the call button moved back into the name row (or into
  // the text column at all), re-opening the gap under a solo Pro's name.
  it("keeps the call button out of the text column, beside it in the card row", () => {
    render(<ProTrustCard {...solo} phoneNumber="+919876500001" />);
    const call = screen.getByRole("link", { name: "Call Rohan Kumar" });
    const chip = screen.getByText("New pro");
    const textColumn = chip.parentElement as HTMLElement;
    expect(textColumn).toContainElement(screen.getByRole("heading", { name: "Rohan Kumar" }));
    expect(textColumn).not.toContainElement(call);
    // Same row as the avatar (its initials fallback) and the text column.
    expect(call.parentElement).toContainElement(screen.getByText("RK"));
    expect(call.parentElement).toBe(textColumn.parentElement);
    // The tap target stays 44 px.
    expect(call).toHaveClass("size-11", "shrink-0");
  });

  // FAILURE CAUGHT: a wrapper (row, spacer) put back between the name block
  // and the chip — with or without the business line — which is what let
  // the button's height in between them.
  it.each([
    ["a solo Pro", undefined],
    ["a team Pro", "Sparkle Home"],
  ])("puts the chip straight after the name block for %s", (_label, businessName) => {
    render(<ProTrustCard {...solo} businessName={businessName} phoneNumber="+919876500001" />);
    const nameBlock = screen.getByRole("heading", { name: "Rohan Kumar" }).parentElement;
    expect(screen.getByText("New pro").previousElementSibling).toBe(nameBlock);
    expect(nameBlock?.querySelector("a, button")).toBeNull();
  });
});
