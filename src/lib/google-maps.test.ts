/**
 * Address search against Google (SVC-510).
 *
 * Search returned nothing in every build from SVC-284 to SVC-510 because the
 * code called the legacy Places classes (`AutocompleteService`,
 * `PlacesService`), which Google refuses with REQUEST_DENIED on a project
 * that has only Places API (New) enabled. Nobody saw it, because the UI
 * swallowed the error and the CI probe tested the New API instead.
 *
 * These tests pin the module to the New API at the SDK boundary. The fake
 * `places` library below has **no** legacy classes, so a regression to them
 * fails here rather than in production.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { importLibrary, setOptions, fetchAutocompleteSuggestions, placeConstructed } = vi.hoisted(
  () => ({
    importLibrary: vi.fn(),
    setOptions: vi.fn(),
    fetchAutocompleteSuggestions: vi.fn(),
    placeConstructed: vi.fn(),
  }),
);
vi.mock("@googlemaps/js-api-loader", () => ({ importLibrary, setOptions }));

class FakeSessionToken {}

/** What `fetchFields` resolves with: a Place whose requested fields are set. */
function fetchedPlace(overrides: Record<string, unknown> = {}) {
  return {
    location: { lat: () => 18.5541343, lng: () => 73.9351687 },
    formattedAddress: "Kharadi, Pune, Maharashtra 411014, India",
    addressComponents: [
      { longText: "Kharadi", shortText: "Kharadi", types: ["sublocality_level_1"] },
      { longText: "411014", shortText: "411014", types: ["postal_code"] },
    ],
    ...overrides,
  };
}

/** A `Place` stand-in whose `fetchFields` can be scripted per test. */
function fakePlace(fetchFields = vi.fn().mockResolvedValue({ place: fetchedPlace() })) {
  return { fetchFields };
}

/** The `new Place({ id })` path — recorded so tests can assert it was or was not taken. */
class FakePlace {
  fetchFields = vi.fn().mockResolvedValue({ place: fetchedPlace() });
  constructor(options: unknown) {
    placeConstructed(options);
  }
}

function suggestion(placeId: string, main: string, secondary: string | null, place = fakePlace()) {
  return {
    placePrediction: {
      placeId,
      mainText: { text: main },
      secondaryText: secondary === null ? null : { text: secondary },
      toPlace: vi.fn(() => place),
    },
  };
}

let gm: typeof import("@/lib/google-maps");

beforeAll(async () => {
  // The key is read at module load; without it every call throws before the SDK.
  vi.stubEnv("VITE_GOOGLE_MAPS_BROWSER_API_KEY", "test-key");
  gm = await import("@/lib/google-maps");
});

beforeEach(() => {
  vi.clearAllMocks();
  importLibrary.mockImplementation(async (name: string) => {
    if (name !== "places") throw new Error(`unexpected library ${name}`);
    // Deliberately no AutocompleteService / PlacesService: Google denies them.
    return {
      AutocompleteSessionToken: FakeSessionToken,
      AutocompleteSuggestion: { fetchAutocompleteSuggestions },
      Place: FakePlace,
    };
  });
});

describe("queryPlaces", () => {
  it("asks the new AutocompleteSuggestion API, India-only, with the session token", async () => {
    // FAILURE CAUGHT: a regression to legacy AutocompleteService (REQUEST_DENIED
    // in production, so search shows nothing), or the India restriction dropped
    // (so "Bangalore" offers places abroad).
    const token = new FakeSessionToken() as google.maps.places.AutocompleteSessionToken;
    fetchAutocompleteSuggestions.mockResolvedValue({
      suggestions: [
        suggestion("p1", "Kharadi", "Pune, Maharashtra"),
        suggestion("p2", "Kharadi Chowk", null),
        // A query prediction (no place) cannot be picked, so it is not listed.
        { queryPrediction: { text: { text: "kharadi restaurants" } } },
      ],
    });

    const results = await gm.queryPlaces("  Kharadi ", token);

    expect(fetchAutocompleteSuggestions).toHaveBeenCalledWith(
      expect.objectContaining({
        input: "Kharadi",
        sessionToken: token,
        includedRegionCodes: ["in"],
      }),
    );
    expect(results).toEqual([
      { placeId: "p1", primaryText: "Kharadi", secondaryText: "Pune, Maharashtra" },
      { placeId: "p2", primaryText: "Kharadi Chowk", secondaryText: "" },
    ]);
  });

  it("lets a refused request reject, so the search bar can say so", async () => {
    // FAILURE CAUGHT: the module turning Google's refusal into an empty list,
    // which is exactly how the legacy REQUEST_DENIED stayed invisible.
    const token = new FakeSessionToken() as google.maps.places.AutocompleteSessionToken;
    fetchAutocompleteSuggestions.mockRejectedValue(new Error("REQUEST_DENIED"));

    await expect(gm.queryPlaces("Kharadi", token)).rejects.toThrow("REQUEST_DENIED");
  });
});

describe("placeDetails", () => {
  it("resolves through the same session's prediction.toPlace() and fetches exactly the probe's fields", async () => {
    // FAILURE CAUGHT: details fetched via `new Place({ id })`, which carries no
    // session token, so every pick is billed as a separate request; or a field
    // list that drifts from the X-Goog-FieldMask the CI probe checks.
    const token = new FakeSessionToken() as google.maps.places.AutocompleteSessionToken;
    const place = fakePlace();
    const picked = suggestion("p1", "Kharadi", "Pune", place);
    fetchAutocompleteSuggestions.mockResolvedValue({ suggestions: [picked] });
    await gm.queryPlaces("Kharadi", token);

    const details = await gm.placeDetails("p1", token);

    expect(picked.placePrediction.toPlace).toHaveBeenCalledTimes(1);
    expect(placeConstructed).not.toHaveBeenCalled();
    expect(place.fetchFields).toHaveBeenCalledWith({
      fields: ["location", "formattedAddress", "addressComponents"],
    });
    expect(details).toEqual({
      lat: 18.5541343,
      lng: 73.9351687,
      formattedAddress: "Kharadi, Pune, Maharashtra 411014, India",
      components: [
        { long_name: "Kharadi", short_name: "Kharadi", types: ["sublocality_level_1"] },
        { long_name: "411014", short_name: "411014", types: ["postal_code"] },
      ],
    });
  });

  it("still resolves a place id it has no prediction for, via Place({ id })", async () => {
    // FAILURE CAUGHT: a pick crashing when the prediction is gone (a new session
    // token after a previous pick); the pin must still move.
    const token = new FakeSessionToken() as google.maps.places.AutocompleteSessionToken;

    const details = await gm.placeDetails("p9", token);

    expect(placeConstructed).toHaveBeenCalledWith({ id: "p9" });
    expect(details?.lat).toBe(18.5541343);
  });

  it("rejects when fetchFields fails, and returns null when Google has no location", async () => {
    // FAILURE CAUGHT: the module swallowing a details failure into null, so a
    // tapped suggestion silently does nothing; or a location-less place being
    // returned as (0, 0) / NaN and moving the pin into the sea.
    const token = new FakeSessionToken() as google.maps.places.AutocompleteSessionToken;
    fetchAutocompleteSuggestions.mockResolvedValue({
      suggestions: [
        suggestion(
          "bad",
          "Broken",
          null,
          fakePlace(vi.fn().mockRejectedValue(new Error("denied"))),
        ),
        suggestion(
          "empty",
          "Nowhere",
          null,
          fakePlace(vi.fn().mockResolvedValue({ place: fetchedPlace({ location: null }) })),
        ),
      ],
    });
    await gm.queryPlaces("x", token);

    await expect(gm.placeDetails("bad", token)).rejects.toThrow("denied");
    await expect(gm.placeDetails("empty", token)).resolves.toBeNull();
  });
});
