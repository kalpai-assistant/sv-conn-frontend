/**
 * /pune/wakad (SVC-498). Locality content.
 */
import { LocalityFaq } from "./LocalityPage";

export default function PuneWakad() {
  return (
    <>
      <p>
        Wakad sits between Hinjewadi's IT park and the expressway — Datta Mandir Chowk anchors one
        side, Kaspate Wasti and the newer high-rise strip fill in the other. It's a mix: 2-BHK
        rental towers aimed at the Hinjewadi commute, older row houses deeper in the lanes, and a
        growing handful of larger society complexes on the Aundh-link side.
      </p>

      <h2>What we do in Wakad</h2>

      <p>Services we most often get booked for here:</p>

      <ul>
        <li>
          <a href="/services/home-deep-cleaning">Home deep cleaning</a> — the rental-churn pattern
          means we see move-in / move-out cleanings every weekend.
        </li>
        <li>
          <a href="/services/ac-service">AC service and repair</a> — Wakad's summer heat sits a
          couple of degrees above city average; AC calls spike early.
        </li>
        <li>
          <a href="/services/plumbing">Plumbing</a> — the usual leaky-fitting and water-heater work,
          with a seasonal bump during monsoon for drainage.
        </li>
        <li>
          <a href="/services/electrical">Electrical</a> — fan install and switchboard rework are the
          leaders, especially in the older row-house pockets.
        </li>
      </ul>

      <h2>Why Wakad works for us</h2>

      <p>
        Wakad's short reach from Hinjewadi lets our pros chain a Hinjewadi morning slot into a Wakad
        afternoon one without a cross-town commute. The lanes behind Datta Mandir can be narrow
        during peak hours, so we quote wider windows for anything after 6 PM on weekdays.
      </p>

      <p>
        <a href="/download?service=home-deep-cleaning">Get the EazyServ app</a> to book — deep
        cleaning preselected.
      </p>

      <LocalityFaq
        items={[
          {
            q: "Do you cover the row houses behind Datta Mandir Chowk?",
            a: "Most of the Datta Mandir pocket is active. Deeper lanes are checked per-pin before you confirm.",
          },
          {
            q: "What's the typical arrival time from Hinjewadi?",
            a: "Off-peak, 20-30 minutes. Weekday evenings between 6 and 9 run longer because of the IT-park outflow, so we quote 45-60 minutes for that window.",
          },
          {
            q: "Can I combine a plumbing job and an electrical job into one booking?",
            a: "Not in the same booking today — each service is its own pro and its own slot. You can book both for the same day; the app lets you line them up back-to-back where availability matches.",
          },
        ]}
      />
    </>
  );
}
