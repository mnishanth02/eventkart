import { createFileRoute } from "@tanstack/react-router";
import { NewEventPage } from "#/features/events/components/new-event-page";

export const Route = createFileRoute("/_authed/org/events/new")({
	component: NewEventPage,
	ssr: "data-only",
});
