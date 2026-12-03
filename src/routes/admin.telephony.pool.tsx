/**
 * Admin Telephony → Pool (SVC-504).
 *
 * Operate the Exotel virtual-number pool from the admin console:
 *   - Utilization gauge: N of M numbers in use (active mapping = in use)
 *   - Table: e164, status, current booking (if any), 24h call count
 *   - Add a number (purchased on Exotel's side first, then entered here)
 *   - Disable / re-enable a number without removing it from history
 *
 * Auth: /admin/* is gated by AppGate (admin role required). Backend endpoints
 * are gated by `require_role("admin")` on top — belt and braces.
 *
 * Polling: 10s via useAdminPool. Over SVC-454 refresh baked default.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Phone, Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TelephonyTabs } from "@/components/admin/TelephonyTabs";
import { ApiError } from "@/lib/api";
import { useAddPoolNumber, useAdminPool, useUpdatePoolStatus } from "@/hooks/useAdminCallMasking";
import type { PoolRow, VirtualNumberStatus } from "@/types/call-masking";

export const Route = createFileRoute("/admin/telephony/pool")({
  component: AdminTelephonyPoolPage,
});

function AdminTelephonyPoolPage() {
  const pool = useAdminPool();

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <TelephonyTabs />
      <header className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-foreground">Virtual Number Pool</h1>
          <p className="text-sm text-muted-foreground">
            Exotel numbers available to the allocator. Disable a number to take it out of rotation
            without losing its call history.
          </p>
        </div>
        <AddNumberButton disabled={pool.isLoading} capHit={isCapHit(pool.data)} />
      </header>

      {pool.isError ? <ErrorBanner error={pool.error} onRetry={() => void pool.refetch()} /> : null}

      {pool.data ? <UtilizationGauge data={pool.data} /> : null}

      <div className="mt-4 overflow-x-auto rounded-lg border border-border bg-card">
        {pool.isLoading && !pool.data ? (
          <div className="flex items-center justify-center p-8 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> Loading…
          </div>
        ) : null}
        {pool.data && pool.data.numbers.length === 0 ? <EmptyState /> : null}
        {pool.data && pool.data.numbers.length > 0 ? <PoolTable rows={pool.data.numbers} /> : null}
      </div>
    </div>
  );
}

function isCapHit(data: { in_use: number; total: number; cap: number } | undefined): boolean {
  if (!data) return false;
  // Cap applies to live rows (active + disabled). The allocator's "in use"
  // sits inside the active bucket; we can add past "in_use" freely up to cap.
  return data.total >= data.cap;
}

function UtilizationGauge({ data }: { data: { in_use: number; total: number; cap: number } }) {
  const pct = data.total === 0 ? 0 : Math.round((data.in_use / data.total) * 100);
  // Warn when rotation is thin — hard-coded 80% threshold per SVC-504 bake.
  const warn = pct >= 80 && data.total > 0;

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <Phone className="h-5 w-5 text-primary" aria-hidden="true" />
        <span className="text-base font-semibold text-foreground">
          {data.in_use} of {data.total} numbers in use
        </span>
      </div>
      <Badge variant={warn ? "destructive" : "secondary"}>{pct}% utilization</Badge>
      <span className="text-xs text-muted-foreground">
        Cap: {data.cap} (`CALL_MASKING_POOL_MAX`)
      </span>
    </div>
  );
}

function PoolTable({ rows }: { rows: PoolRow[] }) {
  return (
    <table className="w-full min-w-[640px] text-sm">
      <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
        <tr>
          <th className="px-3 py-2 text-left font-medium">Number</th>
          <th className="px-3 py-2 text-left font-medium">Status</th>
          <th className="px-3 py-2 text-left font-medium">Current booking</th>
          <th className="px-3 py-2 text-right font-medium">Calls (24h)</th>
          <th className="px-3 py-2 text-right font-medium">Actions</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <PoolTableRow key={row.id} row={row} />
        ))}
      </tbody>
    </table>
  );
}

function PoolTableRow({ row }: { row: PoolRow }) {
  const update = useUpdatePoolStatus();
  const next: VirtualNumberStatus = row.status === "active" ? "disabled" : "active";

  const flip = () =>
    update.mutate(
      { id: row.id, body: { status: next } },
      {
        onSuccess: () =>
          toast.success(next === "disabled" ? "Number disabled" : "Number re-enabled"),
        onError: (err) => toast.error(err.message ?? "Update failed"),
      },
    );

  return (
    <tr className="border-t border-border">
      <td className="px-3 py-2 font-mono text-foreground">{row.e164}</td>
      <td className="px-3 py-2">
        <StatusBadge status={row.status} />
      </td>
      <td className="px-3 py-2">
        {row.current_mapping ? (
          <a
            href={`/admin/bookings?booking=${row.current_mapping.booking_id}`}
            className="font-mono text-xs text-primary underline-offset-2 hover:underline"
          >
            {row.current_mapping.booking_id.slice(0, 8)}…
          </a>
        ) : (
          <span className="text-xs text-muted-foreground">idle</span>
        )}
      </td>
      <td className="px-3 py-2 text-right tabular-nums text-foreground">{row.calls_24h}</td>
      <td className="px-3 py-2 text-right">
        <Button
          size="sm"
          variant={row.status === "active" ? "outline" : "default"}
          onClick={flip}
          disabled={update.isPending || row.status === "retired"}
        >
          {update.isPending ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          ) : row.status === "active" ? (
            "Disable"
          ) : (
            "Enable"
          )}
        </Button>
      </td>
    </tr>
  );
}

function StatusBadge({ status }: { status: VirtualNumberStatus }) {
  if (status === "active") {
    return <Badge className="bg-green-100 text-green-900 hover:bg-green-100">Active</Badge>;
  }
  if (status === "disabled") {
    return <Badge variant="secondary">Disabled</Badge>;
  }
  return <Badge variant="outline">Retired</Badge>;
}

function EmptyState() {
  return (
    <div className="p-8 text-center">
      <Phone className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
      <p className="mt-2 text-sm font-medium text-foreground">No numbers in the pool yet</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Purchase a number on the Exotel dashboard, then add it here so the allocator can pick it.
      </p>
    </div>
  );
}

function ErrorBanner({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3 rounded-lg border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
      <span>{error?.message ?? "Failed to load pool"}</span>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function AddNumberButton({ disabled, capHit }: { disabled: boolean; capHit: boolean }) {
  const [open, setOpen] = useState(false);
  const [e164, setE164] = useState("");
  const [notes, setNotes] = useState("");
  const add = useAddPoolNumber();

  const submit = () => {
    const trimmed = e164.trim();
    if (!trimmed) {
      toast.error("E.164 is required (e.g. +918065012345)");
      return;
    }
    add.mutate(
      { e164: trimmed, notes: notes.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(`${trimmed} added to pool`);
          setOpen(false);
          setE164("");
          setNotes("");
        },
        onError: (err) => {
          const msg =
            err instanceof ApiError ? (err.message ?? "Add failed") : (err.message ?? "Add failed");
          toast.error(msg);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={disabled || capHit} size="sm">
          <Plus className="mr-1 h-4 w-4" aria-hidden="true" /> Add number
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add virtual number</DialogTitle>
          <DialogDescription>
            Enter a number already purchased on the Exotel dashboard. The allocator picks from
            active rows in insertion order.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="pool-e164">E.164</Label>
            <Input
              id="pool-e164"
              placeholder="+918065012345"
              value={e164}
              onChange={(e) => setE164(e.target.value)}
              autoFocus
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pool-notes">Notes (optional)</Label>
            <Textarea
              id="pool-notes"
              placeholder="Mumbai pool · DLT entity XYZ"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={add.isPending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={add.isPending}>
            {add.isPending ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
