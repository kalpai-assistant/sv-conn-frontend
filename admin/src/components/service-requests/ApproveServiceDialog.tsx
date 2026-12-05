/**
 * Approve a service request (SVC-441): the admin settles the service as it will
 * go in the catalog, then one POST creates it with a Standard option at the
 * chosen commission and adds it to the proposing SP.
 *
 * The form starts from the SP's proposal, with an hour and 30%. It is checked with
 * the catalog's own service rules and the variant editor's percent rule, so most
 * mistakes never leave the browser. The backend stays the authority: a refusal
 * that names a field (a taken name, a category that changed) shows on that field,
 * and the dialog keeps the admin's edits.
 *
 * The SP's KYC is shown because the service is added to them whatever it is: they
 * get bookings for it once verified. A deactivated or deleted SP gets nothing; the
 * service is still created.
 *
 * If someone else resolved the request first, the dialog stays open with that
 * message and only a Close button, while the screen behind it refreshes, as the
 * rejects do. The content unmounts on close, so a reopen starts from the proposal.
 */
import { useId, useRef, useState, type FormEvent } from "react";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { Field, FormError, Segmented } from "@/components/catalog/Field";
import { MarkdownField } from "@/components/catalog/MarkdownField";
import { KycStatusPill } from "@/components/teams/TeamBadges";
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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiFetch } from "@/lib/api";
import {
  CATALOG_PATH,
  PRICE_UNIT_OPTIONS,
  catalogErrorField,
  minQtyLabel,
  needsMinQty,
  type CatalogCategoryNode,
  type CatalogTree,
  type FormErrors,
  type PriceUnit,
} from "@/lib/catalog";
import { formatRupees } from "@/lib/money";
import {
  APPROVE_FIELDS,
  approveCategoryGroups,
  approveErrorCopy,
  approveFormFrom,
  approvePreview,
  formatPriceWithUnit,
  isStaleRequestError,
  serviceRequestApprovePath,
  validateApproveForm,
  type ApproveField,
  type ApproveForm,
  type ServiceRequestDetail,
} from "@/lib/service-requests";
import { useApiGet } from "@/lib/use-api-get";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

interface Callbacks {
  onClose: () => void;
  /** After a 200, with the updated detail. */
  onResolved: (detail: ServiceRequestDetail) => void;
  /** The request isn't what the screen thought (409, 404, 403): refetch. */
  onStale: () => void;
}

export function ApproveServiceDialog({
  open,
  detail,
  ...callbacks
}: Callbacks & { open: boolean; detail: ServiceRequestDetail }) {
  const busy = useRef(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy.current && callbacks.onClose()}>
      <DialogContent className="max-h-[90vh] grid-cols-[minmax(0,1fr)] overflow-y-auto [color-scheme:light_dark] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="[overflow-wrap:anywhere]">
            Approve: {detail.proposed_name}
          </DialogTitle>
          <DialogDescription>
            Adds the service to the catalog with one Standard option, and to the SP's services.
          </DialogDescription>
        </DialogHeader>
        <SpNote sp={detail.sp} />
        <Categories detail={detail} busy={busy} {...callbacks} />
      </DialogContent>
    </Dialog>
  );
}

function SpNote({ sp }: { sp: ServiceRequestDetail["sp"] }) {
  const note = !sp.is_active
    ? "This SP's account is deactivated or deleted, so nothing will be added to them. The service is still created."
    : sp.kyc_status !== "verified"
      ? "Their KYC isn't verified yet. The service is added to them now; they get bookings for it once KYC is verified."
      : null;
  return (
    <section aria-label="Proposing SP" className="space-y-2">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Proposed by</span>
        <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{sp.display_name}</span>
        <KycStatusPill status={sp.kyc_status} />
      </p>
      {note && (
        <p className="rounded-md border border-border bg-muted p-3 text-sm text-foreground">
          {note}
        </p>
      )}
    </section>
  );
}

/** The catalog tree, for the category select. Fetched while the dialog is open. */
function Categories({
  detail,
  busy,
  ...callbacks
}: Callbacks & { detail: ServiceRequestDetail; busy: { current: boolean } }) {
  const tree = useApiGet<CatalogTree>(CATALOG_PATH);
  if (tree.status === "loading") return <LoadingState rows={4} />;
  if (tree.status === "error") {
    return <ErrorState message="Couldn't load the catalog's categories." onRetry={tree.retry} />;
  }
  return (
    <ApproveFormBody detail={detail} categories={tree.data.categories} busy={busy} {...callbacks} />
  );
}

type ServerError = { field: ApproveField | null; message: string };

function ApproveFormBody({
  detail,
  categories,
  busy: busyRef,
  onClose,
  onResolved,
  onStale,
}: Callbacks & {
  detail: ServiceRequestDetail;
  categories: CatalogCategoryNode[];
  busy: { current: boolean };
}) {
  const idBase = useId();
  const [form, setForm] = useState<ApproveForm>(() => approveFormFrom(detail, categories));
  const [errors, setErrors] = useState<FormErrors<ApproveField>>({});
  const [serverError, setServerError] = useState<ServerError | null>(null);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);

  const fieldId = (field: ApproveField) => `${idBase}-${field}`;
  const groups = approveCategoryGroups(categories);
  const preview = approvePreview(form);
  const showMinQty = needsMinQty(form.price_unit);
  // Inputs stay enabled while saving, so a refused field can take focus; only a
  // stale request locks them, since nothing can be sent any more.
  const locked = stale;

  function set<K extends ApproveField>(key: K, value: ApproveForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      // A unit change also settles the minimum quantity's error.
      const cleared: ApproveField[] = key === "price_unit" ? [key, "min_qty"] : [key];
      if (!cleared.some((name) => name in current)) return current;
      const next = { ...current };
      for (const name of cleared) delete next[name];
      return next;
    });
    setServerError((current) =>
      current && (current.field === key || current.field === null) ? null : current,
    );
  }

  function errorFor(field: ApproveField): string | undefined {
    return errors[field] ?? (serverError?.field === field ? serverError.message : undefined);
  }

  const field = (name: ApproveField) => ({ id: fieldId(name), error: errorFor(name) });
  const invalid = (name: ApproveField) => (errorFor(name) ? true : undefined);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busyRef.current || stale) return;
    const check = validateApproveForm(form, categories);
    if (!check.ok) {
      setErrors(check.errors);
      setServerError(null);
      const first = APPROVE_FIELDS.find((name) => name in check.errors);
      if (first) document.getElementById(fieldId(first))?.focus();
      return;
    }
    setErrors({});
    busyRef.current = true;
    setBusy(true);
    setServerError(null);
    try {
      const next = await apiFetch<ServiceRequestDetail>(serviceRequestApprovePath(detail.id), {
        method: "POST",
        body: JSON.stringify(check.values),
      });
      onResolved(next);
    } catch (caught) {
      const named = catalogErrorField(caught, APPROVE_FIELDS);
      setServerError({ field: named, message: approveErrorCopy(caught) });
      if (isStaleRequestError(caught)) {
        setStale(true);
        onStale();
      } else if (named) {
        document.getElementById(fieldId(named))?.focus();
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="min-w-0 space-y-5" noValidate aria-busy={busy}>
      <Field
        {...field("name")}
        label="Name"
        hint="3 to 200 characters. Unique within its category."
      >
        {(describedBy) => (
          <Input
            id={fieldId("name")}
            value={form.name}
            autoComplete="off"
            disabled={locked}
            aria-invalid={invalid("name")}
            aria-describedby={describedBy}
            onChange={(event) => set("name", event.target.value)}
          />
        )}
      </Field>

      <Field
        {...field("category_id")}
        label="Category"
        hint={`The SP proposed ${detail.category_name}. Only active categories that hold services are listed.`}
      >
        {(describedBy) => (
          <Select
            value={form.category_id}
            disabled={locked}
            onValueChange={(next) => set("category_id", next)}
          >
            <SelectTrigger
              id={fieldId("category_id")}
              className={FOCUS}
              aria-invalid={invalid("category_id")}
              aria-describedby={describedBy}
            >
              <SelectValue placeholder="Pick a category" />
            </SelectTrigger>
            <SelectContent>
              {groups.map((group) => (
                <SelectGroup key={group.label}>
                  <SelectLabel>{group.label}</SelectLabel>
                  {group.options.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>

      <Field
        {...field("description")}
        label="Description"
        hint="Markdown: blank line for a new paragraph, - or 1. for lists, **bold**, *italic*."
      >
        {(describedBy) => (
          <MarkdownField
            id={fieldId("description")}
            value={form.description}
            invalid={Boolean(errorFor("description"))}
            describedBy={describedBy}
            onChange={(value) => set("description", value)}
          />
        )}
      </Field>

      <fieldset className="min-w-0 space-y-4" disabled={locked}>
        <legend className="mb-3 text-sm font-semibold">Price</legend>
        <Segmented<PriceUnit>
          id={fieldId("price_unit")}
          name={`${idBase}-unit`}
          label="Price unit"
          value={form.price_unit}
          options={PRICE_UNIT_OPTIONS}
          onChange={(unit) => set("price_unit", unit)}
        />
        {errorFor("price_unit") && (
          <p role="alert" className="text-xs text-destructive">
            {errorFor("price_unit")}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            {...field("base_price")}
            label="Base price (₹)"
            hint={`SP suggested ${formatPriceWithUnit(detail.proposed_price, detail.proposed_price_unit)}.`}
          >
            {(describedBy) => (
              <Input
                id={fieldId("base_price")}
                value={form.base_price}
                inputMode="decimal"
                autoComplete="off"
                className="tabular-nums"
                aria-invalid={invalid("base_price")}
                aria-describedby={describedBy}
                onChange={(event) => set("base_price", event.target.value)}
              />
            )}
          </Field>
          {showMinQty && (
            <Field
              {...field("min_qty")}
              label={minQtyLabel(form.price_unit)}
              hint="The least a customer can book."
            >
              {(describedBy) => (
                <Input
                  id={fieldId("min_qty")}
                  value={form.min_qty}
                  inputMode="numeric"
                  autoComplete="off"
                  className="tabular-nums"
                  aria-invalid={invalid("min_qty")}
                  aria-describedby={describedBy}
                  onChange={(event) => set("min_qty", event.target.value)}
                />
              )}
            </Field>
          )}
          <Field {...field("duration_minutes")} label="Duration (minutes)" hint="15 to 480.">
            {(describedBy) => (
              <Input
                id={fieldId("duration_minutes")}
                value={form.duration_minutes}
                inputMode="numeric"
                autoComplete="off"
                className="tabular-nums"
                aria-invalid={invalid("duration_minutes")}
                aria-describedby={describedBy}
                onChange={(event) => set("duration_minutes", event.target.value)}
              />
            )}
          </Field>
        </div>
        <Field
          {...field("commission_pct")}
          label="Platform commission (%)"
          hint="The platform's share of the price, on the Standard option. 0 to below 100."
        >
          {(describedBy) => (
            <Input
              id={fieldId("commission_pct")}
              value={form.commission_pct}
              inputMode="decimal"
              autoComplete="off"
              className="tabular-nums sm:w-40"
              aria-invalid={invalid("commission_pct")}
              aria-describedby={describedBy}
              onChange={(event) => set("commission_pct", event.target.value)}
            />
          )}
        </Field>
        <p aria-live="polite" className="text-sm tabular-nums text-muted-foreground">
          {preview
            ? `${formatRupees(preview.commission)} commission · ${formatRupees(preview.payout)} SP payout`
            : "Enter a price and a commission % to see the split."}
        </p>
      </fieldset>

      {serverError && serverError.field === null && <FormError message={serverError.message} />}

      <DialogFooter className="gap-2">
        {stale ? (
          <Button type="button" className={FOCUS} onClick={onClose}>
            Close
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              className={FOCUS}
              disabled={busy}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" className={FOCUS} disabled={busy}>
              {busy ? "Approving…" : "Approve"}
            </Button>
          </>
        )}
      </DialogFooter>
    </form>
  );
}
