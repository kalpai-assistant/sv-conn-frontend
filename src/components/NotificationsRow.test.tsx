/**
 * SVC-255 — what the notifications row says when push can't work.
 *
 * These tests carry more weight than usual. The `unsupported` branch is the one
 * the ticket is actually about, and it is **unreachable from an Android
 * device**: `getPushPermission()` only returns it for iOS Safari, in-app
 * browsers and private tabs. Every other state in this component was verified
 * by hand on a phone; this one cannot be, so unit coverage is the only
 * verification it has.
 *
 * The load-bearing assertions are therefore that the row *renders at all* when
 * push is unavailable, and that it names the right remedy for the right
 * platform. Before SVC-255 it returned null and the provider saw nothing.
 */
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getPushPermission = vi.fn();
const enablePushNotifications = vi.fn();
const disablePushNotifications = vi.fn();
const detectPlatform = vi.fn();
const toastFn = vi.fn();
const toastError = vi.fn();

vi.mock("@/lib/fcm", () => ({
  getPushPermission: () => getPushPermission(),
  enablePushNotifications: () => enablePushNotifications(),
  disablePushNotifications: () => disablePushNotifications(),
}));

vi.mock("@/lib/platform", () => ({
  detectPlatform: () => detectPlatform(),
}));

vi.mock("sonner", () => ({
  toast: Object.assign((...args: unknown[]) => toastFn(...args), {
    error: (...args: unknown[]) => toastError(...args),
    success: vi.fn(),
  }),
}));

import { NotificationsRow } from "@/components/NotificationsRow";
import { runBackInterceptors } from "@/lib/back-interceptor";

/** Defaults to desktop; individual tests override for the iOS cases. */
function platform(over: Partial<ReturnType<typeof basePlatform>> = {}) {
  detectPlatform.mockReturnValue({ ...basePlatform(), ...over });
}

function basePlatform() {
  return { platform: "desktop", isSafari: false, isChromeIOS: false, isIosStandalone: false };
}

describe("NotificationsRow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    platform();
  });

  describe("states that were already verified on a device", () => {
    it("reads On, in green, when push is granted", async () => {
      getPushPermission.mockResolvedValue("granted");
      render(<NotificationsRow />);

      const status = await screen.findByText("On");
      expect(status).toHaveClass("text-success");
      // SVC-535: the default size is what the provider screens render.
      expect(status).toHaveClass("text-xs", "font-medium");
      expect(screen.getByRole("button", { name: /notifications/i })).toHaveClass("p-4");
    });

    // FAILURE CAUGHT (SVC-535): on the customer profile, "On" off the
    // ticket's value style (text-sm) or losing its success colour (V14), or
    // the row off the 56 px row its group uses.
    it('size="fixed" reads On at text-sm in green, on a 56 px row', async () => {
      getPushPermission.mockResolvedValue("granted");
      render(<NotificationsRow size="fixed" />);

      const status = await screen.findByText("On");
      expect(status).toHaveClass("text-sm", "text-success");
      expect(status).not.toHaveClass("text-xs");
      expect(status).not.toHaveClass("font-medium");
      const row = screen.getByRole("button", { name: /notifications/i });
      expect(row).toHaveClass("min-h-14");
      expect(row).not.toHaveClass("p-4");
    });

    it("reads Blocked, in the destructive colour, when permission was denied", async () => {
      getPushPermission.mockResolvedValue("denied");
      render(<NotificationsRow />);

      const status = await screen.findByText("Blocked");
      expect(status).toHaveClass("text-destructive");
    });

    it("leaves Enable neutral — nothing has gone wrong yet", async () => {
      getPushPermission.mockResolvedValue("prompt");
      render(<NotificationsRow />);

      const status = await screen.findByText("Enable");
      expect(status).toHaveClass("text-muted-foreground");
    });
  });

  describe("unsupported — the branch SVC-255 exists for", () => {
    it("renders at all, rather than vanishing", async () => {
      // The regression that matters. This returned null before SVC-255, so an
      // iPhone provider saw no row, no status and no explanation.
      getPushPermission.mockResolvedValue("unsupported");
      platform({ platform: "ios", isSafari: true });

      render(<NotificationsRow />);

      expect(await screen.findByText(/notifications/i)).toBeInTheDocument();
    });

    it("names the remedy on iOS Safari before the site is installed", async () => {
      getPushPermission.mockResolvedValue("unsupported");
      platform({ platform: "ios", isSafari: true, isIosStandalone: false });

      render(<NotificationsRow />);

      // The status is the remedy, not the problem — "Unavailable" would be
      // true and useless when there is something the provider can do.
      expect(await screen.findByText("Add to Home Screen")).toBeInTheDocument();
    });

    it("explains the Share-menu steps when tapped", async () => {
      // SVC-255 item 3: this used to be a toast. A toast cannot hold a numbered
      // sequence and is gone in three seconds, so the steps now open in a sheet
      // the provider can read while actually performing them.
      getPushPermission.mockResolvedValue("unsupported");
      platform({ platform: "ios", isSafari: true });
      const user = userEvent.setup();

      render(<NotificationsRow />);
      await user.click(await screen.findByRole("button"));

      // "Add to Home Screen" is also the row's own status label, so assert on
      // the sheet's step text instead — that only exists once it has opened.
      expect(await screen.findByText(/Scroll down and tap/i)).toBeInTheDocument();
      expect(screen.getByText(/at the bottom of Safari/i)).toBeInTheDocument();
    });

    it("warns that installing signs them out before they commit to it", async () => {
      // Confirmed on a real iPhone: the Home Screen app has its own storage, so
      // the session does not survive the install. Discovering that afterwards
      // reads as the app breaking at the exact moment we promised it would
      // start working.
      getPushPermission.mockResolvedValue("unsupported");
      platform({ platform: "ios", isSafari: true });
      const user = userEvent.setup();

      render(<NotificationsRow />);
      await user.click(await screen.findByRole("button"));

      expect(await screen.findByText(/sign in once more/i)).toBeInTheDocument();
    });

    it("sends Chrome-on-iOS to Safari first, because it cannot install", async () => {
      getPushPermission.mockResolvedValue("unsupported");
      platform({ platform: "ios", isChromeIOS: true });
      const user = userEvent.setup();

      render(<NotificationsRow />);
      // Telling a Chrome-on-iOS user to "Add to Home Screen" would be a dead
      // end — the option does not exist there.
      expect(await screen.findByText("Unavailable")).toBeInTheDocument();

      await user.click(screen.getByRole("button"));
      expect(await screen.findByText(/Open EazyServ in Safari/i)).toBeInTheDocument();
      // And crucially NOT the Home Screen steps, which do not exist in Chrome.
      expect(screen.queryByText(/Scroll down and tap/i)).not.toBeInTheDocument();
    });

    it("says so plainly where nothing can be done", async () => {
      getPushPermission.mockResolvedValue("unsupported");
      platform({ platform: "desktop" });
      const user = userEvent.setup();

      render(<NotificationsRow />);
      expect(await screen.findByText("Unavailable")).toBeInTheDocument();

      await user.click(screen.getByRole("button"));
      await waitFor(() => expect(toastError).toHaveBeenCalled());
    });

    it("colours Unavailable as a problem, since the outcome is no alerts", async () => {
      getPushPermission.mockResolvedValue("unsupported");
      platform({ platform: "desktop" });

      render(<NotificationsRow />);

      expect(await screen.findByText("Unavailable")).toHaveClass("text-destructive");
    });
  });

  it("renders nothing while the permission is still being read", () => {
    // A pending promise: the row must not flash a wrong state for a frame.
    getPushPermission.mockReturnValue(new Promise(() => {}));
    const { container } = render(<NotificationsRow />);

    expect(container).toBeEmptyDOMElement();
  });
});

describe("turning notifications off (SVC-277)", () => {
  // The row previously had no off path at all: tapping while granted re-ran
  // registration and landed back on "On", so it looked like nothing happened.

  it("asks before turning off — it stops job requests reaching a provider", async () => {
    getPushPermission.mockResolvedValue("granted");
    platform({ platform: "android" });
    const user = userEvent.setup();

    render(<NotificationsRow />);
    await user.click(await screen.findByRole("button", { name: /notifications/i }));

    expect(await screen.findByText(/Turn off notifications\?/i)).toBeInTheDocument();
    // Not turned off yet — asking is not doing.
    expect(disablePushNotifications).not.toHaveBeenCalled();
  });

  it("cancelling leaves notifications on", async () => {
    getPushPermission.mockResolvedValue("granted");
    platform({ platform: "android" });
    const user = userEvent.setup();

    render(<NotificationsRow />);
    await user.click(await screen.findByRole("button", { name: /notifications/i }));
    await user.click(await screen.findByRole("button", { name: /keep them on/i }));

    expect(disablePushNotifications).not.toHaveBeenCalled();
    expect(await screen.findByText("On")).toBeInTheDocument();
  });

  it("the Android back button closes the dialog and leaves notifications on (SVC-488)", async () => {
    // Back presses the dialog's Cancel. Before SVC-488 the Cancel was "Turn
    // off", so back would have silently turned push off.
    getPushPermission.mockResolvedValue("granted");
    platform({ platform: "android" });
    const user = userEvent.setup();

    render(<NotificationsRow />);
    await user.click(await screen.findByRole("button", { name: /notifications/i }));
    await screen.findByRole("alertdialog");

    let handled = false;
    act(() => {
      handled = runBackInterceptors();
    });

    expect(handled).toBe(true);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(disablePushNotifications).not.toHaveBeenCalled();
    expect(await screen.findByText("On")).toBeInTheDocument();
  });

  it("confirming clears the token and reads Off", async () => {
    getPushPermission.mockResolvedValue("granted");
    disablePushNotifications.mockResolvedValue(undefined);
    platform({ platform: "android" });
    const user = userEvent.setup();

    render(<NotificationsRow />);
    await user.click(await screen.findByRole("button", { name: /notifications/i }));
    await user.click(await screen.findByRole("button", { name: /turn off/i }));

    await waitFor(() => expect(disablePushNotifications).toHaveBeenCalledOnce());
    expect(await screen.findByText("Off")).toBeInTheDocument();
  });

  it("does not say Blocked when the user chose Off", async () => {
    // The OS permission is still granted. Calling it "Blocked" would contradict
    // what the device settings show and read as a fault rather than a choice.
    getPushPermission.mockResolvedValue("granted");
    disablePushNotifications.mockResolvedValue(undefined);
    platform({ platform: "android" });
    const user = userEvent.setup();

    render(<NotificationsRow />);
    await user.click(await screen.findByRole("button", { name: /notifications/i }));
    await user.click(await screen.findByRole("button", { name: /turn off/i }));

    await screen.findByText("Off");
    expect(screen.queryByText("Blocked")).not.toBeInTheDocument();
  });

  it("turning back on re-registers", async () => {
    getPushPermission.mockResolvedValue("granted");
    disablePushNotifications.mockResolvedValue(undefined);
    enablePushNotifications.mockResolvedValue({ status: "granted" });
    platform({ platform: "android" });
    const user = userEvent.setup();

    render(<NotificationsRow />);
    await user.click(await screen.findByRole("button", { name: /notifications/i }));
    await user.click(await screen.findByRole("button", { name: /turn off/i }));
    await screen.findByText("Off");

    await user.click(screen.getByRole("button", { name: /notifications/i }));

    await waitFor(() => expect(enablePushNotifications).toHaveBeenCalled());
    expect(await screen.findByText("On")).toBeInTheDocument();
  });
});
