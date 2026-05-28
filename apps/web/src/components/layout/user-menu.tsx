import { Avatar, AvatarFallback } from "@repo/ui/components/ui/avatar";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { Link } from "@tanstack/react-router";
import { LogOutIcon, UserIcon } from "lucide-react";
import { useAuth } from "#/features/auth/hooks";
import {
	type AuthenticatedRole,
	getPublicAccountNavItems,
} from "./public-account-nav";
import { useLogoutAction } from "./use-logout-action";

/**
 * Avatar + dropdown menu shown in the public header for authenticated
 * users. Items are role-aware via `getPublicAccountNavItems(role)` so the
 * menu cannot drift from the mobile sheet menu (PAT-005).
 *
 * Returns `null` for unauthenticated states so this component is safe to
 * render in isolation (the parent `PublicHeader` also guards on
 * `useAuth()` so this branch is normally unreachable in production).
 */
function UserMenu() {
	const { session, isAuthenticated } = useAuth();
	const { logout } = useLogoutAction();

	if (!isAuthenticated || !session) {
		return null;
	}

	// Defensive narrowing: `useRequireAuth` rejects `role: "public"` on OTP
	// success (Phase 0), but isolate-render safety still demands the guard.
	if (session.role === "public") {
		return null;
	}
	const role: AuthenticatedRole = session.role;
	const navItems = getPublicAccountNavItems(role);

	function handleSignOut() {
		void logout();
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					type="button"
					aria-label="Account menu"
					className="ml-2 inline-flex items-center justify-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
				>
					<Avatar size="sm">
						<AvatarFallback>
							<UserIcon className="size-3.5" aria-hidden />
						</AvatarFallback>
					</Avatar>
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="min-w-[12rem]">
				{navItems.map((item) => (
					<DropdownMenuItem key={item.href} asChild>
						<Link to={item.href} className="no-underline">
							<item.icon className="size-4" aria-hidden />
							<span>{item.label}</span>
						</Link>
					</DropdownMenuItem>
				))}
				<DropdownMenuSeparator />
				<DropdownMenuItem onSelect={handleSignOut}>
					<LogOutIcon className="size-4" aria-hidden />
					<span>Sign out</span>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

export { UserMenu };
