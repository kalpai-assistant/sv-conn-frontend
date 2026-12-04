/**
 * The device's pincode for the onboarding earnings card (SVC-507). Every
 * failure must be `null` (the card then shows its placeholder); nothing may
 * throw into onboarding.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const requestLocation = vi.fn();
const reverseGeocode = vi.fn();
vi.mock("@/lib/geolocation", () => ({ requestLocation: (ms: number) => requestLocation(ms) }));
vi.mock("@/lib/google-maps", () => ({
  reverseGeocode: (lat: number, lng: number) => reverseGeocode(lat, lng),
}));

import { devicePincode, pincodeFromComponents } from "./device-pincode";

const KHARADI = [
  { long_name: "Kharadi", types: ["sublocality", "political"] },
  { long_name: "Pune", types: ["locality", "political"] },
  { long_name: "411014", types: ["postal_code"] },
];

beforeEach(() => vi.clearAllMocks());

describe("pincodeFromComponents", () => {
  // Catches: reading the wrong component (a locality, a route number).
  it("reads the postal_code component", () => {
    expect(pincodeFromComponents(KHARADI)).toBe("411014");
  });

  // Catches: a partial or foreign postal code going to the backend, which
  // would answer 400 for anything but 6 digits.
  it("returns null for no postal code or one that isn't 6 digits", () => {
    expect(pincodeFromComponents(KHARADI.slice(0, 2))).toBeNull();
    expect(pincodeFromComponents([{ long_name: "SW1A 1AA", types: ["postal_code"] }])).toBeNull();
  });
});

describe("devicePincode", () => {
  it("geocodes the device position", async () => {
    requestLocation.mockResolvedValue({
      ok: true,
      failure: null,
      coords: { lat: 18.55, lng: 73.94 },
    });
    reverseGeocode.mockResolvedValue({ formattedAddress: "x", components: KHARADI });
    expect(await devicePincode()).toBe("411014");
    expect(reverseGeocode).toHaveBeenCalledWith(18.55, 73.94);
  });

  // Catches: a denied location throwing or hanging the earnings card instead
  // of falling back to the placeholder.
  it("is null when location is denied, without geocoding", async () => {
    requestLocation.mockResolvedValue({ ok: false, failure: "permission-denied", coords: null });
    expect(await devicePincode()).toBeNull();
    expect(reverseGeocode).not.toHaveBeenCalled();
  });

  // Catches: a Maps outage or a missing key surfacing as an error.
  it("is null when the geocoder throws or finds nothing", async () => {
    requestLocation.mockResolvedValue({ ok: true, failure: null, coords: { lat: 1, lng: 2 } });
    reverseGeocode.mockRejectedValueOnce(new Error("no key"));
    expect(await devicePincode()).toBeNull();
    reverseGeocode.mockResolvedValueOnce(null);
    expect(await devicePincode()).toBeNull();
  });
});
