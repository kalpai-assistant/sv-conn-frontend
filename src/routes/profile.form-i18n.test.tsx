/**
 * SVC-552: the customer profile's header and edit form read `t()`, like the
 * grouped rows below them (SVC-535). Customer routes render English while
 * I18N_MODE is off, so rendering in Hindi is how a test sees a string left
 * hard-coded: `keys-used` only checks the keys that ARE asked for, never the
 * English literals still sitting in the markup.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const apiFetch = vi.fn();
const authUser = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: ({ children, to, ...rest }: React.PropsWithChildren<{ to: string }>) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
}));
vi.mock("@/components/DeleteAccountButton", () => ({ DeleteAccountButton: () => null }));
vi.mock("@/components/LogoutButton", () => ({ LogoutButton: () => null }));
vi.mock("@/components/BackButton", () => ({ BackButton: () => null }));
vi.mock("@/components/NotificationsRow", () => ({ NotificationsRow: () => null }));
vi.mock("@/components/language/LanguageRow", () => ({ LanguageRow: () => null }));
vi.mock("@/components/AddAddressSheet", () => ({ AddAddressSheet: () => null }));
vi.mock("@/hooks/useServiceAlerts", () => ({ useServiceAlerts: () => ({ data: [] }) }));
vi.mock("@/hooks/useApi", () => ({
  useAddresses: () => ({ data: [], isLoading: false, isError: false }),
}));
vi.mock("@/hooks/useSelectedAddress", () => ({ useSelectedAddress: () => ({ selected: null }) }));
vi.mock("@/hooks/usePro", () => ({
  useProMe: () => ({ data: null }),
  isTeamPro: () => false,
}));
vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: authUser(), login: vi.fn(), updateUser: vi.fn() }),
}));
vi.mock("@/lib/api", () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

import { FixedLanguage } from "@/i18n/LanguageProvider";
import { Route } from "@/routes/profile";

const Page = (Route as unknown as { component: () => React.ReactElement }).component;
const inHindi = () =>
  render(
    <FixedLanguage lang="hi">
      <Page />
    </FixedLanguage>,
  );

// The strings this ticket moved. None may survive a Hindi render.
const ENGLISH = [
  "Profile",
  "Setup Profile",
  "Full Name",
  "Email",
  "(Optional)",
  "Save Profile",
  "Failed to save profile. Please try again.",
  "Please log in.",
];
const expectNoEnglish = () => {
  for (const text of ENGLISH) expect(screen.queryByText(text)).toBeNull();
  expect(screen.queryByPlaceholderText("Enter your name")).toBeNull();
  expect(screen.queryByPlaceholderText("Enter your email")).toBeNull();
};

beforeEach(() => {
  vi.clearAllMocks();
  authUser.mockReturnValue({ id: "u1", name: "Asha", phone: "+910000000000", email: null });
});

describe("customer profile header and edit form in t() (SVC-552)", () => {
  // FAILURE CAUGHT: the title, the edit / cancel buttons or any label,
  // placeholder or the Save button left as an English literal.
  it("renders the header and the whole edit form from the keys", () => {
    inHindi();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("प्रोफ़ाइल");

    fireEvent.click(screen.getByRole("button", { name: "प्रोफ़ाइल बदलें" }));

    expect(screen.getByText("पूरा नाम")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("अपना नाम लिखें")).toBeInTheDocument();
    expect(screen.getByText("ईमेल")).toBeInTheDocument();
    expect(screen.getByText("(वैकल्पिक)")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("अपना ईमेल लिखें")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "प्रोफ़ाइल सेव करें" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "बदलाव रद्द करें" })).toBeInTheDocument();
    expectNoEnglish();
  });

  // FAILURE CAUGHT: "(Optional)" folded into the Email label (one key), which
  // loses the muted span the label shows it in.
  it("keeps (Optional) in its own muted span", () => {
    inHindi();
    fireEvent.click(screen.getByRole("button", { name: "प्रोफ़ाइल बदलें" }));
    const optional = screen.getByText("(वैकल्पिक)");
    expect(optional.tagName).toBe("SPAN");
    expect(optional).toHaveClass("text-muted-foreground/60");
  });

  // FAILURE CAUGHT: the setup-mode title left in English for a new user.
  it("titles setup mode from the key", () => {
    authUser.mockReturnValue({ id: "u1", name: null, phone: "+910000000000", email: null });
    inHindi();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("प्रोफ़ाइल सेट करें");
    expectNoEnglish();
  });

  // FAILURE CAUGHT: the save-failed message set as an English literal.
  it("says the save failed in the screen's language", async () => {
    apiFetch.mockRejectedValue(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    inHindi();
    fireEvent.click(screen.getByRole("button", { name: "प्रोफ़ाइल बदलें" }));
    fireEvent.click(screen.getByRole("button", { name: "प्रोफ़ाइल सेव करें" }));
    await waitFor(() =>
      expect(
        screen.getByText("प्रोफ़ाइल सेव नहीं हो सकी। कृपया फिर से कोशिश करें।"),
      ).toBeInTheDocument(),
    );
    expectNoEnglish();
  });

  // FAILURE CAUGHT: the signed-out line left as an English literal.
  it("asks a signed-out visitor to log in, in the screen's language", () => {
    authUser.mockReturnValue(null);
    inHindi();
    expect(screen.getByText("कृपया लॉग इन करें।")).toBeInTheDocument();
    expectNoEnglish();
  });

  // FAILURE CAUGHT: the icon-only edit / cancel buttons left without an
  // accessible name, which is what English users hear today.
  it("names the icon-only edit and cancel buttons in English", () => {
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    expect(screen.getByRole("button", { name: "Cancel editing" })).toBeInTheDocument();
  });
});
