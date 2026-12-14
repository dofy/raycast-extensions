import { Cache, environment } from "@raycast/api";
import { join } from "node:path";
import { lock } from "proper-lockfile";
import { EMPTY_SNAPSHOT } from "./state.ts";
import type { Snapshot } from "./state.ts";

/**
 * Raycast launches the menu bar command as its own process on every interval
 * tick, so the stop state, the backoff deadline and the last good numbers have
 * to outlive the process. They are cached, never the token.
 */
const cache = new Cache({ namespace: "kaon-router" });
const KEY = "snapshot";

// The widget and menu bar can wake in separate processes on the same tick.
// Re-read the snapshot under the lock so both honor the same stop/backoff.
export async function lockSnapshot() {
  try {
    return await lock(join(environment.supportPath, KEY), {
      realpath: false,
      retries: { retries: 8, minTimeout: 100, maxTimeout: 1000 },
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ELOCKED") return null;
    throw error;
  }
}

export function loadSnapshot(): Snapshot {
  const raw = cache.get(KEY);
  if (!raw) return EMPTY_SNAPSHOT;
  try {
    return { ...EMPTY_SNAPSHOT, ...(JSON.parse(raw) as Partial<Snapshot>) };
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

export function saveSnapshot(snapshot: Snapshot): void {
  cache.set(KEY, JSON.stringify(snapshot));
}
