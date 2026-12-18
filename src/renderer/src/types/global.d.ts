import type { AppApi } from "@shared/app-api";

export {};

declare global {
  interface Window {
    /** スタイルの作成・共有を含む型付きブリッジ。ブラウザ表示には公開しない。 */
    kemosikaApi: AppApi;
    openUrl: (e: Event, url: string) => void;
    removeLoading: () => void;
  }
}
