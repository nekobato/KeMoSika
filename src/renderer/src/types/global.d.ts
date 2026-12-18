import type { AppApi } from "@shared/app-api";

export {};

declare global {
  interface Window {
    /** 配信中の別窓更新とスタイルの作成・共有を含む型付きブリッジ。ブラウザ表示には公開しない。 */
    kemosikaApi: AppApi;
    openUrl: (e: Event, url: string) => void;
    removeLoading: () => void;
  }
}
