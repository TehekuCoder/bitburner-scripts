export type DnetRelayChannel = "log" | "master" | "performance";

export interface DnetRelayEvent {
  channel: DnetRelayChannel;
  payload: string;
}

export function parseDnetRelayEvents(rawData: unknown): DnetRelayEvent[] | null {
  if (typeof rawData !== "string") return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawData);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;

  const events: DnetRelayEvent[] = [];
  for (const rawEvent of parsed) {
    if (!rawEvent || typeof rawEvent !== "object") return null;
    const event = rawEvent as Record<string, unknown>;
    if (
      (event.channel !== "log" &&
        event.channel !== "master" &&
        event.channel !== "performance") ||
      typeof event.payload !== "string"
    ) {
      return null;
    }
    events.push({ channel: event.channel, payload: event.payload });
  }
  return events;
}
