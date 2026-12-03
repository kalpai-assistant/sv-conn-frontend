/**
 * Sub-nav shared by all three Telephony pages (SVC-504/505/506).
 *
 * The admin top menu already lists Pool / Records / DNC flat, so this tab
 * row is secondary signposting — makes the "you're inside Telephony" context
 * explicit and gives the active section a prominent header. Mirrors the
 * AdminMenu's active-chip look so the two bars read as a hierarchy.
 */
import { Link, useRouterState } from "@tanstack/react-router";

const TABS = [
  { to: "/admin/telephony/pool", label: "Pool" },
  { to: "/admin/telephony/records", label: "Records" },
  { to: "/admin/telephony/dnc", label: "DNC" },
] as const;

export function TelephonyTabs() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <nav aria-label="Telephony" className="mb-4 flex gap-2 border-b border-border">
      {TABS.map((tab) => {
        const active = pathname === tab.to || pathname.startsWith(`${tab.to}/`);
        return (
          <Link
            key={tab.to}
            to={tab.to}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "border-b-2 border-primary px-3 py-2 text-sm font-semibold text-foreground"
                : "border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
            }
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
