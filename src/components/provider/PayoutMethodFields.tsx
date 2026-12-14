import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChoiceCards } from "@/components/ChoiceCards";
import type { PayoutMethodFormState } from "@/hooks/usePayoutMethodForm";
import { useT } from "@/i18n/LanguageProvider";

const METHODS = ["upi", "bank"] as const;
// Format examples, the same in every language.
const VPA_EXAMPLE = "name@bank";
const IFSC_EXAMPLE = "HDFC0001234";

// The UPI / bank toggle and its inputs, extracted from the SVC-133 onboarding step
// so the SVC-148 edit screen renders the identical fields instead of a copy that
// drifts. State and validation live in usePayoutMethodForm; this is markup only.
export function PayoutMethodFields({
  form,
  disabled = false,
  idPrefix = "payout",
}: {
  form: PayoutMethodFormState;
  disabled?: boolean;
  idPrefix?: string;
}) {
  const { method, setMethod, vpa, setVpa, accountNumber, setAccountNumber, ifsc, setIfsc, error } =
    form;
  const { t } = useT("provider");

  return (
    <div className="space-y-5">
      {/* Method choice — a provider enters UPI or bank, not both. Sending both in
          one request is a 422, since "which one is active" would have no answer.
          A form choice, so ChoiceCards (SVC-526 F1): the old segment's
          ring-1 ring-border selection measured 1.1–1.2:1 on device (C3). */}
      <ChoiceCards
        value={method}
        onValueChange={setMethod}
        disabled={disabled}
        label={t("payoutForm.methodLabel")}
        options={METHODS.map((m) => ({
          value: m,
          label: m === "upi" ? t("payoutForm.upi") : t("payoutForm.bank"),
          caption: m === "upi" ? t("payoutForm.upiCaption") : t("payoutForm.bankCaption"),
        }))}
      />

      {error && (
        <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
      )}

      {method === "upi" ? (
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-vpa`}>{t("payoutForm.vpaLabel")}</Label>
          <Input
            id={`${idPrefix}-vpa`}
            value={vpa}
            onChange={(e) => setVpa(e.target.value)}
            placeholder={VPA_EXAMPLE}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="email"
            disabled={disabled}
          />
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <Label htmlFor={`${idPrefix}-account`}>{t("payoutForm.accountLabel")}</Label>
            <Input
              id={`${idPrefix}-account`}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder={t("payoutForm.accountPlaceholder")}
              inputMode="numeric"
              autoComplete="off"
              disabled={disabled}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${idPrefix}-ifsc`}>{t("payoutForm.ifscLabel")}</Label>
            <Input
              id={`${idPrefix}-ifsc`}
              value={ifsc}
              // Upper-cased as they type: the server upper-cases it anyway, and the
              // validation regex is upper-only, so lowercase input would otherwise
              // fail client-side for something the backend would have accepted.
              onChange={(e) => setIfsc(e.target.value.toUpperCase())}
              placeholder={IFSC_EXAMPLE}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              disabled={disabled}
            />
          </div>
        </>
      )}
    </div>
  );
}
