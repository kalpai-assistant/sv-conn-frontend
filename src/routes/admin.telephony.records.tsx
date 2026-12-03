/**
 * Admin Telephony → Call Records — SVC-505 stub.
 *
 * SVC-504 lays this route down so the nav shell is complete; SVC-505 swaps
 * the component in with the full filterable table + CSV export + recording
 * playback.
 */
import { createFileRoute } from "@tanstack/react-router";

import { TelephonyTabs } from "@/components/admin/TelephonyTabs";

export const Route = createFileRoute("/admin/telephony/records")({
  component: AdminTelephonyRecordsPage,
});

function AdminTelephonyRecordsPage() {
  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <TelephonyTabs />
      <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center">
        <h1 className="text-lg font-semibold text-foreground">Call records</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Coming in SVC-505 — searchable call records with recording playback and CSV export.
        </p>
      </div>
    </div>
  );
}
