/** Bounded, single-viewer HTTP transport for the browser display. */
import { createServer, type IncomingMessage, type ServerResponse, type Server } from "node:http";
import { once } from "node:events";
import type { DisplayFrame, DisplayLayout, DisplayMessage } from "../../shared/browserDisplay";
import {
  DISPLAY_PATH, DISPLAY_PORT, HEARTBEAT_MS, RECONNECT_MS, STALE_MS
} from "../../shared/browserDisplay.ts";
import { acceptsPeer, loopback, type DisplayNetwork } from "./network.ts";
import { createSession } from "./session.ts";

type DisplayServerOptions = {
  network?: DisplayNetwork;
  port?: number;
  page: Map<string, { mime: string; bytes: Buffer }>;
  images: Map<string, Buffer>;
  view: DisplayLayout;
  acquire: (publish: (frame: DisplayFrame) => void) => Promise<boolean>;
  release: () => void;
  signal: AbortSignal;
};

const policy = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "img-src blob:", "connect-src 'self'", "frame-ancestors 'none'",
  "base-uri 'none'", "form-action 'none'"
].join("; ");

/** Only tiny, same-origin JSON requests are needed by this viewer. */
const readBody = async (request: IncomingMessage): Promise<Record<string, unknown>> => {
  let body = "";
  request.setEncoding("utf8");
  for await (const part of request) {
    body += part;
    if (body.length > 512) throw new Error("invalid request");
  }
  const value: unknown = JSON.parse(body);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid body");
  return value as Record<string, unknown>;
};

/** Bind all requested listeners before publishing an invitation or accepting requests. */
export const startDisplayServer = async (options: DisplayServerOptions) => {
  const { signal, network, page, view, images } = options;
  const session = createSession();
  const servers: Server[] = [];
  const urls: string[] = [];
  let stream: ServerResponse | undefined;
  let pending: ServerResponse | undefined;
  let latest: string | undefined;
  let queued: string | undefined;
  let blockedSince = 0;
  let lastAck = 0;
  let owner: symbol | undefined;
  let ready = false;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let port = options.port ?? DISPLAY_PORT;

  /** A slow receiver can retain at most one pending state, never an event history. */
  const send = (line: string): void => {
    if (!stream) return;
    if (blockedSince) {
      queued = line;
      return;
    }
    if (!stream.write(line)) blockedSince = Date.now();
  };

  /** NDJSON allows the fetch client to authenticate without URL credentials. */
  const encode = (message: DisplayMessage) => JSON.stringify(message) + "\n";

  /** Withdraw an old grant before processing any further input or requests. */
  const revoke = (renew = false): void => {
    if (renew) session.renew();
    else session.revoke();
    const active = stream;
    stream = undefined;
    pending?.destroy();
    pending = undefined;
    active?.end(encode({ type: "end" }));
    if (owner) options.release();
    owner = undefined;
    latest = queued = undefined;
    blockedSince = 0;
  };

  /** Keep credentials in memory only while an authorized page is using them. */
  const tick = (): void => {
    if (!session.status().peer && owner) revoke();
    if (!stream) return;
    // A disconnected network can leave TCP writable long after the viewer disappeared.
    if (Date.now() - lastAck >= RECONNECT_MS) {
      revoke();
      return;
    }
    if (blockedSince) {
      if (Date.now() - blockedSince > STALE_MS) stream.destroy();
    } else send(encode({ type: "ping" }));
  };

  /** Attach or resume one receiver. A cancelled async input start cannot reopen a session. */
  const connect = async (response: ServerResponse): Promise<void> => {
    if (stream || pending) {
      response.writeHead(409).end();
      return;
    }
    pending = response;
    if (!owner) {
      const ticket = Symbol();
      owner = ticket;
      const ok = await options.acquire(frame => {
        if (owner !== ticket) return;
        latest = encode({ type: "frame", frame });
        send(latest);
      }).catch(() => false);
      if (pending !== response) return;
      if (!ok) {
        pending = undefined;
        response.writeHead(503).end();
        revoke();
        return;
      }
    }
    pending = undefined;
    if (!session.status().peer) {
      response.writeHead(401).end();
      revoke();
      return;
    }
    if (response.destroyed) {
      session.setStreaming(false);
      return;
    }
    session.setStreaming(true);
    lastAck = Date.now();
    stream = response;
    response.once("close", () => {
      if (stream !== response) return;
      stream = undefined;
      queued = undefined;
      blockedSince = 0;
      session.setStreaming(false);
    });
    response.on("drain", () => {
      if (stream !== response) return;
      blockedSince = 0;
      const next = queued;
      queued = undefined;
      if (next) send(next);
    });
    response.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8" });
    send(encode({ type: "layout", layout: view }));
    if (latest) send(latest);
  };

  /** Authenticate every sensitive request; the page itself contains no user content. */
  const handle = async (
    req: IncomingMessage, res: ServerResponse, net: DisplayNetwork, host: string
  ): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Security-Policy", policy);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    const peer = req.socket.remoteAddress ?? "";
    const path = req.url ?? "";
    if (!ready || req.headers.host !== host || !acceptsPeer(net, peer)) {
      res.writeHead(403).end();
      return;
    }
    const file = page.get(path);
    if (req.method === "GET" && file) {
      res.writeHead(200, { "Content-Type": file.mime }).end(file.bytes);
      return;
    }
    if (req.method !== "POST" || req.headers.origin !== "http://" + host ||
        req.headers["content-type"] !== "application/json" ||
        Number(req.headers["content-length"]) > 512) {
      res.writeHead(403).end();
      return;
    }
    const body = await readBody(req);
    if (!ready) {
      res.destroy();
      return;
    }
    if (path === "/kemo/api/session") {
      const result = session.claim(peer, body.passcode);
      res.writeHead(result.status, { "Content-Type": "application/json" });
      res.end(result.status === 200 ? JSON.stringify({ token: result.token }) : "");
      return;
    }
    if (!session.allows(peer, req.headers.authorization)) {
      res.writeHead(401).end();
      return;
    }
    if (path === "/kemo/api/view") {
      if (body.ack !== true) return connect(res);
      if (stream) lastAck = Date.now();
      res.writeHead(stream ? 204 : 409).end();
      return;
    }
    if (path === "/kemo/api/asset" && typeof body.id === "string") {
      const data = images.get(body.id);
      if (data) {
        res.writeHead(200, { "Content-Type": "image/png" }).end(data);
        return;
      }
    }
    res.writeHead(404).end();
  };

  /** Stop accepting new requests before force-closing long-lived responses. */
  const close = (): void => {
    ready = false;
    clearInterval(heartbeat);
    revoke();
    for (const server of servers) {
      server.close();
      server.closeAllConnections();
    }
    signal.removeEventListener("abort", close);
  };

  signal.throwIfAborted();
  signal.addEventListener("abort", close, { once: true });
  try {
    for (const net of network ? [loopback, network] : [loopback]) {
      signal.throwIfAborted();
      const name = net === loopback ? "localhost" : net.address;
      const server = createServer({
        maxHeaderSize: 4096, headersTimeout: 5000, requestTimeout: 8000,
        connectionsCheckingInterval: 1000, keepAliveTimeout: 3000
      }, (req, res) => {
        void handle(req, res, net, name + ":" + port).catch(() => {
          if (!res.headersSent) res.writeHead(400).end();
          else res.destroy();
        });
      });
      servers.push(server);
      server.maxConnections = 24;
      server.listen({ host: net.address, port, exclusive: true, signal });
      await once(server, "listening", { signal });
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("listen failed");
      port = address.port;
      urls.push("http://" + name + ":" + port + DISPLAY_PATH);
    }
    signal.throwIfAborted();
    session.renew();
    ready = true;
    heartbeat = setInterval(tick, HEARTBEAT_MS);
  } catch (error) {
    close();
    throw error;
  }

  /** Explicit renewal invalidates both an unused invitation and a live viewer. */
  const renew = (): void => {
    if (!ready) return;
    revoke(true);
  };
  return { urls, status: session.status, renew, close };
};
