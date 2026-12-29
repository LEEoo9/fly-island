import { readString, writeString } from "../../lib/storage";

/** FIclash controller settings, filled in by the user on the card itself.
    The secret lives only in this machine's island storage, never in code. */
export type FiclashSettings = { apiUrl: string; secret: string };

const KEY = "fly-island-ficlash-settings";
export const DEFAULT_FICLASH_SETTINGS: FiclashSettings = {
  apiUrl: "http://127.0.0.1:9090",
  secret: "",
};

export function loadFiclashSettings(): FiclashSettings {
  try {
    const raw = readString(KEY);
    if (!raw) return DEFAULT_FICLASH_SETTINGS;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_FICLASH_SETTINGS;
    const record = parsed as Record<string, unknown>;
    return {
      apiUrl: typeof record.apiUrl === "string" && record.apiUrl ? record.apiUrl : DEFAULT_FICLASH_SETTINGS.apiUrl,
      secret: typeof record.secret === "string" ? record.secret : "",
    };
  } catch {
    return DEFAULT_FICLASH_SETTINGS;
  }
}

export function saveFiclashSettings(settings: FiclashSettings): void {
  writeString(KEY, JSON.stringify(settings));
}
