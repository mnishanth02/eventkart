import { describe, expect, it, vi } from "vitest";
import { apiClient } from "#/lib/api-client";
import { deleteOrganizerAccount, getOrganizerDeletionPreview } from "./api";

vi.mock("@tanstack/react-start", () => ({
	createServerFn: () => {
		const builder = {
			inputValidator: vi.fn(() => builder),
			handler: vi.fn((handler: unknown) => handler),
		};
		return builder;
	},
}));

vi.mock("#/lib/api-client", () => ({
	apiClient: vi.fn(),
}));

describe("organizer browser API helpers", () => {
	it("unwraps deletion preview data from the API envelope", async () => {
		const preview = {
			businessName: "Acme Events",
			futureEvents: [{ title: "Future Run", startAt: "2027-01-01T00:00:00Z" }],
			preservedEventCount: 2,
			hasRazorpayAccount: true,
			kycDocumentCount: 1,
		};
		vi.mocked(apiClient).mockResolvedValueOnce({
			success: true,
			data: preview,
		});

		await expect(getOrganizerDeletionPreview()).resolves.toEqual(preview);
		expect(apiClient).toHaveBeenCalledWith("/organizers/me/deletion-preview");
	});

	it("unwraps deletion result data from the API envelope", async () => {
		const result = {
			message: "Organizer account deleted successfully",
			deletedEventCount: 1,
			preservedEventCount: 2,
		};
		vi.mocked(apiClient).mockResolvedValueOnce({
			success: true,
			data: result,
		});

		await expect(deleteOrganizerAccount()).resolves.toEqual(result);
		expect(apiClient).toHaveBeenCalledWith("/organizers/me/delete", {
			method: "POST",
		});
	});
});
