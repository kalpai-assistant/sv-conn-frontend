/**
 * SVC-535: the Language row sits in the customer profile's Account group at
 * the group's 56 px row, while the provider profile keeps today's row. The
 * size is opt-in; these lock both sides.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: { id: "u1", i18n_enabled: true, preferred_language: "en" } }),
}));
vi.mock("./LanguageSheet", () => ({ LanguageSheet: () => null }));

import { LanguageRow } from "./LanguageRow";
import { resetStoredLanguageForTests } from "@/i18n/language";

beforeEach(() => {
  resetStoredLanguageForTests();
});

describe("LanguageRow", () => {
  // FAILURE CAUGHT: the customer profile's fixed row size leaking into the
  // default, which the provider profile renders.
  it("defaults to the p-4 row", () => {
    render(<LanguageRow />);
    const row = screen.getByRole("button", { name: /language/i });
    expect(row).toHaveClass("p-4");
    expect(row).not.toHaveClass("min-h-14");
  });

  // FAILURE CAUGHT: `size` not passed on, so Language is the one row in the
  // Account group off its 56 px height.
  it('size="fixed" is the 56 px row', () => {
    render(<LanguageRow size="fixed" />);
    const row = screen.getByRole("button", { name: /language/i });
    expect(row).toHaveClass("min-h-14", "px-4");
    expect(row).not.toHaveClass("p-4");
  });
});
