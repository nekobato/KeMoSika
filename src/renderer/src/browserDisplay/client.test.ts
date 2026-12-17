/** The browser must tolerate packet boundaries inside JSON, including inside a UTF-8 character. */
import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { createFramePresenter, readMessages } from "./client.ts";

test("a coalesced tap gets a frame, without replaying delayed releases after disconnect", async () => {
  const controller = new AbortController();
  const frames: number[][] = [];
  const present = createFramePresenter(frame => frames.push(frame.lit), controller.signal);
  present({ lit: [1], shifted: [] });
  present({ lit: [], shifted: [] });
  assert.deepEqual(frames[frames.length - 1], [1]);
  await delay(55);
  assert.deepEqual(frames[frames.length - 1], []);
  present({ lit: [2], shifted: [] });
  present({ lit: [], shifted: [] });
  controller.abort();
  await delay(55);
  assert.deepEqual(frames[frames.length - 1], [2]);
});

test("readMessages joins split UTF-8, handles multiple frames and stops at the end marker", async () => {
  const layout = { type: "layout", layout: { items: [{ text: { normalCharacter: "かな" } }] } };
  const input = new TextEncoder().encode(JSON.stringify(layout) + "\n");
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of input) controller.enqueue(Uint8Array.of(byte));
      controller.enqueue(new TextEncoder().encode('{"type":"ping"}\n{"type":"end"}\nnot a message\n'));
      controller.close();
    }
  });
  const received: unknown[] = [];
  await readMessages(stream, value => received.push(value));
  assert.deepEqual(received, [layout, { type: "ping" }, { type: "end" }]);
  assert.equal(stream.locked, false);
});
