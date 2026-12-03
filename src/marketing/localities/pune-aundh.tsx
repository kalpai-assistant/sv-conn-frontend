/**
 * /pune/aundh (SVC-498). Locality content.
 */
import { LocalityFaq } from "./LocalityPage";

export default function PuneAundh() {
  return (
    <>
      <p>
        Aundh is an established residential belt — ITI Road, Parihar Chowk, the D-Mart stretch on
        the way to University Road. Older society buildings dominate the core, with newer flats
        tucked into the Baner-link side. The habits here are settled: many households already have a
        go-to maid, go-to electrician, and a go-to plumber. We're not trying to replace that; we
        exist for the gaps those contacts can't fill on short notice.
      </p>

      <h2>What we do in Aundh</h2>

      <p>Services that get booked here most often:</p>

      <ul>
        <li>
          <a href="/services/home-deep-cleaning">Home deep cleaning</a> — the pre-Diwali and
          pre-move cycles are heavy; routine monthly cleans less so.
        </li>
        <li>
          <a href="/services/salon">Salon at home</a> — a weekend staple, especially for the
          households around Parihar Chowk.
        </li>
        <li>
          <a href="/services/plumbing">Plumbing</a> — the older building stock keeps this pipeline
          busy, so to speak.
        </li>
        <li>
          <a href="/services/appliance-repair">Appliance repair</a> — fridges and washing machines
          lead; we see the odd geyser call in winter.
        </li>
      </ul>

      <h2>Why Aundh works for us</h2>

      <p>
        Aundh sits between Baner (where we're dense) and University Road (where we're adding
        coverage), so our pros can usually chain two Aundh jobs or hop over from a neighbouring
        booking without a long commute. The building mix here is uneven — a 1980s society next to a
        2020s tower — so our pros carry a wider parts kit on Aundh runs than elsewhere.
      </p>

      <p>
        <a href="/download?service=home-deep-cleaning">Install the EazyServ app</a> to book — deep
        cleaning preselected.
      </p>

      <LocalityFaq
        items={[
          {
            q: "Do you cover the older societies off ITI Road?",
            a: "Most of ITI Road is live. The deeper lanes toward University Circle are checked per-pin at checkout — the app will say upfront if your society isn't active yet.",
          },
          {
            q: "How long does a typical deep clean take in a 2-BHK?",
            a: "3-4 hours is the usual range, depending on whether it's a routine clean or a pre-move thorough one. The slot you pick is the pro's start time; the finish time varies with the apartment.",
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
