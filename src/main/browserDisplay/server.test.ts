/** Exercise the real local HTTP boundary with a fake, observable input owner. */
import assert from "node:assert/strict";
import { request } from "node:http";
import test, { type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import type { DisplayFrame } from "../../shared/browserDisplay";
import { loopback } from "./network.ts";
import { startDisplayServer } from "./server.ts";

/** Use an ephemeral loopback port and always close the listeners on test exit. */
const fixture = async (t: TestContext, start: () => Promise<boolean> = async () => true) => {
  const lifetime = new AbortController();
  t.after(() => lifetime.abort());
  const owners = { starts: 0, stops: 0 };
  let publish: (frame: DisplayFrame) => void;
  const options = {
    port: 0, signal: lifetime.signal,
    view: { width: 128, height: 64, items: [], assets: ["a0"] },
    page: new Map([["/kemo/", { mime: "text/html", bytes: Buffer.from("public") }]]),
    images: new Map([["a0", Buffer.from("private")]]),
    acquire: async (send: (frame: DisplayFrame) => void) => {
      owners.starts++;
      publish = send;
      send({ lit: [], shifted: [] });
      return start();
    },
    release: () => { owners.stops++; }
  };
  const server = await startDisplayServer(options);
  const base = server.urls[0];
  const { origin } = new URL(base);
  const post = (route: string, data: object, token = "", from = origin) => fetch(base + "api/" + route, {
    method: "POST",
    headers: { Origin: from, "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(data), signal: AbortSignal.timeout(3000)
  });
  const pair = async (): Promise<string> => {
    const result = await post("session", { passcode: server.status().passcode });
    assert.equal(result.status, 200);
    return (await result.json()).token;
  };
  return { base, server, owners, options, lifetime, post, pair, send: (frame: DisplayFrame) => publish(frame) };
};

test("only public files are anonymous, with exact paths, Host and Origin checks", async t => {
  const { base, server, post, owners } = await fixture(t);
  assert.match(base, /^http:\/\/localhost:\d+\/kemo\/$/);
  assert.deepEqual(server.urls, [base]);
  const page = await fetch(base);
  assert.equal(await page.text(), "public");
  assert.equal(page.headers.get("cache-control"), "no-store");
  assert.match(page.headers.get("content-security-policy")!, /frame-ancestors 'none'/);
  for (const file of ["?code=test", "assets/view.js.map", "api/view", "api/asset", "../"]) {
    assert.equal((await fetch(base + file)).status, 403);
  }
  const wrongHost = await new Promise<number | undefined>((resolve, reject) => {
    request(base, { headers: { Host: "unrelated.invalid" } }, response => {
      response.resume();
      resolve(response.statusCode);
    }).on("error", reject).end();
  });
  assert.equal(wrongHost, 403);
  const pin = server.status().passcode;
  for (const from of ["", "null", "http://unrelated.invalid"]) {
    assert.equal((await post("session", { passcode: pin }, "", from)).status, 403);
  }
  assert.equal((await post("session", { passcode: "1".repeat(600) })).status, 403);
  assert.equal((await post("view", {})).status, 401);
  assert.equal((await post("view", { ack: true })).status, 401);
  assert.equal((await post("asset", { id: "a0" })).status, 401);
  assert.equal(server.status().passcode, pin);
  assert.deepEqual(owners, { starts: 0, stops: 0 });
});

test("concurrent claims produce one viewer, scoped assets and revocable access", async t => {
  const { server, post, owners } = await fixture(t);
  const data = { passcode: server.status().passcode };
  const results = await Promise.all([post("session", data), post("session", data)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 410]);
  const winner = results.find(r => r.ok)!;
  assert.equal(winner.headers.get("set-cookie"), null);
  const { token } = await winner.json();
  assert.equal(server.status().passcode, undefined);
  assert.equal((await post("view", { ack: true }, token)).status, 409);
  assert.equal((await post("asset", { id: "image.png" }, token)).status, 404);
  const asset = await post("asset", { id: "a0" }, token);
  assert.equal(asset.headers.get("content-type"), "image/png");
  assert.equal(await asset.text(), "private");
  assert.equal(owners.starts, 0);
  const stream = await post("view", {}, token);
  assert.equal(stream.status, 200);
  assert.equal((await post("view", { ack: true }, token)).status, 204);
  assert.equal((await post("view", {}, token)).status, 409);
  assert.equal(server.status().streaming, true);
  server.renew();
  const messages = (await stream.text()).trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(messages.map(m => m.type), ["layout", "frame", "end"]);
  assert.deepEqual(owners, { starts: 1, stops: 1 });
  assert.equal((await post("asset", { id: "a0" }, token)).status, 401);
  assert.equal((await post("view", {}, token)).status, 401);
});

test("an interrupted page resumes only the most recent state without restarting input", async t => {
  const { server, pair, owners, post, send } = await fixture(t);
  const token = await pair();
  const first = await post("view", {}, token);
  await first.body!.cancel();
  for (let i = 0; i < 100 && server.status().streaming; i++) await delay(5);
  assert.equal(server.status().streaming, false);
  send({ lit: [1], shifted: [] });
  send({ lit: [2], shifted: [] });
  const resumed = await post("view", {}, token);
  assert.equal(resumed.status, 200);
  server.renew();
  const messages = (await resumed.text()).trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(messages.filter(m => m.type === "frame").map(m => m.frame.lit), [[2]]);
  assert.deepEqual(owners, { starts: 1, stops: 1 });
});

test("a failed or cancelled input start cannot keep a session or a listener alive", async t => {
  const denied = await fixture(t, async () => { throw new Error("permission"); });
  const token = await denied.pair();
  assert.equal((await denied.post("view", {}, token)).status, 503);
  assert.equal(denied.server.status().peer, undefined);
  assert.deepEqual(denied.owners, { starts: 1, stops: 1 });
  const starting = Promise.withResolvers<void>();
  const complete = Promise.withResolvers<boolean>();
  const slow = await fixture(t, () => {
    starting.resolve();
    return complete.promise;
  });
  const disconnected = assert.rejects(slow.post("view", {}, await slow.pair()));
  await starting.promise;
  slow.lifetime.abort();
  complete.resolve(true);
  await disconnected;
  assert.deepEqual(slow.owners, { starts: 1, stops: 1 });
  assert.equal(slow.server.status().peer, undefined);
  await assert.rejects(fetch(slow.base));
});

test("if the second bind fails, even the first listener is released", async t => {
  const { base, server, options } = await fixture(t);
  const port = Number(new URL(base).port);
  server.close();
  await assert.rejects(startDisplayServer({ ...options, port, network: loopback }), { code: "EADDRINUSE" });
  const next = await startDisplayServer({ ...options, port });
  next.close();
  next.close();
  assert.equal(next.status().passcode, undefined);
});

test("aborting during bind leaves no listener and does not issue an invitation", async t => {
  const { base, server, options } = await fixture(t);
  const port = Number(new URL(base).port);
  server.close();
  const pending = new AbortController();
  const binding = startDisplayServer({ ...options, port, signal: pending.signal });
  pending.abort();
  await assert.rejects(binding, { name: "AbortError" });
  const next = await startDisplayServer({ ...options, port });
  next.close();
});

test("a silent peer loses access even when its TCP connection remains open", async t => {
  const { server, pair, owners, post } = await fixture(t);
  const token = await pair();
  const response = await post("view", {}, token);
  const later = Date.now() + 10_001;
  t.mock.method(Date, "now", () => later);
  assert.match(await response.text(), /"type":"end"/);
  assert.equal(server.status().peer, undefined);
  assert.equal((await post("view", {}, token)).status, 401);
  assert.deepEqual(owners, { starts: 1, stops: 1 });
});
