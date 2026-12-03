/**
 * An SP's active service request ban (SVC-508), shown on the request detail's SP
 * block and on the SP page: "Banned until <date>", the spam check's reason, and
 * for admin + ops a "Clear ban" button behind a confirm.
 *
 * Clearing ends the ban now: the SP can submit again, and a later ban counts only
 * requests resolved after the clear. The clear is in the admin-only audit log, not
 * in the SP page's history (that lists only the three team actions, SVC-423).
 *
 * On success, or when the ban turns out to be gone already (409), the dialog
 * closes and `onChanged` refetches the screen, which then shows no ban line.
 */
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError, apiFetch } from "@/lib/api";
import { formatIst } from "@/lib/bookings";
import { clearBanErrorCopy, clearBanPath, type SpActiveBan } from "@/lib/service-requests";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function SpBanLine({
  ban,
  spUserId,
  spName,
  canClear,
  onChanged,
}: {
  ban: SpActiveBan;
  spUserId: string;
  spName: string;
  /** admin + ops; support sees the ban without the button. */
  canClear: boolean;
  /** The ban was cleared, or was already gone: refetch. */
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-1.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
      <p className="font-medium text-destructive">
        Banned from service requests until {formatIst(ban.banned_until)}
      </p>
      <p className="text-muted-foreground [overflow-wrap:anywhere]">{ban.reason}</p>
      {canClear && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className={FOCUS}
          onClick={() => setOpen(true)}
        >
          Clear ban
        </Button>
      )}
      {canClear && (
        <ClearBanDialog
          open={open}
          spUserId={spUserId}
          spName={spName}
          onClose={() => setOpen(false)}
          onCleared={() => {
            setOpen(false);
            onChanged();
          }}
        />
      )}
    </div>
  );
}

export function ClearBanDialog({
  open,
  spUserId,
  spName,
  onClose,
  onCleared,
}: {
  open: boolean;
  spUserId: string;
  spName: string;
  onClose: () => void;
  /** After a 200, or a 409 (already ended): the caller closes and refetches. */
  onCleared: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  function close() {
    if (busy) return;
    setError(null);
    onClose();
  }

  async function confirm() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(clearBanPath(spUserId), { method: "POST" });
      onCleared();
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === "SP_BAN_NOT_ACTIVE") {
        // Already ended: nothing to clear, the screen is just out of date.
        onCleared();
      } else {
        setError(clearBanErrorCopy(caught));
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] [color-scheme:light_dark]">
        <DialogHeader>
          <DialogTitle className="[overflow-wrap:anywhere]">Clear {spName}'s ban?</DialogTitle>
          <DialogDescription>
            They can submit service requests again right away. A later ban counts only requests
            resolved after now.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive [overflow-wrap:anywhere]"
          >
            {error}
          </p>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" className={FOCUS} disabled={busy} onClick={close}>
            Cancel
          </Button>
          <Button type="button" className={FOCUS} disabled={busy} onClick={confirm}>
            {busy ? "Clearing…" : "Clear ban"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
