/**
 * Reject a service request with a reason the SP will see (SVC-442). The reason is
 * checked here the way the backend checks it (trimmed, 1..500), so a blank one is
 * never sent.
 *
 * If someone else resolved the request first, the dialog stays open with that
 * message and only a Close button, while the screen behind it refreshes.
 */
import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api";
import {
  SR_REASON_MAX,
  checkServiceRequestReason,
  isStaleRequestError,
  rejectErrorCopy,
  serviceRequestRejectPath,
  type ServiceRequestDetail,
} from "@/lib/service-requests";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function RejectWithReasonDialog({
  open,
  requestId,
  proposedName,
  onClose,
  onResolved,
  onStale,
}: {
  open: boolean;
  requestId: string;
  proposedName: string;
  onClose: () => void;
  /** After a 200, with the updated detail. The dialog closes itself. */
  onResolved: (detail: ServiceRequestDetail) => void;
  /** The request isn't what the screen thought (409, 404, 403): refetch. */
  onStale: () => void;
}) {
  const reasonId = useId();
  const errorId = useId();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  function close() {
    if (busy) return;
    setReason("");
    setError(null);
    setStale(false);
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || stale) return;
    const check = checkServiceRequestReason(reason);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const detail = await apiFetch<ServiceRequestDetail>(serviceRequestRejectPath(requestId), {
        method: "POST",
        body: JSON.stringify({ reason: check.reason }),
      });
      setReason("");
      onResolved(detail);
    } catch (caught) {
      setError(rejectErrorCopy(caught));
      if (isStaleRequestError(caught)) {
        setStale(true);
        onStale();
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-h-[90vh] grid-cols-[minmax(0,1fr)] overflow-y-auto [color-scheme:light_dark]">
        <form onSubmit={submit} className="min-w-0 space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle className="[overflow-wrap:anywhere]">Reject: {proposedName}</DialogTitle>
            <DialogDescription>
              The SP will see this reason with the rejection. Be specific about what to change.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor={reasonId}>Reason (shown to SP)</Label>
            <Textarea
              id={reasonId}
              rows={4}
              value={reason}
              disabled={busy || stale}
              aria-invalid={error !== null && !stale}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => {
                setReason(event.target.value);
                if (!stale) setError(null);
              }}
            />
            <p className="flex justify-end text-xs text-muted-foreground">
              <span className="tabular-nums">
                {reason.trim().length}/{SR_REASON_MAX}
              </span>
            </p>
          </div>

          {error && (
            <p
              id={errorId}
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive [overflow-wrap:anywhere]"
            >
              {error}
            </p>
          )}

          <DialogFooter className="gap-2">
            {stale ? (
              <Button type="button" className={FOCUS} onClick={close}>
                Close
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className={FOCUS}
                  disabled={busy}
                  onClick={close}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="destructive" className={FOCUS} disabled={busy}>
                  {busy ? "Rejecting…" : "Reject"}
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
