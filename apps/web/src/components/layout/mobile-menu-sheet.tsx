import { hasMinimumRole } from "@repo/shared/constants/roles";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import { Separator } from "@repo/ui/components/ui/separator";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@repo/ui/components/ui/sheet";
import { Spinner } from "@repo/ui/components/ui/spinner";
import { Link, useNavigate } from "@tanstack/react-router";
import { MenuIcon, UserIcon } from "lucide-react";
import { useState } from "react";
import { useAuth } from "#/features/auth/hooks";
import {
	type AuthenticatedRole,
	getPublicAccountNavItems,
} from "./public-account-nav";
import { usePublicAuth } from "./public-auth-context";
import { useLogoutAction } from "./use-logout-action";

const PUBLIC_LINKS = [
	{ label: "Discover", to: "/" },
	{ label: "About", to: "/about" },
	{ label: "FAQ", to: "/faq" },
	{ label: "Contact", to: "/contact" },
] as const;

/**
 * Mobile slide-out navigation sheet shown via a hamburger trigger on
 * `< md` breakpoints. Auth-aware:
 *
 * - **Loading** → inert spinner placeholder + public links only. Prevents
 *   a returning authenticated user from briefly seeing "Sign in" while
 *   the session resolves on slow networks.
 * - **Unauthenticated** → "Sign in" + auth-aware "For Organizers" actions
 *   (PAT-004) plus public links.
 * - **Authenticated** → generic account summary, role badge, role-aware
 *   nav links from `getPublicAccountNavItems(role)` (PAT-005), public
 *   links, and "Sign out".
 *
 * Consumes the shared `PublicAuthProvider`'s `requireAuth` so the OTP
 * dialog is mounted exactly once per public layout (REQ-011).
 */
function MobileMenuSheet() {
	const [open, setOpen] = useState(false);
	const { isAuthenticated, session, isLoading } = useAuth();
	const { requireAuth } = usePublicAuth();
	const { logout } = useLogoutAction();
	const navigate = useNavigate();

	const role: AuthenticatedRole | null =
		isAuthenticated && session !== null && session.role !== "public"
			? session.role
			: null;
	const accountNavItems = role !== null ? getPublicAccountNavItems(role) : [];

	function handleSignIn() {
		setOpen(false);
		// Defer to next microtask so the Sheet finishes its close transition
		// before the OTP Dialog opens — avoids focus/stacking conflicts
		// between the two Radix overlays.
		queueMicrotask(() => {
			requireAuth(
				() => {
					void navigate({ to: "/my" });
				},
				{ title: "Sign in to view your bookings" },
			);
		});
	}

	function handleOrganizer() {
		setOpen(false);
		queueMicrotask(() => {
			requireAuth(
				(s) => {
					const target = hasMinimumRole(s.role, "organizer")
						? "/org"
						: "/org/register";
					void navigate({ to: target });
				},
				{ title: "Sign in as an organizer" },
			);
		});
	}

	function handleLogout() {
		setOpen(false);
		void logout();
	}

	function handleLinkClick() {
		setOpen(false);
	}

	return (
		<Sheet open={open} onOpenChange={setOpen}>
			<SheetTrigger asChild>
				<button
					type="button"
					aria-label="Open menu"
					className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:hidden"
				>
					<MenuIcon className="size-[18px]" />
				</button>
			</SheetTrigger>
			<SheetContent side="right" className="flex flex-col gap-0 p-0">
				<SheetHeader className="border-b border-border">
					<SheetTitle>Menu</SheetTitle>
					<SheetDescription className="sr-only">
						Navigate the site or manage your account.
					</SheetDescription>
				</SheetHeader>
				<div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
					{isLoading ? (
						<>
							<div
								className="flex items-center justify-center py-4"
								aria-live="polite"
							>
								<Spinner className="size-5 text-muted-foreground" />
								<span className="sr-only">Loading account…</span>
							</div>

							<Separator />

							<nav
								className="flex flex-col gap-1"
								aria-label="Public navigation"
							>
								{PUBLIC_LINKS.map((link) => (
									<Link
										key={link.label}
										to={link.to}
										onClick={handleLinkClick}
										className="rounded-md px-3 py-2 text-sm text-muted-foreground no-underline transition-colors hover:bg-accent hover:text-foreground"
									>
										{link.label}
									</Link>
								))}
							</nav>
						</>
					) : role !== null && session !== null ? (
						<>
							<div className="flex items-center gap-3">
								<div
									className="flex size-10 items-center justify-center rounded-full bg-muted"
									aria-hidden
								>
									<UserIcon className="size-5 text-muted-foreground" />
								</div>
								<div className="flex flex-col gap-1">
									<span className="text-sm font-medium text-foreground">
										Account
									</span>
									<Badge variant="secondary" className="w-fit text-xs">
										{role}
									</Badge>
								</div>
							</div>

							<Separator />

							<nav
								className="flex flex-col gap-1"
								aria-label="Account navigation"
							>
								{accountNavItems.map((item) => (
									<Link
										key={item.href}
										to={item.href}
										onClick={handleLinkClick}
										className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-foreground no-underline transition-colors hover:bg-accent hover:text-accent-foreground"
									>
										<item.icon className="size-4" aria-hidden />
										<span>{item.label}</span>
									</Link>
								))}
							</nav>

							<Separator />

							<nav
								className="flex flex-col gap-1"
								aria-label="Public navigation"
							>
								{PUBLIC_LINKS.map((link) => (
									<Link
										key={link.label}
										to={link.to}
										onClick={handleLinkClick}
										className="rounded-md px-3 py-2 text-sm text-muted-foreground no-underline transition-colors hover:bg-accent hover:text-foreground"
									>
										{link.label}
									</Link>
								))}
							</nav>

							<Separator />

							<Button
								type="button"
								variant="outline"
								onClick={handleLogout}
								className="justify-center"
							>
								Sign out
							</Button>
						</>
					) : (
						<>
							<Button type="button" onClick={handleSignIn} className="w-full">
								Sign in
							</Button>
							<Button
								type="button"
								variant="outline"
								onClick={handleOrganizer}
								className="w-full"
							>
								For Organizers
							</Button>

							<Separator />

							<nav
								className="flex flex-col gap-1"
								aria-label="Public navigation"
							>
								{PUBLIC_LINKS.map((link) => (
									<Link
										key={link.label}
										to={link.to}
										onClick={handleLinkClick}
										className="rounded-md px-3 py-2 text-sm text-muted-foreground no-underline transition-colors hover:bg-accent hover:text-foreground"
									>
										{link.label}
									</Link>
								))}
							</nav>
						</>
					)}
				</div>
			</SheetContent>
		</Sheet>
	);
}

export { MobileMenuSheet };
