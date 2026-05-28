import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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

// ── Test polyfills ───────────────────────────────────────────────
// Radix DropdownMenu uses pointer-capture and scrollIntoView APIs that
// jsdom does not implement.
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

const mocks = vi.hoisted(() => ({
	useAuth: vi.fn(),
	apiClient: vi.fn().mockResolvedValue({}),
	navigate: vi.fn(),
	clearSession: vi.fn(),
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
	useAuthActions: () => ({
		clearSession: mocks.clearSession,
		invalidateSession: vi.fn(),
	}),
}));

vi.mock("#/lib/api-client", () => ({
	apiClient: (...args: unknown[]) => mocks.apiClient(...args),
}));

vi.mock("@/components/design-system", () => ({
	toastRetry: vi.fn(),
}));

import { UserMenu } from "./user-menu";

// ── Helpers ──────────────────────────────────────────────────────

type Role = "participant" | "organizer" | "admin";

function setSession(role: Role) {
	mocks.useAuth.mockReturnValue({
		session: { userId: "user-1", role },
		isAuthenticated: true,
		isLoading: false,
	});
}

function buildQueryClient() {
	return new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
}

function renderUserMenu() {
	return render(
		<QueryClientProvider client={buildQueryClient()}>
			<UserMenu />
		</QueryClientProvider>,
	);
}

beforeEach(() => {
	mocks.useAuth.mockReset();
	mocks.apiClient.mockReset();
	mocks.apiClient.mockResolvedValue({});
	mocks.navigate.mockReset();
	mocks.clearSession.mockReset();
});

afterEach(() => {
	cleanup();
});

// ── Tests ────────────────────────────────────────────────────────

describe("UserMenu", () => {
	it("TEST-001: renders an avatar trigger with accessible name and a generic fallback icon (no phone digits)", () => {
		setSession("participant");
		renderUserMenu();

		const trigger = screen.getByRole("button", { name: /account menu/i });
		expect(trigger).toBeDefined();

		// No phone-like digit sequences should appear in the trigger.
		expect(/\d{4}/.test(trigger.textContent ?? "")).toBe(false);

		// Avatar fallback should be present (data-slot is set by the
		// shadcn Avatar primitive).
		const fallback = trigger.querySelector('[data-slot="avatar-fallback"]');
		expect(fallback).not.toBeNull();
	});

	it("TEST-002: participant session shows only 'My Bookings'", async () => {
		setSession("participant");
		renderUserMenu();

		const user = userEvent.setup();
		await user.click(screen.getByRole("button", { name: /account menu/i }));

		const menu = await screen.findByRole("menu");
		expect(within(menu).getByText(/my bookings/i)).toBeDefined();
		expect(within(menu).queryByText(/organizer dashboard/i)).toBeNull();
		expect(within(menu).queryByText(/admin panel/i)).toBeNull();
	});

	it("TEST-003: organizer session shows 'My Bookings' + 'Organizer Dashboard' but not 'Admin Panel'", async () => {
		setSession("organizer");
		renderUserMenu();

		const user = userEvent.setup();
		await user.click(screen.getByRole("button", { name: /account menu/i }));

		const menu = await screen.findByRole("menu");
		expect(within(menu).getByText(/my bookings/i)).toBeDefined();
		expect(within(menu).getByText(/organizer dashboard/i)).toBeDefined();
		expect(within(menu).queryByText(/admin panel/i)).toBeNull();
	});

	it("TEST-004: admin session shows all three navigation items", async () => {
		setSession("admin");
		renderUserMenu();

		const user = userEvent.setup();
		await user.click(screen.getByRole("button", { name: /account menu/i }));

		const menu = await screen.findByRole("menu");
		expect(within(menu).getByText(/my bookings/i)).toBeDefined();
		expect(within(menu).getByText(/organizer dashboard/i)).toBeDefined();
		expect(within(menu).getByText(/admin panel/i)).toBeDefined();
	});

	it("TEST-005: clicking 'Sign out' calls apiClient('/auth/logout', POST), clears the session, and navigates home", async () => {
		setSession("organizer");
		renderUserMenu();

		const user = userEvent.setup();
		await user.click(screen.getByRole("button", { name: /account menu/i }));
		const menu = await screen.findByRole("menu");

		await user.click(within(menu).getByText(/sign out/i));

		// Allow the awaited apiClient promise + scheduled navigate to flush.
		await Promise.resolve();
		await Promise.resolve();

		expect(mocks.apiClient).toHaveBeenCalledWith("/auth/logout", {
			method: "POST",
		});
		expect(mocks.clearSession).toHaveBeenCalledTimes(1);
		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/" });
	});

	it("TEST-005b: when apiClient rejects, clearSession is still called (catch branch)", async () => {
		setSession("participant");
		mocks.apiClient.mockRejectedValueOnce(new Error("network down"));
		renderUserMenu();

		const user = userEvent.setup();
		await user.click(screen.getByRole("button", { name: /account menu/i }));
		const menu = await screen.findByRole("menu");

		await user.click(within(menu).getByText(/sign out/i));

		// Allow microtasks for the rejected promise + navigation.
		await Promise.resolve();
		await Promise.resolve();
		await Promise.resolve();

		expect(mocks.apiClient).toHaveBeenCalledWith("/auth/logout", {
			method: "POST",
		});
		expect(mocks.clearSession).toHaveBeenCalledTimes(1);
		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/" });
	});

	it("TEST-006: each menu item links to the correct href", async () => {
		setSession("admin");
		renderUserMenu();

		const user = userEvent.setup();
		await user.click(screen.getByRole("button", { name: /account menu/i }));
		const menu = await screen.findByRole("menu");

		const myBookings = within(menu)
			.getByText(/my bookings/i)
			.closest("a");
		const orgDashboard = within(menu)
			.getByText(/organizer dashboard/i)
			.closest("a");
		const adminPanel = within(menu)
			.getByText(/admin panel/i)
			.closest("a");

		expect(myBookings?.getAttribute("href")).toBe("/my");
		expect(orgDashboard?.getAttribute("href")).toBe("/org");
		expect(adminPanel?.getAttribute("href")).toBe("/admin");
	});

	it("returns null when unauthenticated", () => {
		mocks.useAuth.mockReturnValue({
			session: null,
			isAuthenticated: false,
			isLoading: false,
		});
		const { container } = renderUserMenu();
		expect(container.firstChild).toBeNull();
	});
});
