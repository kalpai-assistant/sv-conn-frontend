/**
 * The pincode where the device is, for the onboarding earnings card (SVC-507).
 *
 * The backend reads a city from the pincode's prefix (e.g. 560 → Bangalore),
 * so only the first digits have to be right. That matters: Google's reverse
 * geocode can name a neighbouring pincode (a Kharadi pin reads 411001, not
 * 411014; see `withoutPinCode` in geocode-result.ts), but the prefix holds.
 *
 * Every failure is `null`: permission denied, location off, a timeout, no
 * Maps key, Google naming no postal code. The card then shows its placeholder.
 * It is called from a tap (the services step's Continue), since asking for
 * location may raise the OS prompt, which SVC-281 allows only on a gesture.
 */
import { requestLocation } from "@/lib/geolocation";
import { reverseGeocode } from "@/lib/google-maps";

const PINCODE = /^[0-9]{6}$/;

/** The 6-digit `postal_code` among Google's address components, if any. */
export function pincodeFromComponents(
  components: ReadonlyArray<{ long_name: string; types: readonly string[] }>,
): string | null {
  const postal = components.find((c) => c.types.includes("postal_code"));
  const code = postal?.long_name.replace(/\s/g, "") ?? "";
  return PINCODE.test(code) ? code : null;
}

export async function devicePincode(timeoutMs = 8000): Promise<string | null> {
  try {
    const located = await requestLocation(timeoutMs);
    if (!located.ok || !located.coords) return null;
    const result = await reverseGeocode(located.coords.lat, located.coords.lng);
    return result ? pincodeFromComponents(result.components) : null;
  } catch {
    return null;
  }
}
