/**
 * /pune/viman-nagar (SVC-498). Locality content.
 */
import { LocalityFaq } from "./LocalityPage";

export default function PuneVimanNagar() {
  return (
    <>
      <p>
        Viman Nagar is Phoenix Marketcity at its spine, the Symbiosis campuses on the Lohegaon side,
        and apartment clusters packed in between. It's one of Pune's younger neighbourhoods — a lot
        of 2-BHK rentals, a lot of students-and-techies households, and a weekend demand curve that
        spikes on Saturdays.
      </p>

      <h2>What we do in Viman Nagar</h2>

      <p>Services we most often book here:</p>

      <ul>
        <li>
          <a href="/services/home-deep-cleaning">Home deep cleaning</a> — the move-in / move-out
          cleaning cycle is heavy in Viman Nagar, and we fit a lot of those.
        </li>
        <li>
          <a href="/services/ac-service">AC service and repair</a> — most apartments here run two or
          three AC units; pre-summer bundle bookings are common.
        </li>
        <li>
          <a href="/services/salon">Salon at home</a> — a staple for working professionals on short
          notice, particularly weekday evenings.
        </li>
        <li>
          <a href="/services/appliance-repair">Appliance repair</a> — washing machine and dishwasher
          calls are usual, more so in the Clover Village / Nyati pockets.
        </li>
      </ul>

      <h2>Why Viman Nagar works for us</h2>

      <p>
        The apartment-first layout keeps our arrival windows predictable — tower names here are
        well-known to the pros. Proximity to the airport means late-night slots occasionally come up
        for salon-at-home before a flight, and we route those where the pro is actually available
        rather than promising a window we can't keep.
      </p>

      <p>
        <a href="/download?service=home-deep-cleaning">Get the EazyServ app</a> to book — deep
        cleaning preselected so you can go straight through to slot pick.
      </p>

      <LocalityFaq
        items={[
          {
            q: "Do you cover apartments around Phoenix Marketcity?",
            a: "Yes — Phoenix and the apartment belt around it are inside our Viman Nagar active radius. The app confirms against your exact pin before checkout.",
          },
          {
            q: "Can I book a salon slot in the evening?",
            a: "Evening slots are our busiest window for salon-at-home in Viman Nagar. Book 4-6 hours ahead if you want a specific time; last-minute weekday evening bookings depend on who's still free.",
          },
          {
            q: "Is there a visit charge if I cancel?",
            a: "No visit charge if you cancel before the pro is marked en route. If you cancel after, a small visit fee may apply — the exact number is shown on the booking screen before you confirm.",
          },
        ]}
      />
    </>
  );
}
