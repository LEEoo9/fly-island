import { invoke } from "@tauri-apps/api/core";

/** Mirrors MuseStatus in src-tauri/src/agent_status/muse_status.rs. */
export type MuseStatus = {
  online: boolean;
  usagePercent: number | null;
  usageResetAt: string | null;
  extraTokensRemaining: number | null;
  state: "working" | "waiting" | "idle" | "offline";
  statusText: string | null;
  updatedAt: number;
};

export function getMuseStatus() {
  return invoke<MuseStatus>("get_muse_status");
}

/** Mirrors FiclashStatus in src-tauri/src/agent_status/ficlash.rs. */
export type FiclashStatus = {
  online: boolean;
  mode: string;
  node: string | null;
  delayMs: number | null;
};

export type FiclashMode = "rule" | "direct" | "global";

export function getFiclashStatus(apiUrl: string, secret: string) {
  return invoke<FiclashStatus>("get_ficlash_status", { apiUrl, secret });
}

/** Switches mode and returns the status read back from mihomo. */
export function setFiclashMode(apiUrl: string, secret: string, mode: FiclashMode) {
  return invoke<FiclashStatus>("set_ficlash_mode", { apiUrl, secret, mode });
}
