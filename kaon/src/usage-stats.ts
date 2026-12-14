import type { Widget } from "@raycast/api";
import { count, money, severityFor, spendRatio } from "./format.ts";
import type { Severity } from "./format.ts";
import type { KaonSettings } from "./settings.ts";
import type { Snapshot } from "./state.ts";

type Stat = Pick<
  Widget.Stats.Item.Props,
  "title" | "value" | "fraction" | "tooltip" | "isStale"
> & {
  severity?: Severity;
};

export function usageStats(snapshot: Snapshot, settings: KaonSettings): Stat[] {
  const { budget, summary, lastOK, summaryAt, lastError } = snapshot;
  const stats: Stat[] = [];
  const spend = budget?.personal_daily_spend_usd;
  const cap = budget?.personal_daily_budget_usd;
  if (typeof spend === "number" && Number.isFinite(spend)) {
    const ratio = spendRatio(budget);
    const tooltip = [
      ratio !== null
        ? `预算 ${money(cap)} · 已用 ${Math.round(ratio * 100)}%`
        : "",
      lastOK ? `更新于 ${new Date(lastOK).toLocaleString()}` : "",
      snapshot.failures ? lastError : "",
    ]
      .filter(Boolean)
      .join("\n");
    const budgetStatus = { tooltip, isStale: snapshot.failures > 0 };
    stats.push({
      title: "Kaon 今日花费",
      value: money(spend),
      fraction: ratio === null ? undefined : Math.min(1, Math.max(0, ratio)),
      severity: severityFor(ratio, settings.warnRatio, settings.critRatio),
      ...budgetStatus,
    });
    if (typeof cap === "number" && Number.isFinite(cap) && cap > 0) {
      stats.push({
        title: spend > cap ? "今日超支" : "今日剩余",
        value: money(Math.abs(cap - spend)),
        ...budgetStatus,
      });
    }
  }

  const range = summary?.time_range ?? snapshot.summaryRange;
  if (range && summary?.totals) {
    const { total_requests, total_tokens } = summary.totals;
    const summaryStatus = {
      isStale: Boolean(
        lastError || snapshot.summaryRetryAt || range !== settings.summaryRange,
      ),
      tooltip: [
        summaryAt ? `更新于 ${new Date(summaryAt).toLocaleString()}` : "",
        lastError,
      ]
        .filter(Boolean)
        .join("\n"),
    };
    if (Number.isFinite(total_requests)) {
      stats.push({
        title: `近 ${range} 请求`,
        value: count(total_requests),
        ...summaryStatus,
      });
    }
    if (Number.isFinite(total_tokens)) {
      stats.push({
        title: `近 ${range} Token`,
        value: count(total_tokens),
        ...summaryStatus,
      });
    }
  }
  return stats;
}
