import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import type { AuthSession } from "#/lib/auth/server-fns";

// ── Test polyfills ───────────────────────────────────────────────
// Radix Dialog (used by Sheet) relies on pointer-capture and
// scrollIntoView APIs that jsdom does not implement.
const originalHasPointerCapture = Element.prototype.hasPointerCapture;
const originalSetPointerCapture = Element.prototype.setPointerCapture;
const originalReleasePointerCapture = Element.prototype.releasePointerCapture;
const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;

beforeAll(() => {
	Element.prototype.hasPointerCapture ??= vi.fn(() => false);
	Element.prototype.setPointerCapture ??= vi.fn();
	Element.prototype.releasePointerCapture ??= vi.fn();
	HTMLElement.prototype.scrollIntoView ??= vi.fn();
});

afterAll(() => {
	Element.prototype.hasPointerCapture = originalHasPointerCapture;
	Element.prototype.setPointerCapture = originalSetPointerCapture;
	Element.prototype.releasePointerCapture = originalReleasePointerCapture;
	HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
});

// ── Mocks ────────────────────────────────────────────────────────

type AuthState = {
	session: AuthSession | null;
	isAuthenticated: boolean;
	isLoading: boolean;
};

type RequireAuthCb = (session: AuthSession) => void;
type RequireAuthOptions = { title?: string; description?: string };

const FAKE_SESSION: AuthSession = { userId: "user-fake", role: "participant" };

const mocks = vi.hoisted(() => ({
	useAuth: vi.fn(),
	requireAuth: vi.fn(),
	logout: vi.fn().mockResolvedValue(undefined),
	navigate: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
	Link: ({
		children,
		to,
		...rest
	}: {
		children: ReactNode;
		to: string;
	} & Record<string, unknown>) => (
		<a href={to} {...rest}>
			{children}
		</a>
	),
	useNavigate: () => mocks.navigate,
}));

vi.mock("#/features/auth/hooks", () => ({
	useAuth: () => mocks.useAuth(),
}));

vi.mock("./public-auth-context", () => ({
	usePublicAuth: () => ({ requireAuth: mocks.requireAuth }),
}));

vi.mock("./use-logout-action", () => ({
	useLogoutAction: () => ({ logout: mocks.logout }),
}));

import { MobileMenuSheet } from "./mobile-menu-sheet";

// ── Helpers ──────────────────────────────────────────────────────

function setAuth(state: AuthState) {
	mocks.useAuth.mockReturnValue(state);
}

function unauth(): AuthState {
	return { session: null, isAuthenticated: false, isLoading: false };
}

function loadingAuth(): AuthState {
	return { session: null, isAuthenticated: false, isLoading: true };
}

function authed(role: AuthSession["role"]): AuthState {
	return {
		session: { userId: "user-1", role },
		isAuthenticated: true,
		isLoading: false,
	};
}

async function openMenu() {
	const user = userEvent.setup();
	await user.click(screen.getByRole("button", { name: /open menu/i }));
	return user;
}

beforeEach(() => {
	mocks.useAuth.mockReset();
	mocks.requireAuth.mockReset();
	mocks.logout.mockReset();
	mocks.logout.mockResolvedValue(undefined);
	mocks.navigate.mockReset();
	// Default: requireAuth synchronously invokes its callback with a fake
	// authenticated session — tests that need to assert the options/copy
	// override per-test.
	mocks.requireAuth.mockImplementation((cb: RequireAuthCb) => {
		cb(FAKE_SESSION);
	});
});

afterEach(() => {
	cleanup();
});

// ── Tests ────────────────────────────────────────────────────────

describe("MobileMenuSheet", () => {
	it("TEST-014: unauthenticated → renders 'Sign in' and an auth-aware 'For Organizers' button (not a raw link)", async () => {
		setAuth(unauth());
		render(<MobileMenuSheet />);

		await openMenu();

		const dialog = await screen.findByRole("dialog");
		const signIn = within(dialog).getByRole("button", { name: /^sign in$/i });
		const forOrganizers = within(dialog).getByRole("button", {
			name: /for organizers/i,
		});

		expect(signIn.tagName).toBe("BUTTON");
		expect(forOrganizers.tagName).toBe("BUTTON");

		// "For Organizers" is NOT a raw protected link to /org or /org/register.
		const forOrgAsLink = within(dialog).queryByRole("link", {
			name: /for organizers/i,
		});
		expect(forOrgAsLink).toBeNull();
	});

	it("TEST-015: authenticated participant → shows 'Account', participant badge, 'My Bookings' link to /my, and 'Sign out'", async () => {
		setAuth(authed("participant"));
		render(<MobileMenuSheet />);

		await openMenu();

		const dialog = await screen.findByRole("dialog");
		expect(within(dialog).getByText(/^account$/i)).toBeDefined();
		expect(within(dialog).getByText(/^participant$/i)).toBeDefined();

		const myBookings = within(dialog).getByRole("link", {
			name: /my bookings/i,
		});
		expect(myBookings.getAttribute("href")).toBe("/my");

		// No higher-role items.
		expect(
			within(dialog).queryByRole("link", { name: /organizer dashboard/i }),
		).toBeNull();
		expect(
			within(dialog).queryByRole("link", { name: /admin panel/i }),
		).toBeNull();

		expect(
			within(dialog).getByRole("button", { name: /sign out/i }),
		).toBeDefined();
	});

	it("TEST-016: authenticated admin → shows 'Account', admin badge, all three role-aware nav links, and 'Sign out'", async () => {
		setAuth(authed("admin"));
		render(<MobileMenuSheet />);

		await openMenu();

		const dialog = await screen.findByRole("dialog");
		expect(within(dialog).getByText(/^account$/i)).toBeDefined();
		expect(within(dialog).getByText(/^admin$/i)).toBeDefined();

		const myBookings = within(dialog).getByRole("link", {
			name: /my bookings/i,
		});
		const orgDashboard = within(dialog).getByRole("link", {
			name: /organizer dashboard/i,
		});
		const adminPanel = within(dialog).getByRole("link", {
			name: /admin panel/i,
		});

		expect(myBookings.getAttribute("href")).toBe("/my");
		expect(orgDashboard.getAttribute("href")).toBe("/org");
		expect(adminPanel.getAttribute("href")).toBe("/admin");

		expect(
			within(dialog).getByRole("button", { name: /sign out/i }),
		).toBeDefined();
	});

	it("TEST-017: clicking 'Sign out' invokes the shared logout action", async () => {
		setAuth(authed("organizer"));
		render(<MobileMenuSheet />);

		const user = await openMenu();
		const dialog = await screen.findByRole("dialog");
		await user.click(within(dialog).getByRole("button", { name: /sign out/i }));

		// Allow the awaited logout promise to settle.
		await Promise.resolve();
		await Promise.resolve();

		expect(mocks.logout).toHaveBeenCalledTimes(1);
	});

	it("TEST-018: trigger has accessible name 'Open menu', sheet has SheetTitle 'Menu', and public links are present", async () => {
		setAuth(unauth());
		render(<MobileMenuSheet />);

		// Hamburger trigger has an accessible name even before opening.
		const trigger = screen.getByRole("button", { name: /open menu/i });
		expect(trigger).toBeDefined();

		await openMenu();
		const dialog = await screen.findByRole("dialog");

		// SheetTitle is present and acts as the dialog heading.
		expect(within(dialog).getByText(/^menu$/i)).toBeDefined();

		// Public links are reachable as <a> elements inside the dialog.
		const aboutLink = within(dialog).getByRole("link", { name: /^about$/i });
		const faqLink = within(dialog).getByRole("link", { name: /^faq$/i });
		const contactLink = within(dialog).getByRole("link", {
			name: /^contact$/i,
		});

		expect(aboutLink.getAttribute("href")).toBe("/about");
		expect(faqLink.getAttribute("href")).toBe("/faq");
		expect(contactLink.getAttribute("href")).toBe("/contact");
	});

	it("'Sign in' click invokes requireAuth with bookings copy and navigates to /my", async () => {
		setAuth(unauth());
		mocks.requireAuth.mockImplementationOnce(
			(cb: RequireAuthCb, options?: RequireAuthOptions) => {
				expect(options?.title).toBe("Sign in to view your bookings");
				cb(FAKE_SESSION);
			},
		);

		render(<MobileMenuSheet />);
		const user = await openMenu();
		const dialog = await screen.findByRole("dialog");
		await user.click(
			within(dialog).getByRole("button", { name: /^sign in$/i }),
		);

		// Defer past the queueMicrotask that wraps requireAuth.
		await Promise.resolve();

		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/my" });
	});

	it("'For Organizers' uses the freshly authenticated session role to route", async () => {
		setAuth(unauth());

		// Round 1: organizer session → /org
		mocks.requireAuth.mockImplementationOnce(
			(cb: RequireAuthCb, options?: RequireAuthOptions) => {
				expect(options?.title).toBe("Sign in as an organizer");
				cb({ userId: "u-1", role: "organizer" });
			},
		);

		const { unmount } = render(<MobileMenuSheet />);
		let user = await openMenu();
		let dialog = await screen.findByRole("dialog");
		await user.click(
			within(dialog).getByRole("button", { name: /for organizers/i }),
		);

		// Defer the assertion past the queueMicrotask deferral inside
		// the handler.
		await Promise.resolve();

		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/org" });
		unmount();

		// Round 2: participant session → /org/register
		mocks.navigate.mockReset();
		setAuth(unauth());
		mocks.requireAuth.mockImplementationOnce((cb: RequireAuthCb) => {
			cb({ userId: "u-2", role: "participant" });
		});

		render(<MobileMenuSheet />);
		user = await openMenu();
		dialog = await screen.findByRole("dialog");
		await user.click(
			within(dialog).getByRole("button", { name: /for organizers/i }),
		);

		await Promise.resolve();

		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/org/register" });
	});

	it("loading auth state: opening the sheet shows no Sign in or For Organizers buttons", async () => {
		setAuth(loadingAuth());
		render(<MobileMenuSheet />);

		await openMenu();
		const dialog = await screen.findByRole("dialog");

		expect(
			within(dialog).queryByRole("button", { name: /^sign in$/i }),
		).toBeNull();
		expect(
			within(dialog).queryByRole("button", { name: /for organizers/i }),
		).toBeNull();

		// Public links remain visible — they don't depend on auth.
		const discover = within(dialog).getByRole("link", { name: /^discover$/i });
		expect(discover.getAttribute("href")).toBe("/");
	});

	it("authenticated organizer → shows My Bookings + Organizer Dashboard, no Admin Panel", async () => {
		setAuth(authed("organizer"));
		render(<MobileMenuSheet />);

		await openMenu();
		const dialog = await screen.findByRole("dialog");

		const myBookings = within(dialog).getByRole("link", {
			name: /my bookings/i,
		});
		const orgDashboard = within(dialog).getByRole("link", {
			name: /organizer dashboard/i,
		});

		expect(myBookings.getAttribute("href")).toBe("/my");
		expect(orgDashboard.getAttribute("href")).toBe("/org");

		expect(
			within(dialog).queryByRole("link", { name: /admin panel/i }),
		).toBeNull();
	});

	it("hamburger trigger is mobile-only (md:hidden)", () => {
		setAuth(unauth());
		render(<MobileMenuSheet />);

		const trigger = screen.getByRole("button", { name: /open menu/i });
		expect(trigger.className).toContain("md:hidden");
	});
});
