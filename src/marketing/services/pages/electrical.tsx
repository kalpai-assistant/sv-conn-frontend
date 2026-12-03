/**
 * /services/electrical body (SVC-502).
 *
 * ~300 words. Honest about where third-party electrical ends and
 * DISCOM/mains territory starts.
 */
export default function ElectricalPage() {
  return (
    <>
      <h2>What a licensed electrician does on a visit</h2>

      <p>
        You report a fault — a socket that doesn't work, a fan that hums without spinning, a
        tripping MCB — and a licensed electrician arrives with an insulated toolkit, a line tester
        and a multimeter. They trace the circuit, isolate the problem, and either fix it on the spot
        or share an itemised estimate for anything larger.
      </p>

      <p>
        Small swaps — a switch, a socket, a modular plate — happen within the visit if the matching
        part is in stock. Ceiling fans and pendant lights are a common ask; the pro confirms the
        mount and brings the right anchor. Heavy chandeliers may need two people and a longer slot,
        which the booking screen flags before you confirm.
      </p>

      <h2>Where the visit stops</h2>

      <p>
        A single-visit electrical call does not cover new wiring, concealed conduit work, rewiring
        an older home, or inverter and solar installation. Those are projects that need a
        scope-and-quote visit, which you can book separately. AC-related electrical work is handled
        under the AC Service listing — the tools and diagnostics are different enough that they
        belong there.
      </p>

      <p>
        If your meter is tripping repeatedly despite no load issue on your side, the fault is
        upstream of your main switch. That is DISCOM territory — MSEDCL in Pune — not a third-party
        electrician's. The pro will confirm the diagnosis so you can raise the right complaint.
      </p>

      <h2>Before the pro arrives</h2>

      <p>
        Locate your main MCB panel so the pro has immediate access — a hunt through cupboards wastes
        the first fifteen minutes. Keep the faulty circuit switched off at the mains, and charge
        your phone: a careful repair usually involves five to twenty minutes of staged power-off
        time, and in older Pune buildings the backup inverter does not always cover every room.
      </p>

      <p>
        The visit/inspection charge is shown up front, even if the fault auto-clears before the pro
        reaches.
      </p>
    </>
  );
}
