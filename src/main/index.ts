import {
  BrowserWindow,
  app,
  globalShortcut,
  type MenuItem,
  type MenuItemConstructorOptions,
  type IpcMainInvokeEvent,
  ipcMain,
  Menu,
  systemPreferences,
  dialog,
  shell
} from "electron";
import { EventType, UiohookKey, uIOhook } from "uiohook-napi";
import * as store from "./store";
import { previewPressed, createPressed, saveStyle, importStyle, exportStyle } from "./style-library";
import { initSentry } from "./utils/sentry";
import { getAppSettings, setErrorReportingEnabled } from "./settings";
import { imageLabel, inputFormat } from "../shared/imageInput.ts";
import { deleteImage, imagePath, saveImageBuffer } from "./utils/image";
import { listSystemFonts } from "./utils/font";
import { nanoid } from "nanoid/non-secure";
import { createEditorWindow } from "./windows/editor-wIndow";
import type { LayoutData } from "../shared/types";
import { hasDecoration } from "./layoutStorage";
import { createVisualizerTarget } from "./visualizerTarget";
import { createVisualizerWindow } from "./windows/visualizer-window";
import { assertAllowedIpcSender } from "./security";
import {
  registerMediaProtocol,
  registerMediaSchemePrivileges
} from "./media-protocol";
import {
  parseErrorReportingEnabled,
  parseConfigData,
  parseId,
  parseImageSaveBufferInput,
  parseLayoutExportInput,
  parseLayoutImportArchiveInput,
  parseLayoutImportPathInput,
  parseLayoutData,
  parseVisualizerStartOptions
} from "./validation";
import {
  createLayoutExportFileName,
  writeLayoutExportArchive
} from "./layout-export";
import {
  prepareLayoutImport,
  readLayoutImportPackageFromArchive,
  readLayoutImportPackageFromPath,
  type LayoutImportPackage
} from "./layout-import";
import type {
  KeyboardLockState,
  LayoutImportResult
} from "@shared/app-api";
import {
  createKeyboardLockStateTracker,
  readKeyboardLockState
} from "./keyboard-lock-state";
import { createMouseButtonNormalizer } from "./mouse-button-normalizer";
import {
  createMacModifierNormalizer,
  normalizeVisualizerInput
} from "./input-normalizer";
import { createInputLifecycle } from "./inputLifecycle";
import { createBrowserDisplay } from "./browserDisplay/controller";
import { DEFAULT_IMAGE_RECORDS } from "../shared/imageAssets.ts";

initSentry();

// 残像防止
app.disableHardwareAcceleration();

let editorWindow: BrowserWindow | null;
let visualizerWindow: BrowserWindow | null;
const visualizerTarget = createVisualizerTarget();

/** 保存が成功した時点で、表示中の別窓だけに反映する。 */
const updateVisualizer = (layout: LayoutData): void => {
  const win = visualizerWindow;
  if (!win || win.isDestroyed() || win.webContents.isDestroyed() || !inputLifecycle.has("visualizer")) return;
  const update = visualizerTarget.saved(layout);
  if (!update) return;
  try {
    if (update.resize) win.setContentSize(Math.ceil(layout.width), Math.ceil(layout.height));
    win.webContents.send("visualizer:layout", update.layout);
  } catch (error) {
    // 別窓が同時に閉じても成功済みの保存を失敗として返さない。
    console.warn("visualizer update failed", error);
  }
};
let quitting = false;
let accessibilityTrusted = process.platform !== "darwin";

const keyboardLockStateTracker = createKeyboardLockStateTracker({
  [UiohookKey.CapsLock]: "capsLock",
  [UiohookKey.NumLock]: "numLock",
  [UiohookKey.ScrollLock]: "scrollLock"
});
const mouseButtonNormalizer = createMouseButtonNormalizer({
  repairRepeatedOtherButtonPresses: process.platform === "darwin"
});
const macModifiers =
  process.platform === "darwin" ? createMacModifierNormalizer() : undefined;
let hasLoggedMouseButtonRepair = false;

/** 入力フックの開始・終了ごとに押下状態をリセットする。 */
const resetInputNormalizers = (): void => {
  mouseButtonNormalizer.reset();
  macModifiers?.reset();
};

const sendKeyboardLockState = (state: KeyboardLockState): void => {
  visualizerWindow?.webContents.send("keyboard-lock-state", state);
};

const synchronizeKeyboardLockState = async (): Promise<KeyboardLockState> => {
  const current = keyboardLockStateTracker.snapshot();
  let values = {
    capsLock: current.capsLock,
    numLock: current.numLock,
    scrollLock: current.scrollLock
  };

  try {
    values = await readKeyboardLockState();
  } catch (error) {
    console.warn("keyboard lock-state probe failed", error);
  }

  const state = keyboardLockStateTracker.reset(values);
  sendKeyboardLockState(state);
  return state;
};

uIOhook.on("input", (event) => {
  const normalization =
    event.type === EventType.EVENT_MOUSE_PRESSED ||
    event.type === EventType.EVENT_MOUSE_RELEASED
      ? mouseButtonNormalizer.normalize(event)
      : { event, repairedRelease: false };

  if (normalization.repairedRelease && !hasLoggedMouseButtonRepair) {
    hasLoggedMouseButtonRepair = true;
    console.warn(
      "Repaired a repeated macOS mouse-button press as a release event."
    );
  }

  if (event.type === EventType.EVENT_KEY_PRESSED) {
    const state = keyboardLockStateTracker.press(event.keycode);
    if (state) sendKeyboardLockState(state);
  } else if (event.type === EventType.EVENT_KEY_RELEASED) {
    keyboardLockStateTracker.release(event.keycode);
  }

  const visualizerInput = normalizeVisualizerInput(normalization.event);
  if (visualizerInput) {
    const input = macModifiers
      ? macModifiers.normalize(visualizerInput)
      : visualizerInput;
    if (inputLifecycle.has("visualizer") || inputLifecycle.has("manual")) {
      visualizerWindow?.webContents.send("input", input);
    }
    browserDisplay.input(input);
  }
});

const ensureAccessibilityPermission = (prompt = false) => {
  if (process.platform !== "darwin") return true;
  accessibilityTrusted = systemPreferences.isTrustedAccessibilityClient(prompt);
  return accessibilityTrusted;
};

/**
 * Registers an IPC handler after validating the renderer origin.
 */
const handleRendererInvoke = <T>(
  channel: string,
  handler: (
    event: IpcMainInvokeEvent,
    payload: unknown
  ) => Promise<T> | T
): void => {
  ipcMain.handle(channel, async (event, payload) => {
    assertAllowedIpcSender(event);
    if ((channel.startsWith("editor:") || channel.startsWith("style:")) &&
        (!editorWindow || event.sender !== editorWindow.webContents ||
         event.senderFrame !== editorWindow.webContents.mainFrame)) {
      throw new Error("編集画面から操作してください。");
    }
    if (channel.startsWith("browser-display:")) {
      // A final poll can arrive after before-quit has withdrawn the editor and server.
      if (quitting) return { networks: [] };
      if (!editorWindow || editorWindow.isDestroyed() ||
          event.sender !== editorWindow.webContents ||
          event.senderFrame !== editorWindow.webContents.mainFrame) {
        throw new Error("ブラウザ表示はメイン画面から操作してください。");
      }
    }
    return await handler(event, payload);
  });
};

/**
 * Persists a validated layout import package without overwriting existing data.
 */
const saveImportedLayoutPackage = (
  sourcePackage: LayoutImportPackage
): LayoutImportResult => {
  const config = store.getStore();
  const preparedImport = prepareLayoutImport({
    sourcePackage,
    existingLayouts: config.layouts || [],
    createId: nanoid
  });
  const savedImageFileNames: string[] = [];

  try {
    const importedImages = preparedImport.images.map((image) => {
      const fileName = saveImageBuffer(image.id, image.data);
      savedImageFileNames.push(fileName);

      return {
        id: image.id,
        fileName
      };
    });

    store.appendImportedLayout(preparedImport.layout, importedImages);
  } catch (error) {
    savedImageFileNames.forEach((fileName) => {
      try {
        deleteImage(fileName);
      } catch {
        // Rollback should keep going even when an image was already absent.
      }
    });
    throw error;
  }

  return {
    canceled: false,
    layoutId: preparedImport.layout.id,
    layoutName: preparedImport.layout.name,
    imageCount: preparedImport.images.length
  };
};

const showAccessibilityDialog = () => {
  const win = visualizerWindow || editorWindow || null;
  const options: Electron.MessageBoxOptions = {
    type: "warning",
    buttons: ["OK"],
    defaultId: 0,
    title: "アクセシビリティ許可が必要です",
    message: "KeMoSika が入力イベントを取得するにはアクセシビリティ権限が必要です。",
    detail:
      "システム設定 > プライバシーとセキュリティ > アクセシビリティ で KeMoSika を許可した後、もう一度お試しください。"
  };
  if (win) void dialog.showMessageBox(win, options);
  else void dialog.showMessageBox(options);
};

function setMenu() {
  const template: (MenuItemConstructorOptions | MenuItem)[] = [
    {
      label: "KeMoSika",
      submenu: [
        {
          role: "about"
        },
        {
          type: "separator"
        },
        {
          role: "close",
          accelerator: "CmdOrCtrl+W"
        },
        {
          role: "quit"
        }
      ]
    },
    {
      label: "Edit",
      role: "editMenu"
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

const inputLifecycle = createInputLifecycle({
  permitted: () => ensureAccessibilityPermission(false),
  prepare: async () => {
    resetInputNormalizers();
    await synchronizeKeyboardLockState();
  },
  start: () => uIOhook.start(),
  stop: () => {
    uIOhook.stop();
    resetInputNormalizers();
  }
});

const browserDisplay = createBrowserDisplay({
  acquire: () => inputLifecycle.acquire("browser"),
  release: () => inputLifecycle.release("browser"),
  permitted: () => ensureAccessibilityPermission(false),
  locks: keyboardLockStateTracker.snapshot
});

let guardClose = false;
let closeRequest: "close" | "quit" | undefined;

/** 保存結果を受け取るまで終了処理と外部表示の停止を遅らせる。 */
const requestEditorClose = (intent: "close" | "quit"): boolean => {
  const win = editorWindow;
  if (!guardClose || !win || win.isDestroyed() || win.webContents.isCrashed()) return false;
  if (!closeRequest) win.webContents.send("editor:request-close");
  if (closeRequest !== "quit") closeRequest = intent;
  return true;
};

/** Browser sharing must end even when the hidden visualizer keeps Electron alive. */
const openEditor = (): BrowserWindow => {
  const win = createEditorWindow();
  win.on("close", event => {
    if (!quitting && requestEditorClose("close")) event.preventDefault();
  });
  win.webContents.on("did-start-navigation", details => {
    if (details.isMainFrame && !details.isSameDocument) {
      guardClose = false;
      closeRequest = undefined;
    }
  });
  win.once("closed", () => {
    guardClose = false;
    closeRequest = undefined;
    browserDisplay.stop();
    inputLifecycle.release("manual");
    if (editorWindow === win) editorWindow = null;
  });
  return win;
};

registerMediaSchemePrivileges();

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (!quitting && !editorWindow) {
    editorWindow = openEditor();
  }
});

app.on("before-quit", event => {
  if (requestEditorClose("quit")) {
    event.preventDefault();
    return;
  }
  quitting = true;
  browserDisplay.stop();
  inputLifecycle.shutdown();
  globalShortcut.unregisterAll();
  editorWindow?.removeAllListeners();
  visualizerWindow?.removeAllListeners();
  editorWindow = null;
  visualizerWindow = null;
});

app
  .whenReady()
  .then(() => {
    // macOS での入力フック用に早めに権限ダイアログを表示
    ensureAccessibilityPermission(true);
  })
  .then(setMenu)
  .then(() => {
    registerMediaProtocol(store.getImages);

    handleRendererInvoke("browser-display:start", (_, payload) => browserDisplay.start(payload));
    handleRendererInvoke("browser-display:status", () => browserDisplay.status());
    handleRendererInvoke("browser-display:renew-passcode", () => browserDisplay.renew());
    handleRendererInvoke("browser-display:stop", () => {
      browserDisplay.stop();
      return browserDisplay.status();
    });

    handleRendererInvoke("uiohook:start", async () => {
      const result = await inputLifecycle.acquire("manual");
      if (!result.started && result.reason === "permission") showAccessibilityDialog();
      return result;
    });

    handleRendererInvoke("uiohook:stop", () => {
      inputLifecycle.release("manual");
      return true;
    });

    handleRendererInvoke("editor:guard-close", (_event, value) => {
      guardClose = value === true;
    });
    handleRendererInvoke("editor:confirm-close", (_event, allow) => {
      const intent = closeRequest;
      closeRequest = undefined;
      if (allow !== true || !intent) return;
      guardClose = false;
      if (intent === "quit") app.quit();
      else editorWindow?.close();
    });

    handleRendererInvoke("config:get", async () => {
      return store.getStore();
    });

    handleRendererInvoke("app:get-info", () => ({
      version: app.getVersion(),
      repositoryUrl: "https://github.com/nekobato/KeMoSika"
    }));

    handleRendererInvoke("app:open-repository", () =>
      shell.openExternal("https://github.com/nekobato/KeMoSika")
    );

    handleRendererInvoke("settings:get", () => getAppSettings());

    handleRendererInvoke("settings:set-error-reporting", (_, payload) => {
      const enabled = parseErrorReportingEnabled(payload);
      const settings = setErrorReportingEnabled(enabled);
      try {
        initSentry();
      } catch (error) {
        console.error("不具合の報告機能を開始できませんでした。", error);
      }
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed()) win.webContents.send("settings:changed", settings);
      }
      return settings;
    });

    handleRendererInvoke("config:set", async (_, data) => {
      const config = parseConfigData(data);
      const previous = store.getStore();
      if (previous.layouts.some(item => hasDecoration(item) && !config.layouts.some(next =>
        next.id === item.id && hasDecoration(next)))) {
        throw new Error("飾りを含むレイアウトは一括設定で削除できません。対応エディタで編集してください。");
      }
      const saved = store.setStore(config);
      for (const item of previous.layouts) {
        if (!saved.layouts.some(next => next.id === item.id)) browserDisplay.removed("layout", item.id);
      }
      for (const item of previous.images) {
        if (!saved.images.some(next => next.id === item.id)) browserDisplay.removed("image", item.id);
      }
      saved.layouts.forEach(updateVisualizer);
      return saved;
    });

    handleRendererInvoke("layout:get-all", async () => {
      return store.getStore().layouts || [];
    });

    // save, update
    handleRendererInvoke("layout:save", async (_, payload) => {
      const layout = parseLayoutData(payload);
      store.setLayout(layout);
      updateVisualizer(layout);
      return store.getStore();
    });

    handleRendererInvoke("layout:delete", async (_, payload) => {
      const id = parseId(payload);
      store.deleteLayout(id);
      browserDisplay.removed("layout", id);
      return store.getStore();
    });

    handleRendererInvoke("layout:export", async (_, payload) => {
      const input = parseLayoutExportInput(payload);
      const layout = store
        .getStore()
        .layouts.find((item) => item.id === input.layoutId);

      if (!layout) {
        throw new Error("レイアウトが見つかりません。ホームで対象を選び直してください。");
      }

      const saveDialogOptions = {
        title: "レイアウトをエクスポート",
        buttonLabel: "エクスポート",
        defaultPath: createLayoutExportFileName(layout.name),
        filters: [
          { name: "KeMoSika Layout", extensions: ["kemosika-layout"] },
          { name: "ZIP Archive", extensions: ["zip"] }
        ]
      };
      const saveResult = editorWindow
        ? await dialog.showSaveDialog(editorWindow, saveDialogOptions)
        : await dialog.showSaveDialog(saveDialogOptions);

      if (saveResult.canceled || !saveResult.filePath) {
        return { canceled: true };
      }

      const archiveResult = await writeLayoutExportArchive({
        layout,
        images: store.getStore().images || [],
        imageDirectory: imagePath,
        outputPath: saveResult.filePath
      });

      return {
        canceled: false,
        filePath: archiveResult.filePath,
        imageCount: archiveResult.imageCount
      };
    });

    handleRendererInvoke("layout:import-select-directory", async () => {
      const openDialogOptions: Electron.OpenDialogOptions = {
        title: "レイアウトをインポート",
        buttonLabel: "インポート",
        properties: ["openDirectory"]
      };
      const openResult = editorWindow
        ? await dialog.showOpenDialog(editorWindow, openDialogOptions)
        : await dialog.showOpenDialog(openDialogOptions);

      if (openResult.canceled || !openResult.filePaths[0]) {
        return { canceled: true };
      }

      const sourcePackage = await readLayoutImportPackageFromPath(
        openResult.filePaths[0]
      );
      return saveImportedLayoutPackage(sourcePackage);
    });

    handleRendererInvoke("layout:import-from-path", async (_, payload) => {
      const input = parseLayoutImportPathInput(payload);
      const sourcePackage = await readLayoutImportPackageFromPath(input.path);
      return saveImportedLayoutPackage(sourcePackage);
    });

    handleRendererInvoke("layout:import-archive", async (_, payload) => {
      const input = parseLayoutImportArchiveInput(payload);
      const sourcePackage = readLayoutImportPackageFromArchive(
        input.buffer,
        input.fileName
      );
      return saveImportedLayoutPackage(sourcePackage);
    });

    handleRendererInvoke("style:list", () => store.getStyles());
    handleRendererInvoke("style:preview-pressed", (_, id) => previewPressed(id));
    handleRendererInvoke("style:create-pressed", (_, id) => createPressed(id));
    handleRendererInvoke("style:save", (_, payload) => saveStyle(payload));
    handleRendererInvoke("style:import", (_, payload) => importStyle(payload));
    handleRendererInvoke("style:export", (_, id) => {
      if (!editorWindow) throw new Error("編集画面を開いてから書き出してください。");
      return exportStyle(editorWindow, id);
    });

    handleRendererInvoke("image:save-buffer", async (_, payload) => {
      const data = parseImageSaveBufferInput(payload);
      const input = data.buffer;
      const bytes = input instanceof ArrayBuffer ? new Uint8Array(input)
        : new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
      if (!inputFormat(bytes)) throw new Error("PNG、JPEG、SVG の画像を選び直してください。");
      const id = nanoid();
      const fileName = saveImageBuffer(id, data.buffer);
      store.createImage(id, fileName, data.label ? imageLabel(data.label) : undefined);
      return { id, fileName };
    });

    handleRendererInvoke("image:delete", async (_, payload) => {
      const id = parseId(payload);
      if (store.getStore().layouts.some(layout => layout.keys.some(item => item.type === "decoration" && item.image === id))) {
        throw new Error("飾りで使用中の画像です。飾りの画像を変更してから削除してください。");
      }
      if (store.styleUses(id)) throw new Error("マイスタイルで使用中の画像です。別の画像を選んでください。");
      if (DEFAULT_IMAGE_RECORDS.some((image) => image.id === id)) {
        throw new Error("初期画像は削除できません。キー設定から画像を差し替えてください。");
      }
      const images = store.getStore().images || [];
      const index = images.findIndex((item) => item.id === id);
      if (index > -1) {
        deleteImage(images[index].fileName);
        browserDisplay.removed("image", id);
        images.splice(index, 1);
      }
      store.setImages(images);
      return store.getStore();
    });

    handleRendererInvoke("image:list", async () => {
      return store.getStore().images.map((image) => {
        return { ...image, path: `images/${image.fileName}` };
      });
    });

    handleRendererInvoke("font:list", async () => {
      return listSystemFonts();
    });

    handleRendererInvoke("keyboard:get-lock-state", async () => {
      return keyboardLockStateTracker.snapshot();
    });

    handleRendererInvoke(
      "visualizer:start",
      async (_, payload) => {
        const options = parseVisualizerStartOptions(payload);
        const trusted = ensureAccessibilityPermission(true);
        if (!trusted) {
          showAccessibilityDialog();
          return { started: false, reason: "permission" };
        }

        const result = await inputLifecycle.acquire("visualizer");
        if (!result.started) {
          if (result.reason !== "cancelled") {
            void dialog.showErrorBox("入力の取得に失敗しました",
              "アクセシビリティ権限を確認してから、もう一度お試しください。");
          }
          return result;
        }
        const current = visualizerTarget.begin(options, store.getStore().layouts);
        visualizerWindow?.setContentSize(Math.ceil(current.size.width), Math.ceil(current.size.height));
        visualizerWindow?.show();
        visualizerWindow?.webContents.send("visualizer:start", current);
        sendKeyboardLockState(keyboardLockStateTracker.snapshot());
        return result;
      }
    );

    handleRendererInvoke("visualizer:close", async () => {
      visualizerTarget.stop();
      inputLifecycle.release("visualizer");
      visualizerWindow?.webContents.send("visualizer:close");
      visualizerWindow?.hide();
      visualizerWindow?.setSize(0, 0);
      return true;
    });
  })
  .then(() => {
    editorWindow ??= openEditor();
    visualizerWindow = createVisualizerWindow();

    visualizerWindow?.on("hide", () => {
      visualizerTarget.stop();
      inputLifecycle.release("visualizer");
    });
  });
