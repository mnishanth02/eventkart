import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthSession } from "#/lib/auth/server-fns";

// ── Mocks ────────────────────────────────────────────────────────

type AuthState = {
	session: AuthSession | null;
	isAuthenticated: boolean;
	isLoading: boolean;
};

const mocks = vi.hoisted(() => ({
	useAuth: vi.fn(),
	requireAuth: vi.fn(),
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

vi.mock("./user-menu", () => ({
	UserMenu: () => <div data-testid="user-menu" />,
}));

vi.mock("./mobile-menu-sheet", () => ({
	MobileMenuSheet: () => <div data-testid="mobile-menu-sheet" />,
}));

vi.mock("@repo/ui/components/theme-toggle", () => ({
	ThemeToggle: () => <div data-testid="theme-toggle" />,
}));

vi.mock("@/components/design-system", () => ({
	GlassSurface: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));

import { PublicHeader } from "./public-header";

// ── Helpers ──────────────────────────────────────────────────────

function setAuth(state: AuthState) {
	mocks.useAuth.mockReturnValue(state);
}

function unauth(): AuthState {
	return { session: null, isAuthenticated: false, isLoading: false };
}

function loading(): AuthState {
	return { session: null, isAuthenticated: false, isLoading: true };
}

function authed(role: AuthSession["role"] = "participant"): AuthState {
	return {
		session: { userId: "user-1", role },
		isAuthenticated: true,
		isLoading: false,
	};
}

beforeEach(() => {
	mocks.useAuth.mockReset();
	mocks.requireAuth.mockReset();
	mocks.navigate.mockReset();
	if (typeof window !== "undefined") {
		window.localStorage.clear();
	}
});

afterEach(() => {
	cleanup();
	if (typeof window !== "undefined") {
		window.localStorage.clear();
	}
});

// ── Tests ────────────────────────────────────────────────────────

describe("PublicHeader", () => {
	it("TEST-007: loading state hides clickable Sign in / For Organizers", () => {
		setAuth(loading());
		render(<PublicHeader />);

		expect(screen.queryByRole("button", { name: /^sign in$/i })).toBeNull();
		expect(
			screen.queryByRole("button", { name: /for organizers/i }),
		).toBeNull();
		// Also no UserMenu in loading branch.
		expect(screen.queryByTestId("user-menu")).toBeNull();
	});

	it("TEST-008: unauthenticated shows the 'Sign in' button", () => {
		setAuth(unauth());
		render(<PublicHeader />);

		expect(screen.getByRole("button", { name: /^sign in$/i })).toBeDefined();
	});

	it("TEST-009: unauthenticated shows the 'For Organizers' button", () => {
		setAuth(unauth());
		render(<PublicHeader />);

		expect(
			screen.getByRole("button", { name: /for organizers/i }),
		).toBeDefined();
	});

	it("TEST-010: authenticated shows UserMenu and hides Sign in / For Organizers", () => {
		setAuth(authed("participant"));
		render(<PublicHeader />);

		expect(screen.getByTestId("user-menu")).toBeDefined();
		expect(screen.queryByRole("button", { name: /^sign in$/i })).toBeNull();
		expect(
			screen.queryByRole("button", { name: /for organizers/i }),
		).toBeNull();
	});

	it("TEST-011: returning user (ek_has_session=true) gets bolder 'Sign in' styling", () => {
		window.localStorage.setItem("ek_has_session", "true");
		setAuth(unauth());
		render(<PublicHeader />);

		const signIn = screen.getByRole("button", { name: /^sign in$/i });
		const cls = signIn.className;
		expect(cls).toContain("font-medium");
		expect(cls).toContain("text-foreground");
		expect(cls).not.toContain("text-muted-foreground");
	});

	it("TEST-012: first-time visitor (no localStorage key) gets muted 'Sign in' styling", () => {
		setAuth(unauth());
		render(<PublicHeader />);

		const signIn = screen.getByRole("button", { name: /^sign in$/i });
		expect(signIn.className).toContain("text-muted-foreground");
		expect(signIn.className).not.toContain("font-medium");
	});

	it("TEST-013: 'For Organizers' routes via the freshly authenticated session role", async () => {
		setAuth(unauth());

		// Round 1: requireAuth callback gets an organizer session → /org
		mocks.requireAuth.mockImplementationOnce((cb: (s: AuthSession) => void) => {
			cb({ userId: "user-1", role: "organizer" });
		});

		const { unmount } = render(<PublicHeader />);
		const user = userEvent.setup();

		await user.click(screen.getByRole("button", { name: /for organizers/i }));

		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/org" });
		unmount();

		// Round 2: requireAuth callback gets a participant session → /org/register
		mocks.navigate.mockReset();
		setAuth(unauth());
		mocks.requireAuth.mockImplementationOnce((cb: (s: AuthSession) => void) => {
			cb({ userId: "user-2", role: "participant" });
		});

		render(<PublicHeader />);
		await user.click(screen.getByRole("button", { name: /for organizers/i }));

		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/org/register" });
	});

	it("'Sign in' click invokes requireAuth with bookings copy and navigates to /my", async () => {
		setAuth(unauth());
		mocks.requireAuth.mockImplementationOnce(
			(
				cb: (s: AuthSession) => void,
				options?: { title?: string; description?: string },
			) => {
				expect(options?.title).toBe("Sign in to view your bookings");
				cb({ userId: "user-1", role: "participant" });
			},
		);

		render(<PublicHeader />);
		const user = userEvent.setup();
		await user.click(screen.getByRole("button", { name: /^sign in$/i }));

		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/my" });
	});
});
