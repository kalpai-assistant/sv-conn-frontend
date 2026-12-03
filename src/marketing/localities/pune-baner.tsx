/**
 * /pune/baner (SVC-498). Locality content.
 *
 * Voice matches the blog: honest, grounded, no superlatives, no
 * fabricated verified-pro counts. Landmarks over numbers.
 */
import { LocalityFaq } from "./LocalityPage";

export default function PuneBaner() {
  return (
    <>
      <p>
        Baner runs the length of Baner Road, from the Mumbai-Pune expressway service road at one end
        to the slope down into Pashan at the other. It's apartments stacked on apartments — Balewadi
        High Street anchors the social Saturday, and the long-standing societies along the Baner-Sus
        link road fill in the rest.
      </p>

      <h2>What we do in Baner</h2>

      <p>
        Our Pune pro network covers Baner from the Balewadi end through to the Pashan-link side. The
        services we most often get booked for here:
      </p>

      <ul>
        <li>
          <a href="/services/home-deep-cleaning">Home deep cleaning</a> — a Saturday morning staple
          for the 2 and 3-BHK towers along Baner Road.
        </li>
        <li>
          <a href="/services/ac-service">AC service and repair</a> — pre-summer rush around March,
          then on-demand through the hot months.
        </li>
        <li>
          <a href="/services/plumbing">Plumbing</a> — the usual: leaking sink traps, running
          toilets, occasional water-heater install.
        </li>
        <li>
          <a href="/services/electrical">Electrical</a> — fan install, switchboard rework,
          inverter-wiring checks before the next outage.
        </li>
      </ul>

      <h2>Why Baner works for us</h2>

      <p>
        Baner's high-rise density means our pros rarely spend time hunting for a gate — most
        bookings resolve to a tower name the pro recognises on sight. The reach from neighbouring
        Aundh and Pashan keeps our arrival windows tight; a last-minute AC call in Baner on a Sunday
        afternoon is one we can usually honour the same day.
      </p>

      <p>
        We don't yet claim to cover every society on every lane. If your tower isn't in our
        active-coverage list, the app will tell you upfront before you book — we won't let a booking
        go through that we can't actually service on time.
      </p>

      <p>
        Ready to try it? <a href="/download?service=home-deep-cleaning">Get the EazyServ app</a> —
        we'll preselect deep cleaning so you can book straight through.
      </p>

      <LocalityFaq
        items={[
          {
            q: "Do you cover apartments on the Baner-Sus link road?",
            a: "Most of the time, yes — the Baner-Sus link is well inside our active radius. The app will confirm against your exact pin before you check out, so there's no gap between 'yes' and the pro actually reaching you.",
          },
          {
            q: "What's the typical arrival window from Balewadi High Street?",
            a: "For most services booked in Baner within our standard slots, we quote a 30-60 minute arrival window. Same-day emergency slots (plumbing leaks, no-cool AC) are tighter — usually under 90 minutes if the slot is open.",
          },
          {
            q: "Is there a visit charge if I cancel?",
            a: "No visit charge if you cancel before the pro is marked en route. If you cancel after, a small visit fee may apply — the exact number is shown on the booking screen before you confirm, no surprises.",
          },
        ]}
      />
    </>
  );
}
