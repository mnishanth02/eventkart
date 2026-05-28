import { useNavigate } from "@tanstack/react-router";
import { useAuthActions } from "#/features/auth/hooks";
import { apiClient } from "#/lib/api-client";
import { toastRetry } from "@/components/design-system";

/**
 * Canonical logout flow shared by every logout entry point in the app
 * (`AuthedSidebar`, `UserMenu`, `MobileMenuSheet`, …).
 *
 * Behaviour:
 *   1. Call `POST /auth/logout` and clear the local session cache.
 *   2. If the API call fails, still clear the local cache so the UI
 *      reflects logged-out state, and surface a `toastRetry` so the
 *      user can re-attempt the server-side logout.
 *   3. Navigate to the public home (`/`).
 */
export function useLogoutAction(): { logout: () => Promise<void> } {
	const navigate = useNavigate();
	const { clearSession } = useAuthActions();

	async function logout(): Promise<void> {
		try {
			await apiClient("/auth/logout", { method: "POST" });
			clearSession();
		} catch {
			clearSession();
			toastRetry("Logout failed", {
				onRetry: () => apiClient("/auth/logout", { method: "POST" }),
			});
		}
		void navigate({ to: "/" });
	}

	return { logout };
}
