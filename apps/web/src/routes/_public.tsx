import { createFileRoute, Outlet } from "@tanstack/react-router";
import { MobileBottomNav } from "#/components/layout/mobile-bottom-nav";
import { PublicAuthProvider } from "#/components/layout/public-auth-context";
import { PublicFooter } from "#/components/layout/public-footer";
import { PublicHeader } from "#/components/layout/public-header";

export const Route = createFileRoute("/_public")({
	loader: () => ({
		currentYear: new Date().getFullYear(),
	}),
	component: PublicLayout,
});

function PublicLayout() {
	const { currentYear } = Route.useLoaderData();

	return (
		<PublicAuthProvider>
			<div className="flex min-h-screen flex-col">
				<PublicHeader />

				{/* Main content — offset for fixed header and mobile bottom nav */}
				<main className="flex-1 pt-14 pb-16 md:pt-16 md:pb-0">
					<Outlet />
				</main>

				<PublicFooter currentYear={currentYear} />
				<MobileBottomNav />
			</div>
		</PublicAuthProvider>
	);
}
