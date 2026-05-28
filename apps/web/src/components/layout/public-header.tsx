import { hasMinimumRole } from "@repo/shared/constants/roles";
import { ThemeToggle } from "@repo/ui/components/theme-toggle";
import { cn } from "@repo/ui/lib/utils";
import { Link, useNavigate } from "@tanstack/react-router";
import { SearchIcon } from "lucide-react";
import * as React from "react";
import { useAuth } from "#/features/auth/hooks";
import { GlassSurface } from "@/components/design-system";
import { MobileMenuSheet } from "./mobile-menu-sheet";
import { usePublicAuth } from "./public-auth-context";
import { UserMenu } from "./user-menu";

const RETURNING_USER_STORAGE_KEY = "ek_has_session";

function PublicHeader() {
	const [scrolled, setScrolled] = React.useState(false);
	const [isReturningUser, setIsReturningUser] = React.useState(false);
	const navigate = useNavigate();
	const { requireAuth } = usePublicAuth();
	const { session, isAuthenticated, isLoading } = useAuth();

	React.useEffect(() => {
		setScrolled(window.scrollY > 16);

		let frameId: number | null = null;
		function onScroll() {
			if (frameId === null) {
				frameId = window.requestAnimationFrame(() => {
					setScrolled(window.scrollY > 16);
					frameId = null;
				});
			}
		}

		window.addEventListener("scroll", onScroll, { passive: true });
		return () => {
			window.removeEventListener("scroll", onScroll);
			if (frameId !== null) {
				window.cancelAnimationFrame(frameId);
			}
		};
	}, []);

	React.useEffect(() => {
		if (typeof window === "undefined") return;
		try {
			if (window.localStorage.getItem(RETURNING_USER_STORAGE_KEY) === "true") {
				setIsReturningUser(true);
			}
		} catch {
			// localStorage may be unavailable (private mode, quota); the
			// returning-user hint is purely cosmetic, so swallow.
		}
	}, []);

	function handleSignInClick() {
		requireAuth(() => void navigate({ to: "/my" }), {
			title: "Sign in to view your bookings",
		});
	}

	function handleOrganizerClick() {
		requireAuth(
			(s) => {
				const target = hasMinimumRole(s.role, "organizer")
					? "/org"
					: "/org/register";
				void navigate({ to: target });
			},
			{ title: "Sign in as an organizer" },
		);
	}

	return (
		<header className="fixed inset-x-0 top-0 z-50 h-14 transition-all duration-300 md:h-16">
			{scrolled && (
				<GlassSurface
					tier={1}
					className="absolute inset-0 rounded-none border-x-0 border-t-0"
					aria-hidden
				/>
			)}
			<div className="relative mx-auto flex h-full max-w-7xl items-center justify-between px-4 md:px-6 lg:px-8">
				{/* Logo */}
				<Link
					to="/"
					className="flex items-center gap-2 text-lg font-bold tracking-tight text-foreground no-underline"
				>
					<span className="font-display">eventKart</span>
				</Link>

				{/* Desktop nav links */}
				<nav className="hidden items-center gap-1 md:flex" aria-label="Main">
					<NavLink to="/" label="Discover" />
				</nav>

				{/* Right actions */}
				<div className="flex items-center gap-1">
					<MobileMenuSheet />

					<button
						type="button"
						disabled
						aria-label="Search events (coming soon)"
						className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 md:hidden"
					>
						<SearchIcon className="size-[18px]" />
					</button>

					<ThemeToggle />

					{/*
					 * Constant-width container so the desktop right-actions area
					 * doesn't reflow when auth resolves. min-w covers
					 * "Sign in" + "For Organizers" combined width.
					 */}
					<div className="ml-2 hidden min-w-[200px] items-center justify-end gap-2 md:flex">
						{isLoading ? (
							<div aria-hidden className="h-9 w-full" />
						) : isAuthenticated && session ? (
							<UserMenu />
						) : (
							<>
								<button
									type="button"
									onClick={handleSignInClick}
									className={cn(
										"rounded-md px-3 py-1.5 text-sm transition-colors hover:text-foreground",
										isReturningUser
											? "font-medium text-foreground"
											: "text-muted-foreground",
									)}
								>
									Sign in
								</button>
								<button
									type="button"
									onClick={handleOrganizerClick}
									className="rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium text-foreground no-underline transition-colors hover:bg-accent"
								>
									For Organizers
								</button>
							</>
						)}
					</div>
				</div>
			</div>
		</header>
	);
}

function NavLink({ to, label }: { to: string; label: string }) {
	return (
		<Link
			to={to}
			activeOptions={{ exact: true }}
			className="chalk-underline px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground no-underline"
			activeProps={{
				className:
					"chalk-underline is-active px-3 py-2 text-sm font-medium text-foreground no-underline",
			}}
		>
			{label}
		</Link>
	);
}

export { PublicHeader };
