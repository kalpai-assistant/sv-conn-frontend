/**
 * The cancellation fee, in rupees (SVC-554).
 *
 * The backend charges it: `CANCELLATION_FEE_PAISE` in `app/config.py`
 * (SVC-178). No API sends it to the app, so change the two together, and the
 * wording that spells it out: `src/legal/refund.md` here and `COMMON_FAQS` in
 * the backend.
 *
 * Taken out of the refund when the customer cancels after a professional has
 * accepted. Only on bookings paid online; cash bookings never pay it.
 */
export const CANCELLATION_FEE_RUPEES = 49;
