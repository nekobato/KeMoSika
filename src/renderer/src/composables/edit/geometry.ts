/** 数値入力とキャンバス操作の共通ルール。 */
export const coordinateLimit = 4096;

/** 方向を変えずに回転角を −180〜180 度に揃える。 */
export const wrapRotation = (degrees: number): number => {
  const angle = degrees % 360;
  if (angle > 180) return angle - 360;
  if (angle < -180) return angle + 360;
  return angle || 0;
};

/** 小数も受け取り、入力途中の符号や空欄は確定しない。 */
export const readNumber = (
  draft: string, min: number, max: number, precision?: number,
): number | undefined => {
  const text = draft.normalize("NFKC").trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return;
  const value = Number(text);
  if (!Number.isFinite(value)) return;
  const rounded = precision === undefined ? value : Number(value.toFixed(precision));
  return Math.max(min, Math.min(max, rounded));
};

/** ドラッグで発生する小数誤差を除き、保存可能な位置に制限する。 */
export const position = (value: number): number =>
  Math.max(-coordinateLimit, Math.min(coordinateLimit, Math.round(value * 1000) / 1000));

/** フォントの設定値を保ち、キー内部の表示だけを縮小する。 */
export const fitLabel = (width: number, height: number, textWidth: number, textHeight: number): number =>
  Math.min(
    1,
    (width - Math.min(10, width / 4)) / Math.max(1, textWidth),
    (height - Math.min(4, height / 3)) / Math.max(1, textHeight),
  );
