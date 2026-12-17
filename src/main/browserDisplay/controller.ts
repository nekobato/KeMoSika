/** Trusted application control plane for browser display sessions. */
import type { DisplayStart, DisplayStatus, InputStartResult, KeyboardLockState } from "../../shared/app-api";
import type { VisualizerInputEvent } from "../../shared/input";
import { builtInLayouts } from "../../renderer/src/constants/defaultLayouts";
import { getStore } from "../store";
import { parseId, parseLayoutData } from "../validation";
import { displayNetworks } from "./network";
import { loadDisplayPage, prepareImages } from "./assets";
import { createProjector, projectLayout } from "./projectView";
import { startDisplayServer } from "./server";

type Driver = {
  acquire: () => Promise<InputStartResult>;
  release: () => void;
  permitted: () => boolean;
  locks: () => KeyboardLockState;
};

/** Reject unknown origins, invalid layout selectors and wildcard addresses. */
const parseStart = (value: unknown): DisplayStart => {
  if (!value || typeof value !== "object" ||
      !("source" in value) || !("layoutId" in value) ||
      (value.source !== "builtin" && value.source !== "user")) throw new Error("invalid layout");
  const address = "address" in value ? value.address : undefined;
  if (address !== undefined && (typeof address !== "string" || !address)) throw new Error("invalid address");
  return { source: value.source, layoutId: parseId(value.layoutId), address };
};

/** Own one setup, including its in-flight image work and input acquisition. */
export const createBrowserDisplay = (driver: Driver) => {
  let setup: AbortController | undefined;
  let server: Awaited<ReturnType<typeof startDisplayServer>> | undefined;
  let selection: DisplayStart | undefined;
  let description: Pick<NonNullable<DisplayStatus["active"]>, "layoutName" | "width" | "height">;
  let projector: ReturnType<typeof createProjector> | undefined;
  let monitor: ReturnType<typeof setInterval> | undefined;
  let sources: Map<string, string> | undefined;
  let error: string | undefined;

  /** This snapshot is available only from the editor's main frame. */
  const status = (): DisplayStatus => ({
    networks: server ? [] : displayNetworks().map(({ name, address }) => ({ name, address })),
    active: server && { ...description, urls: server.urls, ...server.status() },
    error
  });

  /** Abort before dropping references, even during setup or a slow permission check. */
  const stop = (reason?: string): void => {
    error = reason;
    clearInterval(monitor);
    setup?.abort();
    setup = server = selection = sources = undefined;
  };

  /** Resolve the exact saved selection once. Do not follow editor selection changes. */
  const start = async (payload: unknown): Promise<DisplayStatus> => {
    if (setup) return status();
    const current = new AbortController();
    const { signal } = current;
    setup = current;
    error = undefined;
    let failure = "レイアウトを読み込めません。選択し直してください。";
    try {
      selection = parseStart(payload);
      const { layoutId, source, address } = selection;
      const config = getStore();
      const candidates = source === "builtin" ? builtInLayouts : config.layouts;
      const layout = parseLayoutData(candidates.find(item => item.id === layoutId));
      failure = "レイアウトが大きすぎます。部品数やラベルの長さを減らしてください。";
      if (layout.keys.length > 4096) throw new Error("too many items");
      const projected = projectLayout(layout);
      if (Buffer.byteLength(JSON.stringify(projected.view)) > 2 * 1024 * 1024) {
        throw new Error("layout budget");
      }
      sources = projected.sources;
      description = { layoutName: layout.name, width: layout.width, height: layout.height };
      failure = "接続先を確認できません。ネットワークを選び直してください。";
      const network = displayNetworks().find(item => item.address === address);
      if (address && !network) throw new Error("interface unavailable");

      failure = "表示用のファイルを読み込めません。アプリを再起動してください。";
      const page = await loadDisplayPage();
      signal.throwIfAborted();
      failure = "画像を準備できません。使用中の画像の形式やサイズを確認してください。";
      const images = await prepareImages(projected.sources, config.images, signal);
      signal.throwIfAborted();
      failure = "待ち受けを開始できません。ネットワークとポートの使用状況を確認してください。";
      const opened = await startDisplayServer({
        signal, network, page, images, view: projected.view,
        acquire: async publish => {
          const result = await driver.acquire();
          if (signal.aborted) return false;
          if (!result.started) {
            if (result.reason !== "cancelled") {
              error = result.reason === "permission"
                ? "入力の取得が許可されていません。アクセシビリティ設定を確認してください。"
                : "入力の取得に失敗しました。パスコードを再発行して接続し直してください。";
            }
            return false;
          }
          projector = createProjector(layout, projected.buttons, driver.locks, publish);
          return true;
        },
        release: () => {
          projector?.dispose();
          projector = undefined;
          driver.release();
        }
      });
      signal.throwIfAborted();
      server = opened;
      monitor = setInterval(() => {
        if (network && !displayNetworks().some(item =>
          item.name === network.name && item.address === address && item.netmask === network.netmask)) {
          stop("ネットワークが変わりました。接続先を選び直してください。");
        } else if (projector && !driver.permitted()) {
          stop("入力の取得が許可されていません。アクセシビリティ設定を確認してください。");
        }
      }, 1000);
    } catch (cause) {
      if (setup === current) {
        stop((cause as NodeJS.ErrnoException)?.code === "EADDRINUSE"
          ? "ポートが使用中です。ほかのブラウザ表示を終了してからお試しください。"
          : failure);
      }
    }
    return status();
  };

  /** Revoke all prior access before showing a replacement code. */
  const renew = (): DisplayStatus => {
    if (server) {
      server.renew();
      error = undefined;
    }
    return status();
  };

  /** Drop the snapshot immediately on deletion, including during image preparation. */
  const removed = (kind: "image" | "layout", id: string): void => {
    if (kind === "image" ? sources?.has(id) : selection?.source === "user" && selection.layoutId === id) {
      stop("使用中の項目が削除されました。レイアウトを選び直してください。");
    }
  };

  return {
    start, status, stop, renew, removed,
    input: (event: VisualizerInputEvent) => projector?.input(event)
  };
};
