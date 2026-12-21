/** 既知の保存エラーだけを画面に渡し、IPC の内部情報やファイルパスを表示しない。 */
export const storageAdvice = {
  decorationImage: "飾りの画像が見つかりません。編集を続けて画像を選び直し、保存を再試行してください。",
  decorationFile: "飾りの保存データを開けません。対応版を使っているか、config.json と layouts-v4.json が揃っているか確認してください。",
  missingFile: "飾りの保存ファイルが見つかりません。バックアップから layouts-v4.json を復元してください。",
  styleFile: "マイスタイルを開けません。key-styles.json と画像のバックアップ、保存先のアクセス権を確認してください。"
} as const;

/** Electron が例外に付ける呼び出し元の記述を除外する。 */
export const storageMessage = (error: unknown): string | undefined =>
  error instanceof Error ? Object.values(storageAdvice).find(message => error.message.endsWith(message)) : undefined;
