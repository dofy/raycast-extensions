import {
  Action,
  ActionPanel,
  Color,
  Icon,
  LaunchType,
  Widget,
  launchCommand,
  openExtensionPreferences,
} from "@raycast/api";
import { usageStats } from "../usage-stats.ts";
import { useKaon } from "../use-kaon.ts";

const ringColor = { ok: Color.Green, warn: Color.Orange, crit: Color.Red };

export default function UsageOverview() {
  // The manifest interval covers hidden cards. Keep a visible card current too,
  // and finish before Raycast's 30-second background deadline.
  const { snapshot, settings, setupError, isLoading } = useKaon({
    intervalMs: 300_000,
    maxRunMs: 25_000,
  });
  const stats =
    settings && !setupError && !snapshot.fatal
      ? usageStats(snapshot, settings)
      : [];
  return (
    <Widget.Stats
      isLoading={isLoading}
      actions={
        <ActionPanel>
          {setupError && (
            <Action
              title="Configure Extension"
              icon={Icon.Gear}
              onAction={openExtensionPreferences}
            />
          )}
          <Action
            title="Open Kaon Usage"
            icon={Icon.List}
            onAction={() =>
              launchCommand({ name: "usage", type: LaunchType.UserInitiated })
            }
          />
        </ActionPanel>
      }
    >
      <Widget.EmptyState
        title={
          setupError
            ? "需要配置 Kaon"
            : snapshot.fatal
              ? "Kaon 已停止刷新"
              : "暂无用量数据"
        }
        subtitle={
          setupError ??
          snapshot.fatal ??
          snapshot.lastError ??
          "打开 Kaon Usage 查看详情"
        }
      />
      {stats.map(({ severity, ...stat }) => (
        <Widget.Stats.Item
          key={stat.title}
          {...stat}
          color={severity && ringColor[severity]}
        />
      ))}
    </Widget.Stats>
  );
}
