import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, renderHook } from "@testing-library/react";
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
	getCurrentUser: vi.fn<() => Promise<unknown>>(),
}));

vi.mock("./components", () => ({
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

vi.mock("./api", () => ({
	getCurrentUser: () => mocks.getCurrentUser(),
}));

import { useAuthActions, useRequireAuth } from "./hooks";
import { AUTH_QUERY_KEY } from "./queries";

function buildQueryClient() {
	return new QueryClient({
		defaultOptions: {
			queries: {
				retry: false,
			},
		},
	});
}

function createWrapper(queryClient: QueryClient) {
	return function Wrapper({ children }: { children: ReactNode }) {
		return (
			<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
		);
	};
}

describe("useAuthActions", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("clears the cached session immediately and cancels in-flight auth queries", () => {
		const queryClient = buildQueryClient();
		queryClient.setQueryData(AUTH_QUERY_KEY, {
			userId: "00000000-0000-4000-8000-000000000001",
			role: "organizer",
		});
		const cancelSpy = vi.spyOn(queryClient, "cancelQueries");

		const { result } = renderHook(() => useAuthActions(), {
			wrapper: createWrapper(queryClient),
		});

		act(() => {
			result.current.clearSession();
		});

		expect(cancelSpy).toHaveBeenCalledWith({ queryKey: AUTH_QUERY_KEY });
		expect(queryClient.getQueryData(AUTH_QUERY_KEY)).toBeNull();
	});
});

describe("useRequireAuth", () => {
	beforeEach(() => {
		mocks.lastDialogProps.current = null;
		mocks.getCurrentUser.mockReset();
		mocks.getCurrentUser.mockResolvedValue(null);
		if (typeof window !== "undefined") {
			window.localStorage.clear();
		}
	});

	afterEach(() => {
		cleanup();
		vi.restoreAllMocks();
	});

	function renderHarness(queryClient: QueryClient) {
		const ref: { current: ReturnType<typeof useRequireAuth> | null } = {
			current: null,
		};

		function Harness() {
			const api = useRequireAuth();
			ref.current = api;
			return <>{api.loginDialog}</>;
		}

		const utils = render(<Harness />, { wrapper: createWrapper(queryClient) });
		return { ref, ...utils };
	}

	it("calls the callback synchronously with the cached session when authenticated", () => {
		const queryClient = buildQueryClient();
		const session = {
			userId: "user-1",
			role: "organizer" as const,
		};
		queryClient.setQueryData(AUTH_QUERY_KEY, session);

		const { ref } = renderHarness(queryClient);
		const callback = vi.fn();

		act(() => {
			ref.current?.requireAuth(callback);
		});

		expect(callback).toHaveBeenCalledTimes(1);
		expect(callback).toHaveBeenCalledWith(session);
		expect(mocks.lastDialogProps.current?.open).toBe(false);
	});

	it("waits for the loading session and calls the callback with the resolved session", async () => {
		const queryClient = buildQueryClient();
		const session = { userId: "user-2", role: "participant" as const };

		// Manually-controlled promise so we can assert the loading path.
		let resolveSession: (value: typeof session) => void = () => {};
		mocks.getCurrentUser.mockImplementation(
			() =>
				new Promise<typeof session>((resolve) => {
					resolveSession = resolve;
				}),
		);

		const { ref } = renderHarness(queryClient);
		const callback = vi.fn();

		act(() => {
			ref.current?.requireAuth(callback);
		});

		// Still loading — neither callback nor dialog yet.
		expect(callback).not.toHaveBeenCalled();
		expect(mocks.lastDialogProps.current?.open).toBe(false);

		await act(async () => {
			resolveSession(session);
			await Promise.resolve();
		});

		expect(callback).toHaveBeenCalledTimes(1);
		expect(callback).toHaveBeenCalledWith(session);
		expect(mocks.lastDialogProps.current?.open).toBe(false);
	});

	it("opens the dialog when the loading session resolves to null", async () => {
		const queryClient = buildQueryClient();
		let resolveSession: (value: null) => void = () => {};
		mocks.getCurrentUser.mockImplementation(
			() =>
				new Promise<null>((resolve) => {
					resolveSession = resolve;
				}),
		);

		const { ref } = renderHarness(queryClient);
		const callback = vi.fn();

		act(() => {
			ref.current?.requireAuth(callback);
		});

		await act(async () => {
			resolveSession(null);
			await Promise.resolve();
		});

		expect(callback).not.toHaveBeenCalled();
		expect(mocks.lastDialogProps.current?.open).toBe(true);
	});

	it("opens the dialog with per-trigger title/description and applies them while open", () => {
		const queryClient = buildQueryClient();
		queryClient.setQueryData(AUTH_QUERY_KEY, null);

		const { ref, getByTestId } = renderHarness(queryClient);
		const callback = vi.fn();

		act(() => {
			ref.current?.requireAuth(callback, {
				title: "Sign in as an organizer",
				description: "Verify before continuing.",
			});
		});

		const dialog = getByTestId("otp-dialog");
		expect(dialog.getAttribute("data-title")).toBe("Sign in as an organizer");
		expect(dialog.getAttribute("data-description")).toBe(
			"Verify before continuing.",
		);
	});

	it("on OTP success: writes ek_has_session, calls callback with validated session, and closes the dialog", () => {
		const queryClient = buildQueryClient();
		queryClient.setQueryData(AUTH_QUERY_KEY, null);
		const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

		const { ref } = renderHarness(queryClient);
		const callback = vi.fn();

		act(() => {
			ref.current?.requireAuth(callback);
		});
		expect(mocks.lastDialogProps.current?.open).toBe(true);

		act(() => {
			mocks.lastDialogProps.current?.onSuccess?.({
				userId: "user-3",
				role: "organizer",
				isNewUser: true,
			});
		});

		expect(window.localStorage.getItem("ek_has_session")).toBe("true");
		expect(callback).toHaveBeenCalledTimes(1);
		expect(callback).toHaveBeenCalledWith({
			userId: "user-3",
			role: "organizer",
		});
		expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: AUTH_QUERY_KEY });
		expect(mocks.lastDialogProps.current?.open).toBe(false);
	});

	it("on bad role: skips the callback, logs an error, and still closes the dialog", () => {
		const queryClient = buildQueryClient();
		queryClient.setQueryData(AUTH_QUERY_KEY, null);
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		const { ref } = renderHarness(queryClient);
		const callback = vi.fn();

		act(() => {
			ref.current?.requireAuth(callback);
		});
		expect(mocks.lastDialogProps.current?.open).toBe(true);

		act(() => {
			mocks.lastDialogProps.current?.onSuccess?.({
				userId: "user-4",
				role: "weird-role",
				isNewUser: false,
			});
		});

		expect(callback).not.toHaveBeenCalled();
		expect(errorSpy).toHaveBeenCalled();
		expect(mocks.lastDialogProps.current?.open).toBe(false);
	});

	it("resets per-trigger title/description back to defaults after the dialog closes", () => {
		const queryClient = buildQueryClient();
		queryClient.setQueryData(AUTH_QUERY_KEY, null);

		const { ref, getByTestId } = renderHarness(queryClient);

		act(() => {
			ref.current?.requireAuth(vi.fn(), {
				title: "Custom title",
				description: "Custom description",
			});
		});
		expect(getByTestId("otp-dialog").getAttribute("data-title")).toBe(
			"Custom title",
		);

		act(() => {
			mocks.lastDialogProps.current?.onOpenChange(false);
		});
		expect(mocks.lastDialogProps.current?.open).toBe(false);

		act(() => {
			ref.current?.requireAuth(vi.fn());
		});
		expect(getByTestId("otp-dialog").getAttribute("data-title")).toBe(
			"Sign in to continue",
		);
		expect(getByTestId("otp-dialog").getAttribute("data-description")).toBe(
			"Enter your phone number to verify your identity.",
		);
	});

	it("rapid double requireAuth during loading only fires the latest callback", async () => {
		const queryClient = buildQueryClient();
		const session = { userId: "user-rapid", role: "participant" as const };

		// Manually-controlled promise so both `requireAuth` calls race
		// while the session query is still loading.
		let resolveSession: (value: typeof session) => void = () => {};
		mocks.getCurrentUser.mockImplementation(
			() =>
				new Promise<typeof session>((resolve) => {
					resolveSession = resolve;
				}),
		);

		const { ref } = renderHarness(queryClient);
		const firstCallback = vi.fn();
		const secondCallback = vi.fn();

		act(() => {
			ref.current?.requireAuth(firstCallback);
			ref.current?.requireAuth(secondCallback);
		});

		await act(async () => {
			resolveSession(session);
			await Promise.resolve();
		});

		expect(firstCallback).not.toHaveBeenCalled();
		expect(secondCallback).toHaveBeenCalledTimes(1);
		expect(secondCallback).toHaveBeenCalledWith(session);
	});

	it("requireAuth during loading does nothing if hook unmounts before resolution", async () => {
		const queryClient = buildQueryClient();
		const session = { userId: "user-unmount", role: "participant" as const };

		let resolveSession: (value: typeof session) => void = () => {};
		mocks.getCurrentUser.mockImplementation(
			() =>
				new Promise<typeof session>((resolve) => {
					resolveSession = resolve;
				}),
		);

		const { ref, unmount } = renderHarness(queryClient);
		const callback = vi.fn();

		act(() => {
			ref.current?.requireAuth(callback);
		});

		// Unmount before the session promise resolves.
		unmount();

		await act(async () => {
			resolveSession(session);
			await Promise.resolve();
		});

		expect(callback).not.toHaveBeenCalled();
		// Dialog mock should also not have been opened post-unmount.
		expect(mocks.lastDialogProps.current?.open).toBe(false);
	});

	it("OTP success with role=public does not call the pending callback", () => {
		const queryClient = buildQueryClient();
		queryClient.setQueryData(AUTH_QUERY_KEY, null);
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		const { ref } = renderHarness(queryClient);
		const callback = vi.fn();

		act(() => {
			ref.current?.requireAuth(callback);
		});
		expect(mocks.lastDialogProps.current?.open).toBe(true);

		act(() => {
			mocks.lastDialogProps.current?.onSuccess?.({
				userId: "user-public",
				role: "public",
				isNewUser: false,
			});
		});

		expect(callback).not.toHaveBeenCalled();
		expect(errorSpy).toHaveBeenCalled();
		// Verify the error message specifically calls out the public-role rejection.
		const loggedAny = errorSpy.mock.calls.some((args) =>
			args.some((arg) => typeof arg === "string" && arg.includes('"public"')),
		);
		expect(loggedAny).toBe(true);
		expect(mocks.lastDialogProps.current?.open).toBe(false);
	});

	it("cancelling the dialog (onOpenChange(false)) drops the pending callback so a later OTP success does not invoke it", () => {
		const queryClient = buildQueryClient();
		queryClient.setQueryData(AUTH_QUERY_KEY, null);

		const { ref } = renderHarness(queryClient);
		const callback = vi.fn();

		act(() => {
			ref.current?.requireAuth(callback);
		});
		expect(mocks.lastDialogProps.current?.open).toBe(true);

		// User cancels by closing the dialog.
		act(() => {
			mocks.lastDialogProps.current?.onOpenChange(false);
		});
		expect(mocks.lastDialogProps.current?.open).toBe(false);

		// A late-arriving OTP success (e.g. dialog re-opened later, or stale
		// callback) must NOT invoke the previously-cancelled callback.
		act(() => {
			mocks.lastDialogProps.current?.onSuccess?.({
				userId: "user-late",
				role: "participant",
				isNewUser: false,
			});
		});

		expect(callback).not.toHaveBeenCalled();
	});
});
