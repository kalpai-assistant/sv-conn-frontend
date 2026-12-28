/**
 * The label above a job's address (SVC-555): the backend's home / work / other
 * in the reader's language, on the provider's and the Pro's job pages.
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { JobAddress } from "@/components/provider/JobAddress";
import { FixedLanguage } from "@/i18n/LanguageProvider";
import type { AppLanguage } from "@/i18n/languages";

const FULL = "12 MG Road, Kharadi";
const show = (lang: AppLanguage, label: string) =>
  render(
    <FixedLanguage lang={lang}>
      <JobAddress address={{ id: "a1", full: FULL, label, lat: 1, lng: 2 }} />
    </FixedLanguage>,
  );

describe("the job address label", () => {
  // FAILURE CAUGHT: the raw backend word on screen, or the app's existing
  // "home" (होम, the tab) and "work" (काम, a job) reused for a place.
  it.each([
    ["en", "home", "Home"],
    ["en", "work", "Work"],
    ["en", "other", "Other"],
    ["hi", "home", "घर"],
    ["hi", "work", "ऑफ़िस"],
    ["hi", "other", "अन्य"],
    ["mr", "home", "घर"],
    ["mr", "work", "ऑफिस"],
    ["mr", "other", "इतर"],
  ] as const)("in %s, %s reads %s", (lang, label, text) => {
    show(lang, label);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByText(label)).not.toBeInTheDocument();
  });

  // FAILURE CAUGHT: an older or future label dropped, or shown as a raw key.
  it("shows a label it doesn't know as typed", () => {
    show("hi", "Mum's place");
    expect(screen.getByText("Mum's place")).toBeInTheDocument();
  });

  // FAILURE CAUGHT: an empty line (or "Other") above an address with no label.
  it("shows only the address when there is no label", () => {
    show("en", "");
    expect(screen.getByText(FULL).parentElement!.children).toHaveLength(1);
  });
});
