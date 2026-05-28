import { createContext, type ReactNode, useContext, useMemo } from "react";
import {
	type RequireAuthCallback,
	type RequireAuthOptions,
	useRequireAuth,
} from "#/features/auth/hooks";

/**
 * Shared `requireAuth` controller for the public layout. Mounted exactly
 * once by `PublicAuthProvider` so the OTP login dialog has a single owner
 * regardless of how many surfaces (header, mobile sheet, mobile bottom
 * nav, …) need to trigger authentication.
 */
export type PublicAuthContextValue = {
	requireAuth: (
		callback: RequireAuthCallback,
		options?: RequireAuthOptions,
	) => void;
};

const PublicAuthContext = createContext<PublicAuthContextValue | null>(null);

interface PublicAuthProviderProps {
	children: ReactNode;
}

/**
 * Owns the single `useRequireAuth()` instance for the public layout and
 * renders the OTP login dialog once. Any descendant can call
 * `usePublicAuth().requireAuth(...)` to open the same shared dialog.
 */
function PublicAuthProvider({ children }: PublicAuthProviderProps) {
	const { requireAuth, loginDialog } = useRequireAuth();

	// Memoize the context value so descendants don't re-render purely
	// because the provider re-rendered with a new object literal. The
	// underlying `requireAuth` is provided by `useRequireAuth` and may be
	// recreated on each render — React Compiler typically stabilises it,
	// and this `useMemo` ensures the value object identity is stable
	// whenever `requireAuth` itself is.
	const value = useMemo<PublicAuthContextValue>(
		() => ({ requireAuth }),
		[requireAuth],
	);

	return (
		<PublicAuthContext.Provider value={value}>
			{children}
			{loginDialog}
		</PublicAuthContext.Provider>
	);
}

/**
 * Reads the shared public-layout auth controller. Throws if used outside
 * of `<PublicAuthProvider>`.
 */
function usePublicAuth(): PublicAuthContextValue {
	const value = useContext(PublicAuthContext);
	if (value === null) {
		throw new Error(
			"usePublicAuth must be used inside a <PublicAuthProvider>. " +
				"Wrap the public layout (apps/web/src/routes/_public.tsx) with " +
				"<PublicAuthProvider> before reading this context.",
		);
	}
	return value;
}

export { PublicAuthProvider, usePublicAuth };
