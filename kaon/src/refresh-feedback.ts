export type RefreshResult = "refreshed" | "throttled" | "busy" | "error";

export const REFRESH_BUSY_TITLE = "Kaon 正在刷新";
export const REFRESH_BUSY_DETAIL = "已有刷新在进行，这次未执行，请稍后重试";

/** Report only contention here; each view keeps its own feedback for other outcomes. */
export async function reportRefreshBusy(
  refresh: () => Promise<RefreshResult>,
  notify: () => Promise<unknown>,
): Promise<RefreshResult> {
  const result = await refresh();
  if (result === "busy") await notify();
  return result;
}
