import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, Loader2, MapPin, Navigation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { MapPicker } from "@/components/MapPicker";
import { addressForDisplay } from "@/lib/geocode-result";
import { isNativeLocation } from "@/lib/geolocation";
import { useProviderProfile, useUpdateServiceArea } from "@/hooks/useApi";
import { markLocationConfirmed } from "@/lib/location-gate";
import { GATE_START_KEY } from "@/components/LocationGateHost";
import { errorText } from "@/i18n/errors";
import { useT } from "@/i18n/LanguageProvider";

/**
 * A starting point handed over by the location gate's Enable (SVC-515).
 *
 * The gate used to save its coarse fix straight into the service area; now it
 * opens this screen on it and the provider confirms with Save. The gate gets
 * here with a full page load (see `ProviderLocationGate`), which no router
 * state survives, so the point travels in sessionStorage.
 *
 * Not in the URL: a provider's position is often their home, and a URL is
 * recorded wherever the page is — error reports (Sentry keeps the query
 * string), history, logs. The slot is read once and deleted on mount, so a
 * reload or a later visit opens the screen as it always has.
 *
 * Only a fresh, usable point gets through: written within the last
 * `GATE_START_MAX_AGE_MS`, both coordinates finite, in range, and not 0,0
 * (what a coerced null looks like). Anything else is ignored. Even a valid
 * point is only where the pin starts — nothing is saved without Save.
 */
const GATE_START_MAX_AGE_MS = 2 * 60 * 1000;

function readGateStart(now: number): { lat: number; lng: number } | null {
  try {
    const raw = window.sessionStorage.getItem(GATE_START_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { lat?: unknown; lng?: unknown; from?: unknown; at?: unknown };
    const lat = typeof v.lat === "number" ? v.lat : NaN;
    const lng = typeof v.lng === "number" ? v.lng : NaN;
    const at = typeof v.at === "number" ? v.at : NaN;
    const usable =
      v.from === "gate" &&
      Number.isFinite(at) &&
      now - at >= 0 &&
      now - at <= GATE_START_MAX_AGE_MS &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180 &&
      (lat !== 0 || lng !== 0);
    return usable ? { lat, lng } : null;
  } catch {
    // Storage blocked or the value is not JSON: open as if sent from Profile.
    return null;
  }
}

function clearGateStart(): void {
  try {
    window.sessionStorage.removeItem(GATE_START_KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}

export const Route = createFileRoute("/provider/location")({
  component: ProviderLocationPage,
});

/**
 * Provider → Location (SVC-279).
 *
 * ## Why this screen has to exist
 *
 * The service area was captured once, in step 3 of onboarding, and never again.
 * `__root.tsx` only forces a provider back through onboarding while their name
 * is missing or KYC is still pending — so once KYC is submitted the only screen
 * that can set a service area becomes unreachable. A provider who moves, or who
 * onboarded before SVC-257 shipped, had no route to fix it.
 *
 * `ServiceAreaStep`'s own copy already promised this screen: *"You can change it
 * any time from your profile."* It has never existed until now.
 *
 * ## Why getting it wrong is expensive
 *
 * The dispatch geo-fence needs `service_area_center`, and a NULL centre matches
 * no booking at all — however online the provider is, however many services they
 * subscribe to. The failure is completely silent from their side: no error, no
 * empty state, just no work. That is why this screen says plainly when no area
 * is set rather than rendering an innocuous empty map.
 *
 * ## The map is the point, not decoration
 *
 * A pair of coordinates (`18.5204, 73.8567`) is accurate and tells a provider
 * nothing. AC3 asks for the location *on a map*, and seeing the pin sit over a
 * recognisable street is the only way someone can confirm the area is right
 * before saving.
 */
function ProviderLocationPage() {
  const { data: profile, isLoading, isError } = useProviderProfile();
  const updateServiceArea = useUpdateServiceArea();
  const navigate = useNavigate();
  const { t, lang } = useT("provider");
  // Read once per mount. Read here and deleted in the effect below, not both
  // in the initializer: StrictMode runs initializers twice in development, and
  // a read-and-delete would hand the second run nothing.
  const [start] = useState(() => readGateStart(Date.now()));
  useEffect(() => {
    clearGateStart();
  }, []);
  const fromGate = start !== null;
  const hasStart = start !== null;
  // Where Back and a save lead. From the gate, back to where it stood — the
  // consumer gate's confirm sheet closes back over its screen the same way.
  const exitTo = fromGate ? "/provider" : "/provider/profile";

  // Null until the provider picks somewhere in this session; the saved centre
  // is read from `profile` so the map can open on it. A gate start point is a
  // pick already made (SVC-515): it opens the map there, reads "New centre",
  // and enables Save — but stays a proposal until Save is pressed.
  const [picked, setPicked] = useState<{ lat: number; lng: number; address: string } | null>(() =>
    start ? { lat: start.lat, lng: start.lng, address: t("location.currentLocation") } : null,
  );
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  // True once the provider has actually dragged the pin. Distinguishes a real
  // choice from MapPicker's mount-time report of its own default centre.
  const userMoved = useRef(false);

  const savedLat = profile?.service_area_lat ?? null;
  const savedLng = profile?.service_area_lng ?? null;
  const hasSavedArea = savedLat !== null && savedLng !== null;

  // The value being edited, falling back to what is stored. `radiusKm` stays
  // null until touched so a provider who only moves the pin keeps their radius.
  const effectiveRadius = radiusKm ?? profile?.service_area_radius_km ?? 10;
  const lat = picked?.lat ?? savedLat;
  const lng = picked?.lng ?? savedLng;

  // MapPicker reverse-geocodes on mount and reports the result, so `picked` is
  // set even when the provider has touched nothing. Comparing against the saved
  // centre is what actually answers "did they move it" — labelling an untouched
  // centre "New centre" tells them they changed something they didn't.
  // Rounded to ~1m: the map hands back more precision than it was given, so an
  // exact comparison is never equal.
  const hasMoved =
    picked !== null &&
    (savedLat === null ||
      savedLng === null ||
      Math.abs(picked.lat - savedLat) > 1e-5 ||
      Math.abs(picked.lng - savedLng) > 1e-5);

  const useCurrentLocation = () => {
    if (!("geolocation" in navigator)) {
      toast.error(t("location.noGeolocation"));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        userMoved.current = true;
        setPicked({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          address: t("location.currentLocation"),
        });
      },
      (err) => {
        setLocating(false);
        // Code 1 is a denial, which on Android is one-shot — the OS will not
        // ask again, so say where to fix it rather than inviting a retry that
        // resolves instantly with the same answer.
        //
        // The browser collapses two causes into that one code (SVC-318): a
        // switched-off OS toggle rejects with PERMISSION_DENIED exactly as a
        // refusal does, so on web the copy names both rather than picking the
        // wrong settings screen.
        toast.error(
          err.code === 1
            ? isNativeLocation()
              ? t("location.deniedNative")
              : t("location.deniedWeb")
            : t("location.failed"),
        );
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  };

  const save = async () => {
    if (lat === null || lng === null) {
      toast.error(t("location.pickFirst"));
      return;
    }
    try {
      await updateServiceArea.mutateAsync({
        service_area_lat: lat,
        service_area_lng: lng,
        service_area_radius_km: effectiveRadius,
      });
      toast.success(t("location.saved"));
      // The provider has set their area, so the launch gate has its answer —
      // without this, the gate's resolve-once verdict could put it straight
      // back up over a provider who just saved (SVC-515).
      markLocationConfirmed();
      // Replace from the gate: Back should not reopen the editor on the
      // proposal that was just saved.
      navigate(fromGate ? { to: "/provider", replace: true } : { to: "/provider/profile" });
    } catch (e) {
      toast.error(errorText(e, t("location.saveFailed"), lang));
    }
  };

  return (
    <div className="min-h-screen pb-24">
      <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-card px-4">
        <Link
          to={exitTo}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary"
          aria-label={t("location.back")}
        >
          <ChevronLeft className="h-4 w-4 text-foreground" />
        </Link>
        <h1 className="text-base font-semibold text-foreground">{t("location.title")}</h1>
      </div>

      {isLoading ? (
        <div className="space-y-3 p-4">
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : isError ? (
        <p className="p-4 text-sm text-muted-foreground">{t("location.loadFailed")}</p>
      ) : (
        <div className="space-y-5 p-4">
          {/* Said out loud because the consequence is invisible: no centre means
              the geo-fence excludes this provider from every broadcast, and
              nothing else in the app would tell them. */}
          {!hasSavedArea && !hasMoved && (
            <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              {t("location.noArea")}
            </p>
          )}

          <div className="overflow-hidden rounded-xl border border-border">
            <div className="h-64">
              <MapPicker
                initialCenter={lat !== null && lng !== null ? [lat, lng] : null}
                onLocationSelected={(pickedLat, pickedLng, address) => {
                  // MapPicker reverse-geocodes on mount and reports whatever it
                  // opened on — including its own Bangalore fallback when this
                  // provider has no saved centre. Accepting that would enable
                  // Save and let one tap move their service area 800km, so the
                  // first report is only taken when it tells us something we
                  // did not already know.
                  //
                  // A gate start point is the exception (SVC-515): the map
                  // opened on the provider's own fix, so its report is that
                  // fix's address, not a fallback.
                  if (!hasSavedArea && !userMoved.current && !hasStart) return;
                  setPicked({ lat: pickedLat, lng: pickedLng, address });
                }}
                onUserMoved={() => {
                  userMoved.current = true;
                }}
              />
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            onClick={useCurrentLocation}
            disabled={locating}
            className="w-full justify-start gap-2"
          >
            {locating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Navigation className="h-4 w-4" />
            )}
            {locating ? t("location.locating") : t("location.useCurrent")}
          </Button>

          {lat !== null && lng !== null && (
            <div className="flex items-start gap-2 rounded-lg bg-secondary/50 p-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {hasMoved ? t("location.newCentre") : t("location.yourCentre")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {picked
                    ? addressForDisplay(picked.address, lang)
                    : `${lat.toFixed(4)}, ${lng.toFixed(4)}`}
                </p>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="radius">{t("location.travel")}</Label>
              <span className="text-sm font-medium text-foreground">
                {t("location.km", { km: effectiveRadius })}
              </span>
            </div>
            <input
              id="radius"
              type="range"
              min={1}
              max={50}
              step={1}
              value={effectiveRadius}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="w-full accent-primary"
            />
            <p className="text-xs text-muted-foreground">{t("location.outside")}</p>
          </div>

          {/* Inline, not a fixed footer. `__root.tsx` renders BottomNav over
              every provider route, so anything pinned to bottom-0 sits behind
              it — which made this button unreachable on a real device even
              though it rendered fine in tests. provider/payout flows its
              actions the same way for the same reason. */}
          <Button
            className="w-full"
            disabled={updateServiceArea.isPending || lat === null || lng === null}
            onClick={save}
          >
            {updateServiceArea.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              t("location.save")
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
