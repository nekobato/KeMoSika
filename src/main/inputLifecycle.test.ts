/** Verify ownership and cancellation of the single native input hook. */
import assert from "node:assert/strict";
import test from "node:test";
import { createInputLifecycle } from "./inputLifecycle.ts";

test("the visualizer and browser can stop in either order", async () => {
  for (const order of [["browser", "visualizer"], ["visualizer", "browser"]] as const) {
    const events: string[] = [];
    const hook = createInputLifecycle({
      permitted: () => true,
      prepare: async () => events.push("prepare"),
      start: () => events.push("start"),
      stop: () => events.push("stop")
    });
    const results = await Promise.all(order.map(owner => hook.acquire(owner)));
    assert.ok(results.every(result => result.started));
    hook.release(order[0]);
    hook.release(order[0]);
    assert.deepEqual(events, ["prepare", "start"]);
    hook.release(order[1]);
    hook.shutdown();
    assert.deepEqual(events, ["prepare", "start", "stop"]);
  }
});

test("shutdown during setup does not start an orphan hook", async () => {
  let calls = 0;
  const hook = createInputLifecycle({
    permitted: () => true,
    prepare: async () => true,
    start: () => calls++,
    stop: () => calls++
  });
  const result = hook.acquire("browser");
  hook.shutdown();
  assert.deepEqual(await result, { started: false, reason: "cancelled" });
  assert.equal(calls, 0);
});

test("permission and driver failures do not leave active owners", async () => {
  let permitted = false;
  const hook = createInputLifecycle({
    permitted: () => permitted, prepare: async () => true,
    start: () => { throw new Error("unavailable"); }, stop: () => assert.fail()
  });
  assert.deepEqual(await hook.acquire("browser"), { started: false, reason: "permission" });
  permitted = true;
  assert.deepEqual(await hook.acquire("browser"), { started: false, reason: "error" });
  assert.equal(hook.has("browser"), false);
});
