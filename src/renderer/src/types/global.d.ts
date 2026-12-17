import type { AppApi } from "@shared/app-api";

export {};

declare global {
  interface Window {
    /** Typed preload API for trusted Electron windows. Browser display pages have no preload. */
    kemosikaApi: AppApi;
    openUrl: (e: Event, url: string) => void;
    removeLoading: () => void;
  }
}
