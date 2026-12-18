import type { LayoutData, LayoutItemImage } from "./types";
import type { KeyStyle } from "./keyStyles";
import type { VisualizerInputEvent } from "./input";

export type AppSettings = {
  errorReportingEnabled: boolean;
};

export type AppInfo = {
  version: string;
  repositoryUrl: string;
};

export type ConfigData = {
  layouts: LayoutData[];
  images: LayoutItemImage[];
};

export type StyleCreation = { style: KeyStyle; automatic: boolean };
export type StyleImport = { fileName: string; buffer: ArrayBuffer; name?: string };
export type StyleRegistration =
  | { kind: "saved"; style: KeyStyle; images: LayoutItemImage[] }
  | { kind: "conflict"; style: KeyStyle; preview?: Record<string, string> };

export type ImageSaveBufferInput = {
  label?: string;
  buffer: ArrayBuffer | Uint8Array;
};

export type ImageSaveResult = {
  id: string;
  fileName: string;
};

export type ImageListItem = LayoutItemImage & {
  path: string;
};

export type LayoutExportInput = {
  layoutId: string;
};

export type LayoutExportResult = {
  canceled: boolean;
  filePath?: string;
  imageCount?: number;
};

export type LayoutImportPathInput = {
  path: string;
};

export type LayoutImportArchiveInput = {
  buffer: ArrayBuffer | Uint8Array;
  fileName: string;
};

export type LayoutImportResult = {
  canceled: boolean;
  layoutId?: string;
  layoutName?: string;
  imageCount?: number;
};

export type VisualizerStartOptions = {
  layoutId: string;
  size: {
    width: number;
    height: number;
  };
};

export type KeyboardLockState = {
  capsLock: boolean;
  numLock: boolean;
  scrollLock: boolean;
  /** Monotonically increases whenever the main-process snapshot changes. */
  revision: number;
};

export type InputEventListener = (event: VisualizerInputEvent) => void;

export type VisualizerStartListener = (
  options: VisualizerStartOptions & { layout?: LayoutData }
) => void;

export type VoidEventListener = () => void;

export type KeyboardLockStateListener = (
  state: KeyboardLockState
) => void;

export type InputStartResult =
  | { started: true }
  | { started: false; reason: "permission" | "error" | "cancelled" };

export type DisplayStart = {
  source: "user" | "builtin";
  layoutId: string;
  address?: string;
};

export type DisplayStatus = {
  networks: { name: string; address: string }[];
  error?: string;
  active?: {
    layoutName: string;
    width: number;
    height: number;
    urls: string[];
    passcode?: string;
    expiresAt?: number;
    peer?: string;
    streaming: boolean;
  };
};

export type AppApi = {
  listStyles: () => Promise<KeyStyle[]>;
  createPressed: (imageId: string) => Promise<LayoutItemImage>;
  previewPressed: (imageId: string) => Promise<string>;
  saveStyle: (input: StyleCreation) => Promise<StyleRegistration>;
  importStyle: (input: StyleImport) => Promise<StyleRegistration>;
  exportStyle: (id: string) => Promise<LayoutExportResult>;
  /** 編集中の窓を閉じる前に保存の完了を待つ。 */
  guardEditorClose: (enabled: boolean) => Promise<void>;
  onEditorCloseRequest: (listener: () => void) => () => void;
  confirmEditorClose: (allow: boolean) => Promise<void>;
  startBrowserDisplay: (options: DisplayStart) => Promise<DisplayStatus>;
  getBrowserDisplay: () => Promise<DisplayStatus>;
  renewBrowserPasscode: () => Promise<DisplayStatus>;
  stopBrowserDisplay: () => Promise<DisplayStatus>;
  getAppInfo: () => Promise<AppInfo>;
  openRepository: () => Promise<void>;
  getAppSettings: () => Promise<AppSettings>;
  setErrorReportingEnabled: (enabled: boolean) => Promise<AppSettings>;
  onAppSettingsChanged: (listener: (settings: AppSettings) => void) => () => void;
  startInputHook: () => Promise<InputStartResult>;
  stopInputHook: () => Promise<boolean>;
  getConfig: () => Promise<ConfigData>;
  setConfig: (data: ConfigData) => Promise<ConfigData>;
  getLayouts: () => Promise<LayoutData[]>;
  saveLayout: (layout: LayoutData) => Promise<ConfigData>;
  deleteLayout: (id: string) => Promise<ConfigData>;
  exportLayout: (input: LayoutExportInput) => Promise<LayoutExportResult>;
  selectLayoutImportDirectory: () => Promise<LayoutImportResult>;
  importLayoutFromPath: (
    input: LayoutImportPathInput
  ) => Promise<LayoutImportResult>;
  importLayoutArchive: (
    input: LayoutImportArchiveInput
  ) => Promise<LayoutImportResult>;
  getPathForFile: (file: File) => string;
  saveImageBuffer: (input: ImageSaveBufferInput) => Promise<ImageSaveResult>;
  deleteImage: (id: string) => Promise<ConfigData>;
  listImages: () => Promise<ImageListItem[]>;
  listFonts: () => Promise<string[]>;
  getKeyboardLockState: () => Promise<KeyboardLockState>;
  startVisualizer: (options: VisualizerStartOptions) => Promise<InputStartResult>;
  closeVisualizer: () => Promise<boolean>;
  onInput: (listener: InputEventListener) => () => void;
  onKeyboardLockState: (listener: KeyboardLockStateListener) => () => void;
  onVisualizerLayout: (listener: (layout: LayoutData) => void) => () => void;
  onVisualizerStart: (listener: VisualizerStartListener) => () => void;
  onVisualizerClose: (listener: VoidEventListener) => () => void;
  resetPreviewData?: () => Promise<ConfigData>;
};
