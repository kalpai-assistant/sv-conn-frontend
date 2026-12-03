/**
 * /pune/hinjewadi (SVC-498). Locality content.
 */
import { LocalityFaq } from "./LocalityPage";

export default function PuneHinjewadi() {
  return (
    <>
      <p>
        Hinjewadi is the IT park and the residential belt that grew to feed it — Phase 1 along the
        Mumbai-Pune expressway service road, Phase 2 off Wipro Circle, Phase 3 further in. It's
        apartment-first, young households, weekends bookended by travel. Which is to say: a demand
        curve with a very clear Saturday peak and a very long Sunday tail.
      </p>

      <h2>What we do in Hinjewadi</h2>

      <p>Services booked here most often:</p>

      <ul>
        <li>
          <a href="/services/home-deep-cleaning">Home deep cleaning</a> — the Saturday fixture in
          most Hinjewadi apartment societies; we batch slots to keep arrival windows tight.
        </li>
        <li>
          <a href="/services/ac-service">AC service and repair</a> — frequent calls from the newer
          Phase 2 and 3 towers, especially pre-monsoon when drainage lines back up.
        </li>
        <li>
          <a href="/services/plumbing">Plumbing</a> — new-construction plumbing sometimes shows its
          age fast in these pockets; we see the leaking-trap and running-cistern calls weekly.
        </li>
        <li>
          <a href="/services/appliance-repair">Appliance repair</a> — washing machines and
          dishwashers lead; we try to resolve same-day where parts are standard.
        </li>
      </ul>

      <h2>Why Hinjewadi works for us</h2>

      <p>
        The IT-park residential belt is dense enough that our pros rarely spend time between jobs —
        two bookings in the same phase can usually chain back-to-back. The flip side: the stretch
        between Phase 1 and Phase 3 can cost 20 minutes in traffic on a weekday evening, so we quote
        wider arrival windows for cross-phase hops.
      </p>

      <p>
        <a href="/download?service=home-deep-cleaning">Install the EazyServ app</a> to book — deep
        cleaning preselected.
      </p>

      <LocalityFaq
        items={[
          {
            q: "Do you cover apartments in Phase 2 off Wipro Circle?",
            a: "Yes — Phase 2 is one of our busier catchments. The app will confirm against your society's pin before checkout.",
          },
          {
            q: "What's the arrival window from Phase 1 to Phase 3 on a weekday evening?",
            a: "Weekday evenings between 6 and 9 are our slowest window in Hinjewadi because of IT-park outflow traffic. We quote 60-90 minutes for cross-phase jobs in that window; off-peak is closer to 30-45.",
          },
          {
            q: "Can I book on a Sunday evening?",
            a: "Sunday evenings are available but slots fill fastest because of the next-morning prep pattern. Book Saturday for Sunday if you want a specific window; same-day Sunday bookings are first-come, first-served.",
          },
        ]}
      />
    </>
  );
}
