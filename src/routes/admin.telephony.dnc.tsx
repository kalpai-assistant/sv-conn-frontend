/**
 * Admin Telephony → DNC — SVC-506 stub.
 *
 * SVC-504 lays this route down so the nav shell is complete; SVC-506 swaps
 * the component in with the full DNC manager (add/remove, audit log wiring).
 */
import { createFileRoute } from "@tanstack/react-router";

import { TelephonyTabs } from "@/components/admin/TelephonyTabs";

export const Route = createFileRoute("/admin/telephony/dnc")({
  component: AdminTelephonyDncPage,
});

function AdminTelephonyDncPage() {
  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <TelephonyTabs />
      <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center">
        <h1 className="text-lg font-semibold text-foreground">Do-not-call list</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Coming in SVC-506 — DNC CRUD with role-gated remove and SVC-423 audit log entries.
        </p>
      </div>
    </div>
  );
}
