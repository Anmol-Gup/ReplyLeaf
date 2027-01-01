import { cache } from "react";
import { zoneOf } from "../business-zone";
import { requireClient } from "./session";

/** The signed-in business's time zone, for showing dates and times. Read once per request. */
export const requireZone = cache(async (): Promise<string> => {
  const { db, clientId } = await requireClient();
  const { data } = await db.from("clients").select("workflow_settings").eq("id", clientId).single();
  return zoneOf(data?.workflow_settings);
});
