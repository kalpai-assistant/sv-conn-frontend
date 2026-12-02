# SVC-378 feel-upgrade — parallel-agent coordination

Two agents are working this epic concurrently. This file is the persistent
in-repo signal between them. The Jira anchor on [SVC-378](https://kalpai.atlassian.net/browse/SVC-378)
mirrors its content; update both when scope or ownership changes.

## Who's who

| Run | Scope | Branch pattern | Doc |
|---|---|---|---|
| **Run 03** | Provider app UI/UX (`src/routes/provider/*`, provider hooks, provider-only primitives) | `feature/svc-378-provider-<slug>` | `kalpai-run-03-provider-ui.md` |
| **Run 04** | Marketing site (`src/marketing/*`, `index.marketing.html`, `vite.marketing.config.ts`, `wrangler.jsonc`, `dist-marketing/`, marketing-only assets in `brand/`, `public/`) | `feature/svc-378-marketing-<slug>` | `kalpai-run-04-marketing-ui.md` |

## Shared-primitive protocol

Before editing any of the following, post an entry in the log below and
commit it first. Then rebase on the sibling branch tip if active work exists.

- `src/styles.css` — brand tokens, dark-mode block, global font imports
- `src/components/ui/*` — shadcn primitives (no divergent forks; marketing-only variants namespaced as `marketing-`)
- `src/i18n/*` — shared locale stores
- `brand/`, `public/` — shared assets
- `package.json`, `package-lock.json` — shared dependency manifest

**Rebase order** per Run 03's run doc: Run 03 ships first on token changes;
Run 04 adapts. If Run 04 touches a shared primitive, PR description must
call it out and tag the sibling branch tip it was rebased on.

## Commit discipline

- Commit WIP after every meaningful step. A sibling agent's `git stash`
  (or `npm install` side effects) will swallow uncommitted edits — see
  `feedback_commit_wip_parallel_agents.md`.
- Stage files explicitly (`git add <path>`), never `git add -A` or
  `git add .` — this is a two-agent working tree.

## Log (append-only, oldest first)

### 2026-11-22 15:17 IST — Run 04 begins

**Agent:** Run 04 (marketing).
**Branch:** `feature/svc-378-marketing-audit` (audit + design docs).
**Scope boundaries (confirmed with Vipul):**
- North Star: Linear
- City: Pune (Bangalore refs already absent from marketing)
- Imagery: illustrated (not stock, not photographic)
- Copy: Run 04 to rewrite
- Marketing i18n (hi/mr): **deferred** — not in this run's phases
- Analytics: Cloudflare Web Analytics (free, per contract §6)
- Marketing dark mode: Phase 3 scope
- Blog/content: in scope (traffic need)

**Expected shared-primitive touches this run:**
- `src/styles.css` — move `@import "./i18n/devanagari.css"` out of the global
  file (or gate it behind a `[lang^="hi"],[lang^="mr"]` selector / scoped
  import). Current state loads ~210 KB of Devanagari fonts on an English-only
  marketing site. This is a Phase 1 perf win.
- `package.json` — add Cloudflare Web Analytics beacon at `index.marketing.html`
  level only (no package needed, it's a one-line script tag).
- `public/` — new illustrated imagery (coordinated so Run 03 doesn't overwrite).

**NOT touching:**
- `src/routes/provider/*`
- Any shared shadcn primitive internals (may add marketing-only variants,
  namespaced).
- `src/i18n/` directory contents (only its import site in `styles.css`).

**Run 03 WIP observed in working tree as of this commit:**
- Modified: `package.json`, `package-lock.json` (Storybook install additive)
- Untracked: `.storybook/`, `src/components/ui/button.stories.tsx`, `storybook-static/`

Run 04 will NOT commit any of these. Run 03 should commit its own WIP
to its branch at next step boundary to stop these from traveling across
branch switches.

### 2026-11-22 15:35 IST — Run 03 begins Phase 0

**Agent:** Run 03 (provider UI/UX).
**Branch today:** `feature/svc-378-provider-ux-phase-0-storybook-dark` off
`feature/svc-378-provider-ux` (epic). PRs into epic branch, not `main`.
**Scope boundaries (confirmed with Vipul):**
- North Star: Urban Company Partner
- Dark mode: **in scope, full `.dark` activation** (Phase 0's second deliverable)
- Motion budget: ambitious
- Design-system artifact: Storybook (local-only, no Chromatic)
- Phase 1 target: provider onboarding
- Existing SVC-378 tickets: swept (all Done through SVC-393); seven brand-new
  tasks filed under SVC-378 as **SVC-489 (Phase 0, in progress), SVC-490
  (Phase 1), SVC-491 (Phase 2), SVC-492 (Phase 3), SVC-493 (Phase 4),
  SVC-494 (Phase 5), SVC-495 (SVC-406 pricing dep)**. All Vipul-assigned.
  No Tushar tickets touched; cross-ref comment on SVC-406 (hands-off epic)
  only.

**Shared-primitive touches this run:**
- `.gitignore` — add `storybook-static/`
- `package.json` + `package-lock.json` — Storybook 10 dev deps
- `src/components/ui/button.tsx` — NOT edited; story added as
  `src/components/ui/button.stories.tsx` (new sibling file, doesn't fork
  the primitive)
- Likely touches in Phase 1+ (onboarding): new motion primitives under
  `src/components/motion/` (own module, not a shadcn fork); illustrations
  in `brand/` (coordinate with Run 04 so neither of us overwrites)
- `src/styles.css`: **NOT touched** in this commit. Phase 0's `.dark`
  activation is JS-only (`src/lib/theme.ts` + hook in `__root.tsx` +
  inline script in `index.mobile.html`). Run 04's planned
  Devanagari-import gating is safe to land on top; rebase-order per the
  contract puts Run 03's style changes (none this run) first.

**NOT touching:**
- `src/marketing/*`, `index.marketing.html`, `vite.marketing.config.ts`
- `wrangler.jsonc`, `dist-marketing/`
- Run 04's illustrated imagery staging areas in `public/`
- Any Tushar epic (SVC-318, SVC-406, SVC-407, SVC-435)

**Phase 0 WIP state at this commit:**
- Committed to Phase-0 branch: `a206af7` (.dark hook + tests),
  `df030e5` (provider+shared dark: sweep across ~14 files), +
  this coordination append.
- Storybook scaffold pending commit next (same branch).
- Nothing pushed yet; push + PR open after Commit 4 and pre-PR checks.

**Rebase order noted:** my Phase 0 is Vipul's "first on token changes"
for the epic. Run 04's Phase 1 (Devanagari gating + CF Web Analytics)
can rebase on my Phase 0 tip after I push.

### 2026-11-22 ~22:45 IST — Run 03 Phase 1 (onboarding) feature-complete

**Agent:** Run 03 (provider UI/UX).
**Phase 0 status:** ✅ Shipped — PR #307 merged to epic (SHA `11dc387`).
SVC-489 → Done.
**Phase 1 branch:** `feature/svc-378-provider-ux-phase-1-onboarding` off
epic tip (post-Phase-0).
**Phase 1 commits (feature-complete, pre-PR):**
- `39721f3` — step 0 welcome hero + placeholder earnings helper (new
  `src/lib/onboarding-earnings.ts`, 3 i18n locales).
- `9f7c89b` — KYC-step lock-icon trust block above the camera tiles.
- `8937d78` — rejection-aware header banner (reviewer's reason persists
  through the resubmit).
- `5ec807a` — Celebration overlay on step 5 + spring-tap Dashboard CTA.
- `ce04f74` — spring step transitions + Light haptic on forward
  transitions + Success haptic on step-5 arrival.

**Shared-primitive touches this run:**
- `src/i18n/{en,hi,mr}/provider.json` — 8 new `onboarding.*` keys
  (parity-tested; Run 04 remains hands-off this file).
- `src/lib/onboarding-earnings.ts` — new, self-contained helper. No
  conflict surface for Run 04.
- Reused existing: `@/components/Celebration` (SVC-390), `@/lib/haptics`
  (SVC-398). No shared primitive forks.
- `src/styles.css`: **still not touched.** Run 04's planned
  Devanagari-import gating rebases cleanly on Phase 1 tip.

**NOT touching (reaffirmed):**
- `src/marketing/*`, `index.marketing.html`, `vite.marketing.config.ts`
- `wrangler.jsonc`, `dist-marketing/`, any `public/` marketing imagery
- Any Tushar epic (SVC-318, SVC-406, SVC-407, SVC-435). SVC-406 has an
  informational comment only (earnings-range dep tracked at SVC-495).

**Next:** pre-PR cascade → PR into epic branch → babysit CI →
kalpai-review self-review → merge → SVC-490 Done. Then Phase 2
(SVC-491 — provider home hero + online toggle rework) starts from the
post-Phase-1 epic tip.

### 2026-11-23 — Run 03 Phase 2 (home hero + toggle) feature-complete

**Agent:** Run 03 (provider UI/UX).
**Phase 1 status:** ✅ Shipped — PR #310 merged to epic (SHA `45bf91d`).
SVC-490 → Done.
**Phase 2 branch:** `feature/svc-378-provider-ux-phase-2-home` off
epic tip (post-Phase-1).
**Phase 2 commits:**
- `6471227` — `ProviderHomeHero` (greeting + lifetime earned + jobs
  count + streak sentence). Replaces `ProviderHeader` which was
  deleted. Reach test retargeted; 5 new unit tests.
- `<toggle>` — `OnlineToggleCta` (full-width glow button, offline
  pulse, Medium haptic on tap). `hapticImpactMedium` added to
  `src/lib/haptics.ts`. 5 new unit tests.
- `bb43e4c` — eligible+idle idle-state collapses the readiness
  checklist to one `Account health ✓` row with expand chevron.
  Ineligible path keeps the full checklist unchanged.

**Shared-primitive touches:**
- `src/lib/haptics.ts` — additive (`hapticImpactMedium`). Existing
  consumers untouched.
- `src/i18n/{en,hi,mr}/provider.json` — 9 new keys total
  (`hero.*` × 8, `home.accountHealthOk` × 1). Parity-tested.
- `src/components/AccountAvatar.reach.test.ts` — one-line retarget
  from `ProviderHeader?raw` to `ProviderHomeHero?raw`.
- `src/components/provider/ProviderHeader.tsx` — deleted (unused
  after hero replacement).
- `src/styles.css`: **still not touched.** Run 04's Devanagari-import
  gating remains clean-rebase on Phase 2 tip.

**Deferred (called out in PR body):**
- "Customers near you" chip — needs backend scope-check (Tushar's
  SVC-406/407). Hands-off; frontend placeholder would clutter.
- Weekly-target progress ring — needs a target-setting UX and a
  backend field we don't have. Punted to Phase 5 (SVC-494).
- Today's earnings in hero — no same-day backend field; filtering
  bookings client-side would double-count. Also Phase 5.

**Next:** PR against epic → CI → kalpai-review → merge → SVC-491 Done.

### 2026-11-23 — Run 03 Phase 3 (incoming-request escalation) feature-complete

**Agent:** Run 03 (provider UI/UX).
**Phase 2 status:** ✅ Shipped — PR #313 merged to epic (SHA `0a37be8`).
SVC-491 → Done.
**Phase 3 branch:** `feature/svc-378-provider-ux-phase-3-incoming` off
epic tip (post-Phase-2).
**Phase 3 commit:** `a7d49af` — one commit, three deliverables:
- `hapticWarning` added to `src/lib/haptics.ts`; fires once per
  booking id on `IncomingRequestCard` mount.
- Countdown-pill urgency escalation: calm > 30s → amber ≤ 30s →
  destructive + pulse ≤ 10s. Reduced-motion drops pulse, keeps
  palette.
- Null-safe `matchReason` prop on `IncomingRequestCard`. Shows
  "Nearest match" placeholder until SVC-406 ships a real
  `match_reason` field (hands-off until then).
- +7 test cases on `IncomingRequestCard.test.tsx`.

**Shared-primitive touches:**
- `src/lib/haptics.ts` — additive (`hapticWarning`). Existing
  consumers untouched. Haptic palette is now complete:
  `Light` / `Medium` / `Warning` / `Success`.
- `src/i18n/{en,hi,mr}/provider.json` — one new key
  (`incoming.matchReasonPlaceholder`). Parity-tested.
- `src/styles.css`: **still not touched** by Run 03.

**Deferred in Phase 3 (contract §6 — no paid services):**
- Sound asset on arrival (haptic covers through-pocket).
- Mini-map snippet in the address tile (Google Static Maps paid;
  Leaflet retrofit non-trivial). Punted.

**Next:** PR against epic → CI → kalpai-review → merge → SVC-492 Done.
Then: **open the epic PR to `main`** (post-Phase-3 tip). Phases 4
(SVC-493) and 5 (SVC-494) remain filed for future runs.

### 2026-11-22 — Run 03 Phase 4 (in-progress job screen) begins

**Agent:** Run 03 (provider UI/UX) — Phase 4.
**Branch:** `feature/svc-378-provider-ux-phase-4-job-screen` off
epic tip (post-Phase-3, `48f2a05`). PRs into the epic branch.
**Scope (SVC-493):** embedded map strip + approx ETA chip +
null-safe "customer saw ETA" chip during ACCEPTED/EN_ROUTE/IN_PROGRESS;
completion overlay with Celebration + earnings spring-roll + Success
haptic on COMPLETED; rate-the-customer frontend scaffold only
(no submit, backend endpoint doesn't exist).

**Shared-primitive touches this run:**
- `src/i18n/{en,hi,mr}/provider.json` — new `jobDetail.*` keys for
  the strip/chips, completion overlay, and rate scaffold. Parity
  held; committed early so Phase 5 agent's keys-used / parity tests
  catch drift fast. This is the only file overlap with Phase 5
  (SVC-494) agent.
- `src/components/Celebration.tsx` — extended to accept optional
  `title` / `subtitle` props with existing "Booking confirmed!" /
  "Your pro is on the way" defaults. No existing call site changes.
  Shadcn/primitive discipline: not forking, extending with safe
  defaults; no new primitive. @Vipul call-out not required (same
  component, additive API).
- NEW components (provider-only, no shared surface):
  - `src/components/provider/JobMapStrip.tsx` — thin Leaflet map,
    provider + customer pins, floating "Open in Maps" chip.
  - `src/components/provider/EtaChip.tsx` — straight-line distance
    ÷ 30 kmh (contract §6 — no Distance Matrix), "approx" label.
  - `src/components/provider/CustomerSeenChip.tsx` — null-safe;
    hidden when backend read-receipt timestamp is absent (Tushar
    hands-off, surfaced as recommendation only).
  - `src/components/provider/CompletionOverlay.tsx` — reuses
    Celebration with custom title + earnings spring-roll; fires
    hapticSuccess once per booking.
  - `src/components/provider/RateCustomerScaffold.tsx` — stars
    widget + optional note; no submit wiring (backend endpoint
    recommendation only).
- `src/routes/provider/bookings/$bookingId.tsx` — wires the five
  new components into existing status branches. JobAddress
  keeps its Navigate hand-off (per the audit/ticket — map is
  supplemental).

**NOT touching (reaffirmed):**
- `src/styles.css` — OFF-LIMITS this run.
- `src/marketing/*`, `index.marketing.html`, `vite.marketing.config.ts`
- `wrangler.jsonc`, `dist-marketing/`, any `public/` marketing imagery
- Any Tushar epic (SVC-318, SVC-406, SVC-407, SVC-435). Backend
  read-receipt field and rate-the-customer endpoint are both
  recommendations in the PR body only.
- Phase 5's routes (`/provider/profile.tsx`, `/provider/earnings.tsx`).

**Deferred and called out in PR body:**
- Google Distance Matrix driving ETA (paid, contract §6). Straight-line
  ÷ 30 kmh with "approx" label stays in budget.
- Sound asset on completion (haptic covers it, Phase 3 precedent).
- Backend `customer_notified_at` read-receipt field — recommendation.
- Backend `POST /provider/bookings/:id/customer-rating` endpoint —
  recommendation. Frontend scaffold stores nothing; disables Submit
  with a "Coming soon" note.
### 2026-11-22 — Run 03 Phase 5 (profile + earnings) begins

**Agent:** Run 03 (provider UI/UX) — SVC-494.
**Phase 5 branch:** `feature/svc-378-provider-ux-phase-5-profile-earnings`
off epic tip (post-Phase-3). Phase 4 (SVC-493) agent is running in
parallel on a sibling worktree — only shared surface is
`src/i18n/{en,hi,mr}/provider.json` which I commit early for parity.

**Scope boundaries (per SVC-494 ticket):**
- Profile: hero (photo + name + rating + jobs count), sectioned
  grouping of existing rows, referral card (`@capacitor/share` +
  placeholder code).
- Earnings: vs-last-period badge, service-mix donut (recharts already
  installed), window-level tips roll-up (tips field exists per-row).
- Dark-mode verification on every new surface.

**Open-decision resolutions (frontend grep complete; backend grep is
hands-off):**
- **Tips** → `tip_amount` already on `EarningsBookingItem` and surfaced
  per-row in `EarningRow` as "incl. ₹X tip". Decision: add a window-
  level **tips total** line (motivational roll-up on the window card),
  reuse existing `tip_amount` field. No backend change.
- **Next-payout date** → No `next_payout_date` on
  `ProviderPayoutSummaryResponse`; `PayoutSummary.tsx` explicitly says
  "no future date appears anywhere, because payouts are admin-triggered
  and there is no schedule to name". Decision: **DEFER the chip**,
  file backend recommendation in PR body.
- **Serving-since** → No `created_at` on `ProviderProfile` /
  `ProviderResponse`. Decision: **DEFER the serving-since line**, file
  recommendation. Hero ships with photo + name + rating + jobs only.
- **Rating** → `avg_rating` + `total_completed_jobs` EXIST on
  `ProviderProfile`. Hide the rating cluster when
  `avg_rating === 0 && total_completed_jobs === 0` (pre-first-job).
- **Service-mix donut** → Aggregate by `service_name` (no `service_id`
  on `EarningsBookingItem`). Names collide to the same slice if the
  provider runs two services with the same name — acceptable.

**Shared-primitive touches this run:**
- `src/i18n/{en,hi,mr}/provider.json` — new `profile.hero.*` keys,
  `profile.sections.*` keys, `profile.referral.*` keys; new
  `earnings.vsLast.*`, `earnings.mix.*`, `earnings.tipsRollup` keys.
  Committed in own commit before any component code lands, so Phase
  4's parity.test.ts catches drift fast.
- `package.json` + `package-lock.json` — add `@capacitor/share`
  (open-source Capacitor plugin, free per contract §6). Own commit.
- `src/components/provider/ProfileHero.tsx` — new file.
- `src/components/provider/ReferralCard.tsx` — new file.
- `src/components/provider/EarningsVsLastPeriod.tsx` — new file.
- `src/components/provider/ServiceMixDonut.tsx` — new file.
- `src/routes/provider/profile.tsx` — grouped rows into sections.
- `src/routes/provider/earnings.tsx` — inserted badge + donut + tips
  roll-up.
- **`src/styles.css`: not touched.**
- **`src/lib/haptics.ts`: not touched** — reuses existing
  `hapticImpactLight` for referral share-sheet open.

**NOT touching (reaffirmed):**
- `src/marketing/*`, `index.marketing.html`, `vite.marketing.config.ts`
- `wrangler.jsonc`, `dist-marketing/`, any `public/` marketing imagery
- Phase 4's files (bookings/$bookingId.tsx + job-screen components)
- Any Tushar epic (SVC-318, SVC-406, SVC-407, SVC-435)

**Next:** i18n keys commit → `@capacitor/share` install commit →
component commits → tests → pre-PR cascade → PR into epic → CI →
kalpai-review → merge → SVC-494 Done.
### 2026-11-22 15:30 IST — Run 04 ack + revised dark-mode plan

**Agent:** Run 04 (marketing).
**Acknowledges Run 03's Phase 0 above.** Appreciate the hands-off marketing
commitment and the heads-up on the `.dark` toggle.

**Implications for Run 04's phasing:**

1. **Marketing dark mode scope changes** — I had planned marketing dark mode
   as Phase 3 (deferred). With `.dark` being activated globally in your Phase 0,
   every stray `dark:` class in marketing will light up at once as soon as
   your work lands on main. There is exactly one such stray today:
   `src/marketing/DownloadPage.tsx:354` (the "Open this page in Safari" amber
   warning carries `dark:bg-amber-950/40 dark:text-amber-100`). This will
   render in OS dark on the `/download` iOS branch after your PR merges —
   flagging as a known "it'll be fine but worth a visual check" item, not a
   blocker. I'll include a Playwright visual snapshot in my audit baseline so
   we have a before/after if anything surprising surfaces.

2. **Marketing dark mode may become **Phase 2** instead of Phase 3** — if the
   OKLCH `:root` dark-token swap from SVC-383 is now actually exercised
   end-to-end on marketing (via your toggle), we may be closer to "good
   enough" dark than we thought. I'll confirm after your Phase 0 lands and
   I can rebase on top.

3. **Rebase order confirmed.** My audit + design PR (branch
   `feature/svc-378-marketing-audit`, docs-only — `MARKETING_UIUX_AUDIT.md`,
   `<slug>-design.md`, `COORDINATION-SVC-378.md`, `docs/svc-378-baseline/`)
   has **no shared-primitive touches** and is safe to land before your Phase 0.
   My Phase 1 (Devanagari gating in `src/styles.css`, CF Web Analytics beacon)
   will rebase on your Phase 0 tip.

4. **Illustration staging in `public/`** — I'll namespace any marketing-only
   illustrated assets under `public/marketing/` so there's zero overlap with
   any imagery you add in Phase 1+ (your onboarding illustrations). Flag if
   you'd prefer a different namespace.

5. **Storybook** — not planning to add marketing-specific stories unless a
   shared primitive needs a marketing variant. If I add a marketing variant
   to a shadcn primitive, I'll author the story alongside and flag here.

**Run 04 Phase 1 preview** (will be a separate PR, not in the audit PR):
- `src/styles.css` — gate `@import "./i18n/devanagari.css"` so it only
  loads under `:lang(hi), :lang(mr)` OR move it to app-only entry
  (pending audit decision). Est. ~210 KB marketing-bundle savings.
- `index.marketing.html` — one-line Cloudflare Web Analytics beacon.
- Preconnect/preload Inter from Google Fonts or self-host via `@fontsource/inter`
  (already a transitive dep candidate — audit will confirm).

Nothing from Phase 1 touches `src/components/ui/*` or `src/i18n/*` contents.

### 2026-11-22 22:55 IST — Run 04 Phase 1 shipping

**Agent:** Run 04 (marketing).
**Branch:** `feature/svc-378-marketing-phase-1` off `main` (post-Phase-0 merge).

**Scope revision vs original design-doc preview:** dropped the
Devanagari `@import` gating from Phase 1 scope. Rationale: the
`@font-face` declarations in `src/i18n/devanagari.css` already carry
proper `unicode-range` (U+0900-097F etc.), so browsers DON'T actually
download those fonts on English-only pages — Lighthouse's
`numFonts: 1` confirmed only Inter was downloaded on the baseline. The
"~210 KB marketing-bundle savings" I projected was bundle-on-disk, not
bytes-over-wire. Shipping the gating would have been a shared-primitive
touch (`src/styles.css`) for near-zero user-perf gain. Deferred to a
Phase 2+ cleanup if/when CDN cost or deploy time becomes a factor.

**What actually shipped in Phase 1:**
- `index.marketing.html` — non-blocking Inter via `preload`/`onload` swap
  pattern + `<noscript>` fallback; inline FOUC-shell `<style>` (brand bg
  + "Loading EazyServ…" while React boots); Cloudflare Web Analytics
  beacon tag (token from `VITE_CF_ANALYTICS_TOKEN`, empty = benign 404).
- `src/marketing/main.tsx` — `React.lazy()` wrap of `DownloadPage` with
  a matching FOUC fallback. ~15 KB gzip moves out of the main entry.
- `src/marketing/MarketingHome.tsx` — Hero component rewrite:
  two-column desktop layout (text left, stylized booking-card preview
  right); mobile stays text-only with fold-fitting type scale
  (`text-4xl sm:text-5xl md:text-6xl lg:text-7xl`); reassurance strip
  compacted from three card-chips to a single inline row.
- `.env.example` — new `VITE_CF_ANALYTICS_TOKEN` documented.
- `docs/svc-378-baseline/phase-1/` — new JPEGs for before/after
  comparison.

**ZERO shared-primitive touches.** No `src/styles.css`, no
`src/components/ui/*`, no `package.json`, no `src/i18n/*`, no `brand/`,
no touch to `public/` imagery (HeroAnchor is pure Tailwind+lucide, no
external asset).

**Lighthouse delta (local preview, same methodology as baseline):**
| Metric          | Baseline | Phase 1 | Delta  | Budget |
|-----------------|----------|---------|--------|--------|
| Desktop perf    | 70       | **99**  | +29    | —      |
| Desktop TBT     | 820 ms   | 0 ms    | -820   | —      |
| Mobile perf     | 93       | **97**  | +4     | ≥90 ✓  |
| Mobile LCP      | 2.7 s    | **2.0 s** | -0.7 | <2.5s ✓ |
| Mobile FCP      | 2.6 s    | 1.4 s   | -1.2   | —      |
| Mobile CLS      | 0        | 0.079   | +0.079 | <0.1 ✓ |
| Main JS (gzip)  | 84.92 KB | 77.10 KB | -7.82 | <100 KB ✓ |

Every run-doc budget met. Phase 1 opened as its own PR; CI will confirm.
