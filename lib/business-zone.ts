import { DEFAULT_ZONE } from "./dashboard";
import { parseWorkflowSettings } from "./workflow-settings";

/** The time zone the owner chose (business hours first, then appointments), else the default. */
export function zoneOf(workflowSettings: unknown): string {
  const w = parseWorkflowSettings(workflowSettings);
  return w.business.timezone ?? w.appointments.timezone ?? DEFAULT_ZONE;
}
