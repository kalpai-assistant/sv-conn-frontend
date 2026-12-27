/**
 * Photos and videos of a service or category (SVC-543), on its edit form. The
 * upload pipeline, the queue and the rules are in lib/catalog-media.ts; the
 * canvas and <video> work in lib/media-browser.ts.
 *
 * The grid starts from the page's data (detail.media) and from then on follows
 * only the answers to its own writes. It doesn't follow later refetches of the
 * page: one that started before a register committed would drop the new photo.
 * Uploads live here, not in the form, so a refetch of the page (the form's own
 * save) keeps them and their progress.
 *
 * Rendered outside the form element, so none of its buttons or inputs submits it.
 */
import { useEffect, useId, useRef, useState, useSyncExternalStore, type DragEvent } from "react";
import { ChevronLeft, ChevronRight, Film, Trash2, Upload } from "lucide-react";
import { FormError } from "@/components/catalog/Field";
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
import {
  ALT_PLACEHOLDER,
  ALT_TEXT_MAX,
  MAX_MEDIA,
  MEDIA_HELP,
  coverId,
  createUploadQueue,
  deleteMedia,
  makeUploadRunner,
  mediaErrorMessage,
  moveIds,
  patchMedia,
  planPick,
  putWithProgress,
  registerMedia,
  reorderMedia,
  requestUploadUrl,
  usedCount,
  type AdminMediaRow,
  type MediaOwner,
  type UploadItem,
} from "@/lib/catalog-media";
import { prepareFile } from "@/lib/media-browser";

export const SAVE_FIRST = "Save first to add photos";

const ACCEPT = "image/*,video/mp4";

type Props = {
  owner: MediaOwner;
  /** Null on the create form: nothing to attach to yet. */
  ownerId: string | null;
  media: AdminMediaRow[] | undefined;
};

export function MediaManager({ owner, ownerId, media }: Props) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="min-w-0 space-y-3">
      <h3 id={headingId} className="text-sm font-semibold">
        Photos and videos
      </h3>
      {ownerId === null ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          {SAVE_FIRST}
        </p>
      ) : (
        <Manager owner={owner} ownerId={ownerId} initial={media ?? []} />
      )}
    </section>
  );
}

const label = (row: AdminMediaRow, index: number) =>
  `${row.kind === "video" ? "video" : "photo"} ${index + 1}`;

const PHASE_TEXT: Record<UploadItem["phase"], string> = {
  queued: "Waiting…",
  preparing: "Preparing…",
  uploading: "Uploading…",
  registering: "Saving…",
  failed: "Failed",
};

function Manager({
  owner,
  ownerId,
  initial,
}: {
  owner: MediaOwner;
  ownerId: string;
  initial: AdminMediaRow[];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const helpId = useId();
  const [rows, setRows] = useState<AdminMediaRow[]>(initial);
  const [queue] = useState(() =>
    createUploadQueue({
      run: makeUploadRunner(owner, ownerId, {
        prepare: prepareFile,
        requestUploadUrl,
        put: putWithProgress,
        register: registerMedia,
      }),
      onUploaded: (row) => setRows((current) => [...current, row]),
    }),
  );
  const items = useSyncExternalStore(queue.subscribe, queue.items);
  const [pickMessages, setPickMessages] = useState<string[]>([]);
  const [gridError, setGridError] = useState<string | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [deleting, setDeleting] = useState<{ row: AdminMediaRow; name: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const used = usedCount(rows, items);
  const full = used >= MAX_MEDIA;
  const cover = coverId(rows);
  const busy = items.length > 0 && items.some((item) => item.phase !== "failed");

  // Leaving mid-upload loses the files still on their way.
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  function pick(files: FileList | null) {
    if (!files || files.length === 0) return;
    const plan = planPick(Array.from(files), rows, items);
    setPickMessages(plan.messages);
    if (plan.accepted.length > 0) queue.add(plan.accepted);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragOver(false);
    if (!full) pick(event.dataTransfer.files);
  }

  async function move(index: number, delta: -1 | 1) {
    const ids = moveIds(rows, index, delta);
    if (!ids || ordering) return;
    setOrdering(true);
    setGridError(null);
    try {
      setRows(await reorderMedia(owner, ownerId, ids));
    } catch (err) {
      setGridError(mediaErrorMessage(err));
    } finally {
      setOrdering(false);
    }
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!full) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        data-testid="media-drop-zone"
        className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center ${
          dragOver ? "border-primary bg-primary/10" : "border-border"
        } ${full ? "opacity-60" : ""}`}
      >
        <Upload aria-hidden className="size-6 text-muted-foreground" />
        <Button
          type="button"
          variant="outline"
          disabled={full}
          aria-describedby={helpId}
          onClick={() => inputRef.current?.click()}
        >
          Add photos or videos
        </Button>
        <p className="text-xs text-muted-foreground">
          {full ? "The limit is reached. Delete one to add more." : "or drop files here"}
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          data-testid="media-file-input"
          onChange={(event) => {
            pick(event.target.files);
            event.target.value = "";
          }}
        />
      </div>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p id={helpId} className="max-w-prose text-xs text-muted-foreground">
          {MEDIA_HELP}
        </p>
        <p className="text-sm font-medium tabular-nums" aria-label={`${used} of ${MAX_MEDIA} used`}>
          {used}/{MAX_MEDIA}
        </p>
      </div>

      {pickMessages.length > 0 && (
        <ul role="alert" className="space-y-1 text-xs text-destructive [overflow-wrap:anywhere]">
          {pickMessages.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}

      {items.length > 0 && (
        <ul aria-label="Uploads" className="space-y-2">
          {items.map((item) => (
            <UploadRow
              key={item.id}
              item={item}
              canRetry={!full}
              onRetry={() => queue.retry(item.id)}
              onRemove={() => queue.remove(item.id)}
            />
          ))}
        </ul>
      )}

      {gridError && <FormError message={gridError} />}

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No photos or videos yet.</p>
      ) : (
        <ul
          aria-label="Photos and videos, in order"
          aria-busy={ordering}
          // Sized by the column it sits in (the edit card is narrow), not the viewport.
          className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3"
        >
          {rows.map((row, index) => (
            <MediaTile
              key={row.id}
              row={row}
              name={label(row, index)}
              isCover={row.id === cover}
              first={index === 0}
              last={index === rows.length - 1}
              ordering={ordering}
              onMove={(delta) => move(index, delta)}
              onDelete={() => setDeleting({ row, name: label(row, index) })}
              onSaved={(saved) =>
                setRows((current) => current.map((r) => (r.id === saved.id ? saved : r)))
              }
            />
          ))}
        </ul>
      )}

      {deleting && (
        <DeleteDialog
          row={deleting.row}
          name={deleting.name}
          onClose={() => setDeleting(null)}
          onDeleted={(id) => {
            setDeleting(null);
            setRows((current) => current.filter((r) => r.id !== id));
          }}
        />
      )}
    </div>
  );
}

function UploadRow({
  item,
  canRetry,
  onRetry,
  onRemove,
}: {
  item: UploadItem;
  canRetry: boolean;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const failed = item.phase === "failed";
  const percent = Math.round(item.progress * 100);
  return (
    <li className="space-y-1.5 rounded-lg border border-border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{item.file.name}</span>
        {failed ? (
          <span className="flex items-center gap-2">
            <span className="text-destructive">{item.retryable ? "Failed —" : "Failed"}</span>
            {item.retryable && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!canRetry}
                aria-label={`Retry ${item.file.name}`}
                onClick={onRetry}
              >
                Retry
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={`Remove ${item.file.name} from the list`}
              onClick={onRemove}
            >
              Remove
            </Button>
          </span>
        ) : (
          <span className="text-xs text-muted-foreground tabular-nums">
            {PHASE_TEXT[item.phase]}
            {item.phase === "uploading" ? ` ${percent}%` : ""}
          </span>
        )}
      </div>
      {failed ? (
        <p role="alert" className="text-xs text-destructive [overflow-wrap:anywhere]">
          {item.error}
        </p>
      ) : (
        <div
          role="progressbar"
          aria-label={`Upload of ${item.file.name}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
        </div>
      )}
    </li>
  );
}

function MediaTile({
  row,
  name,
  isCover,
  first,
  last,
  ordering,
  onMove,
  onDelete,
  onSaved,
}: {
  row: AdminMediaRow;
  name: string;
  isCover: boolean;
  first: boolean;
  last: boolean;
  ordering: boolean;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
  onSaved: (row: AdminMediaRow) => void;
}) {
  const altId = useId();
  const [alt, setAlt] = useState(row.alt_text ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const thumb = row.kind === "video" ? row.poster_url : row.url;

  async function saveAlt() {
    const next = alt.trim();
    if (next === (row.alt_text ?? "") || status === "saving") return;
    setStatus("saving");
    setError(null);
    try {
      const saved = await patchMedia(row.id, { alt_text: next || null });
      onSaved(saved);
      setAlt(saved.alt_text ?? "");
      setStatus("saved");
    } catch (err) {
      setError(mediaErrorMessage(err));
      setStatus("idle");
    }
  }

  return (
    <li
      className={`flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card ${
        row.is_active ? "" : "opacity-60"
      }`}
    >
      <div className="relative aspect-[4/3] bg-muted">
        {thumb ? (
          <img
            src={thumb}
            alt={row.alt_text ?? ""}
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <Film aria-hidden className="size-8" />
          </div>
        )}
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          {isCover && (
            <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
              Cover
            </span>
          )}
          {!row.is_active && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              Hidden
            </span>
          )}
        </div>
        {row.kind === "video" && (
          <span
            className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-xs font-medium"
            aria-label="Video"
          >
            <Film aria-hidden className="size-3.5" />
            {row.duration_seconds ? `${row.duration_seconds}s` : null}
          </span>
        )}
      </div>
      <div className="space-y-2 p-3">
        <span className="block text-xs font-medium capitalize text-muted-foreground">{name}</span>
        <div className="flex items-center justify-between gap-1">
          <div className="flex gap-1">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={first || ordering}
              aria-label={`Move ${name} left`}
              onClick={() => onMove(-1)}
            >
              <ChevronLeft aria-hidden className="size-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={last || ordering}
              aria-label={`Move ${name} right`}
              onClick={() => onMove(1)}
            >
              <ChevronRight aria-hidden className="size-4" />
            </Button>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Delete ${name}`}
            onClick={onDelete}
          >
            <Trash2 aria-hidden className="size-4" />
          </Button>
        </div>
        <label htmlFor={altId} className="sr-only">
          Alt text for {name}
        </label>
        <Input
          id={altId}
          value={alt}
          maxLength={ALT_TEXT_MAX}
          placeholder={ALT_PLACEHOLDER}
          autoComplete="off"
          className="text-xs"
          aria-invalid={error ? true : undefined}
          onChange={(event) => {
            setAlt(event.target.value);
            setStatus("idle");
          }}
          onBlur={saveAlt}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
        <p role="status" className="min-h-4 text-xs text-muted-foreground">
          {status === "saving" ? "Saving…" : status === "saved" ? "Saved." : ""}
        </p>
        {error && (
          <p role="alert" className="text-xs text-destructive [overflow-wrap:anywhere]">
            {error}
          </p>
        )}
      </div>
    </li>
  );
}

function DeleteDialog({
  row,
  name,
  onClose,
  onDeleted,
}: {
  row: AdminMediaRow;
  name: string;
  onClose: () => void;
  onDeleted: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteMedia(row.id);
      onDeleted(row.id);
    } catch (err) {
      setError(mediaErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="grid-cols-[minmax(0,1fr)]">
        <DialogHeader>
          <DialogTitle>Delete {name}?</DialogTitle>
          <DialogDescription>
            It's removed from the app and from storage. This can't be undone.
          </DialogDescription>
        </DialogHeader>
        {error && <FormError message={error} />}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Keep
          </Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={remove}>
            {busy ? "Deleting…" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
