/**
 * Where an address map should open (SVC-281).
 *
 * `MapPicker` opens on a hardcoded constant — MG Road, Bangalore. For a user
 * anywhere else that is a map of the wrong city with no explanation: verified
 * on device, a consumer in Pune tapping "Add New Address" lands ~840km away.
 * The only escape is noticing the small locate-me button, and anyone who
 * misses it either scrolls across India or confirms a pin somewhere they have
 * never been.
 *
 * ## The order, and why
 *
 * 1. **Current position, but only if permission is already granted.** Queried
 *    through the Permissions API precisely so that *no prompt fires* — asking
 *    on mount is the thing `LocationBar` deliberately avoids, because a
 *    permission request the user did not initiate has a much lower grant rate,
 *    and on Android a denial is one-shot. This reads existing state; it never
 *    creates a decision point. In the app the state comes from the native
 *    plugin instead, because the WebView's answer is wrong there (SVC-510).
 * 2. **A saved address.** Someone with an address in Pune is far likelier to be
 *    adding another one in Pune than in Bangalore, and this needs no permission
 *    at all. Enabled by #157, which made `AddressResponse` return the pin it had
 *    been storing write-only.
 * 3. **The constant**, last — and the caller is told, so the UI can say which
 *    city it is showing instead of pretending it knows. With sources 1 and 2 in
 *    place this is reached only by someone with no permission *and* no saved
 *    address, where we genuinely do not know where they are.
 *
 * Every step is best-effort. The Permissions API is absent on some Android
 * WebViews and throws on others, and geolocation can time out. Any failure
 * falls through rather than blocking the map from rendering.
 */
import { useEffect, useState } from "react";
import { useSelectedAddress } from "@/hooks/useSelectedAddress";
import { isNativeLocation, peekCurrentPosition, peekLocationPermission } from "@/lib/geolocation";
import { usableFix } from "@/lib/tile-location";

/** MapPicker's own fallback. Duplicated deliberately — see `source: "fallback"`. */
const FALLBACK: [number, number] = [12.9716, 77.5946];
const FALLBACK_LABEL = "Bangalore";

/** How long to wait for a fix before giving up and using the next source. */
const POSITION_TIMEOUT_MS = 8_000;

export interface MapOpeningCentre {
  /** Null while still resolving — callers should not mount the map yet. */
  centre: [number, number] | null;
  /** Which source won, so the UI can be honest about a fallback. */
  source: "position" | "saved-address" | "fallback" | null;
  /** Human name for the fallback, for copy like "Showing Bangalore". */
  fallbackLabel: string;
}

/**
 * The Android/iOS app's version of the check below (SVC-510).
 *
 * In the app, `navigator.permissions.query` answers for the WebView, not the
 * app: on Android it says "prompt" even with the app's permission granted
 * (reproduced on device, SVC-507 smoke), so the map opened on Bangalore for
 * everyone. The app's own permission is read through the native plugin
 * instead — `peekLocationPermission` only reads it, never requests.
 *
 * With it granted, `peekCurrentPosition` shows no dialog. If that fix fails
 * (indoors, a GPS timeout), the coarse fix taken at launch is reused while it
 * is fresh (`usableFix`, SVC-415). Anything but "granted" makes no position
 * call at all.
 */
async function nativePositionIfAlreadyAllowed(): Promise<[number, number] | null> {
  if ((await peekLocationPermission()) !== "granted") return null;
  const position = await peekCurrentPosition(POSITION_TIMEOUT_MS);
  if (position) return [position.lat, position.lng];
  const launch = usableFix(Date.now());
  return launch ? [launch.lat, launch.lng] : null;
}

/**
 * Read the current position **only if permission is already granted**.
 *
 * Returns null rather than prompting. `navigator.permissions` is missing on
 * some Android WebViews and throws on others, so both are treated as "we do
 * not know" — which correctly means "do not ask".
 */
async function positionIfAlreadyAllowed(): Promise<[number, number] | null> {
  if (isNativeLocation()) return nativePositionIfAlreadyAllowed();
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) return null;

  try {
    const permissions = navigator.permissions;
    if (!permissions?.query) return null;
    const status = await permissions.query({ name: "geolocation" as PermissionName });
    // "prompt" is a no: acting on it would fire the OS dialog unbidden.
    if (status.state !== "granted") return null;
  } catch {
    return null;
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve([pos.coords.latitude, pos.coords.longitude]),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: POSITION_TIMEOUT_MS, maximumAge: 60_000 },
    );
  });
}

export function useMapOpeningCentre(): MapOpeningCentre {
  const { selected } = useSelectedAddress();
  const [resolved, setResolved] = useState<MapOpeningCentre>({
    centre: null,
    source: null,
    fallbackLabel: FALLBACK_LABEL,
  });

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const position = await positionIfAlreadyAllowed();
      if (cancelled) return;
      if (position) {
        setResolved({ centre: position, source: "position", fallbackLabel: FALLBACK_LABEL });
        return;
      }

      // 0,0 is the Gulf of Guinea and is what a pin-less address decodes to if
      // anyone coerces null. Treat it as "no pin" rather than a location.
      if (
        selected &&
        typeof selected.lat === "number" &&
        typeof selected.lng === "number" &&
        (selected.lat !== 0 || selected.lng !== 0)
      ) {
        setResolved({
          centre: [selected.lat, selected.lng],
          source: "saved-address",
          fallbackLabel: FALLBACK_LABEL,
        });
        return;
      }

      setResolved({ centre: FALLBACK, source: "fallback", fallbackLabel: FALLBACK_LABEL });
    })();

    return () => {
      cancelled = true;
    };
    // Resolved once per mount: re-running as the address list loads would move
    // the map under a user who has already started dragging the pin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return resolved;
}
