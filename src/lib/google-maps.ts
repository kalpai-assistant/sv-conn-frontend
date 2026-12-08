/**
 * Google Maps SDK access (SVC-284).
 *
 * One loader for the whole app: every reverse geocode, autocomplete query and
 * place-details lookup goes through this module. That keeps a single Google
 * Maps script tag in the page and the API key in one place, and it lets
 * callers stay declarative — `reverseGeocode(lat, lng)` reads the same in a
 * component as in a hook.
 *
 * ## What replaced Nominatim, and why
 *
 * OpenStreetMap's reverse geocoder returned wrong PIN codes for Pune
 * localities — Kharadi came back as 411001 (Pune GPO, ~8km away) at every
 * zoom, because Nominatim resolves the postcode against the municipal
 * boundary rather than the locality. See SVC-284's ticket for the measured
 * device output.
 *
 * Google's `Geocoder` returns structured `address_components`, which is what
 * fixes the second half of that ticket too: `localityFromComponents` reads
 * `sublocality_level_1` directly instead of parsing a comma-separated string
 * at a fixed index and drawing "Pune" for a Kharadi address.
 *
 * ## Cost shape
 *
 * Reverse geocoding is billed per call (a few thousand a day fits inside the
 * free credit at beta scale). Autocomplete is billed *per session* — one bill
 * covers every keystroke plus the final place-details lookup, provided the
 * same `AutocompleteSessionToken` is passed to both. `createAutocompleteSession`
 * returns a fresh token; callers hold it from the first keystroke to the pick
 * and then discard it.
 *
 * ## Failure mode
 *
 * The SDK loads asynchronously the first time it is needed. A missing key
 * (empty `VITE_GOOGLE_MAPS_BROWSER_API_KEY`) throws before the network call,
 * and every exported function surfaces that as a thrown error rather than a
 * silent `null` — the caller is the right layer to decide whether to fall
 * back to a "move the pin" prompt or a toast.
 *
 * ## Loader API note
 *
 * v2 of `@googlemaps/js-api-loader` deprecated the `new Loader().load()` shape
 * in favour of `setOptions()` + `importLibrary()`. The old class is still in
 * the package for back-compat but its type declaration no longer includes
 * `.load()`, so this module uses the modern API — one `setOptions` on first
 * touch, then per-call `importLibrary`. Both share the same underlying script
 * tag; there is no duplicate load.
 */

import { importLibrary, setOptions } from "@googlemaps/js-api-loader";

const API_KEY = import.meta.env.VITE_GOOGLE_MAPS_BROWSER_API_KEY as string | undefined;

let configured = false;

function configureOnce(): void {
  if (configured) return;
  if (!API_KEY) {
    throw new Error("VITE_GOOGLE_MAPS_BROWSER_API_KEY is not set — see .env.example");
  }
  setOptions({
    key: API_KEY,
    v: "weekly",
    libraries: ["places", "geocoding"],
  });
  configured = true;
}

export interface ReverseGeocodeResult {
  /** The one-line address Google would show on a marker's info window. */
  formattedAddress: string;
  /** Structured parts, in whatever order Google returns them. */
  components: google.maps.GeocoderAddressComponent[];
}

/**
 * Turn `(lat, lng)` into the address Google puts there.
 *
 * Returns `null` when Google has no result for the point (mid-ocean, an
 * unmapped area). Throws on network failure or a missing key — the caller
 * decides whether that is a "move the pin" state or a toast.
 */
export async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<ReverseGeocodeResult | null> {
  configureOnce();
  const { Geocoder } = await importLibrary("geocoding");
  const geocoder = new Geocoder();
  const { results } = await geocoder.geocode({ location: { lat, lng } });
  const first = results?.[0];
  if (!first) return null;
  return {
    formattedAddress: first.formatted_address,
    components: first.address_components,
  };
}

export interface PlacePrediction {
  placeId: string;
  /** Big line — usually the place name or street. */
  primaryText: string;
  /** Small line under it — usually the city/state. */
  secondaryText: string;
}

/**
 * Open a billing session.
 *
 * The token is passed to every `queryPlaces` call and to the final
 * `placeDetails` lookup. Google prices that whole chain as one autocomplete
 * session; without a session token each autocomplete request is billed
 * separately. Discarded after a successful pick — start a new session for the
 * next search.
 */
export async function createAutocompleteSession(): Promise<google.maps.places.AutocompleteSessionToken> {
  configureOnce();
  const { AutocompleteSessionToken } = await importLibrary("places");
  return new AutocompleteSessionToken();
}

/**
 * The raw predictions each session has shown, by place id (SVC-510).
 *
 * Places API (New) carries the session token from the autocomplete call to the
 * details call only through `PlacePrediction.toPlace()`: a `Place` built from
 * a bare id has no token option, so its `fetchFields` is billed on its own.
 * `PlacePrediction` (the exported shape) stays plain data, so the SDK objects
 * are kept here, keyed by the token they belong to. A WeakMap lets a discarded
 * session's predictions be collected with its token.
 */
const sessionPredictions = new WeakMap<
  google.maps.places.AutocompleteSessionToken,
  Map<string, google.maps.places.PlacePrediction>
>();

/**
 * Suggestions for what the user is typing.
 *
 * Places API (New) — `AutocompleteSuggestion.fetchAutocompleteSuggestions`.
 * The legacy `AutocompleteService` is refused (REQUEST_DENIED) on our GCP
 * project, which has only the New API enabled (SVC-510). A refusal rejects;
 * the caller shows it rather than an empty list.
 *
 * India-restricted (`includedRegionCodes: ["in"]`) because Eazyserv only
 * operates here — "Bangalore" should not offer Bangalore, USA and Bengaluru
 * together, and unrestricted results include both.
 */
export async function queryPlaces(
  input: string,
  sessionToken: google.maps.places.AutocompleteSessionToken,
): Promise<PlacePrediction[]> {
  const trimmed = input.trim();
  if (!trimmed) return [];
  configureOnce();
  const { AutocompleteSuggestion } = await importLibrary("places");
  const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input: trimmed,
    sessionToken,
    includedRegionCodes: ["in"],
  });

  let known = sessionPredictions.get(sessionToken);
  if (!known) {
    known = new Map();
    sessionPredictions.set(sessionToken, known);
  }
  const results: PlacePrediction[] = [];
  for (const { placePrediction } of suggestions) {
    // A query prediction ("restaurants near…") has no place to pick.
    if (!placePrediction) continue;
    known.set(placePrediction.placeId, placePrediction);
    results.push({
      placeId: placePrediction.placeId,
      primaryText: placePrediction.mainText?.text ?? placePrediction.text.text,
      secondaryText: placePrediction.secondaryText?.text ?? "",
    });
  }
  return results;
}

export interface PlaceDetails {
  lat: number;
  lng: number;
  formattedAddress: string;
  components: google.maps.GeocoderAddressComponent[];
}

/**
 * The fields `placeDetails` asks for. The CI probe ("Verify Google Maps APIs
 * are live" in deploy-app / release-apk / release-aab) sends the same list as
 * its `X-Goog-FieldMask`, so a green probe means this call works — keep them
 * in step.
 */
const DETAILS_FIELDS = ["location", "formattedAddress", "addressComponents"];

/**
 * Resolve a `placeId` into a location and address components.
 *
 * Goes through the session's own prediction (`toPlace()`) so the pick closes
 * the billed session; an id this session never showed still resolves, via
 * `new Place({ id })`, just outside the session. Returns `null` when Google
 * has no location for the place; rejects when the request fails.
 */
export async function placeDetails(
  placeId: string,
  sessionToken: google.maps.places.AutocompleteSessionToken,
): Promise<PlaceDetails | null> {
  configureOnce();
  const { Place } = await importLibrary("places");
  const prediction = sessionPredictions.get(sessionToken)?.get(placeId);
  const place = prediction ? prediction.toPlace() : new Place({ id: placeId });
  const { place: fetched } = await place.fetchFields({ fields: DETAILS_FIELDS });
  const location = fetched.location;
  if (!location) return null;
  return {
    lat: location.lat(),
    lng: location.lng(),
    formattedAddress: fetched.formattedAddress ?? "",
    // Kept in the Geocoder shape the rest of the app reads.
    components: (fetched.addressComponents ?? []).map((c) => ({
      long_name: c.longText ?? "",
      short_name: c.shortText ?? "",
      types: c.types,
    })),
  };
}
