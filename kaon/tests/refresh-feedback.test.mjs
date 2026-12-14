import test from "node:test";
import assert from "node:assert/strict";
import { reportRefreshBusy } from "../src/refresh-feedback.ts";

test("manual refresh contention reports busy once; other outcomes keep their original result", async () => {
  let shown = 0;
  const notify = async () => {
    shown++;
  };
  for (const result of ["busy", "refreshed", "throttled", "error"]) {
    assert.equal(await reportRefreshBusy(async () => result, notify), result);
  }
  assert.equal(shown, 1);
});
