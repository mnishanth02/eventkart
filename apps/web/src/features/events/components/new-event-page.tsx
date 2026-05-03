import { EventCreateForm } from "#/features/events/components/event-create-form";
import { OrganizerSetupGate } from "#/features/organizer/components/organizer-setup-gate";

export function NewEventPage() {
	return (
		<div className="space-y-6">
			<div>
				<h1 className="text-2xl font-bold">Create Event</h1>
				<p className="text-muted-foreground">
					Create a V1 paid single-day running event.
				</p>
			</div>
			<OrganizerSetupGate headingLevel={2}>
				<EventCreateForm />
			</OrganizerSetupGate>
		</div>
	);
}
