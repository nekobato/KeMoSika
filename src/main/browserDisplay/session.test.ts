/** Deterministic invitation expiry, replay and connection ownership tests. */
import assert from "node:assert/strict";
import test from "node:test";
import { createSession } from "./session.ts";
import { acceptsPeer, loopback } from "./network.ts";

test("an invitation is valid for exactly ten minutes, including leading zeroes", () => {
  let now = 10;
  const session = createSession(() => now, () => 81);
  assert.equal(session.claim("A", "000000").status, 410);
  session.renew();
  const { passcode, expiresAt } = session.status();
  assert.equal(passcode, "000081");
  assert.equal(expiresAt, now + 600_000);
  now += 599_999;
  assert.equal(session.status().passcode, passcode);
  now++;
  assert.equal(session.claim("A", passcode).status, 410);
  assert.equal(session.status().passcode, undefined);
  session.renew();
  assert.equal(session.claim("A", 81).status, 401);
  assert.equal(session.claim("B", "000081").status, 200);
});

test("claiming just before expiry is single-use and does not time out an active stream", () => {
  let now = 0;
  const session = createSession(() => now);
  session.renew();
  const { passcode } = session.status();
  now = 599_999;
  const result = session.claim("A", passcode);
  assert.equal(result.status, 200);
  const header = "Bearer " + result.token;
  session.setStreaming(true);
  assert.equal(session.status().passcode, undefined);
  assert.equal(session.claim("A", passcode).status, 410);
  now += 3_600_000;
  assert.equal(session.allows("A", header), true);
  assert.equal(session.allows("B", header), false);
  assert.equal(session.allows("A", "Bearer " + passcode), false);
  session.setStreaming(false);
  now += 9999;
  assert.equal(session.allows("A", header), true);
  now++;
  assert.equal(session.allows("A", header), false);
});

test("renewal and revocation cannot restore an old token", () => {
  const session = createSession();
  session.renew();
  const old = session.status().passcode;
  session.renew();
  assert.notEqual(session.status().passcode, old);
  assert.equal(session.claim("A", old).status, 401);
  const claim = session.claim("B", session.status().passcode);
  assert.equal(claim.status, 200);
  session.renew();
  assert.equal(session.allows("B", "Bearer " + claim.token), false);
  session.revoke();
  assert.equal(session.status().passcode, undefined);
});

test("throttle each peer and consume the five-attempt budget across all peers", () => {
  const session = createSession(() => 0);
  session.renew();
  const code = session.status().passcode;
  assert.equal(session.claim("A", Number(code)).status, 401);
  assert.equal(session.claim("A", code).status, 429);
  for (const peer of ["B", "C", "D"]) assert.equal(session.claim(peer, "wrong").status, 401);
  assert.equal(session.claim("E", "wrong").status, 410);
  assert.equal(session.claim("F", code).status, 410);
  session.renew();
  assert.equal(session.claim("A", session.status().passcode).status, 200);
});

test("peer checks distinguish loopback and the selected private subnet", () => {
  const wifi = { name: "wifi", address: "192.168.1.9", netmask: "255.255.255.128" };
  assert.equal(acceptsPeer(loopback, loopback.address), true);
  assert.equal(acceptsPeer(loopback, wifi.address), false);
  assert.equal(acceptsPeer(wifi, "192.168.1.120"), true);
  for (const peer of ["192.168.1.150", "192.168.2.9", "::1", "1.1.1.1", "invalid"]) {
    assert.equal(acceptsPeer(wifi, peer), false);
  }
});
