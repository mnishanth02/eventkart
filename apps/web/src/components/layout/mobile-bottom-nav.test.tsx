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

type RequireAuthCb = (session: AuthSession) => void;
type RequireAuthOptions = { title?: string; description?: string };

const FAKE_SESSION: AuthSession = { userId: "user-fake", role: "participant" };

const mocks = vi.hoisted(() => ({
	useAuth: vi.fn(),
	requireAuth: vi.fn(),
	navigate: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
	Link: ({
		children,
		to,
		activeOptions: _activeOptions,
		activeProps: _activeProps,
		disabled,
		...rest
	}: {
		children: ReactNode | ((args: { isActive: boolean }) => ReactNode);
		to: string;
		activeOptions?: unknown;
		activeProps?: unknown;
		disabled?: boolean;
	} & Record<string, unknown>) => {
		// TanStack `<Link>` accepts a render-prop child receiving
		// `{ isActive }`. The mock supplies a stable `isActive: false` so
		// MobileBottomNav (which uses the render prop) renders as a plain
		// anchor tag during tests. We strip TanStack-specific props so React
		// does not warn about unknown DOM attributes.
		const rendered =
			typeof children === "function" ? children({ isActive: false }) : children;
		return (
			<a href={to} aria-disabled={disabled ? "true" : undefined} {...rest}>
				{rendered}
			</a>
		);
	},
	useNavigate: () => mocks.navigate,
}));

vi.mock("#/features/auth/hooks", () => ({
	useAuth: () => mocks.useAuth(),
}));

vi.mock("./public-auth-context", () => ({
	usePublicAuth: () => ({ requireAuth: mocks.requireAuth }),
}));

vi.mock("@/components/design-system", () => ({
	GlassSurface: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));

import { MobileBottomNav } from "./mobile-bottom-nav";

// ── Helpers ──────────────────────────────────────────────────────

function setAuth(state: AuthState) {
	mocks.useAuth.mockReturnValue(state);
}

function unauth(): AuthState {
	return { session: null, isAuthenticated: false, isLoading: false };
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
});

afterEach(() => {
	cleanup();
});

// ── Tests ────────────────────────────────────────────────────────

describe("MobileBottomNav", () => {
	it("TEST-019: renders an 'Account' tab", () => {
		setAuth(unauth());
		render(<MobileBottomNav />);

		// One of: a button (unauth) or a link (authed). Use accessible name.
		const accountTab =
			screen.queryByRole("button", { name: /account/i }) ??
			screen.queryByRole("link", { name: /account/i });
		expect(accountTab).not.toBeNull();
	});

	it("TEST-020: unauthenticated click on 'Account' triggers requireAuth with the bookings copy and navigates to /my on success", async () => {
		setAuth(unauth());
		mocks.requireAuth.mockImplementationOnce(
			(cb: RequireAuthCb, options?: RequireAuthOptions) => {
				expect(options?.title).toBe("Sign in to view your bookings");
				cb(FAKE_SESSION);
			},
		);

		render(<MobileBottomNav />);
		const user = userEvent.setup();
		await user.click(screen.getByRole("button", { name: /account/i }));

		expect(mocks.requireAuth).toHaveBeenCalledTimes(1);
		// First arg is a callback, second arg includes the title override.
		const call = mocks.requireAuth.mock.calls[0];
		expect(typeof call?.[0]).toBe("function");
		expect((call?.[1] as RequireAuthOptions | undefined)?.title).toBe(
			"Sign in to view your bookings",
		);

		// Mock invokes the callback synchronously → navigate fires.
		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/my" });
	});

	it("TEST-021: authenticated 'Account' tab is rendered as a link with href='/my'", () => {
		setAuth(authed("participant"));
		render(<MobileBottomNav />);

		const accountLink = screen.getByRole("link", { name: /account/i });
		expect(accountLink.getAttribute("href")).toBe("/my");
	});
});
