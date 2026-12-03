/**
 * /pune/koregaon-park (SVC-498). Locality content.
 */
import { LocalityFaq } from "./LocalityPage";

export default function PuneKoregaonPark() {
  return (
    <>
      <p>
        Koregaon Park is the central lanes — North Main Road, Lane 7 through Lane 1 — and the
        quieter side that drops toward the river and Boat Club Road. The housing mix is unusual for
        Pune: bungalows next to boutique apartment complexes, old-money neighbours next to
        short-stay rentals. Which means the services pattern here skews slightly off the city
        average.
      </p>

      <h2>What we do in Koregaon Park</h2>

      <p>Services booked here most often:</p>

      <ul>
        <li>
          <a href="/services/home-deep-cleaning">Home deep cleaning</a> — the short-stay rental
          churn and the larger bungalow footprints both drive a steady stream of bookings.
        </li>
        <li>
          <a href="/services/salon">Salon at home</a> — a staple for the weekend and evening
          cadence; Koregaon Park is our highest-volume salon-at-home locality by proportion.
        </li>
        <li>
          <a href="/services/ac-service">AC service and repair</a> — larger apartments and
          split-system layouts, so the per-booking job size runs bigger than average.
        </li>
        <li>
          <a href="/services/plumbing">Plumbing</a> — older bungalow pipework is its own category;
          we flag these as 'inspection first' jobs on booking.
        </li>
      </ul>

      <h2>Why Koregaon Park works for us</h2>

      <p>
        The central lanes are small enough that our pros can walk between back-to-back jobs on a
        busy Saturday. The flip side: parking is genuinely hard on North Main Road, so pros arriving
        by two-wheeler reach the door faster than a service van would.
      </p>

      <p>
        <a href="/download?service=home-deep-cleaning">Get the EazyServ app</a> to book — deep
        cleaning preselected.
      </p>

      <LocalityFaq
        items={[
          {
            q: "Do you cover bungalows off Lane 5 and Lane 7?",
            a: "Yes — the central lanes (1 through 7) are inside our active catchment. For larger bungalows we flag the booking as 'inspection first' so the pro can scope before quoting any extras.",
          },
          {
            q: "Can I book a salon slot before a late dinner?",
            a: "Evening salon-at-home slots are among our most-booked Koregaon Park slots. Book 4-6 hours ahead for a specific window; same-day evening is possible but availability varies.",
          },
          {
            q: "Can the pro reach me if parking on North Main Road is impossible?",
            a: "Our Koregaon Park pros come in on two-wheelers for exactly this reason. If a job genuinely needs a van (large deep-clean, appliance haul), we confirm parking access at booking rather than finding out at your door.",
          },
        ]}
      />
    </>
  );
}
