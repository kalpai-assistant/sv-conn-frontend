/**
 * /pune/kharadi (SVC-498). Locality content.
 */
import { LocalityFaq } from "./LocalityPage";

export default function PuneKharadi() {
  return (
    <>
      <p>
        Kharadi is EON IT Park at its centre, the Nagar Road artery along the north, and the newer
        residential clusters that have gone up over the last decade. Chandan Nagar borders the
        airport-side; the stretch toward Wagholi fills in the east. Housing is high-rise-heavy, so
        tower names here are well-known to our pros.
      </p>

      <h2>What we do in Kharadi</h2>

      <p>Services we most often get booked for here:</p>

      <ul>
        <li>
          <a href="/services/home-deep-cleaning">Home deep cleaning</a> — the apartment-first layout
          and the hybrid-work weekday patterns make this the biggest category.
        </li>
        <li>
          <a href="/services/ac-service">AC service and repair</a> — most apartments carry two or
          three units; pre-summer bundle bookings are standard.
        </li>
        <li>
          <a href="/services/plumbing">Plumbing</a> — newer construction, but water pressure issues
          and traps leading to rework are frequent enough that we see weekly calls.
        </li>
        <li>
          <a href="/services/appliance-repair">Appliance repair</a> — washing machine and fridge are
          the leaders; we fit same-day where parts are standard.
        </li>
      </ul>

      <h2>Why Kharadi works for us</h2>

      <p>
        The high-rise density keeps our Kharadi arrival windows predictable. The hop from Viman
        Nagar is short enough that a pro finishing a morning job there can take an afternoon slot in
        Kharadi without a long commute. Nagar Road traffic during the IT outflow window (around 7-9
        PM weekdays) is the main variable; we quote wider arrival windows then.
      </p>

      <p>
        <a href="/download?service=home-deep-cleaning">Install the EazyServ app</a> to book — deep
        cleaning preselected.
      </p>

      <LocalityFaq
        items={[
          {
            q: "Do you cover the apartment clusters near EON IT Park?",
            a: "Yes — the EON catchment is one of our denser Kharadi pockets. The app will confirm against your tower before checkout.",
          },
          {
            q: "What's the arrival window on a weekday evening?",
            a: "Between 7 and 9 PM on weekdays, we quote 45-75 minutes because of Nagar Road traffic. Off-peak is closer to 30 minutes from the nearest pro's location.",
          },
          {
            q: "Can I schedule a recurring deep clean?",
            a: "Not as a single recurring booking today — each slot is booked individually. The app remembers your previous booking so re-booking is two taps; a proper subscription flow is on our roadmap.",
          },
        ]}
      />
    </>
  );
}
