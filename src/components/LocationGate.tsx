/**
 * "We can't find you" — shown only when that is actually true (SVC-281).
 *
 * ## When this appears
 *
 * Not on every launch. Only when `useLocationAvailability` reports that we
 * cannot locate the user — the OS location toggle is off, or permission is
 * off — or when they have nothing on file to fall back on. Someone with
 * location on and an address saved never sees it.
 *
 * The earlier build asked everyone, every launch, and that was the complaint
 * that produced this screen. It was also self-defeating: a daily prompt becomes
 * a reflex within a week, and a reflex cannot notice that the city is wrong.
 *
 * ## The copy names the actual problem
 *
 * "Location is off" covers three different situations with three different
 * remedies, and sending someone to the wrong one wastes their time:
 *
 *   device-off          the OS toggle. Enable cannot fix it; Settings can.
 *   permission-prompt   we have never asked. Enable fires the OS dialog.
 *   permission-denied   they refused. Android will not ask twice, so Enable
 *                       would silently do nothing — it is disabled and says why.
 *
 * That last one matters most. An enabled button that does nothing gets tapped
 * repeatedly, and the user concludes the app is broken.
 *
 * ## The web reads two of those differently (SVC-318)
 *
 * The browser has no device-wide toggle to report and no permission call of
 * its own, so two of the distinctions above collapse:
 *
 *   - `device-off` is unreachable. Measured on device: switching the OS
 *     toggle off makes Chrome report `permissions.query` as "prompt" and
 *     reject with PERMISSION_DENIED, identical to a refusal, even after an
 *     explicit grant. The copy for `permission-denied` therefore names both
 *     remedies on web rather than guessing at one.
 *   - `permission-denied` is not one-shot. The user changes it in the site's
 *     permission menu and returns to the same page, so Enable stays live
 *     there and reads "Retry"; disabling it would strand them.
 *
 * ## Three exits, and at least two never need permission
 *
 *   1. Enable / use my current location — the OS prompt fires here, on an
 *      explicit tap, which is the only place it should,
 *   2. tap a saved location — one tap, no permission, no map, no typing,
 *   3. enter it manually — a map picker, no permission involved.
 *
 * **(3) renders unconditionally, including when there are no saved locations.**
 * That is what makes a blocking screen safe: on Android a denial is one-shot,
 * so without a no-permission path a denied user would be locked out of the app
 * permanently. Any change that can hide it is the bug.
 */
import { useEffect, useState } from "react";
import { Check, Home, Loader2, MapPin, Navigation, Settings, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InUseBadge } from "@/components/InUseBadge";
import {
  enableDeviceLocation,
  isNativeLocation,
  peekBrowserPermission,
  peekLocationPermission,
  requestLocation,
} from "@/lib/geolocation";
import { MAP_PICKER_LOCATE_TIMEOUT_MS } from "@/lib/map-picker-timeouts";
import { canOpenAppSettings, openAppSettings } from "@/lib/open-app-settings";
import type { LocationBlockedReason } from "@/hooks/useLocationAvailability";
import { type Translate } from "@/i18n";
import { useT } from "@/i18n/LanguageProvider";

/** One place the user can pick without granting anything. */
export interface SavedLocation {
  id: string;
  /** What the row is called — a locality, not "Home". See localityFrom. */
  label: string;
  /** The address line under it, or a radius for a provider's service area. */
  full: string;
  /**
   * home | work | other — the address *type*, which `label` is not.
   *
   * `label` has been overwritten with the locality by the time it reaches
   * here, so the row could not tell a home from a workplace and drew a pin for
   * both. The Addresses screen drew a house. Same address, two icons, and the
   * user notices even when they cannot say what changed.
   *
   * Optional because the provider gate's single service-area row has no type —
   * it is a point on a map, not somewhere anyone lives.
   */
  kind?: string | null;
  /** True for the address a booking would use right now. Shown, never set here. */
  isSelected?: boolean;
}

/**
 * The user asked for this and is watching a spinner, so patience is expected —
 * unlike the launch check, this wait is one they chose. Shared with the picker
 * and the launch probe as `MAP_PICKER_LOCATE_TIMEOUT_MS` (SVC-357), so a future
 * refactor cannot drift one caller's bound away from the others. Was 20s
 * standalone; the shared value is 15s — see `lib/map-picker-timeouts.ts`.
 */
const LOCATE_TIMEOUT_MS = MAP_PICKER_LOCATE_TIMEOUT_MS;

/**
 * How many times to re-ask after a timeout.
 *
 * Only a timeout is retried, and only because a freshly-enabled GPS has not
 * acquired yet — measured on device, two consecutive reads immediately after
 * "Turn on" both timed out while the toggle was demonstrably on. The user is
 * watching a spinner they asked for, so waiting is expected; being told we
 * could not get their location when it plainly works is not.
 */
const LOCATE_RETRIES = 3;

export interface LocationGateProps {
  /** Headline — role- and reason-specific. See `copyFor`. */
  title?: string;
  /** One line under it saying why we are asking. */
  subtitle?: string;
  /** Why we cannot locate them, so the copy can name it. */
  reason?: LocationBlockedReason | null;
  /** Locations already on file. Empty or absent is fine — see the module docs. */
  saved?: SavedLocation[];
  /** Keep one of the saved locations. */
  onConfirmSaved: (id: string) => void;
  /** A position the user asked for, in lat/lng. */
  onUseCurrent: (lat: number, lng: number) => void;
  /** Open the manual picker. Always available — this is the no-permission path. */
  onEnterManually: () => void;
  /**
   * Open the full address list, if the caller has one to open.
   *
   * Omitted by the provider gate, which has a single service area rather than
   * a list. The consumer gate opens a *sheet* rather than navigating: this
   * screen exists to block the app, and sending someone to a route from it
   * would mean leaving the thing that is meant to be blocking them.
   */
  onSeeAll?: () => void;
  /** True while a choice is being saved, so the screen can show progress. */
  isSaving?: boolean;
  /**
   * Replace the gate's contents with an offline message + Retry button
   * (SVC-351). True only when we are definitely offline — the address list did
   * not load because `navigator.onLine` is false, or the first fetch failed
   * with a network error — and nothing we show here could work. "Enable" needs
   * to reverse-geocode, "Enter address manually" opens a map that fetches
   * tiles, and the saved list is empty by definition in this branch.
   *
   * A spinner is the one thing never shown here: it is the exact failure mode
   * (an unbounded await) that SVC-351 is replacing.
   */
  offline?: boolean;
  /**
   * Called by Retry on the offline branch (SVC-351). The gate itself has no
   * network to re-attempt — this is the caller's hook to re-run the address
   * fetch and the geolocation probe. Independent of `offline` so the caller
   * can wire a no-op where retry is not meaningful.
   */
  onRetry?: () => void;
}

/**
 * Headline and hint for each reason.
 *
 * A caller-supplied `title` wins: the provider gate has something more useful
 * to say than "location is off" when the real problem is that they have never
 * set a service area at all.
 */
function copyFor(
  reason: LocationBlockedReason | null | undefined,
  t: Translate,
): {
  title: string;
  subtitle: string;
} {
  switch (reason) {
    case "device-off":
      return {
        title: t("locationGate.deviceOffTitle"),
        // Names the OS toggle rather than the app, because that is what has to
        // change. "Allow location for this app" would send them to a screen
        // where everything already looks correct.
        subtitle: t("locationGate.deviceOffSubtitle"),
      };
    case "permission-denied":
      return {
        title: t("locationGate.deniedTitle"),
        // Two different remedies behind one browser error (SVC-318).
        //
        // On native the plugin distinguishes the OS toggle
        // (LOCATION_DISABLED) from a refusal (LOCATION_PERMISSIONS_DENIED),
        // so `device-off` above can name the exact screen. The web API has no
        // such notion: measured on device, switching the OS toggle off makes
        // Chrome report `permissions.query` as "prompt" and reject with
        // PERMISSION_DENIED — byte-identical to a user who tapped Block, even
        // after an explicit grant. There is no signal to tell them apart, so
        // naming only one remedy would send half of these users to a screen
        // where everything already looks correct.
        //
        // The honest copy names both, cheapest check first.
        subtitle: isNativeLocation()
          ? t("locationGate.deniedSubtitleNative")
          : t("locationGate.deniedSubtitleWeb"),
      };
    case "permission-prompt":
      return {
        // Its own title (SVC-515). Nothing was refused — we have simply never
        // asked — so "Location permission is off" described a decision the user
        // never made, often with their phone's location switched on.
        title: t("locationGate.promptTitle"),
        subtitle: t("locationGate.promptSubtitle"),
      };
    default:
      // Also the iOS launch state, where nothing has been attempted yet: Safari
      // will not answer a position request without a tap, so the honest
      // opening is a question rather than a report of a failure that has not
      // happened. "We couldn't detect your location" would be a claim about an
      // attempt nobody made.
      return {
        title: t("locationGate.whereTitle"),
        subtitle: t("locationGate.whereSubtitle"),
      };
  }
}

export function LocationGate({
  title,
  subtitle,
  reason,
  saved = [],
  onConfirmSaved,
  onUseCurrent,
  onEnterManually,
  onSeeAll,
  isSaving = false,
  offline = false,
  onRetry,
}: LocationGateProps) {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // SVC-375: the SP's service-area gate on /provider is translated; the
  // consumer's gate renders on customer routes and stays English.
  const { t } = useT();
  // Starts from the reason the caller resolved, but can be overtaken by a live
  // denial: tapping Enable on a `prompt` and refusing turns this into `denied`
  // without a relaunch.
  const [permission, setPermission] = useState<PermissionState | null>(
    reason === "permission-denied" ? "denied" : null,
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // The app's permission, not the WebView's. `navigator.permissions.query`
      // reported "prompt" on a device where Android had granted location and a
      // real call succeeded in 81ms — see lib/geolocation.ts.
      const state = await peekLocationPermission();
      if (!cancelled) setPermission(state as PermissionState);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Back from Settings (SVC-515). A denied user is sent to Settings by the
  // button below; reading the permission only on mount meant that, once they
  // had granted it there and come back, Enable stayed disabled until a
  // relaunch. So while this screen is up, each return to the app re-reads it.
  //
  // This is not the foreground re-asking that `location-gate.ts` rules out.
  // Whether the gate is shown stays with `useLocationAvailability`, which still
  // resolves once per launch and is not touched: nothing here shows the gate,
  // dismisses it, or asks for a position. It refreshes what the screen the user
  // is already looking at says about the permission, and only while it is
  // mounted. Native only — the web has no Settings round-trip of this kind, and
  // a browser denial already leaves Enable live (SVC-318).
  useEffect(() => {
    if (!isNativeLocation()) return;
    let disposed = false;
    let remove: (() => void) | undefined;
    void (async () => {
      try {
        const { App } = await import("@capacitor/app");
        const handle = await App.addListener("appStateChange", ({ isActive }) => {
          if (!isActive) return;
          void peekLocationPermission().then((state) => {
            if (!disposed) setPermission(state as PermissionState);
          });
        });
        // The gate can close while the listener is still being attached.
        if (disposed) void handle.remove();
        else remove = () => void handle.remove();
      } catch {
        // No App plugin: the mount-time read above is all there is.
      }
    })();
    return () => {
      disposed = true;
      remove?.();
    };
  }, []);

  // Not `useCurrent`: the `use` prefix makes eslint read it as a hook, and it
  // is a plain event handler.
  const locateMe = async () => {
    setError(null);
    setLocating(true);

    // Two different asks, and which one is right depends on what is wrong.
    //
    // With the OS toggle off (SVC-283), `requestLocation` cannot help: the
    // plugin refuses every one of its calls with LOCATION_DISABLED before
    // anything can be offered, which is why Enable used to dead-end at
    // "couldn't get your location". `enableDeviceLocation` reaches Play
    // Services' settings check instead and raises the "Turn on" dialog.
    //
    // Everywhere else the ordinary request is correct, and it is the call that
    // raises the app-permission dialog for someone who has never granted it.
    let result =
      reason === "device-off"
        ? await enableDeviceLocation(LOCATE_TIMEOUT_MS)
        : await requestLocation(LOCATE_TIMEOUT_MS);

    // Turning location on does not mean a position exists yet. Found on
    // device: "Turn on" flipped the toggle, then the next read timed out
    // because the GPS had not acquired — and so did the one after it, leaving
    // the gate up over a phone whose location now worked.
    //
    // A timeout is the one failure that is not an answer, so it is retried
    // until the GPS catches up. Every other outcome is information and is
    // taken first time.
    for (let attempt = 0; result.failure === "timeout" && attempt < LOCATE_RETRIES; attempt++) {
      result = await requestLocation(LOCATE_TIMEOUT_MS);
    }

    const { ok, failure, coords, refusedInstantly } = result;
    setLocating(false);

    if (ok && coords) {
      onUseCurrent(coords.lat, coords.lng);
      return;
    }

    // A refusal on web has two possible causes and one error code, and the
    // timing alone does not separate them: a site the user denied earlier is
    // refused from memory, just as instantly as a switched-off device.
    //
    // Re-reading the permission afterwards does separate them, because the two
    // states disagree there. Measured on an iPhone:
    //
    //   Location Services off   ->  "prompt"  (the browser was never asked)
    //   site denied by the user ->  "denied"
    //
    // So a refusal that still reports "prompt" cannot be the user's doing —
    // nothing recorded a decision — which leaves the device switch. The
    // timing stays as the fallback for browsers with no Permissions API.
    let deviceLocationOff = refusedInstantly;
    if (failure === "permission-denied" && !isNativeLocation()) {
      const after = await peekBrowserPermission();
      if (after === "denied") deviceLocationOff = false;
      else if (after === "prompt") deviceLocationOff = true;
    }

    if (failure === "permission-denied") setPermission("denied");
    setError(
      failure === "permission-denied"
        ? isNativeLocation()
          ? t("locationGate.errorNative")
          : deviceLocationOff
            ? t("locationGate.errorDeviceOff")
            : t("locationGate.errorSiteBlocked")
        : failure === "location-disabled"
          ? t("locationGate.deviceOffSubtitle")
          : t("locationGate.errorGeneric"),
    );
  };

  // The app's live permission outranks the reason resolved at launch (SVC-515).
  // `reason` is fixed for the whole launch, so without this a grant made in
  // Settings could never re-enable Enable: `reason === "permission-denied"`
  // kept it disabled whatever the live reading said. Only a native "granted"
  // overrides — it is the one reading that settles the question; on the web
  // the browser's answer is too ambiguous to act on (SVC-318).
  const liveGranted = isNativeLocation() && permission === "granted";
  const denied = !liveGranted && (permission === "denied" || reason === "permission-denied");
  const busy = locating || isSaving;
  // With permission now granted, "permission is off" and "allow access" are
  // both untrue — the honest opening is the neutral question.
  const copy = copyFor(
    liveGranted && (reason === "permission-denied" || reason === "permission-prompt")
      ? null
      : reason,
    t,
  );
  const heading = title ?? copy.title;
  const body = subtitle ?? copy.subtitle;

  // SVC-351: no network, nothing on screen below works. "Enable" has to
  // reverse-geocode on success, "Enter address manually" opens a map that
  // fetches tiles, and the saved list is empty (addresses did not load — that
  // is how the caller decided we were offline in the first place). The honest
  // screen is the problem and a Retry, not the usual choices with every path
  // leading to its own silent failure.
  //
  // The gate still blocks the app here, which is the right default: a user
  // who has never set an address cannot book, and online-screen-only chrome
  // like Profile is reached from the root once a cached address short-circuits
  // this branch (see `useSelectedAddress`'s cache + `__root.tsx`'s offline
  // bypass).
  if (offline) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-10 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-accent">
          <WifiOff className="h-10 w-10 text-primary" />
        </div>
        <h1 className="mt-6 text-2xl font-semibold text-foreground">
          {t("locationGate.offlineTitle")}
        </h1>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
          {t("locationGate.offlineBody")}
        </p>
        {onRetry && (
          <Button className="mt-8 min-w-32" onClick={onRetry}>
            {t("locationGate.tryAgain")}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background px-6 py-10">
      <div className="flex-1">
        <h1 className="text-2xl font-semibold text-foreground">{heading}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{body}</p>

        <div className="mt-10 flex justify-center">
          <div className="flex h-32 w-32 items-center justify-center rounded-full bg-accent">
            <MapPin className="h-12 w-12 text-primary" />
          </div>
        </div>
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
      )}

      {/* SVC-356: One-tap deeplink to the OS settings page for EazyServ, shown
          when the app permission is denied on a native build. The remedy copy
          elsewhere on this screen names "Settings" as the next step; this
          button is the step itself — a `<Button>` so it is keyboard-focusable
          and announced like every other action.

          Native-only. On the PWA a browser-permission deeplink is not
          available cross-browser — Chrome has `chrome://settings/...` which
          the URL bar refuses to navigate to from a script, Safari has nothing
          comparable — so this hides there and the banner copy stays the only
          surface. See `lib/open-app-settings.ts`. */}
      {denied && canOpenAppSettings() && (
        <Button
          variant="outline"
          className="mb-4 w-full"
          disabled={isSaving}
          onClick={() => void openAppSettings()}
        >
          <Settings className="h-4 w-4" />
          {t("locationGate.openSettings")}
        </Button>
      )}

      <div className="space-y-3">
        {/* Enable, styled as the primary action: it is the outcome we want, and
            the one that keeps working next launch. Disabled when denied on
            native, because Android will not ask twice and a button that
            silently does nothing is worse than one that explains itself.

            On web it stays live even when denied (SVC-318). A browser denial
            is not final the way Android's is: the user fixes it in the site's
            own permission menu and comes straight back, with nothing to
            re-launch. Disabling the button there would strand them on a screen
            whose only remaining exits are a saved address or typing one in —
            and a tap that now succeeds is exactly what they need.

            The label stays "Enable" on every platform (SVC-319). It names what
            the button does, and the same word on iOS, Android and desktop is
            one less thing to explain. */}
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-3">
            <Navigation className="h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">{t("locationGate.useCurrent")}</p>
              <p className="text-xs text-muted-foreground">
                {denied
                  ? isNativeLocation()
                    ? t("locationGate.useCurrentDeniedNative")
                    : // On web the banner above already names the remedy, and
                      // it knows which of the two causes applies where this
                      // line does not. Repeating a guess beside it produced a
                      // screen that told the user to fix the site permission
                      // while the banner told them to fix the device switch.
                      t("locationGate.useCurrentDeniedWeb")
                  : t("locationGate.mostAccurate")}
              </p>
            </div>
            <Button
              size="sm"
              disabled={busy || (denied && isNativeLocation())}
              onClick={() => void locateMe()}
            >
              {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : t("locationGate.enable")}
            </Button>
          </div>
        </div>

        {saved.length > 0 && (
          <div className="rounded-xl border border-border bg-card p-2">
            <div className="flex items-center justify-between px-2 py-1">
              {/* "Select from saved locations", not "Saved locations": on a
                  screen the user cannot get past, a heading that names the
                  action is worth more than one that names the contents. */}
              <p className="text-xs font-medium text-muted-foreground">
                {t("locationGate.savedHeading")}
              </p>
              {onSeeAll && (
                <button
                  type="button"
                  onClick={onSeeAll}
                  className="text-xs font-semibold text-primary"
                >
                  {t("locationGate.seeAll")}
                </button>
              )}
            </div>
            {/* One tap and through — the common case is "location is off and I
                am at home", and this needs no permission and no map. The label
                is the locality on purpose: "Home" is true in every city, so a
                row saying it confirms nothing. See localityFrom.
                
                Nothing trails the row any more. It used to carry a check on
                *every* row, which says nothing when they all have one, and the
                obvious alternatives both mislead: a chevron promises a screen
                that never opens, and a check on one row reads as "already
                done". The badge below marks the active address instead, and
                the whole row stays the tap target. */}
            {saved.map((place) => (
              <button
                key={place.id}
                disabled={busy}
                onClick={() => onConfirmSaved(place.id)}
                className="flex w-full items-start gap-3 rounded-lg p-3 text-left transition-colors hover:bg-secondary disabled:opacity-50"
              >
                {/* Same rule as the Addresses screen. It drew a house for a
                    home address while this drew a pin for everything, so one
                    address had two icons depending on where you saw it. */}
                {place.kind === "home" ? (
                  <Home className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                ) : (
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium capitalize text-foreground">{place.label}</p>
                    {place.isSelected && <InUseBadge />}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{place.full}</p>
                </div>
                {/* Transient, so it promises nothing — unlike the check that
                    used to sit here permanently. */}
                {isSaving && (
                  <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                )}
              </button>
            ))}
          </div>
        )}

        {/* Always offered, never hidden: the only path that needs no permission
            and no network, and therefore the reason a blocking screen is safe.
            Renders even with an empty saved list — a denied user with no saved
            location would otherwise have no way into the app at all.

            "Enter address manually", not "Enter location manually" (SVC-287).
            The old wording promised typing and delivered a map — and a map is
            the one thing this button exists to be an alternative to. Someone
            who has just been told we cannot find them, and who taps the escape
            from that, should not land on another way of asking the device
            where they are. "Address" also says what they will be asked for:
            a place they can name, not a pin they have to recognise. */}
        <Button variant="ghost" className="w-full" disabled={isSaving} onClick={onEnterManually}>
          {/* One name in both branches (SVC-287). "Somewhere else" described
              where the user was going rather than what they would do, and it
              was the branch anyone with a saved address actually saw — so the
              rename shipped to nobody. */}
          {t("locationGate.enterManually")}
        </Button>
      </div>
    </div>
  );
}
