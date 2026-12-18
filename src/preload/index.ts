import {
  contextBridge,
  ipcRenderer,
  webUtils,
  type IpcRendererEvent
} from "electron";
import type {
  AppApi,
  AppInfo,
  DisplayStatus,
  InputStartResult,
  AppSettings,
  ConfigData,
  ImageListItem,
  LayoutExportResult,
  LayoutImportResult,
  ImageSaveResult,
  StyleRegistration,
  KeyboardLockState
} from "@shared/app-api";
import type { KeyStyle } from "@shared/keyStyles";
import type { LayoutData, LayoutItemImage } from "@shared/types";
import type { VisualizerInputEvent } from "@shared/input";
// Bundle the SDK bridge into the sandboxed preload; this does not send reports.
import "@sentry/electron/preload";

/**
 * Invokes an allowlisted Electron IPC channel.
 */
const invoke = async <T>(event: string, payload?: unknown): Promise<T> => {
  return (await ipcRenderer.invoke(event, payload)) as T;
};

/**
 * Registers an IPC listener without exposing the raw IpcRendererEvent.
 */
const onPayload = <T>(event: string, callback: (payload: T) => void): (() => void) => {
  /** この画面で登録した購読だけを解除できるようにする。 */
  const listener = (_: IpcRendererEvent, payload: T) => callback(payload);
  ipcRenderer.on(event, listener);
  return () => ipcRenderer.removeListener(event, listener);
};

contextBridge.exposeInMainWorld("kemosikaApi", {
  guardEditorClose: enabled => invoke<void>("editor:guard-close", enabled),
  confirmEditorClose: allow => invoke<void>("editor:confirm-close", allow),
  onEditorCloseRequest: listener => {
    const handle = () => listener();
    ipcRenderer.on("editor:request-close", handle);
    return () => ipcRenderer.removeListener("editor:request-close", handle);
  },
  getAppInfo: async () => await invoke<AppInfo>("app:get-info"),
  openRepository: async () => await invoke<void>("app:open-repository"),
  getAppSettings: async () => await invoke<AppSettings>("settings:get"),
  setErrorReportingEnabled: async (enabled) =>
    await invoke<AppSettings>("settings:set-error-reporting", enabled),
  onAppSettingsChanged: (callback) => {
    const listener = (_: IpcRendererEvent, settings: AppSettings) => callback(settings);
    ipcRenderer.on("settings:changed", listener);
    return () => ipcRenderer.removeListener("settings:changed", listener);
  },
  startBrowserDisplay: (options) => invoke<DisplayStatus>("browser-display:start", options),
  getBrowserDisplay: () => invoke<DisplayStatus>("browser-display:status"),
  renewBrowserPasscode: () => invoke<DisplayStatus>("browser-display:renew-passcode"),
  stopBrowserDisplay: () => invoke<DisplayStatus>("browser-display:stop"),
  startInputHook: () => invoke<InputStartResult>("uiohook:start"),
  stopInputHook: async () => await invoke<boolean>("uiohook:stop"),
  listStyles: () => invoke<KeyStyle[]>("style:list"),
  createPressed: id => invoke<LayoutItemImage>("style:create-pressed", id),
  previewPressed: id => invoke<string>("style:preview-pressed", id),
  saveStyle: input => invoke<StyleRegistration>("style:save", input),
  importStyle: input => invoke<StyleRegistration>("style:import", input),
  exportStyle: id => invoke<LayoutExportResult>("style:export", id),
  getConfig: async () => await invoke<ConfigData>("config:get"),
  setConfig: async (data) => await invoke<ConfigData>("config:set", data),
  getLayouts: async () => await invoke<LayoutData[]>("layout:get-all"),
  saveLayout: async (layout) =>
    await invoke<ConfigData>("layout:save", layout),
  deleteLayout: async (id) =>
    await invoke<ConfigData>("layout:delete", id),
  exportLayout: async (input) =>
    await invoke<LayoutExportResult>("layout:export", input),
  selectLayoutImportDirectory: async () =>
    await invoke<LayoutImportResult>("layout:import-select-directory"),
  importLayoutFromPath: async (input) =>
    await invoke<LayoutImportResult>("layout:import-from-path", input),
  importLayoutArchive: async (input) =>
    await invoke<LayoutImportResult>("layout:import-archive", input),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  saveImageBuffer: async (input) =>
    await invoke<ImageSaveResult>("image:save-buffer", input),
  deleteImage: async (id) =>
    await invoke<ConfigData>("image:delete", id),
  listImages: async () => await invoke<ImageListItem[]>("image:list"),
  listFonts: async () => await invoke<string[]>("font:list"),
  getKeyboardLockState: async () =>
    await invoke<KeyboardLockState>("keyboard:get-lock-state"),
  startVisualizer: async (options) =>
    await invoke<InputStartResult>("visualizer:start", options),
  closeVisualizer: async () => await invoke<boolean>("visualizer:close"),
  onInput: (callback) => onPayload<VisualizerInputEvent>("input", callback),
  onKeyboardLockState: (callback) =>
    onPayload("keyboard-lock-state", callback),
  onVisualizerLayout: callback => onPayload<LayoutData>("visualizer:layout", callback),
  onVisualizerStart: (callback) => onPayload("visualizer:start", callback),
  onVisualizerClose: (callback) => onPayload("visualizer:close", callback)
} satisfies AppApi);

contextBridge.exposeInMainWorld("openUrl", (e: Event, url: string) => {
  e.preventDefault();
  ipcRenderer.send("open-url", { data: url });
});

contextBridge.exposeInMainWorld("removeLoading", () => {
  removeLoading();
});

function domReady(
  condition: DocumentReadyState[] = ["complete", "interactive"]
) {
  return new Promise((resolve) => {
    if (condition.includes(document.readyState)) {
      resolve(true);
    } else {
      document.addEventListener("readystatechange", () => {
        if (condition.includes(document.readyState)) {
          resolve(true);
        }
      });
    }
  });
}

const safeDOM = {
  append(parent: HTMLElement, child: HTMLElement) {
    if (!Array.from(parent.children).find((e) => e === child)) {
      parent.appendChild(child);
    }
  },
  remove(parent: HTMLElement, child: HTMLElement) {
    if (Array.from(parent.children).find((e) => e === child)) {
      parent.removeChild(child);
    }
  }
};

/**
 * https://tobiasahlin.com/spinkit
 * https://connoratherton.com/loaders
 * https://projects.lukehaas.me/css-loaders
 * https://matejkustec.github.io/SpinThatShit
 */
function useLoading() {
  const className = `loaders-css__square-spin`;
  const styleContent = `
@keyframes square-spin {
  25% { transform: perspective(100px) rotateX(180deg) rotateY(0); }
  50% { transform: perspective(100px) rotateX(180deg) rotateY(180deg); }
  75% { transform: perspective(100px) rotateX(0) rotateY(180deg); }
  100% { transform: perspective(100px) rotateX(0) rotateY(0); }
}
.${className} > div {
  animation-fill-mode: both;
  width: 50px;
  height: 50px;
  background: rgba(255,255,255,0.5);
  animation: square-spin 3s 0s cubic-bezier(0.09, 0.57, 0.49, 0.9) infinite;
}
.app-loading-wrap {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  z-index: 9;
}
    `;
  const oStyle = document.createElement("style");
  const oDiv = document.createElement("div");

  oStyle.id = "app-loading-style";
  oStyle.innerHTML = styleContent;
  oDiv.className = "app-loading-wrap";
  oDiv.innerHTML = `<div class="${className}"><div></div></div>`;

  return {
    appendLoading() {
      safeDOM.append(document.head, oStyle);
      safeDOM.append(document.body, oDiv);
    },
    removeLoading() {
      safeDOM.remove(document.head, oStyle);
      safeDOM.remove(document.body, oDiv);
    }
  };
}

const { appendLoading, removeLoading } = useLoading();
domReady().then(appendLoading);
