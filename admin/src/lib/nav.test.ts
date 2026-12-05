import { describe, expect, it } from "vitest";
import { canOpen, sectionsFor } from "@/lib/nav";
import type { AdminRole } from "@/lib/auth";

const titles = (role: AdminRole) => sectionsFor(role).map((section) => section.title);

describe("role-based sidebar", () => {
  it("shows ops Operator, Analytics and Support", () => {
    expect(titles("ops")).toEqual(["Operator", "Analytics", "Support"]);
  });

  it("shows support Operator and Support, without Analytics or Audit", () => {
    expect(titles("support")).toEqual(["Operator", "Support"]);
  });

  it("shows admin every section", () => {
    expect(titles("admin")).toEqual(["Operator", "Analytics", "Support", "Audit"]);
  });
});

describe("canOpen", () => {
  it.each<AdminRole>(["admin", "ops", "support"])("always lets %s open the home page", (role) => {
    expect(canOpen(role, "/")).toBe(true);
  });

  it("lets ops open Operator screens, including sub-paths and a trailing slash", () => {
    expect(canOpen("ops", "/operator/kyc")).toBe(true);
    expect(canOpen("ops", "/operator/kyc/")).toBe(true);
    expect(canOpen("ops", "/operator/kyc/some-id")).toBe(true);
  });

  it.each<AdminRole>(["admin", "ops", "support"])(
    "lets %s open the support lookup (SVC-433)",
    (role) => {
      expect(canOpen(role, "/support/lookup")).toBe(true);
    },
  );

  // FAILURE CAUGHT: the entry put in a section support can't see, so canOpen (deny by
  // default) sends support away from a screen they're meant to read.
  it.each<AdminRole>(["admin", "ops", "support"])(
    "lets %s open the service request queue (SVC-440)",
    (role) => {
      expect(canOpen(role, "/operator/service-requests")).toBe(true);
    },
  );

  it("still closes the audit log to ops", () => {
    expect(canOpen("ops", "/audit")).toBe(false);
  });

  it.each<AdminRole>(["admin", "ops"])("lets %s open both dashboards (SVC-432)", (role) => {
    expect(canOpen(role, "/analytics/overview")).toBe(true);
    expect(canOpen(role, "/analytics/supply")).toBe(true);
  });

  it("closes the dashboards to support, even typed in (SVC-432)", () => {
    expect(canOpen("support", "/analytics/overview")).toBe(false);
    expect(canOpen("support", "/analytics/supply")).toBe(false);
    expect(canOpen("support", "/analytics/supply/")).toBe(false);
  });

  it("opens the audit log to admin only", () => {
    expect(canOpen("admin", "/audit")).toBe(true);
    expect(canOpen("ops", "/audit")).toBe(false);
    expect(canOpen("support", "/audit")).toBe(false);
  });

  it.each<AdminRole>(["admin", "ops", "support"])("lets %s open the bookings screen", (role) => {
    expect(canOpen(role, "/operator/bookings")).toBe(true);
  });

  it.each<AdminRole>(["admin", "ops", "support"])("lets %s open the payouts screen", (role) => {
    expect(canOpen(role, "/operator/payouts")).toBe(true);
  });

  it.each<AdminRole>(["admin", "ops", "support"])(
    "lets %s open both directories and their detail pages (SVC-427)",
    (role) => {
      expect(canOpen(role, "/operator/sps")).toBe(true);
      expect(canOpen(role, "/operator/sps/5b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e")).toBe(true);
      expect(canOpen(role, "/operator/pros")).toBe(true);
      expect(canOpen(role, "/operator/pros/7d3f4e5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a")).toBe(true);
    },
  );

  it("closes the old Teams placeholder, and lookalikes of the new paths", () => {
    expect(canOpen("admin", "/operator/teams")).toBe(false);
    expect(canOpen("admin", "/operator/spsx")).toBe(false);
    expect(canOpen("admin", "/operator/prosper")).toBe(false);
  });

  it("denies a path no sidebar lists, for every role", () => {
    expect(canOpen("admin", "/operator/not-in-the-sidebar")).toBe(false);
    expect(canOpen("admin", "/operator/kyc-lookalike")).toBe(false);
  });
});
