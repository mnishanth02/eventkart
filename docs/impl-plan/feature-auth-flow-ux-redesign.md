---
goal: Persona-Aware Auth Flow UX — Redesign public navigation so participants, organizers, and admins each have distinct entry points
version: 1.1
date_created: 2026-05-03
last_updated: 2026-05-03
owner: Frontend
tags: [feature, ux, auth, navigation, header, mobile]
---

# Auth Flow UX Redesign — Persona-Aware Navigation

## Problem Statement

The current public header has a single **"For Organizers"** button that serves as the sole login trigger for all three personas (participants, organizers, admins). Every user — regardless of role — must:

1. Click "For Organizers" (misleading label for participants and admins)
2. Enter their phone number in the OTP dialog
3. Get routed to `/org` or `/org/register` based on role

This creates three UX failures:

- **Participants** have no visible entry point on the public site. The only way to log in is through a button labelled "For Organizers". The planned deferred-auth checkout flow (I-3.1.3) will trigger OTP at booking time, but returning participants who want to view `/my` bookings have no way to sign in today.
- **Organizers** work fine with the current button, but authenticated organizers still see "For Organizers" instead of a direct link to their dashboard.
- **Admins** have no path to `/admin` from the public UI. They must manually type the URL or use the "For Organizers" button (which routes to `/org`, not `/admin`).

Additionally, **mobile has no login entry point at all** — the "For Organizers" button is `hidden md:inline-flex` (desktop only), and the mobile bottom nav only has "Discover" and a disabled "Search".

## 1. Requirements & Constraints

- **REQ-001**: Unauthenticated visitors see a subtle "Sign in" text link + the existing "For Organizers" CTA in the public header.
- **REQ-002**: Authenticated users see a user avatar/menu dropdown replacing both "Sign in" and "For Organizers". Menu items are role-aware: always "My Bookings" (`/my`); if `role >= organizer`: "Organizer Dashboard" (`/org`); if `role >= admin`: "Admin Panel" (`/admin`). Plus "Sign out".
- **REQ-003**: The desktop "For Organizers" CTA is visible only while unauthenticated. After OTP success, it uses the freshly authenticated session role to route organizers/admins to `/org` and participants to `/org/register`.
- **REQ-004**: Mobile bottom nav gains an "Account" tab that triggers OTP for unauthenticated users and navigates to `/my` for authenticated users. Because `MobileBottomNav` is mounted only in the public layout, `/my` active-state highlighting is explicitly out of scope for this plan.
- **REQ-005**: Mobile gets a hamburger/sheet menu with role-aware navigation links.
- **REQ-006**: Returning-user detection via `localStorage` key `ek_has_session` (set on first successful login) — makes "Sign in" slightly more prominent for users who've logged in before.
- **REQ-007**: No separate `/login` page — the OTP dialog (modal) remains the sole login mechanism, matching the deferred-auth pattern (I-0.2.7).
- **REQ-008**: No public "Admin" button — admin panel access only appears in the authenticated UserMenu dropdown for `role >= admin`.
- **REQ-009**: Phase 3 checkout auth (I-3.1.3) readiness — document how `useRequireAuth` wires into the registration form submit handler (no new infrastructure needed).
- **REQ-010**: Public header auth controls must have a neutral loading state so users do not briefly see clickable unauthenticated actions while the session query is still resolving.
- **REQ-011**: Header, mobile sheet, and mobile bottom nav must share one OTP dialog/controller instance; no duplicate dialog mounts.

- **CON-001**: No backend changes — this is entirely a frontend UX restructure.
- **CON-002**: All existing header/nav tests must continue to pass.
- **CON-003**: CDN cache contract is unaffected — the header renders client-side (CSR within the SSR shell), so auth-dependent DOM appears only after hydration.
- **CON-004**: Existing component placement rules apply: new components go in `apps/web/src/components/layout/` (app chrome), not `packages/ui/` (they import app-specific hooks like `useAuth`).

- **GUD-001**: Reuse and narrowly extend existing `useAuth()`, `useRequireAuth()`, `useAuthActions()` hooks from `apps/web/src/features/auth/hooks.tsx` — no new backend auth infrastructure.
- **GUD-002**: Reuse existing shadcn primitives from `@repo/ui`: `DropdownMenu`, `Avatar`, `Sheet`, `Button`.
- **GUD-003**: Reuse `hasMinimumRole` from `@repo/shared/constants/roles` for role checks.
- **GUD-004**: Follow the `authed-sidebar.tsx` pattern for role-aware nav item configuration.

- **PAT-001**: Avatar fallback is a generic account icon/initial. Do **not** depend on `session.phone` — the current frontend/API session contract exposes only `userId` and `role`, and this plan intentionally keeps **CON-001: No backend changes**.
- **PAT-002**: "For Organizers" button on desktop is only shown in the unauthenticated state. Once logged in, UserMenu provides role-appropriate navigation.
- **PAT-003**: Mobile hamburger menu uses `Sheet` (side="right") — same primitive used elsewhere in the app.
- **PAT-004**: Mobile "For Organizers" in the sheet is an auth-aware action button, not a raw protected `<Link>`; unauthenticated users must see the OTP dialog before any `_authed` route navigation.
- **PAT-005**: Role-aware navigation items are defined once and reused by `UserMenu` and `MobileMenuSheet` so labels, route targets, and role gates cannot drift.

## 2. Implementation Steps

### Phase 0 — Auth Controller Contract & Shared Actions

- GOAL-000: Close the implementation blockers before changing UI: stale auth callbacks, duplicate dialog ownership, and duplicated logout behavior.

| Task | Description | Completed | Date |
| --- | --- | --- | --- |
| TASK-001 | Extend `useRequireAuth` so `requireAuth(callback, options?)` passes a freshly authenticated `AuthSession` into `callback`. The loading path must pass the session returned by `ensureQueryData`; the OTP-success path must derive `{ userId, role }` from the verify result after validating `role` with `userRoleSchema`. This prevents stale closures from routing organizers to `/org/register` immediately after login. | ✅ | 2026-05-03 |
| TASK-002 | Add per-trigger OTP dialog copy support to `useRequireAuth`: `requireAuth(callback, { title, description })`. The shared hook stores the active title/description while the dialog is open and resets to defaults on close. | ✅ | 2026-05-03 |
| TASK-003 | Set `localStorage.ek_has_session = "true"` inside the OTP success handler in `useRequireAuth` after a successful verify. Guard all `localStorage` access behind `typeof window !== "undefined"`. | ✅ | 2026-05-03 |
| TASK-004 | Create a public-layout auth context/provider at `apps/web/src/components/layout/public-auth-context.tsx` (or similarly named layout file). `_public.tsx` renders the provider and exactly one `{loginDialog}`; `PublicHeader`, `MobileMenuSheet`, and `MobileBottomNav` consume the shared `requireAuth`. | ✅ | 2026-05-03 |
| TASK-005 | Extract the canonical logout flow into a reusable frontend helper/hook (for example `apps/web/src/components/layout/use-logout-action.ts`) used by `AuthedSidebar`, `UserMenu`, and `MobileMenuSheet`: call `apiClient("/auth/logout", { method: "POST" })`, `clearSession()` locally even on failure, show `toastRetry` on failure, then navigate to `/`. | ✅ | 2026-05-03 |
| TASK-006 | Create a shared role-aware public account nav helper/config (for example `apps/web/src/components/layout/public-account-nav.ts`) used by both `UserMenu` and `MobileMenuSheet`: always include My Bookings, add Organizer Dashboard for `role >= organizer`, add Admin Panel for `role >= admin`. | ✅ | 2026-05-03 |

### Phase A — Desktop Header Redesign

- GOAL-001: Replace the single "For Organizers" button with persona-aware controls: "Sign in" link + "For Organizers" CTA (unauthenticated) vs UserMenu avatar dropdown (authenticated).

| Task | Description | Completed | Date |
| --- | --- | --- | --- |
| TASK-101 | Create `UserMenu` component at `apps/web/src/components/layout/user-menu.tsx` — Avatar trigger with generic fallback icon/initial + DropdownMenu with role-aware items from the shared public account nav helper (My Bookings, Organizer Dashboard, Admin Panel, Sign out). Uses `useAuth()` for session and the shared logout hook for sign-out. | ✅ | 2026-05-03 |
| TASK-102 | Update `PublicHeader` (`apps/web/src/components/layout/public-header.tsx`) — split right-actions into three branches: (A) loading: neutral fixed-width placeholder/no clickable auth actions, (B) unauthenticated: render "Sign in" text link + "For Organizers" button, (C) authenticated: render `<UserMenu />`. Wire "Sign in" to `requireAuth(() => navigate({ to: "/my" }), { title: "Sign in to view your bookings" })`. Wire "For Organizers" to `requireAuth((session) => navigate({ to: hasMinimumRole(session.role, "organizer") ? "/org" : "/org/register" }), { title: "Sign in as an organizer" })`. | ✅ | 2026-05-03 |
| TASK-103 | Add returning-user detection in the header: read `ek_has_session` with `useState(false)` + `useEffect` after mount and apply slightly bolder styling to "Sign in" for returning visitors (`font-medium text-foreground` vs `text-muted-foreground`). The write side is handled by TASK-003. | ✅ | 2026-05-03 |
| TASK-104 | Write tests for `UserMenu` component — render with participant session (My Bookings only), organizer session (+ Organizer Dashboard), admin session (+ Admin Panel). Sign out click calls logout action. | ✅ | 2026-05-03 |
| TASK-105 | Write tests for `PublicHeader` — loading state hides clickable auth actions; unauthenticated shows "Sign in" + "For Organizers"; authenticated shows avatar/menu trigger and hides both unauthenticated actions; returning-user bold styling. | ✅ | 2026-05-03 |

### Phase B — Mobile Navigation Redesign

- GOAL-002: Extend mobile bottom nav with an "Account" tab and add a hamburger/sheet menu for full role-aware navigation on small screens.

| Task | Description | Completed | Date |
| --- | --- | --- | --- |
| TASK-201 | Create `MobileMenuSheet` component at `apps/web/src/components/layout/mobile-menu-sheet.tsx` — Sheet (side="right") triggered by a hamburger button. Content: unauthenticated → "Sign in" button (triggers OTP dialog) + auth-aware "For Organizers" action button; authenticated → generic account summary + role badge + role-aware nav links (same items as UserMenu) + "Sign out". Include public links such as Discover, About, FAQ, and Contact. | ✅ | 2026-05-03 |
| TASK-202 | Update `PublicHeader` — add hamburger icon button visible only on mobile (`md:hidden`) by rendering `MobileMenuSheet`. The `{loginDialog}` JSX must **not** be rendered in the header; it is owned by the public auth provider from TASK-004. | ✅ | 2026-05-03 |
| TASK-203 | Update `MobileBottomNav` (`apps/web/src/components/layout/mobile-bottom-nav.tsx`) — add "Account" tab (UserIcon). Unauthenticated: triggers `requireAuth(() => navigate({ to: "/my" }), { title: "Sign in to view your bookings" })`. Authenticated: navigates directly to `/my`. Do not assert active-state highlighting after navigation to `/my` because the public bottom nav unmounts under `_authed`. | ✅ | 2026-05-03 |
| TASK-204 | Consume the shared public auth context from TASK-004 in both `PublicHeader`/`MobileMenuSheet` and `MobileBottomNav`. Verify there is exactly one `OtpLoginDialog` mount in the public layout tree. | ✅ | 2026-05-03 |
| TASK-205 | Write tests for `MobileMenuSheet` — unauthenticated content (Sign in + For Organizers), authenticated content with each role, sign out action. | ✅ | 2026-05-03 |
| TASK-206 | Write tests for `MobileBottomNav` — "Account" tab exists, unauthenticated click triggers the shared auth dialog with account-specific copy, authenticated click navigates to `/my`. | ✅ | 2026-05-03 |
| TASK-207 | Write tests for the public auth provider/context — both header and bottom-nav triggers open the same dialog instance, per-trigger title/description is applied, and callbacks receive a fresh authenticated session. | ✅ | 2026-05-03 |

### Phase C — Phase 3 Checkout Auth Readiness (Documentation Only)

- GOAL-003: Document the exact wiring point for I-3.1.3 (OTP at booking submit) so Phase 3 implementers don't need to re-discover the pattern.

| Task | Description | Completed | Date |
| --- | --- | --- | --- |
| TASK-301 | Add a `## Phase 3 Checkout Auth Wiring` section to this plan (below) documenting the `useRequireAuth` → form submit integration point. No code changes. | ✅ | 2026-05-03 |

### Phase D — Cleanup & Validation

- GOAL-004: Ensure all existing tests pass, no type errors, and lint is clean after the header/nav restructure.

| Task | Description | Completed | Date |
| --- | --- | --- | --- |
| TASK-401 | Run `pnpm --filter web check-types` — zero errors. | ✅ | 2026-05-03 |
| TASK-402 | Run `pnpm --filter web lint` — zero new warnings. | ✅ | 2026-05-03 |
| TASK-403 | Run `pnpm --filter web test` — all existing + new tests pass. | ✅ | 2026-05-03 |
| TASK-404 | Visual smoke test: open `localhost:3000` in browser, verify desktop + mobile layouts in both auth states. | ⏭️ Pending (manual user step) | — |

## 3. Alternatives

- **ALT-001: Separate `/login` page** — Considered a dedicated login route instead of the OTP dialog. Rejected because the deferred-auth pattern (I-0.2.7) is already built and deployed, the modal keeps flow inline (no page redirect), and the Phase 3 checkout flow specifically needs inline auth at form submit time.
- **ALT-002: Public "Admin" button in header** — Considered adding a visible "Admin" link for admin users. Rejected because admin is a small, internal persona; exposing the entry point in the public header leaks the admin surface to non-admin users (even if clicking it would fail auth). The role-detected UserMenu dropdown is sufficient and more secure.
- **ALT-003: Server-side returning-user detection (cookie)** — Considered using a cookie instead of `localStorage` for returning-user detection. Rejected because a cookie would add `Vary: Cookie` to CDN responses (destroying cache hit rate on public pages) and the feature is cosmetic-only (slightly bolder "Sign in" text).
- **ALT-004: Separate admin subdomain (`admin.eventkart.run`)** — Considered full isolation for admin. Rejected for V1 — adds DNS + deployment complexity for a single admin user. Revisit post-launch if admin team grows.
- **ALT-005: No "Sign in" link at all (pure deferred auth)** — Considered showing no login UI until the user hits a protected action. Rejected because returning participants who want to check their bookings at `/my` need a visible entry point — forcing them to find an event and click "Register" just to reach their dashboard is a broken flow.
- **ALT-006: Add phone number to `/auth/session`** — Considered adding `phone` to the session API so avatar fallback and sheet summary could show the last two phone digits. Rejected for this slice because **CON-001** keeps the work frontend-only, and the current session contract intentionally exposes only `userId` and `role`.
- **ALT-007: Move mobile bottom nav to a root/shared shell for `/my` active state** — Considered so the Account tab could remain visible and active under `_authed`. Rejected for this UX slice because it broadens app-shell architecture. The Account tab still navigates correctly; active-state highlighting on `/my` is deferred until a broader shell unification is planned.

## 4. Dependencies

- **DEP-001**: `useAuth()`, `useRequireAuth()`, `useAuthActions()` hooks — `apps/web/src/features/auth/hooks.tsx` — **already built** (I-0.2.7), with narrow frontend-only extension required by TASK-001 through TASK-003.
- **DEP-002**: `OtpLoginDialog` — `apps/web/src/features/auth/components/otp-login-dialog.tsx` — **already built**.
- **DEP-003**: `hasMinimumRole(role, threshold)` — `packages/shared/src/constants/roles.ts` — **already built**.
- **DEP-004**: shadcn primitives — `DropdownMenu`, `Avatar`, `AvatarFallback`, `Sheet`, `SheetContent`, `SheetHeader`, `SheetTitle`, `Button` — **all already installed** in `@repo/ui`.
- **DEP-005**: `GlassSurface` — `apps/web/src/components/design-system/` — **already built** (used in current header).
- **DEP-006**: Phase 3 Module 3.1 (I-3.1.3) — for the actual checkout auth wiring. This plan only documents the pattern; implementation is in Phase 3.
- **DEP-007**: Current auth session shape — `apps/web/src/lib/auth/server-fns.ts` and API `/auth/session` return `{ userId, role }` only. Do not rely on `session.phone`.

## 5. Files

### Modified Files

- **FILE-001**: `apps/web/src/components/layout/public-header.tsx` — Major restructure: split right-actions into loading vs unauthenticated (Sign in + For Organizers) vs authenticated (UserMenu), add mobile hamburger trigger, and read `ek_has_session` for returning-user styling.
- **FILE-002**: `apps/web/src/components/layout/mobile-bottom-nav.tsx` — Add "Account" tab with auth-aware behavior.
- **FILE-003**: `apps/web/src/routes/_public.tsx` — Wrap public chrome in the shared public auth provider and render one shared `{loginDialog}`.
- **FILE-004**: `apps/web/src/features/auth/hooks.tsx` — Extend `useRequireAuth` with fresh-session callbacks, per-trigger dialog copy, and `ek_has_session` write-on-success.
- **FILE-005**: `apps/web/src/components/layout/authed-sidebar.tsx` — Switch existing logout logic to the shared logout hook so all logout entry points share one behavior.

### New Files

- **FILE-006**: `apps/web/src/components/layout/public-auth-context.tsx` — Shared provider/hook for public-layout `requireAuth` + one mounted login dialog.
- **FILE-007**: `apps/web/src/components/layout/public-account-nav.ts` — Shared role-aware nav item helper/config for UserMenu and MobileMenuSheet.
- **FILE-008**: `apps/web/src/components/layout/use-logout-action.ts` — Shared canonical logout behavior for public menu/sheet and authed sidebar.
- **FILE-009**: `apps/web/src/components/layout/user-menu.tsx` — Avatar + DropdownMenu component with role-aware navigation items.
- **FILE-010**: `apps/web/src/components/layout/mobile-menu-sheet.tsx` — Sheet-based mobile navigation with auth-aware content.
- **FILE-011**: `apps/web/src/components/layout/user-menu.test.tsx` — Tests for UserMenu.
- **FILE-012**: `apps/web/src/components/layout/mobile-menu-sheet.test.tsx` — Tests for MobileMenuSheet.
- **FILE-013**: `apps/web/src/components/layout/public-auth-context.test.tsx` — Tests for shared auth provider/dialog behavior.
- **FILE-014**: `apps/web/src/components/layout/mobile-bottom-nav.test.tsx` — Tests for Account tab behavior.
- **FILE-015**: `apps/web/src/components/layout/public-header.test.tsx` — Tests for desktop/header auth states.

### Reference Files (read-only, for patterns)

- **FILE-016**: `apps/web/src/components/layout/authed-sidebar.tsx` — Role-aware nav item configuration pattern (`NAV_ITEMS` record keyed by area) and current logout behavior.
- **FILE-017**: `apps/web/src/features/auth/hooks.tsx` — Current `useRequireAuth` implementation to extend narrowly.
- **FILE-018**: `packages/shared/src/constants/roles.ts` — `USER_ROLES`, `userRoleSchema`, `hasMinimumRole`.

## 6. Testing

### UserMenu (`user-menu.test.tsx`)

- **TEST-001**: Renders avatar/menu trigger with an accessible name and generic fallback icon/initial; does not require `session.phone`.
- **TEST-002**: Participant session → shows "My Bookings" only, no "Organizer Dashboard" or "Admin Panel".
- **TEST-003**: Organizer session → shows "My Bookings" + "Organizer Dashboard", no "Admin Panel".
- **TEST-004**: Admin session → shows "My Bookings" + "Organizer Dashboard" + "Admin Panel".
- **TEST-005**: Clicking "Sign out" triggers the shared logout action, which calls `apiClient("/auth/logout", { method: "POST" })`, clears the session locally, and navigates home.
- **TEST-006**: "My Bookings" links to `/my`; "Organizer Dashboard" links to `/org`; "Admin Panel" links to `/admin`.

### PublicHeader (`public-header.test.tsx` — extend existing or new)

- **TEST-007**: Loading auth state → no clickable "Sign in" or "For Organizers" auth actions are shown.
- **TEST-008**: Unauthenticated → "Sign in" text link is visible.
- **TEST-009**: Unauthenticated → "For Organizers" button is visible.
- **TEST-010**: Authenticated → avatar/menu trigger is visible; "Sign in" and "For Organizers" are hidden.
- **TEST-011**: Returning user (localStorage `ek_has_session` = "true") → "Sign in" has `font-medium` styling.
- **TEST-012**: First-time visitor (no localStorage) → "Sign in" has `text-muted-foreground` styling.
- **TEST-013**: "For Organizers" uses the fresh callback session role after OTP success to navigate organizer/admin users to `/org` and participants to `/org/register`.

### MobileMenuSheet (`mobile-menu-sheet.test.tsx`)

- **TEST-014**: Unauthenticated → shows "Sign in" button and auth-aware "For Organizers" action button, not a raw protected route link.
- **TEST-015**: Authenticated participant → shows generic account summary, participant role badge, "My Bookings" link, "Sign out".
- **TEST-016**: Authenticated admin → shows generic account summary, admin role badge, all three role-aware nav links, "Sign out".
- **TEST-017**: Clicking "Sign out" triggers the shared logout action.
- **TEST-018**: Sheet includes `SheetTitle`, hamburger trigger has an accessible name, and public links are keyboard reachable.

### MobileBottomNav (extend existing tests)

- **TEST-019**: "Account" tab is rendered with UserIcon.
- **TEST-020**: Unauthenticated click on "Account" triggers the shared login dialog with account-specific copy.
- **TEST-021**: Authenticated click on "Account" navigates to `/my`.

### Public Auth Provider / `useRequireAuth` (`public-auth-context.test.tsx`, `hooks.test.tsx`)

- **TEST-022**: `requireAuth(callback, options)` applies trigger-specific title/description to the single dialog instance.
- **TEST-023**: OTP success sets `localStorage.ek_has_session = "true"` and calls the pending callback with a validated `{ userId, role }` session.
- **TEST-024**: Loading session path waits for `ensureQueryData` and calls the callback with the resolved session when authenticated.
- **TEST-025**: Loading session path opens the dialog when the resolved session is `null`.
- **TEST-026**: Header and mobile bottom-nav triggers share one mounted `OtpLoginDialog`; opening from one surface does not create a second dialog.

## 7. Risks & Assumptions

- **RISK-001**: **`useRequireAuth` shared across header + mobile nav** — Currently `useRequireAuth` is called inside `PublicHeader`, which renders the `{loginDialog}` JSX. If `MobileBottomNav` also needs to trigger auth, the hook must be lifted to a shared ancestor (the `_public.tsx` layout). This is a minor refactor but changes the component tree and may affect test setups that mock the header in isolation.
  - *Mitigation*: Create a public auth provider context in the public layout that provides `{ requireAuth, loginDialog }` to all descendants. Both header and bottom nav consume via `useContext` instead of calling the hook directly.
- **RISK-002**: **`localStorage` is client-only** — The `ek_has_session` flag is unavailable during SSR, so the "Sign in" link always renders with the default (subtle) styling in the SSR pass and may flash briefly on hydration for returning users.
  - *Mitigation*: Use `useState(false)` + `useEffect` to read `localStorage` after mount, matching the existing `useNow()` SSR-safety pattern. The flash is <16ms and invisible.
- **RISK-003**: **Mobile bottom nav + sheet both need the OTP dialog** — Two surfaces triggering the same dialog could cause double-render if not coordinated.
  - *Mitigation*: Single `{loginDialog}` rendered once in the layout, provided via context. Both surfaces call `requireAuth(callback)` but the dialog state is shared.
- **RISK-004**: **Stale callback session after OTP success** — The current `useRequireAuth` invalidates the session query and then immediately runs a pending callback, so callbacks that close over `session` can route using stale unauthenticated state.
  - *Mitigation*: TASK-001 changes `requireAuth` callbacks to receive the fresh authenticated session and all role-aware routing must use that callback argument, not a closed-over `session` value.
- **RISK-005**: **`/my` active-state mismatch** — `MobileBottomNav` is rendered only in `_public.tsx`; navigating to `/my` unmounts it because `/my` lives under `_authed`.
  - *Mitigation*: Do not require active-state highlighting on `/my` in this plan. Revisit if/when public/authed mobile chrome is unified.
- **RISK-006**: **Protected-route link in mobile sheet** — A raw link to `/org/register` from unauthenticated mobile UI would hit `_authed` protection and redirect back to `/` instead of opening OTP inline.
  - *Mitigation*: Mobile "For Organizers" is an auth-aware action using shared `requireAuth`, then navigates after successful auth.

- **ASSUMPTION-001**: The current `useAuth()` hook returns only `{ userId, role }` for the session. UI must not display phone-derived identity in this slice.
- **ASSUMPTION-002**: The existing `apiClient("/auth/logout", { method: "POST" })` + `clearSession()` pattern in `authed-sidebar.tsx` is the canonical logout flow and should be extracted instead of duplicated.
- **ASSUMPTION-003**: `OtpLoginDialog` already accepts `title` and `description` props; the missing piece is storing per-trigger copy in `useRequireAuth`/the shared provider.

## 8. Phase 3 Checkout Auth Wiring (I-3.1.3 Reference)

This section documents how the existing public-layout auth provider integrates with the Phase 3 registration form. **No code changes are needed in this plan** — this is a reference for the I-3.1.3 implementer.

### Current Architecture

```text
PublicAuthProvider (mounted once in _public.tsx)
  └─ owns the single OtpLoginDialog instance
  └─ provides usePublicAuth() → { requireAuth(callback, options?) }

requireAuth(callback, options?)
  → if authenticated: runs callback(session) immediately with the current session
  → if loading: awaits session query, then decides
  → if unauthenticated: opens the shared OTP dialog;
     on success runs callback(freshSession) with the freshly verified session
  → options { title, description } override dialog copy per trigger point
```

**Important:** Public-layout descendants must consume `usePublicAuth()`. They must **not** call `useRequireAuth()` directly and must **not** render their own `loginDialog`. The provider in `_public.tsx` is the only OTP dialog mount in the public tree (REQ-011, RISK-001/003).

### Wiring Point (Phase 3)

In `apps/web/src/routes/_public/events/$slug/register.tsx` (currently a placeholder):

```tsx
// Phase 3 — I-3.1.3 implementation sketch
import { usePublicAuth } from "#/components/layout/public-auth-context";
import type { AuthSession } from "#/lib/auth/server-fns";

function RegistrationForm({ event }: { event: EventPublicDetail }) {
  // Public-layout descendant — share the single dialog from PublicAuthProvider.
  const { requireAuth } = usePublicAuth();

  // TanStack Form setup with category, personal details, consent checkboxes...

  function handleSubmit(values: RegistrationFormValues) {
    requireAuth(
      (session: AuthSession) => {
        // User is now authenticated — submit booking.
        // Booking ownership is derived server-side from the session cookie.
        submitBookingMutation.mutate({
          eventId: event.id,
          categoryId: values.categoryId,
          ...values,
        });
      },
      {
        title: "Sign in to complete registration",
        description: "Verify your phone number before we create your booking.",
      },
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      {/* Category selection (I-3.1.1) */}
      {/* Registration fields (I-3.1.2) */}
      {/* Consent checkboxes (I-3.1.6) */}
      <Button type="submit">Register & Pay</Button>
    </form>
  );
}
```

**Key design decisions:**

1. The user fills the entire form BEFORE seeing the OTP dialog — form state is preserved because the dialog is a modal overlay, not a page redirect.
2. `requireAuth` is called at submit time, not at page load — this is the deferred-auth pattern (F-0.2.4).
3. If the user is already authenticated (returning participant), `requireAuth` runs the callback immediately with the current session — no dialog appears.
4. The OTP dialog title/description should be customized per trigger point via the `options` argument.
5. The callback receives the freshly authenticated `AuthSession` so role-aware decisions (e.g. organizer-vs-participant routing) work without depending on a stale closure.

### When to use `useRequireAuth()` directly

`useRequireAuth()` is the lower-level hook that owns its own dialog instance. Use it **only** for surfaces that are not rendered inside `PublicAuthProvider` (none currently exist in the app tree). For everything under `_public.tsx`, always use `usePublicAuth()`.

## 9. Visual Reference — Desktop States

### Unauthenticated (first-time visitor)

```text
┌─────────────────────────────────────────────────────────────────┐
│  eventKart          Discover          Sign in  [For Organizers] │
└─────────────────────────────────────────────────────────────────┘
                                        ↑ subtle    ↑ outlined
                                        muted text  button
```

### Unauthenticated (returning visitor — has `ek_has_session`)

```text
┌─────────────────────────────────────────────────────────────────┐
│  eventKart          Discover          Sign in  [For Organizers] │
└─────────────────────────────────────────────────────────────────┘
                                        ↑ slightly
                                        bolder text
```

### Authenticated (participant)

```text
┌─────────────────────────────────────────────────────────────────┐
│  eventKart          Discover                             [👤]   │
└─────────────────────────────────────────────────────────────────┘
                                                           │
                                                    ┌──────┴──────┐
                                                    │ My Bookings  │
                                                    │──────────────│
                                                    │ Sign out     │
                                                    └──────────────┘
```

### Authenticated (organizer)

```text
┌─────────────────────────────────────────────────────────────────┐
│  eventKart          Discover                             [👤]   │
└─────────────────────────────────────────────────────────────────┘
                                                           │
                                                    ┌──────────────────┐
                                                    │ My Bookings       │
                                                    │ Organizer Dashboard│
                                                    │──────────────────│
                                                    │ Sign out          │
                                                    └──────────────────┘
```

### Authenticated (admin)

```text
┌─────────────────────────────────────────────────────────────────┐
│  eventKart          Discover                             [👤]   │
└─────────────────────────────────────────────────────────────────┘
                                                           │
                                                    ┌──────────────────┐
                                                    │ My Bookings       │
                                                    │ Organizer Dashboard│
                                                    │ Admin Panel        │
                                                    │──────────────────│
                                                    │ Sign out          │
                                                    └──────────────────┘
```

## 10. Visual Reference — Mobile States

### Mobile Bottom Nav (unauthenticated)

```text
┌─────────────────────────────────────┐
│  🧭 Discover   🔍 Search   👤 Account│
└─────────────────────────────────────┘
                              ↑ triggers OTP dialog
```

### Mobile Bottom Nav (authenticated)

```text
┌─────────────────────────────────────┐
│  🧭 Discover   🔍 Search   👤 Account│
└─────────────────────────────────────┘
                              ↑ navigates to /my
```

### Mobile Sheet Menu (unauthenticated)

```text
┌──────────────────┐
│  ☰ Menu          │
│                  │
│  [Sign in]       │  ← triggers OTP dialog
│                  │
│  For Organizers → │  ← triggers OTP → /org/register
│                  │
│  ──────────────  │
│  Discover        │
│  About           │
│  Contact         │
└──────────────────┘
```

### Mobile Sheet Menu (authenticated as organizer)

```text
┌──────────────────┐
│  ☰ Menu          │
│                  │
│  👤 Account      │  ← generic account identity
│  🏷️ Organizer    │  ← role badge
│                  │
│  ──────────────  │
│  My Bookings →   │
│  Organizer       │
│  Dashboard →     │
│                  │
│  ──────────────  │
│  Sign out        │
└──────────────────┘
```

## 11. Related Specifications / Further Reading

- [I-0.2.7 — Deferred authentication pattern](../../docs/v1-implementation-plan.md) (line 66, 185, 220) — the `useRequireAuth` infrastructure this plan builds on.
- [I-3.1.3 — OTP verification triggered at form submission](../../docs/v1-implementation-plan.md) (line 647) — Phase 3 feature that will consume the checkout auth wiring documented in §8.
- [F-0.2.4 — Deferred authentication pattern requirement](../../docs/requirements.md) (line 168) — "allow browsing unauthenticated, trigger OTP only at booking submission".
- [Architecture §7 — Booking flow](../../docs/architecture.md) (line 539) — end-to-end booking sequence showing where OTP sits.
- [authed-sidebar.tsx](../../apps/web/src/components/layout/authed-sidebar.tsx) — reference pattern for role-aware nav items and logout action.
- [public-header.tsx](../../apps/web/src/components/layout/public-header.tsx) — current header implementation being restructured.
- [mobile-bottom-nav.tsx](../../apps/web/src/components/layout/mobile-bottom-nav.tsx) — current mobile nav being extended.
