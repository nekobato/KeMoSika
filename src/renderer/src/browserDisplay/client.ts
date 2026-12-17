/** Browser-only, same-origin transport. No credentials in navigation or storage. */
import type { DisplayFrame, DisplayMessage } from "../../../shared/browserDisplay";

/** Keep a tap visible for one 30 fps frame even when press and release arrive together. */
export const createFramePresenter = (display: (frame: DisplayFrame) => void, signal: AbortSignal) => {
  const minimum = 1000 / 30;
  const until = new Map<number, number>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });

  /** Only defer the release of a short tap. Motion and held keys update immediately. */
  const present = (frame: DisplayFrame): void => {
    if (signal.aborted) return;
    clearTimeout(timer);
    const now = performance.now();
    for (const index of frame.lit) {
      if (!until.has(index)) until.set(index, now + minimum);
    }
    let releaseAt = Infinity;
    const visible = new Set(frame.lit);
    for (const [index, deadline] of until) {
      if (visible.has(index)) continue;
      if (now >= deadline) until.delete(index);
      else {
        visible.add(index);
        releaseAt = Math.min(releaseAt, deadline);
      }
    }
    if (releaseAt === Infinity) display(frame);
    else {
      display({ ...frame, lit: [...visible] });
      timer = setTimeout(() => present(frame), Math.ceil(releaseAt - now));
    }
  };
  return present;
};

/** All API calls use JSON and refuse redirects, including during authentication. */
export const request = (
  route: "view" | "session" | "asset", data: Record<string, string | boolean>,
  signal: AbortSignal, token?: string
) => fetch("/kemo/api/" + route, {
  method: "POST", mode: "same-origin", credentials: "omit", redirect: "error",
  signal, cache: "no-store", body: JSON.stringify(data),
  headers: {
    "Content-Type": "application/json",
    ...(token ? { Authorization: "Bearer " + token } : {})
  }
});

/** Decode UTF-8 and NDJSON across arbitrary packet boundaries. */
export const readMessages = async (
  body: ReadableStream<Uint8Array>, receive: (message: DisplayMessage) => void
): Promise<void> => {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return;
      const lines = (buffer + decoder.decode(value, { stream: true })).split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const message: DisplayMessage = JSON.parse(line);
        receive(message);
        if (message.type === "end") return;
      }
    }
  } finally {
    reader.releaseLock();
  }
};

/** Fetch a bounded number of authenticated images concurrently. */
export const loadImages = async (
  ids: string[], token: string, signal: AbortSignal, images: Map<string, string>
): Promise<void> => {
  const queue = [...ids];
  /** Each worker writes only to this connection's temporary asset map. */
  const load = async (): Promise<void> => {
    while (queue.length) {
      const id = queue.pop()!;
      const response = await request("asset", { id }, signal, token);
      if (!response.ok) throw new Error("asset");
      const blob = await response.blob();
      signal.throwIfAborted();
      images.set(id, URL.createObjectURL(blob));
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, load));
};
