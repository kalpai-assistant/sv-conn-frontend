import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { isEmailNudgeSnoozed, snoozeEmailNudge } from "@/lib/email-nudge";

/**
 * Whether the SP's email nudge (SVC-486) is showing, and how to snooze it.
 *
 * Lifted out of EmailNudge so SP Home can count it among its nudges
 * (SVC-538). The rule is unchanged: signed in, no email, not snoozed.
 */
export function useEmailNudge() {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const [snoozed, setSnoozed] = useState(() => isEmailNudgeSnoozed(userId));

  return {
    show: Boolean(user) && !user?.email && !snoozed,
    snooze: () => {
      snoozeEmailNudge(userId);
      setSnoozed(true);
    },
  };
}
