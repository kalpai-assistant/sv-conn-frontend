/**
 * The Places search overlay on the map step (SVC-284).
 *
 * Covers the two things that would silently break the address flow if wrong:
 *   * A pick has to arrive at `onPick` fully resolved — `placeDetails` returns
 *     the coordinates the map needs to fly to, so a search-bar that only
 *     fires the primary text would drop the pin at the wrong place.
 *   * The suggestion list has to survive the input's blur long enough for the
 *     click to register. Without the `onMouseDown` preventDefault, the blur
 *     closes the dropdown before the click hits — measured on iOS + Android.
 *
 * Google Maps calls are stubbed at the module boundary; nothing here talks to
 * the real SDK.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { createAutocompleteSession, queryPlaces, placeDetails } = vi.hoisted(() => ({
  createAutocompleteSession: vi.fn(),
  queryPlaces: vi.fn(),
  placeDetails: vi.fn(),
}));
vi.mock("@/lib/google-maps", () => ({
  createAutocompleteSession,
  queryPlaces,
  placeDetails,
}));

import { PlacesSearchBar } from "@/components/PlacesSearchBar";

/** A stand-in session token — the shape does not matter to the tests. */
const TOKEN = { session: "t-1" } as unknown as google.maps.places.AutocompleteSessionToken;

beforeEach(() => {
  vi.clearAllMocks();
  createAutocompleteSession.mockResolvedValue(TOKEN);
  queryPlaces.mockResolvedValue([]);
  placeDetails.mockResolvedValue(null);
});

describe("suggestions", () => {
  it("queries Google after the user has typed something", async () => {
    queryPlaces.mockResolvedValue([
      { placeId: "p1", primaryText: "Kharadi", secondaryText: "Pune, Maharashtra" },
    ]);
    const user = userEvent.setup();

    render(<PlacesSearchBar onPick={vi.fn()} />);
    await user.type(screen.getByRole("combobox"), "Kharadi");

    await waitFor(() => expect(queryPlaces).toHaveBeenCalled());
    // Debounced, so only the final query is what matters — but each keystroke
    // is separately allowed. Assert the last call has the full string.
    const lastCall = queryPlaces.mock.calls.at(-1);
    expect(lastCall?.[0]).toBe("Kharadi");
    expect(lastCall?.[1]).toBe(TOKEN);
  });

  it("renders the returned predictions as options", async () => {
    queryPlaces.mockResolvedValue([
      { placeId: "p1", primaryText: "Kharadi", secondaryText: "Pune, Maharashtra" },
      { placeId: "p2", primaryText: "Kharadi Chowk", secondaryText: "Pune, Maharashtra" },
    ]);
    const user = userEvent.setup();

    render(<PlacesSearchBar onPick={vi.fn()} />);
    await user.type(screen.getByRole("combobox"), "Kharadi");

    expect(await screen.findByText("Kharadi")).toBeInTheDocument();
    expect(await screen.findByText("Kharadi Chowk")).toBeInTheDocument();
  });
});

describe("picking a suggestion", () => {
  it("calls placeDetails with the same session token, and fires onPick", async () => {
    queryPlaces.mockResolvedValue([
      { placeId: "p1", primaryText: "Kharadi", secondaryText: "Pune, Maharashtra" },
    ]);
    placeDetails.mockResolvedValue({
      lat: 18.5541343,
      lng: 73.9351687,
      formattedAddress: "Kharadi, Pune, Maharashtra 411014, India",
      components: [],
    });
    const onPick = vi.fn();
    const user = userEvent.setup();

    render(<PlacesSearchBar onPick={onPick} />);
    await user.type(screen.getByRole("combobox"), "Kharadi");
    const suggestion = await screen.findByText("Kharadi");
    await user.click(suggestion);

    await waitFor(() => expect(placeDetails).toHaveBeenCalledWith("p1", TOKEN));
    expect(onPick).toHaveBeenCalledWith(
      expect.objectContaining({
        lat: 18.5541343,
        lng: 73.9351687,
        formattedAddress: expect.stringContaining("Kharadi"),
      }),
    );
  });

  it("starts a fresh session so the next search is billed separately", async () => {
    // Google prices from open-session to first pick as one autocomplete
    // charge. Reusing the same token for the next search would fold two
    // sessions into one bill on their side but is not the shape they support
    // — this asserts we ask for a new one.
    queryPlaces.mockResolvedValue([
      { placeId: "p1", primaryText: "Kharadi", secondaryText: "Pune" },
    ]);
    placeDetails.mockResolvedValue({
      lat: 0,
      lng: 0,
      formattedAddress: "somewhere",
      components: [],
    });
    const user = userEvent.setup();

    render(<PlacesSearchBar onPick={vi.fn()} />);
    // First call is on mount.
    await waitFor(() => expect(createAutocompleteSession).toHaveBeenCalledTimes(1));

    await user.type(screen.getByRole("combobox"), "Kharadi");
    await user.click(await screen.findByText("Kharadi"));

    await waitFor(() => expect(createAutocompleteSession).toHaveBeenCalledTimes(2));
  });
});

/** The SVC-510 hint. English, because a component rendered alone is English. */
const UNAVAILABLE = "Search unavailable — drag the pin";

describe("when the SDK cannot be reached", () => {
  it("renders when the session load fails, and typing says search is unavailable", async () => {
    // FAILURE CAUGHT: a missing key or offline SDK leaving the user typing into
    // a box that can never answer, with no hint that dragging the pin is the
    // way forward. The input must still render: the map's drag/locate-me paths
    // do not depend on this component.
    createAutocompleteSession.mockRejectedValue(new Error("no key"));
    const user = userEvent.setup();

    expect(() => render(<PlacesSearchBar onPick={vi.fn()} />)).not.toThrow();
    expect(screen.getByRole("combobox")).toBeInTheDocument();

    await user.type(screen.getByRole("combobox"), "Kharadi");

    expect(await screen.findByText(UNAVAILABLE)).toBeInTheDocument();
    expect(queryPlaces).not.toHaveBeenCalled();
  });
});

describe("when Google refuses (SVC-510)", () => {
  it("a failing Places query shows 'Search unavailable — drag the pin'", async () => {
    // FAILURE CAUGHT: the error swallowed into an empty list again. That is how
    // the legacy REQUEST_DENIED went unseen from SVC-284 to SVC-510 (AC4).
    queryPlaces.mockRejectedValue(new Error("REQUEST_DENIED"));
    const user = userEvent.setup();

    render(<PlacesSearchBar onPick={vi.fn()} />);
    await user.type(screen.getByRole("combobox"), "Kharadi");

    const hint = await screen.findByText(UNAVAILABLE);
    expect(hint.closest("[role=status]")).not.toBeNull();
  });

  it("a failing pick shows the same message, and it stays", async () => {
    // FAILURE CAUGHT: a tapped suggestion that silently does nothing when the
    // details call fails, so the user taps again and again. Also: the pick
    // rewriting the input to the suggestion's text, whose fresh (successful)
    // query then clears the hint ~200ms after it appeared. The typed text
    // differs from the suggestion's, as it does in real use.
    queryPlaces.mockResolvedValue([
      { placeId: "p1", primaryText: "Kharadi", secondaryText: "Pune" },
    ]);
    placeDetails.mockRejectedValue(new Error("denied"));
    const onPick = vi.fn();
    const user = userEvent.setup();

    render(<PlacesSearchBar onPick={onPick} />);
    await user.type(screen.getByRole("combobox"), "Khar");
    await user.click(await screen.findByText("Kharadi"));

    expect(await screen.findByText(UNAVAILABLE)).toBeInTheDocument();
    // Past the 200ms debounce: a re-query would have run and cleared it.
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(screen.getByText(UNAVAILABLE)).toBeInTheDocument();
    expect(onPick).not.toHaveBeenCalled();
  });

  it("the message clears when the next query succeeds", async () => {
    // FAILURE CAUGHT: a sticky error, so one network blip keeps telling the
    // user search is down while suggestions are working again.
    queryPlaces.mockImplementation(async (input: string) => {
      if (input === "Kh") throw new Error("blip");
      return [{ placeId: "p1", primaryText: "Kharadi", secondaryText: "Pune" }];
    });
    const user = userEvent.setup();

    render(<PlacesSearchBar onPick={vi.fn()} />);
    await user.type(screen.getByRole("combobox"), "Kh");
    expect(await screen.findByText(UNAVAILABLE)).toBeInTheDocument();

    await user.type(screen.getByRole("combobox"), "aradi");

    expect(await screen.findByText("Kharadi")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(UNAVAILABLE)).not.toBeInTheDocument());
  });
});
