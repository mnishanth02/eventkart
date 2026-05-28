import { cn } from "@repo/ui/lib/utils";
import { Link, useNavigate } from "@tanstack/react-router";
import { CompassIcon, SearchIcon, UserIcon } from "lucide-react";
import { useAuth } from "#/features/auth/hooks";
import { GlassSurface } from "@/components/design-system";
import { usePublicAuth } from "./public-auth-context";

/**
 * Persistent bottom navigation rendered only on `< md` breakpoints from
 * the public layout. Includes Discover, a placeholder Search tab, and an
 * auth-aware Account tab (REQ-004).
 *
 * Per RISK-005, navigating to `/my` unmounts this component (it lives
 * under `_public.tsx` only); active-state highlighting on `/my` is
 * intentionally not asserted.
 */
function MobileBottomNav() {
	const { isAuthenticated, session } = useAuth();
	const { requireAuth } = usePublicAuth();
	const navigate = useNavigate();

	const isAuthed =
		isAuthenticated && session !== null && session.role !== "public";

	function handleAccountClick() {
		requireAuth(
			() => {
				void navigate({ to: "/my" });
			},
			{ title: "Sign in to view your bookings" },
		);
	}

	return (
		<nav
			className="fixed inset-x-0 bottom-0 z-50 pb-[env(safe-area-inset-bottom)] md:hidden"
			aria-label="Mobile navigation"
		>
			<GlassSurface
				tier={1}
				className="absolute inset-0 rounded-none border-x-0 border-b-0"
				aria-hidden
			/>
			<div className="relative flex h-14 items-stretch justify-around">
				<MobileNavLink
					to="/"
					icon={<CompassIcon className="size-5" />}
					label="Discover"
				/>
				<MobileNavLink
					to="/"
					icon={<SearchIcon className="size-5" />}
					label="Search"
					disabled
				/>
				{isAuthed ? (
					<MobileNavLink
						to="/my"
						icon={<UserIcon className="size-5" />}
						label="Account"
					/>
				) : (
					<MobileNavButton
						onClick={handleAccountClick}
						icon={<UserIcon className="size-5" />}
						label="Account"
					/>
				)}
			</div>
		</nav>
	);
}

interface MobileNavLinkProps {
	to: string;
	icon: React.ReactNode;
	label: string;
	disabled?: boolean;
}

function MobileNavLink({ to, icon, label, disabled }: MobileNavLinkProps) {
	return (
		<Link
			to={to}
			disabled={disabled}
			activeOptions={{ exact: true }}
			className={cn(
				"relative flex flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium no-underline transition-colors",
				disabled
					? "pointer-events-none text-muted-foreground/50"
					: "text-muted-foreground hover:text-foreground",
			)}
			activeProps={{
				className: cn(
					"relative flex flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium no-underline transition-colors text-primary",
				),
			}}
		>
			{({ isActive }) => (
				<>
					{isActive && !disabled && (
						<span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />
					)}
					{icon}
					<span>{label}</span>
				</>
			)}
		</Link>
	);
}

interface MobileNavButtonProps {
	onClick: () => void;
	icon: React.ReactNode;
	label: string;
}

function MobileNavButton({ onClick, icon, label }: MobileNavButtonProps) {
	return (
		<button
			type="button"
			onClick={onClick}
			className="relative flex flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
		>
			{icon}
			<span>{label}</span>
		</button>
	);
}

export { MobileBottomNav };
