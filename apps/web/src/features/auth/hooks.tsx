import { userRoleSchema } from "@repo/shared/constants/roles";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { OtpLoginDialog } from "./components";
import { AUTH_QUERY_KEY, sessionQueryOptions } from "./queries";
import type { AuthSession, AuthState } from "./types";

/** Local-storage flag set after the first successful login. */
const RETURNING_USER_STORAGE_KEY = "ek_has_session";

/**
 * Returns the current auth state derived from the session query.
 */
export function useAuth(): AuthState {
	const query = useQuery(sessionQueryOptions());

	return {
		session: query.data ?? null,
		isAuthenticated: query.data !== null && query.data !== undefined,
		isLoading: query.isLoading,
	};
}

/**
 * Returns auth action utilities for cache invalidation.
 * Separated from `useAuth` so components that only need to invalidate
 * (e.g. a logout button) don't subscribe to auth query changes.
 */
export function useAuthActions() {
	const queryClient = useQueryClient();

	function invalidateSession() {
		void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
	}

	function clearSession() {
		void queryClient.cancelQueries({ queryKey: AUTH_QUERY_KEY });
		queryClient.setQueryData(AUTH_QUERY_KEY, null);
	}

	return { invalidateSession, clearSession };
}

/** Options for `requireAuth` — overrides the dialog copy for one trigger. */
export interface RequireAuthOptions {
	title?: string;
	description?: string;
}

/**
 * Callback invoked after the user is known to be authenticated. Receives
 * the freshly resolved (or freshly verified) session so callers can route
 * based on the up-to-date role without closing over stale state.
 */
export type RequireAuthCallback = (session: AuthSession) => void;

/**
 * Returns a `requireAuth` function that checks auth state before executing
 * a callback. If the user is not authenticated, opens the OTP login dialog.
 * After successful login, executes the callback **with the freshly verified
 * session** so role-aware routing never reads stale state.
 *
 * If the session query is still loading, the callback is deferred until
 * the query resolves — the dialog is only shown if the user is truly
 * unauthenticated.
 *
 * Per-trigger `title` / `description` options override the dialog copy
 * while it is open and reset to the defaults on close.
 *
 * The returned `loginDialog` element **must** be rendered by the consuming
 * component for the dialog to appear.
 *
 * @example
 * ```tsx
 * const { requireAuth, loginDialog } = useRequireAuth();
 *
 * function handleRegister() {
 *   requireAuth(
 *     (session) => {
 *       const target = hasMinimumRole(session.role, "organizer")
 *         ? "/org"
 *         : "/org/register";
 *       void navigate({ to: target });
 *     },
 *     { title: "Sign in as an organizer" },
 *   );
 * }
 *
 * return (
 *   <>
 *     <Button onClick={handleRegister}>Register Now</Button>
 *     {loginDialog}
 *   </>
 * );
 * ```
 */
export function useRequireAuth() {
	const { isAuthenticated, isLoading, session } = useAuth();
	const { invalidateSession } = useAuthActions();
	const queryClient = useQueryClient();
	const [dialogOpen, setDialogOpen] = useState(false);
	const [dialogCopy, setDialogCopy] = useState<RequireAuthOptions>({});
	const pendingCallbackRef = useRef<RequireAuthCallback | null>(null);
	// Latest-trigger-wins token: every `requireAuth` call increments this and
	// captures the value, so an in-flight async resolution can detect that a
	// newer call has superseded it (or that the hook unmounted).
	const requestIdRef = useRef(0);
	const mountedRef = useRef(true);

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);

	function openDialog(
		callback: RequireAuthCallback,
		options?: RequireAuthOptions,
	) {
		pendingCallbackRef.current = callback;
		setDialogCopy(options ?? {});
		setDialogOpen(true);
	}

	function requireAuth(
		callback: RequireAuthCallback,
		options?: RequireAuthOptions,
	) {
		if (isAuthenticated && session) {
			callback(session);
			return;
		}

		// If session query is still loading, wait for it before deciding.
		// Capture a request id so a newer `requireAuth` call (or unmount)
		// can invalidate this trigger when the promise resolves.
		if (isLoading) {
			requestIdRef.current += 1;
			const myId = requestIdRef.current;
			void queryClient
				.ensureQueryData(sessionQueryOptions())
				.then((resolved) => {
					if (!mountedRef.current || myId !== requestIdRef.current) return;
					if (resolved) {
						callback(resolved);
					} else {
						openDialog(callback, options);
					}
				});
			return;
		}

		// Synchronous "open dialog" path also bumps the request id so that
		// any in-flight loading-path resolution from a prior call is dropped.
		requestIdRef.current += 1;
		openDialog(callback, options);
	}

	function handleDialogOpenChange(open: boolean) {
		setDialogOpen(open);
		if (!open) {
			// Reset per-trigger copy so the next open uses the dialog defaults
			// — and drop any pending callback that wasn't fulfilled (cancel).
			setDialogCopy({});
			pendingCallbackRef.current = null;
		}
	}

	function handleLoginSuccess(data: {
		userId: string;
		role: string;
		isNewUser: boolean;
	}) {
		const parsedRole = userRoleSchema.safeParse(data.role);

		// Invalidate so any subscribed component re-fetches the session.
		invalidateSession();

		if (!parsedRole.success) {
			console.error(
				"[useRequireAuth] OTP success returned an unrecognised role; aborting pending callback.",
				{ role: data.role },
			);
			pendingCallbackRef.current = null;
			setDialogCopy({});
			setDialogOpen(false);
			return;
		}

		if (parsedRole.data === "public") {
			console.error(
				'[useRequireAuth] OTP verify returned non-authenticated role: "public"; aborting pending callback.',
			);
			pendingCallbackRef.current = null;
			setDialogCopy({});
			setDialogOpen(false);
			return;
		}

		if (typeof window !== "undefined") {
			try {
				window.localStorage.setItem(RETURNING_USER_STORAGE_KEY, "true");
			} catch {
				// localStorage may be blocked (private mode, quota, etc.) — the
				// returning-user hint is purely cosmetic, so swallow the error.
			}
		}

		const callback = pendingCallbackRef.current;
		pendingCallbackRef.current = null;
		setDialogCopy({});
		setDialogOpen(false);

		if (callback) {
			const freshSession: AuthSession = {
				userId: data.userId,
				role: parsedRole.data,
			};
			callback(freshSession);
		}
	}

	const loginDialog = (
		<OtpLoginDialog
			open={dialogOpen}
			onOpenChange={handleDialogOpenChange}
			onSuccess={handleLoginSuccess}
			title={dialogCopy.title ?? "Sign in to continue"}
			description={
				dialogCopy.description ??
				"Enter your phone number to verify your identity."
			}
		/>
	);

	return { requireAuth, loginDialog };
}
