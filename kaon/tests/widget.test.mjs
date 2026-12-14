import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "../src/api.ts";
import { normalizeSettings } from "../src/settings.ts";
import { EMPTY_SNAPSHOT } from "../src/state.ts";
import { usageStats } from "../src/usage-stats.ts";

const settings = normalizeSettings({ warnRatio: "0.5", critRatio: "0.8" });
const budget = { personal_daily_spend_usd: 63, personal_daily_budget_usd: 100 };
const snapshot = {
  ...EMPTY_SNAPSHOT,
  budget,
  summary: { totals: { total_requests: 0, total_tokens: 1500 } },
  summaryRange: "7d",
};

test("narrow cards lead with authoritative spend and respect the configured thresholds", () => {
  const stats = usageStats(snapshot, settings);
  assert.deepEqual(
    stats.map((item) => item.value),
    ["$63.00", "$37.00", "0", "1.5K"],
  );
  assert.equal(stats[0].fraction, 0.63);
  assert.equal(stats[0].severity, "warn");

  const over = usageStats(
    { ...snapshot, budget: { ...budget, personal_daily_spend_usd: 123 } },
    settings,
  );
  assert.equal(over[0].fraction, 1);
  assert.match(over[0].tooltip, /123%/);
  assert.equal(over[0].severity, "crit");
  assert.equal(over[1].title, "今日超支");
  assert.equal(over[1].value, "$23.00");
});

test("missing budget and counters stay absent while an actual zero remains visible", () => {
  assert.deepEqual(usageStats(EMPTY_SNAPSHOT, settings), []);
  const stats = usageStats(
    {
      ...snapshot,
      budget: { personal_daily_spend_usd: 0, personal_daily_budget_usd: 0 },
      summary: { totals: { total_requests: 0 } },
    },
    settings,
  );
  assert.deepEqual(
    stats.map((item) => item.value),
    ["$0.00", "0"],
  );
  assert.equal(stats[0].fraction, undefined);
});

test("cached totals keep their original range and a failed summary leaves fresh spend usable", () => {
  const stats = usageStats(
    { ...snapshot, lastError: "network unreachable" },
    { ...settings, summaryRange: "30d" },
  );
  assert.equal(stats[0].isStale, false);
  assert.equal(stats[2].title, "近 7d 请求");
  assert.equal(stats[2].isStale, true);
  assert.match(stats[2].tooltip, /network unreachable/);
  assert.equal(
    usageStats({ ...snapshot, failures: 1 }, settings)[0].isStale,
    true,
  );
});

test("a widget deadline bounds body reads and prevents later requests after expiry", async () => {
  let calls = 0;
  const client = createClient(
    "fixture",
    { ...settings, deadlineMs: Date.now() + 100 },
    async (_url, { signal }) => {
      calls++;
      return {
        ok: true,
        status: 200,
        json: () =>
          new Promise((_resolve, reject) =>
            signal.addEventListener("abort", () => reject(signal.reason)),
          ),
      };
    },
  );
  await assert.rejects(client.budget(), /widget refresh timed out/);
  await assert.rejects(client.summary(), /widget refresh timed out/);
  assert.equal(calls, 1);
});
