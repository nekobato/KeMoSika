/** Single-use browser pairing. Neither credential is persisted or put in URLs. */
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { RECONNECT_MS } from "../../shared/browserDisplay.ts";

export const PASSCODE_LIFETIME_MS = 10 * 60 * 1000;
const MAX_FAILURES = 5;

/** Only keep a digest of the high-entropy bearer credential on the host. */
const digest = (value: string): Buffer => createHash("sha256").update(value).digest();

/** Generate credentials only after every requested socket has bound successfully. */
export const createSession = (now = Date.now, draw = () => randomInt(1_000_000)) => {
  let code: string | undefined;
  let deadline = 0;
  let failures = 0;
  const attempts = new Map<string, number>();
  let grant: { peer: string; hash: Buffer; until: number } | undefined;

  /** Forget pending and active credentials, including the reconnection grace period. */
  const revoke = (): void => {
    code = undefined;
    grant = undefined;
    attempts.clear();
  };

  /** Start a new ten-minute invitation, preserving leading zeroes. */
  const renew = (): void => {
    const previous = code;
    revoke();
    do {
      code = draw().toString().padStart(6, "0");
    } while (code === previous);
    deadline = now() + PASSCODE_LIFETIME_MS;
    failures = 0;
  };

  /** Expiry is enforced on access, independently of timer scheduling. */
  const expire = (): void => {
    if (code && now() >= deadline) code = undefined;
    if (grant && now() >= grant.until) grant = undefined;
  };

  /** Compare and consume synchronously, before another request can claim it. */
  const claim = (peer: string, value: unknown) => {
    expire();
    if (!code) return { status: 410 } as const;
    if (now() < (attempts.get(peer) ?? 0)) return { status: 429 } as const;
    if (typeof value !== "string" || !/^[0-9]{6}$/.test(value) ||
        !timingSafeEqual(Buffer.from(value), Buffer.from(code))) {
      attempts.set(peer, now() + 1000);
      if (++failures >= MAX_FAILURES) revoke();
      return { status: code ? 401 : 410 } as const;
    }
    revoke();
    const token = randomBytes(32).toString("base64url");
    grant = { peer, hash: digest(token), until: now() + RECONNECT_MS };
    return { status: 200, token } as const;
  };

  /** Bind the session to the authenticated peer as well as its random secret. */
  const allows = (peer: string, authorization?: string): boolean => {
    expire();
    return !!grant && grant.peer === peer && !!authorization &&
      /^Bearer [A-Za-z0-9_-]{43}$/.test(authorization) &&
      timingSafeEqual(grant.hash, digest(authorization.slice(7)));
  };

  /** The invitation deadline no longer applies once a client is connected. */
  const setStreaming = (active: boolean): void => {
    if (grant) grant.until = active ? Infinity : now() + RECONNECT_MS;
  };

  /** Only the trusted application window may read this snapshot. */
  const status = () => {
    expire();
    return {
      passcode: code, expiresAt: code ? deadline : undefined,
      peer: grant?.peer, streaming: grant?.until === Infinity
    };
  };
  return { renew, revoke, claim, allows, status, setStreaming };
};
