import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type DialogProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onSuccess?: (data: {
		userId: string;
		role: string;
		isNewUser: boolean;
	}) => void;
	title?: string;
	description?: string;
};

const mocks = vi.hoisted(() => ({
	lastDialogProps: { current: null as DialogProps | null },
	getCurrentUser: vi.fn<() => Promise<unknown>>(async () => null),
}));

vi.mock("#/features/auth/components", () => ({
	OtpLoginDialog: (props: DialogProps) => {
		mocks.lastDialogProps.current = props;
		if (!props.open) return null;
		return (
			<div
				data-testid="otp-dialog"
				data-title={props.title ?? ""}
				data-description={props.description ?? ""}
			/>
		);
	},
}));

vi.mock("#/features/auth/api", () => ({
	getCurrentUser: () => mocks.getCurrentUser(),
}));

import {
	type PublicAuthContextValue,
	PublicAuthProvider,
	usePublicAuth,
} from "./public-auth-context";

function buildQueryClient() {
	return new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
}

function withQueryClient(children: ReactNode, queryClient: QueryClient) {
	return (
		<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
	);
}

describe("usePublicAuth", () => {
	afterEach(() => {
		cleanup();
		vi.restoreAllMocks();
		mocks.lastDialogProps.current = null;
	});

	beforeEach(() => {
		mocks.lastDialogProps.current = null;
	});

	it("throws a descriptive error when used outside <PublicAuthProvider>", () => {
		function Consumer() {
			usePublicAuth();
			return null;
		}

		const queryClient = buildQueryClient();
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		expect(() => render(withQueryClient(<Consumer />, queryClient))).toThrow(
			/usePublicAuth must be used inside a <PublicAuthProvider>/,
		);

		errorSpy.mockRestore();
	});
});

describe("PublicAuthProvider", () => {
	beforeEach(() => {
		mocks.lastDialogProps.current = null;
		mocks.getCurrentUser.mockReset();
		mocks.getCurrentUser.mockResolvedValue(null);
	});

	afterEach(() => {
		cleanup();
		vi.restoreAllMocks();
	});

	function captureRefs() {
		const refs: {
			a: PublicAuthContextValue | null;
			b: PublicAuthContextValue | null;
		} = { a: null, b: null };

		function ConsumerA() {
			refs.a = usePublicAuth();
			return <div data-testid="consumer-a" />;
		}
		function ConsumerB() {
			refs.b = usePublicAuth();
			return <div data-testid="consumer-b" />;
		}

		const queryClient = buildQueryClient();
		// Pre-seed the auth query as unauthenticated so the dialog opens
		// synchronously when a consumer calls `requireAuth(...)`.
		queryClient.setQueryData(["auth", "session"], null);

		const utils = render(
			withQueryClient(
				<PublicAuthProvider>
					<ConsumerA />
					<ConsumerB />
				</PublicAuthProvider>,
				queryClient,
			),
		);

		return { refs, queryClient, ...utils };
	}

	it("mounts a single OtpLoginDialog regardless of how many consumers are rendered", () => {
		const { refs } = captureRefs();

		// Trigger the dialog from one consumer to make it visible.
		act(() => {
			refs.a?.requireAuth(vi.fn());
		});

		const dialogs = screen.getAllByTestId("otp-dialog");
		expect(dialogs).toHaveLength(1);
	});

	it("provides the same `requireAuth` reference to every consumer in the tree", () => {
		const { refs } = captureRefs();

		expect(refs.a).not.toBeNull();
		expect(refs.b).not.toBeNull();
		expect(refs.a?.requireAuth).toBe(refs.b?.requireAuth);
	});

	it("renders the trigger-specific title on the single shared dialog", () => {
		const { refs } = captureRefs();

		act(() => {
			refs.b?.requireAuth(vi.fn(), {
				title: "Sign in to view your bookings",
				description: "Use the phone you registered with.",
			});
		});

		const dialog = screen.getByTestId("otp-dialog");
		expect(dialog.getAttribute("data-title")).toBe(
			"Sign in to view your bookings",
		);
		expect(dialog.getAttribute("data-description")).toBe(
			"Use the phone you registered with.",
		);
	});

	it("when two consumers trigger different titles, the single shared dialog shows the latest trigger's copy", () => {
		const { refs } = captureRefs();

		act(() => {
			refs.a?.requireAuth(vi.fn(), {
				title: "Sign in as an organizer",
				description: "Verify before continuing.",
			});
		});

		// Exactly one dialog is mounted regardless of how many consumers.
		expect(screen.getAllByTestId("otp-dialog")).toHaveLength(1);
		let dialog = screen.getByTestId("otp-dialog");
		expect(dialog.getAttribute("data-title")).toBe("Sign in as an organizer");

		// The second consumer triggers with different copy on the same dialog.
		act(() => {
			refs.b?.requireAuth(vi.fn(), {
				title: "Sign in to view your bookings",
				description: "Use the phone you registered with.",
			});
		});

		// Still exactly one dialog — proving both consumers share the
		// provider's single `useRequireAuth()` instance.
		expect(screen.getAllByTestId("otp-dialog")).toHaveLength(1);
		dialog = screen.getByTestId("otp-dialog");
		expect(dialog.getAttribute("data-title")).toBe(
			"Sign in to view your bookings",
		);
		expect(dialog.getAttribute("data-description")).toBe(
			"Use the phone you registered with.",
		);
	});
});
