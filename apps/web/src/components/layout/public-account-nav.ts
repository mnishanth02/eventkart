import { hasMinimumRole, type UserRole } from "@repo/shared/constants/roles";
import {
	BuildingIcon,
	CalendarCheckIcon,
	type LucideIcon,
	ShieldIcon,
} from "lucide-react";

/**
 * The set of roles that represent an authenticated user — i.e. anyone the
 * `useAuth()` hook would surface a non-null `session` for. By construction
 * this excludes `"public"`, which represents an unauthenticated visitor.
 *
 * Use this type at API boundaries (e.g. `getPublicAccountNavItems`,
 * `UserMenu`) to express the precondition that the caller has already
 * verified the user is signed in.
 */
export type AuthenticatedRole = Exclude<UserRole, "public">;

/**
 * A role-gated entry in the public account menu (UserMenu / MobileMenuSheet).
 *
 * Both surfaces consume `getPublicAccountNavItems(role)` so labels, route
 * targets, and role thresholds cannot drift between desktop and mobile.
 */
export type PublicAccountNavItem = {
	label: string;
	href: "/my" | "/org" | "/admin";
	icon: LucideIcon;
	/** Minimum role required to see the item. */
	minRole: AuthenticatedRole;
};

const PUBLIC_ACCOUNT_NAV_ITEMS: readonly PublicAccountNavItem[] = [
	{
		label: "My Bookings",
		href: "/my",
		icon: CalendarCheckIcon,
		minRole: "participant",
	},
	{
		label: "Organizer Dashboard",
		href: "/org",
		icon: BuildingIcon,
		minRole: "organizer",
	},
	{
		label: "Admin Panel",
		href: "/admin",
		icon: ShieldIcon,
		minRole: "admin",
	},
] as const;

/**
 * Returns the role-aware list of public account navigation items.
 * Filters by `hasMinimumRole(role, item.minRole)` so callers can render
 * the result directly without re-implementing the role gate.
 *
 * The `role` parameter is intentionally narrowed to `AuthenticatedRole`
 * (i.e. excludes `"public"`) because this menu only renders for signed-in
 * users — call sites must verify authentication before invoking it.
 */
export function getPublicAccountNavItems(
	role: AuthenticatedRole,
): PublicAccountNavItem[] {
	return PUBLIC_ACCOUNT_NAV_ITEMS.filter((item) =>
		hasMinimumRole(role, item.minRole),
	);
}
