import { useCallback, useEffect, useRef, useState } from "react";
import { getPreferenceValues } from "@raycast/api";
import { createClient } from "./api.ts";
import { normalizeSettings } from "./settings.ts";
import type { KaonSettings, SettingsInput } from "./settings.ts";
import { clearFatal, refresh } from "./state.ts";
import type { Snapshot } from "./state.ts";
import { loadSnapshot, lockSnapshot, saveSnapshot } from "./store.ts";
import { resolveToken } from "./token.ts";
import type { RefreshResult } from "./refresh-feedback.ts";

export interface KaonState {
  snapshot: Snapshot;
  /** Null when preferences themselves are invalid. */
  settings: KaonSettings | null;
  /** A setup or preference problem, as opposed to an API failure. */
  setupError: string | null;
  isLoading: boolean;
  /** Distinguishes a throttled pass from a busy or failed refresh. */
  reload: (force?: boolean) => Promise<RefreshResult>;
  retryAfterStop: () => Promise<RefreshResult>;
}

function readSettings(): KaonSettings {
  return normalizeSettings(getPreferenceValues<SettingsInput>());
}

export function useKaon({
  intervalMs,
  maxRunMs,
}: { intervalMs?: number; maxRunMs?: number } = {}): KaonState {
  const [snapshot, setSnapshot] = useState<Snapshot>(() => loadSnapshot());
  const [isLoading, setIsLoading] = useState(true);
  const [setupError, setSetupError] = useState<string | null>(null);
  // Invalid preferences must not break rendering: the views fall back to
  // defaults and show the message instead.
  const [settings, setSettings] = useState<KaonSettings | null>(() => {
    try {
      return readSettings();
    } catch {
      return null;
    }
  });
  const inFlight = useRef(false);

  const run = useCallback(
    async (force: boolean, seed?: (prev: Snapshot) => Snapshot) => {
      if (inFlight.current) return "busy" as const;
      inFlight.current = true;
      setIsLoading(true);
      let release: (() => Promise<void>) | null = null;
      try {
        const resolved = readSettings();
        setSettings(resolved);
        const token = resolveToken(resolved);
        const client = createClient(token, {
          ...resolved,
          deadlineMs:
            maxRunMs === undefined ? undefined : Date.now() + maxRunMs,
        });
        release = await lockSnapshot();
        if (!release) {
          setSnapshot(loadSnapshot());
          setSetupError(null);
          return "busy" as const;
        }
        const base = seed ? seed(loadSnapshot()) : loadSnapshot();
        const next = await refresh(client, base, {
          force,
          allowDeferredSummary: maxRunMs === undefined,
        });
        if (next !== base) saveSnapshot(next);
        setSnapshot(next);
        setSetupError(null);
        // `refresh` returns the snapshot it was given, unchanged, when the
        // fetch floor swallowed the pass. Without this the views cannot tell a
        // refresh that did nothing from one that found the same numbers.
        return next !== base
          ? ("refreshed" as const)
          : base.fatal
            ? ("error" as const)
            : ("throttled" as const);
      } catch (error) {
        setSetupError(
          error instanceof Error ? error.message : "unexpected failure",
        );
        return "error" as const;
      } finally {
        try {
          await release?.();
        } finally {
          inFlight.current = false;
          setIsLoading(false);
        }
      }
    },
    [maxRunMs],
  );

  useEffect(() => {
    void run(false);
    if (!intervalMs) return;
    const timer = setInterval(() => void run(false), intervalMs);
    return () => clearInterval(timer);
  }, [run, intervalMs]);

  return {
    snapshot,
    settings,
    setupError,
    isLoading,
    // `force` already bypasses both the fetch floor and the breakdown TTL, so
    // nothing is dropped up front: a failed refetch keeps the last good numbers.
    reload: (force = false) => run(force),
    retryAfterStop: () => run(true, clearFatal),
  };
}
