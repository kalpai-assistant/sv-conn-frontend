/**
 * Reject a service request by pointing the SP at an existing service (SVC-442).
 *
 * The picker opens on the detail's top 3 similar services, with nothing selected:
 * one click on Recommend submits, so a pre-ticked row could be sent by accident
 * (the same rule as the Teams reassign picker). Typing 2+ characters searches the
 * whole active catalog instead; clearing the box brings the 3 back.
 *
 * The rows are native radio inputs, so Tab reaches the group and the arrow keys
 * move the pick. If someone else resolved the request first, the dialog stays open
 * with that message and only a Close button, while the screen behind it refreshes.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiFetch } from "@/lib/api";
import {
  SERVICE_SEARCH_MAX_CHARS,
  formatPriceWithUnit,
  isStaleRequestError,
  pickerRows,
  pickerSearches,
  rejectErrorCopy,
  serviceRequestRecommendPath,
  serviceSearchPath,
  type ServiceRequestDetail,
  type ServiceSearchHit,
  type SimilarService,
} from "@/lib/service-requests";
import { useApiGet } from "@/lib/use-api-get";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const SEARCH_DELAY_MS = 250;

export function RecommendServiceDialog({
  open,
  requestId,
  proposedName,
  similar,
  onClose,
  onResolved,
  onStale,
}: {
  open: boolean;
  requestId: string;
  proposedName: string;
  /** The detail's similar services; the picker opens on the first 3. */
  similar: SimilarService[];
  onClose: () => void;
  /** After a 200, with the updated detail. The dialog closes itself. */
  onResolved: (detail: ServiceRequestDetail) => void;
  /** The request isn't what the screen thought (409, 404, 403): refetch. */
  onStale: () => void;
}) {
  const [picked, setPicked] = useState<ServiceSearchHit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  // Bumped after a 422 for the picked service, so the list refetches without it.
  const [searchKey, setSearchKey] = useState(0);
  const inFlight = useRef(false);

  function close() {
    if (busy) return;
    setPicked(null);
    setError(null);
    setStale(false);
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || stale || !picked) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const detail = await apiFetch<ServiceRequestDetail>(serviceRequestRecommendPath(requestId), {
        method: "POST",
        body: JSON.stringify({ recommended_service_id: picked.service_id }),
      });
      setPicked(null);
      onResolved(detail);
    } catch (caught) {
      setError(rejectErrorCopy(caught));
      if (isStaleRequestError(caught)) {
        setStale(true);
        onStale();
      } else if (caught instanceof ApiError && caught.code === "RECOMMENDED_SERVICE_INVALID") {
        setPicked(null);
        setSearchKey((n) => n + 1);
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
            <DialogTitle className="[overflow-wrap:anywhere]">
              Recommend an existing service for: {proposedName}
            </DialogTitle>
            <DialogDescription>
              The request is rejected and the SP is pointed at the service you pick.
            </DialogDescription>
          </DialogHeader>

          {open && (
            <ServicePicker
              key={searchKey}
              similar={similar}
              picked={picked}
              disabled={busy || stale}
              onPick={(row) => {
                setPicked(row);
                if (!stale) setError(null);
              }}
            />
          )}

          {error && (
            <p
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
                <Button type="submit" className={FOCUS} disabled={busy || !picked}>
                  {busy ? "Recommending…" : "Recommend"}
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ServicePicker({
  similar,
  picked,
  disabled,
  onPick,
}: {
  similar: SimilarService[];
  picked: ServiceSearchHit | null;
  disabled: boolean;
  onPick: (row: ServiceSearchHit) => void;
}) {
  const inputId = useId();
  const groupName = useId();
  const [q, setQ] = useState("");
  const [sent, setSent] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSent(q), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [q]);

  const searching = pickerSearches(q);
  // Until the debounce catches up with what's typed, the old answer isn't this one.
  const settled = sent === q;
  const search = useApiGet<ServiceSearchHit[]>(serviceSearchPath(sent));
  const results = search.status === "ready" ? search.data : [];
  const rows = pickerRows(q, similar, results);
  const loading = searching && (!settled || search.status === "loading");

  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={inputId}>Search the catalog</Label>
      <Input
        id={inputId}
        type="search"
        autoComplete="off"
        maxLength={SERVICE_SEARCH_MAX_CHARS}
        placeholder="e.g. window"
        value={q}
        disabled={disabled}
        className={FOCUS}
        onChange={(event) => setQ(event.target.value)}
      />
      <p className="text-xs text-muted-foreground">
        {searching
          ? "Active services in any category."
          : "Suggested from the similar services. Type 2 or more characters to search."}
      </p>
      <fieldset
        aria-label="Services to recommend"
        disabled={disabled}
        className="max-h-64 min-w-0 overflow-y-auto rounded-md border [color-scheme:light_dark]"
      >
        {loading && <LoadingState rows={2} />}
        {!loading && searching && search.status === "error" && (
          <p className="p-3 text-sm text-destructive">
            Couldn&apos;t search the catalog.{" "}
            <button
              type="button"
              className={`rounded-sm underline ${FOCUS}`}
              onClick={search.retry}
            >
              Try again
            </button>
          </p>
        )}
        {!loading && !(searching && search.status === "error") && rows.length === 0 && (
          <p className="p-3 text-sm text-muted-foreground">
            {searching
              ? "No active service matches."
              : "No similar services to suggest. Search above."}
          </p>
        )}
        {!loading && rows.length > 0 && (
          <ul>
            {rows.map((row) => {
              const isPicked = picked?.service_id === row.service_id;
              return (
                <li key={row.service_id} className="border-b last:border-b-0">
                  <label
                    className={`flex cursor-pointer items-center gap-3 px-3 py-2 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-ring ${
                      isPicked ? "bg-primary/10" : "hover:bg-secondary/60"
                    }`}
                  >
                    <input
                      type="radio"
                      name={groupName}
                      value={row.service_id}
                      checked={isPicked}
                      onChange={() => onPick(row)}
                      className="size-4 shrink-0 accent-primary focus-visible:outline-none"
                    />
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      {row.service_name} · {row.category_name} ·{" "}
                      <span className="tabular-nums">
                        {formatPriceWithUnit(row.base_price, row.price_unit)}
                      </span>
                    </span>
                    {isPicked && (
                      <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>
    </div>
  );
}
