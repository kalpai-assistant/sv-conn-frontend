import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useT } from "@/i18n/LanguageProvider";
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_DISPLAY } from "@/lib/contact";
import {
  useCatalogSimilarity,
  useCategories,
  useServiceRequestSummary,
  useSubmitServiceRequest,
  SIMILARITY_MIN_NAME,
  type API_SimilarityHit,
} from "@/hooks/useApi";
import {
  DESCRIPTION_MAX,
  NAME_MAX,
  PRICE_UNITS,
  SUGGESTIONS_SHOWN,
  classifySubmitError,
  clearRequestDraft,
  detailsErrors,
  formatBanDate,
  leafCategoryGroups,
  parsePrice,
  quotaState,
  readRequestDraft,
  writeRequestDraft,
  type PriceUnit,
} from "@/lib/service-request";
import { useOptionalAuth } from "@/lib/auth-context";
import { DuplicateDialog } from "./DuplicateDialog";
import { SimilarHits } from "./SimilarHits";
import { useAdoptService } from "./useAdoptService";

export type RequestStep = "1" | "2" | "3" | "done";

const UNIT_KEY: Record<PriceUnit, string> = {
  PER_VISIT: "requestService.price.unit.perVisit",
  PER_SQFT: "requestService.price.unit.perSqft",
  PER_HOUR: "requestService.price.unit.perHour",
  PER_ITEM: "requestService.price.unit.perItem",
};

const fieldClass =
  "w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60";

/**
 * "Request a new service" (SVC-438): category → name + description → price,
 * then submit. The step is the URL's (`?step=`), so the header arrow and the
 * hardware back button go back one step. The answers live here, mirrored to a
 * per-user session draft, so going back keeps them, even after leaving the
 * screen for "Use this instead" and coming back.
 *
 * While the SP types, the detector's top 3 matches show under the name. A
 * catalog match can be adopted instead ("Use this instead"); the submit's own
 * ≥ 0.8 check comes back as a 409 dialog.
 */
export function RequestServiceFlow({
  step,
  goTo,
  onExit,
}: {
  step: RequestStep;
  goTo: (step: RequestStep, opts?: { replace?: boolean }) => void;
  /** Back to the services list, from the submitted screen. */
  onExit: () => void;
}) {
  const { t, lang } = useT("provider");
  const categories = useCategories();
  const summary = useServiceRequestSummary();
  const submit = useSubmitServiceRequest();
  const { adopt, adoptingId, kycBlocked, clearKycBlocked, isOffered } = useAdoptService();

  const userId = useOptionalAuth()?.user?.id;
  // Read once: answers kept from before the SP left this screen (fix (a)).
  const [draft] = useState(() => readRequestDraft(userId));
  const [categoryId, setCategoryId] = useState<string | null>(draft?.categoryId ?? null);
  const [name, setName] = useState(draft?.name ?? "");
  const [description, setDescription] = useState(draft?.description ?? "");
  const [price, setPrice] = useState(draft?.price ?? "");
  const [unit, setUnit] = useState<PriceUnit>(draft?.unit ?? "PER_VISIT");
  const [showDetailsErrors, setShowDetailsErrors] = useState(false);
  const [showPriceError, setShowPriceError] = useState(false);
  const [categoryRefused, setCategoryRefused] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<API_SimilarityHit[] | null>(null);
  // A 423 / quota 429 at submit, shown before the summary refetch catches up.
  const [bannedAtSubmit, setBannedAtSubmit] = useState<string | null>(null);
  const [fullAtSubmit, setFullAtSubmit] = useState(false);

  const groups = useMemo(() => leafCategoryGroups(categories.data ?? []), [categories.data]);
  const similar = useCatalogSimilarity({ name, description, categoryId });
  const hits =
    name.trim().length >= SIMILARITY_MIN_NAME
      ? (similar.data ?? []).slice(0, SUGGESTIONS_SHOWN)
      : [];

  const max = summary.data?.max_pending ?? 5;
  const quota = quotaState(
    bannedAtSubmit
      ? { pending_count: 0, max_pending: max, banned_until: bannedAtSubmit }
      : fullAtSubmit
        ? { pending_count: max, max_pending: max, banned_until: null }
        : summary.data,
  );
  const banned = quota.kind === "banned";
  const full = quota.kind === "full";
  const errors = detailsErrors(name, description);
  const parsedPrice = parsePrice(price);

  // Every step starts at the top, Back included. The router's own scroll
  // restoration is off for this route (`restoresScroll`), so nothing races it.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [step]);

  // A failed adopt's KYC hint is about that step's suggestions, not the next.
  useEffect(() => {
    clearKycBlocked();
  }, [step, clearKycBlocked]);

  // Kept while the SP is in the flow, so leaving it (Use this instead → Prices)
  // and coming back restores them. Never written from the submitted screen.
  useEffect(() => {
    if (step === "done") return;
    writeRequestDraft(userId, { categoryId, name, description, price, unit });
  }, [step, userId, categoryId, name, description, price, unit]);

  // A kept category that is no longer offered (switched off since) is dropped;
  // on step 2/3 the guard below then starts the SP again at step 1.
  useEffect(() => {
    if (!categories.data || categoryId === null) return;
    if (!groups.some((g) => g.leaves.some((leaf) => leaf.id === categoryId))) {
      setCategoryId(null);
    }
  }, [categories.data, groups, categoryId]);

  // Cleared once the submitted screen is showing, so Back from it can't resubmit.
  useEffect(() => {
    if (step !== "done") return;
    clearRequestDraft(userId);
    setDuplicates(null);
    setCategoryId(null);
    setName("");
    setDescription("");
    setPrice("");
    setShowDetailsErrors(false);
    setShowPriceError(false);
  }, [step, userId]);

  // A deep link or reload into a later step has no answers yet.
  const missingAnswers = (step === "2" || step === "3") && categoryId === null;
  useEffect(() => {
    if (missingAnswers) goTo("1", { replace: true });
  }, [missingAnswers, goTo]);
  if (missingAnswers) return null;

  const send = (confirmedUnique: boolean) => {
    if (categoryId === null || parsedPrice === null) return;
    setSubmitError(null);
    submit.mutate(
      {
        proposed_category_id: categoryId,
        proposed_name: name.trim(),
        proposed_description: description.trim(),
        proposed_price: parsedPrice,
        proposed_price_unit: unit,
        confirmed_unique: confirmedUnique,
      },
      {
        onSuccess: () => {
          // Navigate only. The router applies it on a later render; clearing
          // the answers here would render step 3 with no category first, and
          // the missing-answers guard would send the SP to step 1 instead of
          // the submitted screen. The effect above clears them once it shows.
          goTo("done", { replace: true });
        },
        onError: (err) => {
          const failure = classifySubmitError(err);
          if (failure.kind !== "duplicate") setDuplicates(null);
          switch (failure.kind) {
            case "duplicate":
              setDuplicates(failure.hits);
              return;
            case "banned":
              if (failure.bannedUntil) setBannedAtSubmit(failure.bannedUntil);
              else void summary.refetch();
              return;
            case "quota":
              // The banner says it; Submit is disabled by the same state.
              setFullAtSubmit(true);
              return;
            case "rateLimited":
              setSubmitError(t("requestService.errors.rateLimited"));
              return;
            case "category":
              setCategoryRefused(true);
              goTo("1");
              return;
            case "invalid":
              setSubmitError(t("requestService.errors.invalid"));
              return;
            default:
              toast.error(t("requestService.errors.failed"));
          }
        },
      },
    );
  };

  if (step === "done") {
    return (
      <div className="mt-10 flex flex-col items-center gap-3 text-center">
        <CheckCircle2 className="h-12 w-12 text-success" aria-hidden />
        <h2 className="text-lg font-semibold text-foreground">
          {t("requestService.submitted.title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("requestService.submitted.body")}</p>
        <button
          type="button"
          onClick={() => {
            clearRequestDraft(userId);
            onExit();
          }}
          className="mt-4 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("requestService.submitted.back")}
        </button>
        {/* SVC-439: where the admin's answer will show. */}
        <Link
          to="/provider/service-requests"
          className="text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("requestService.submitted.track")}
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-4">
      <p className="text-xs font-medium text-muted-foreground">
        {t("requestService.stepOf", { step })}
      </p>

      {banned && (
        <Banner tone="danger">
          <p>
            {t("requestService.banned.body", {
              date: formatBanDate(quota.bannedUntil, lang),
            })}
          </p>
          <p className="mt-1">{t("requestService.banned.support")}</p>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold underline">
              {SUPPORT_EMAIL}
            </a>
            <a href={`tel:${SUPPORT_PHONE}`} className="font-semibold underline">
              {SUPPORT_PHONE_DISPLAY}
            </a>
          </p>
        </Banner>
      )}
      {quota.kind === "approaching" && (
        <Banner tone="info">
          {t("requestService.quota.approaching", { pending: quota.pending, left: quota.left })}
        </Banner>
      )}
      {full && <Banner tone="info">{t("requestService.quota.full", { max: quota.max })}</Banner>}
      {kycBlocked && duplicates === null && <Banner tone="info">{t("services.kycBlocked")}</Banner>}

      <fieldset disabled={banned} className="mt-4 min-w-0 disabled:opacity-60">
        {step === "1" && (
          <section>
            <h2 className="text-base font-semibold text-foreground">
              {t("requestService.category.heading")}
            </h2>
            {categoryRefused && (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {t("requestService.category.refused")}
              </p>
            )}
            {categories.isLoading && (
              <Loader2 className="mx-auto mt-6 h-5 w-5 animate-spin text-muted-foreground" />
            )}
            {categories.isError && (
              <p className="mt-4 text-sm text-destructive">{t("services.loadFailed")}</p>
            )}
            <div className="mt-3 space-y-4">
              {groups.map((group) => (
                <div key={group.tile.id}>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {group.tile.name}
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {group.leaves.map((leaf) => (
                      <button
                        key={leaf.id}
                        type="button"
                        aria-pressed={categoryId === leaf.id}
                        onClick={() => {
                          setCategoryId(leaf.id);
                          setCategoryRefused(false);
                        }}
                        className={`rounded-full border px-3 py-1.5 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-primary ${
                          categoryId === leaf.id
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card text-foreground"
                        }`}
                      >
                        {leaf.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <StepButton disabled={categoryId === null} onClick={() => goTo("2")}>
              {t("requestService.next")}
            </StepButton>
          </section>
        )}

        {step === "2" && (
          <section>
            <h2 className="text-base font-semibold text-foreground">
              {t("requestService.details.heading")}
            </h2>
            <label className="mt-3 block text-sm font-medium text-foreground" htmlFor="rs-name">
              {t("requestService.details.nameLabel")}
            </label>
            <input
              id="rs-name"
              type="text"
              value={name}
              maxLength={NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("requestService.details.namePlaceholder")}
              className={`mt-1 ${fieldClass}`}
            />
            <FieldError error={showDetailsErrors ? errors.name : undefined} max={NAME_MAX} />
            {hits.length > 0 && (
              <div className="mt-3">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">
                  {t("requestService.suggestions.heading")}
                </p>
                <SimilarHits
                  hits={hits}
                  onUseInstead={adopt}
                  adoptingId={adoptingId}
                  isOffered={isOffered}
                />
              </div>
            )}
            <label
              className="mt-4 block text-sm font-medium text-foreground"
              htmlFor="rs-description"
            >
              {t("requestService.details.descriptionLabel")}
            </label>
            <textarea
              id="rs-description"
              value={description}
              maxLength={DESCRIPTION_MAX}
              rows={4}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("requestService.details.descriptionPlaceholder")}
              className={`mt-1 ${fieldClass}`}
            />
            <FieldError
              error={showDetailsErrors ? errors.description : undefined}
              max={DESCRIPTION_MAX}
            />
            <StepButton
              onClick={() => {
                if (Object.keys(errors).length > 0) setShowDetailsErrors(true);
                else goTo("3");
              }}
            >
              {t("requestService.next")}
            </StepButton>
          </section>
        )}

        {step === "3" && (
          <section>
            <h2 className="text-base font-semibold text-foreground">
              {t("requestService.price.heading")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("requestService.price.hint")}</p>
            <div className="mt-3 flex gap-2">
              <div className="min-w-0 flex-1">
                <label className="block text-sm font-medium text-foreground" htmlFor="rs-price">
                  {t("requestService.price.priceLabel")}
                </label>
                <input
                  id="rs-price"
                  type="text"
                  inputMode="decimal"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className={`mt-1 ${fieldClass}`}
                />
              </div>
              <div className="w-36 shrink-0">
                <label className="block text-sm font-medium text-foreground" htmlFor="rs-unit">
                  {t("requestService.price.unitLabel")}
                </label>
                <select
                  id="rs-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as PriceUnit)}
                  className={`mt-1 ${fieldClass}`}
                >
                  {PRICE_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {t(UNIT_KEY[u])}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {showPriceError && parsedPrice === null && (
              <p role="alert" className="mt-1 text-xs text-destructive">
                {t("requestService.price.invalid")}
              </p>
            )}
            {submitError && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {submitError}
              </p>
            )}
            <StepButton
              disabled={full || submit.isPending}
              onClick={() => {
                if (parsedPrice === null) setShowPriceError(true);
                else send(false);
              }}
            >
              {submit.isPending && duplicates === null
                ? t("requestService.submitting")
                : t("requestService.submit")}
            </StepButton>
          </section>
        )}
      </fieldset>

      <DuplicateDialog
        hits={duplicates}
        onUseInstead={adopt}
        adoptingId={adoptingId}
        isOffered={isOffered}
        onSubmitAnyway={() => send(true)}
        onClose={() => setDuplicates(null)}
        submitting={submit.isPending}
        kycBlocked={kycBlocked}
      />
    </div>
  );
}

function Banner({ tone, children }: { tone: "info" | "danger"; children: ReactNode }) {
  const Icon = tone === "danger" ? AlertTriangle : Info;
  return (
    <div
      role="status"
      className={`mt-3 flex items-start gap-3 rounded-lg border p-3 text-sm ${
        tone === "danger"
          ? "border-destructive/40 bg-destructive/10 text-foreground"
          : "border-border bg-muted text-foreground"
      }`}
    >
      <Icon
        className={`mt-0.5 h-4 w-4 shrink-0 ${tone === "danger" ? "text-destructive" : "text-primary"}`}
        aria-hidden
      />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function StepButton({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="mt-6 w-full rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-primary"
    >
      {children}
    </button>
  );
}

function FieldError({ error, max }: { error: "required" | "tooLong" | undefined; max: number }) {
  const { t } = useT("provider");
  if (!error) return null;
  return (
    <p role="alert" className="mt-1 text-xs text-destructive">
      {error === "required"
        ? t("requestService.details.required")
        : t("requestService.details.tooLong", { max })}
    </p>
  );
}
