/**
 * One booking-status pill for customer, SP and Pro (SVC-522).
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusPill } from "@/components/StatusPill";
import { FixedLanguage } from "@/i18n/LanguageProvider";

const AUDIENCES = ["customer", "sp", "pro"] as const;

describe("StatusPill", () => {
  // FAILURE CAUGHT: the customer list printing the enum, as it did with
  // `b.status.replace("_", " ")` ("IN PROGRESS", "EN ROUTE").
  it("tells the customer what is happening, in words", () => {
    render(<StatusPill status="IN_PROGRESS" audience="customer" />);
    expect(screen.getByText("Service in progress")).toBeTruthy();
    expect(screen.queryByText(/IN.PROGRESS/)).toBeNull();
  });

  // FAILURE CAUGHT: the Pro reading the SP's "Accepted" for a job the SP gave
  // them (SVC-322), if the audience isn't passed through to statusText.
  it("reads ACCEPTED as assigned for a Pro and accepted for an SP", () => {
    const { unmount } = render(<StatusPill status="ACCEPTED" audience="pro" />);
    expect(screen.getByText("Assigned to you")).toBeTruthy();
    unmount();
    render(<StatusPill status="ACCEPTED" audience="sp" />);
    expect(screen.getByText("Accepted")).toBeTruthy();
  });

  // FAILURE CAUGHT: the raw enum on an SP or Pro pill. statusText returns
  // any status it has no label for as itself, REQUESTED included, so the
  // pill has to catch that case, not rely on statusText.
  it.each(AUDIENCES.flatMap((a) => ["SOMETHING_NEW", "REQUESTED"].map((s) => [a, s])))(
    "%s never sees a raw %s",
    (audience, status) => {
      const { container } = render(
        <StatusPill status={status} audience={audience as (typeof AUDIENCES)[number]} />,
      );
      expect(container.textContent).not.toMatch(/[A-Z]{2,}|_/);
    },
  );

  it("shows an unknown status as Updating…", () => {
    render(<StatusPill status="SOMETHING_NEW" audience="sp" />);
    expect(screen.getByText("Updating…")).toBeTruthy();
  });

  // FAILURE CAUGHT: the customer pill staying English inside a Hindi screen.
  it("speaks the screen's language", () => {
    render(
      <FixedLanguage lang="hi">
        <StatusPill status="COMPLETED" audience="customer" />
      </FixedLanguage>,
    );
    expect(screen.queryByText("Completed")).toBeNull();
  });

  // FAILURE CAUGHT: a call site keeping its own 10 px size or palette. Every
  // pill is 12 px and wears exactly one of the five tone classes.
  it("is 12 px and wears its tone", () => {
    const { container } = render(<StatusPill status="CANCELLED" audience="customer" />);
    const pill = container.firstElementChild!;
    expect(pill.className).toContain("text-xs");
    expect(pill.className).not.toMatch(/text-\[/);
    expect(pill.className).toContain("bg-destructive/10 text-destructive");
  });
});
