export interface AssistantHistoryEntry {
  role: "user" | "assistant";
  content: string;
  hasDatabaseResults?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getAssistantHistory(history: unknown): AssistantHistoryEntry[] {
  if (!Array.isArray(history)) return [];
  return history
    .filter(
      (item): item is AssistantHistoryEntry =>
        isRecord(item) &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string" &&
        item.hasDatabaseResults !== true
    )
    .slice(-10)
    .map((item) => ({
      role: item.role,
      content: item.content.slice(0, 2000),
    }));
}
