/**
 * /pune/kothrud (SVC-498). Locality content.
 */
import { LocalityFaq } from "./LocalityPage";

export default function PuneKothrud() {
  return (
    <>
      <p>
        Kothrud is Karve Road, Paud Road, and the lanes that fan out from them. It's one of Pune's
        older residential belts — long-standing societies next to newer towers, the MIT college
        strip at one end, Mayur Colony tucked into the middle. Most residents know their
        neighbourhood plumber by first name, and that's exactly the habit we're trying to make
        bookable.
      </p>

      <h2>What we do in Kothrud</h2>

      <p>Our Pune pro network covers Kothrud from the Karve Road side through Paud Road:</p>

      <ul>
        <li>
          <a href="/services/home-deep-cleaning">Home deep cleaning</a> — the big one before the
          festive season, and a regular ask in the older apartment stock that accumulates dust fast.
        </li>
        <li>
          <a href="/services/plumbing">Plumbing</a> — older building stock means older pipework;
          this is our most frequent Kothrud call.
        </li>
        <li>
          <a href="/services/electrical">Electrical</a> — switchboard age-outs, MCB trips, ceiling
          fan swaps in the summer run-up.
        </li>
        <li>
          <a href="/services/appliance-repair">Appliance repair</a> — washing machine and fridge
          diagnostics, usually same-day if booked before noon.
        </li>
      </ul>

      <h2>Why Kothrud works for us</h2>

      <p>
        Kothrud's compactness helps — a pro finishing a job near MIT can realistically take a next
        slot in Mayur Colony without a long commute. Narrow lanes do slow down the back-half of the
        day, so we batch bookings geographically rather than chronologically where we can.
      </p>

      <p>
        We don't yet cover every society on every lane. The app checks your pin before checkout; if
        a specific pocket isn't active, you'll know before you pay.
      </p>

      <p>
        <a href="/download?service=home-deep-cleaning">Install the EazyServ app</a> to book — we'll
        preselect deep cleaning so you can go straight through.
      </p>

      <LocalityFaq
        items={[
          {
            q: "Do you cover the older societies off Paud Road?",
            a: "Most of the Paud Road belt is active; the deeper stretches toward Bavdhan are checked per-pin in the app before you confirm. If your society isn't live yet, you won't be able to book — no surprise 'pro unavailable' after payment.",
          },
          {
            q: "How quickly can a plumber reach Mayur Colony on a weekday morning?",
            a: "Weekday mornings are our quickest window in Kothrud — 30-45 minutes is typical. Weekend mornings run a little longer because the festive-prep deep-clean bookings fill up first.",
          },
          {
            q: "What if the pro says the job needs parts I didn't book for?",
            a: "Any additional parts are shown as a separate line on the final bill, with the part cost visible before the pro installs it. You decide whether to approve the add-on; the base service fee is locked at booking.",
          },
        ]}
      />
    </>
  );
}
