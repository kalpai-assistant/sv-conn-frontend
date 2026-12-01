/**
 * A push that arrives while the app is open. Android shows no notification in
 * the foreground, so the app has to act on it itself: a Pro whose job was
 * cancelled or taken off them (SVC-348) must hear it now, and Pro Home must
 * stop offering the job, rather than wait up to 30 s for the next poll.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { navigate, auth, listeners, toast } = vi.hoisted(() => ({
  navigate: vi.fn(),
  auth: { user: null as { role: string } | null },
  listeners: {} as Record<string, (arg: unknown) => void>,
  toast: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => auth }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@capacitor/push-notifications", () => ({
  PushNotifications: {
    addListener: async (name: string, cb: (arg: unknown) => void) => {
      listeners[name] = cb;
      return { remove: vi.fn() };
    },
  },
}));

import { useNotificationRouter } from "@/lib/notifications";
import { FixedLanguage } from "@/i18n/LanguageProvider";
import type { AppLanguage } from "@/i18n/languages";

const ID = "bf1444b2-0000-0000-0000-000000000000";

/** Mount the router as `role`, then deliver `event` in the foreground. */
async function arrive(
  event: string,
  role: string,
  lang: AppLanguage = "en",
  data: Record<string, string> = { event, booking_id: ID },
) {
  auth.user = { role };
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      QueryClientProvider,
      { client },
      createElement(FixedLanguage, { lang, children }),
    );
  renderHook(() => useNotificationRouter(), { wrapper });
  await waitFor(() => expect(listeners.pushNotificationReceived).toBeDefined());
  listeners.pushNotificationReceived({ data });
  return invalidate;
}

/** The backend's payload: about the person, so no booking_id. */
const KYC_REJECTED = { type: "kyc", event: "kyc_rejected" };
const kycRejected = (role: string, lang: AppLanguage = "en") =>
  arrive("kyc_rejected", role, lang, KYC_REJECTED);

afterEach(() => {
  for (const key of Object.keys(listeners)) delete listeners[key];
  vi.clearAllMocks();
  auth.user = null;
});

describe("a team Pro's job going away in the foreground (SVC-348)", () => {
  it.each([
    ["job_cancelled", "Job cancelled", "This job has been cancelled. Please don't travel to it."],
    [
      "unassigned",
      "Job removed",
      "This job is no longer assigned to you. Please don't travel to it.",
    ],
  ])("%s refreshes the Pro's jobs and this job, and says so", async (event, title, body) => {
    const invalidate = await arrive(event, "consumer");

    // ["pro-jobs"] is the prefix of Pro Home's ["pro-jobs", "active"].
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["pro-jobs"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["booking", ID] });
    // The push's own words, and no "Open": there is nothing to do there.
    expect(toast).toHaveBeenCalledExactlyOnceWith(title, { description: body });
    // Never yanked off whatever they are doing.
    expect(navigate).not.toHaveBeenCalled();
  });

  it.each(["job_cancelled", "unassigned"])("%s does nothing for a provider", async (event) => {
    const invalidate = await arrive(event, "provider");
    expect(invalidate).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it("still offers an assigned job with an Open action", async () => {
    await arrive("assigned", "consumer");
    expect(toast).toHaveBeenCalledWith(
      "New job assigned",
      expect.objectContaining({ action: expect.objectContaining({ label: "Open" }) }),
    );
  });
});

describe("documents rejected in the foreground (SVC-444)", () => {
  it.each([
    ["provider", "/provider"],
    // A team Pro's account is consumer-role.
    ["consumer", "/pro"],
  ])("a %s's screen refreshes, and Open goes to %s", async (role, target) => {
    const invalidate = await kycRejected(role);

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["providerProfile"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["pro-me"] });
    expect(toast).toHaveBeenCalledExactlyOnceWith("Your documents were rejected", {
      description: "See why and submit them again.",
      action: expect.objectContaining({ label: "Open" }),
    });
    // Offered, not forced: they may be typing a PIN at a door.
    expect(navigate).not.toHaveBeenCalled();

    toast.mock.calls[0][1].action.onClick();
    expect(navigate).toHaveBeenCalledWith({ to: target });
  });

  it.each([
    ["hi", "आपके दस्तावेज़ नामंज़ूर हो गए", "कारण देखें और इन्हें फिर से जमा करें।", "खोलें"],
    ["mr", "तुमची कागदपत्रे नामंजूर झाली", "कारण पहा आणि ती पुन्हा सबमिट करा.", "उघडा"],
  ] as const)("%s: the toast is translated", async (lang, title, description, open) => {
    await kycRejected("provider", lang);
    expect(toast).toHaveBeenCalledExactlyOnceWith(title, {
      description,
      action: expect.objectContaining({ label: open }),
    });
  });

  it("does nothing for an admin", async () => {
    const invalidate = await kycRejected("admin");
    expect(invalidate).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it.each([
    ["provider", "/provider"],
    ["consumer", "/pro"],
  ])("a tap from the tray refreshes a %s's screen and opens %s", async (role, target) => {
    auth.user = { role };
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children);
    renderHook(() => useNotificationRouter(), { wrapper });
    await waitFor(() => expect(listeners.pushNotificationActionPerformed).toBeDefined());

    listeners.pushNotificationActionPerformed({ notification: { data: KYC_REJECTED } });

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["pro-me"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["providerProfile"] });
    expect(navigate).toHaveBeenCalledWith({ to: target });
  });
});

describe("the Pro's foreground toasts in their language (SVC-395)", () => {
  it.each([
    ["hi", "assigned", "नया जॉब मिला", "आपकी टीम ने आपको एक जॉब दिया है।"],
    ["mr", "assigned", "नवीन जॉब मिळाला", "तुमच्या टीमने तुम्हाला एक जॉब दिला आहे."],
  ] as const)("%s: %s offers the job with a translated Open", async (lang, event, title, body) => {
    await arrive(event, "consumer", lang);
    expect(toast).toHaveBeenCalledExactlyOnceWith(title, {
      description: body,
      action: expect.objectContaining({ label: lang === "hi" ? "खोलें" : "उघडा" }),
    });
  });

  // The push's own Hindi/Marathi (backend PROVIDER_PUSH_TRANSLATIONS), so the
  // toast and the notification say the same thing.
  it.each([
    ["hi", "job_cancelled", "जॉब रद्द हुआ", "यह जॉब रद्द कर दिया गया है। कृपया वहाँ न जाएँ।"],
    ["hi", "unassigned", "जॉब हटाया गया", "यह जॉब अब आपको असाइन नहीं है। कृपया वहाँ न जाएँ।"],
    ["mr", "job_cancelled", "जॉब रद्द झाला", "हा जॉब रद्द करण्यात आला आहे. कृपया तिथे जाऊ नका."],
    [
      "mr",
      "unassigned",
      "जॉब काढून टाकला",
      "हा जॉब आता तुम्हाला असाइन केलेला नाही. कृपया तिथे जाऊ नका.",
    ],
  ] as const)("%s: %s says the push's words", async (lang, event, title, body) => {
    await arrive(event, "consumer", lang);
    expect(toast).toHaveBeenCalledExactlyOnceWith(title, { description: body });
  });
});

describe("a service came available (SVC-484)", () => {
  const SID = "5e1c0000-0000-0000-0000-000000000000";
  const PUSH = {
    type: "service_alert",
    event: "service_available",
    service_id: SID,
    service_name: "Deep cleaning",
    count: "1",
  };

  it("in the foreground: refreshes the tiles and alerts, stays put, no toast", async () => {
    const invalidate = await arrive("service_available", "consumer", "en", PUSH);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["from-prices"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["service-alerts"] });
    expect(navigate).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it("on a tap: refreshes, then opens the service's sheet", async () => {
    auth.user = { role: "consumer" };
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    renderHook(() => useNotificationRouter(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    });
    await waitFor(() => expect(listeners.pushNotificationActionPerformed).toBeDefined());
    listeners.pushNotificationActionPerformed({ notification: { data: PUSH } });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["from-prices"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["service-alerts"] });
    expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: `/service/${SID}` });
  });

  it("on a tap of a combined push: opens Home", async () => {
    auth.user = { role: "consumer" };
    renderHook(() => useNotificationRouter(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client: new QueryClient() }, children),
    });
    await waitFor(() => expect(listeners.pushNotificationActionPerformed).toBeDefined());
    listeners.pushNotificationActionPerformed({
      notification: { data: { ...PUSH, count: "3" } },
    });
    expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: "/" });
  });
});

describe("a new option to price (SVC-487)", () => {
  const SID = "5e1c0000-0000-0000-0000-000000000000";
  // The backend's payload: no service name or label in it.
  const PUSH = { type: "pricing", event: "variant_added", service_id: SID, variant_id: "v1" };
  const TARGET = `/provider/profile?pricing=${SID}&variant=v1`;

  it("in the foreground: refreshes the SP's prices and offers the panel, no navigation", async () => {
    const invalidate = await arrive("variant_added", "provider", "en", PUSH);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["providerPricing"] });
    expect(toast).toHaveBeenCalledExactlyOnceWith("New option to price", {
      description: "Set your price so customers can book it.",
      action: expect.objectContaining({ label: "Open" }),
    });
    expect(navigate).not.toHaveBeenCalled();

    toast.mock.calls[0][1].action.onClick();
    expect(navigate).toHaveBeenCalledWith({ to: TARGET });
  });

  // The title word for word the push's (backend PROVIDER_PUSH_TRANSLATIONS),
  // the line its body's last sentence.
  it.each([
    ["hi", "नए विकल्प का दाम तय करें", "अपना दाम तय करें ताकि ग्राहक इसे बुक कर सकें।", "खोलें"],
    ["mr", "नव्या पर्यायाचा दर ठरवा", "ग्राहकांना बुक करता यावे म्हणून तुमचा दर ठरवा.", "उघडा"],
  ] as const)("%s: the toast is translated", async (lang, title, description, open) => {
    await arrive("variant_added", "provider", lang, PUSH);
    expect(toast).toHaveBeenCalledExactlyOnceWith(title, {
      description,
      action: expect.objectContaining({ label: open }),
    });
  });

  it.each(["consumer", "admin"])("does nothing for a %s", async (role) => {
    const invalidate = await arrive("variant_added", role, "en", PUSH);
    expect(invalidate).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("does nothing without a service id", async () => {
    const { service_id: _, ...noService } = PUSH;
    const invalidate = await arrive("variant_added", "provider", "en", noService);
    expect(invalidate).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it("on a tap: refreshes, then opens the service's Prices panel", async () => {
    auth.user = { role: "provider" };
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    renderHook(() => useNotificationRouter(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    });
    await waitFor(() => expect(listeners.pushNotificationActionPerformed).toBeDefined());
    listeners.pushNotificationActionPerformed({ notification: { data: PUSH } });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["providerPricing"] });
    expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: TARGET });
  });

  it("on a tap as a consumer: goes nowhere", async () => {
    auth.user = { role: "consumer" };
    renderHook(() => useNotificationRouter(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client: new QueryClient() }, children),
    });
    await waitFor(() => expect(listeners.pushNotificationActionPerformed).toBeDefined());
    listeners.pushNotificationActionPerformed({ notification: { data: PUSH } });
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe("commission_change (SVC-486)", () => {
  const SID = "5e1c0000-0000-0000-0000-000000000000";
  // The backend's payload: no service name or percent in it, and the same
  // event for a scheduled, an applied and a cancelled change.
  const PUSH = {
    type: "pricing",
    event: "commission_change",
    service_id: SID,
    variant_id: "v1",
    change_id: "cc1",
  };
  const TARGET = `/provider/profile?pricing=${SID}&variant=v1`;

  it("in the foreground: refreshes the SP's prices and offers the panel, no navigation", async () => {
    const invalidate = await arrive("commission_change", "provider", "en", PUSH);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["providerPricing"] });
    expect(toast).toHaveBeenCalledExactlyOnceWith("Commission update", {
      description:
        "The commission on one of your options has an update. Open your prices to see it.",
      action: expect.objectContaining({ label: "Open" }),
    });
    expect(navigate).not.toHaveBeenCalled();

    toast.mock.calls[0][1].action.onClick();
    expect(navigate).toHaveBeenCalledWith({ to: TARGET });
  });

  it.each([
    [
      "hi",
      "कमीशन में बदलाव",
      "आपके एक विकल्प के कमीशन में बदलाव हुआ है। देखने के लिए अपने दाम खोलें।",
      "खोलें",
    ],
    [
      "mr",
      "कमिशनमध्ये बदल",
      "तुमच्या एका पर्यायाच्या कमिशनमध्ये बदल झाला आहे. पाहण्यासाठी तुमचे दर उघडा.",
      "उघडा",
    ],
  ] as const)("%s: the toast is translated", async (lang, title, description, open) => {
    await arrive("commission_change", "provider", lang, PUSH);
    expect(toast).toHaveBeenCalledExactlyOnceWith(title, {
      description,
      action: expect.objectContaining({ label: open }),
    });
  });

  it.each(["consumer", "admin"])("does nothing for a %s", async (role) => {
    const invalidate = await arrive("commission_change", role, "en", PUSH);
    expect(invalidate).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("does nothing without a service id", async () => {
    const { service_id: _, ...noService } = PUSH;
    const invalidate = await arrive("commission_change", "provider", "en", noService);
    expect(invalidate).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it("on a tap: refreshes, then opens the service's Prices panel on the option", async () => {
    auth.user = { role: "provider" };
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    renderHook(() => useNotificationRouter(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    });
    await waitFor(() => expect(listeners.pushNotificationActionPerformed).toBeDefined());
    listeners.pushNotificationActionPerformed({ notification: { data: PUSH } });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["providerPricing"] });
    expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: TARGET });
  });
});

describe("a service request resolved with the app open (SVC-439)", () => {
  const RID = "5e439000-0000-0000-0000-000000000000";
  const push = (event: string) => ({ type: "service_request", event, service_request_id: RID });
  const TARGET = `/provider/service-requests?focus=${RID}`;

  // FAILURE CAUGHT: the foreground push ignored (Android shows nothing), so the
  // badge and the tracker stay stale until the next refetch; or it yanks the SP
  // off their screen.
  it.each([
    ["service_request_approved", "Service request approved"],
    ["service_request_rejected", "Service request not approved"],
    ["service_request_recommended", "Try a similar service"],
  ])(
    "%s: refetches the list and badge and offers the tracker, no navigation",
    async (event, title) => {
      const invalidate = await arrive(event, "provider", "en", push(event));
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ["serviceRequests"] });
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ["serviceRequestSummary"] });
      expect(toast).toHaveBeenCalledExactlyOnceWith(title, {
        description: "Open your service requests to see what's next.",
        action: expect.objectContaining({ label: "Open" }),
      });
      expect(navigate).not.toHaveBeenCalled();

      toast.mock.calls[0][1].action.onClick();
      expect(navigate).toHaveBeenCalledWith({ to: TARGET });
    },
  );

  // FAILURE CAUGHT: a tap that opens the tracker without refetching, so the
  // row the push is about isn't in the cached list and nothing is focused.
  it("on a tap: refreshes the list and badge, then opens the tracker on the row", async () => {
    auth.user = { role: "provider" };
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    renderHook(() => useNotificationRouter(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    });
    await waitFor(() => expect(listeners.pushNotificationActionPerformed).toBeDefined());
    listeners.pushNotificationActionPerformed({
      notification: { data: push("service_request_recommended") },
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["serviceRequests"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["serviceRequestSummary"] });
    expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: TARGET });
  });

  it("does nothing for a consumer", async () => {
    const invalidate = await arrive(
      "service_request_approved",
      "consumer",
      "en",
      push("service_request_approved"),
    );
    expect(invalidate).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });
});
