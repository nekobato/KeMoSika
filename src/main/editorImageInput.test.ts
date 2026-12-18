/** 画像の形式とサイズ上限を IPC、エディタ共通の判定で検証する。 */
import assert from "node:assert/strict";
import test from "node:test";
import { inputFormat, imageLabel, maxImageBufferBytes, pngSignature } from "../shared/imageInput.ts";
import { parseImageSaveBufferInput } from "./validation.ts";

test("I01: exactly 10 MiB passes the byte gate, one more byte is rejected", () => {
  const data = new Uint8Array(maxImageBufferBytes + 1);
  data.set(pngSignature);
  const buffer = data.subarray(0, maxImageBufferBytes);
  assert.equal(parseImageSaveBufferInput({ buffer }).buffer, buffer);
  assert.equal(inputFormat(buffer), "png");
  assert.throws(() => parseImageSaveBufferInput({ buffer: data }));
  assert.equal(inputFormat(data), undefined);
  assert.throws(() => parseImageSaveBufferInput({ buffer: new ArrayBuffer(0) }));
});

test("I01: file contents select the decoder, never the extension or a path", () => {
  assert.equal(inputFormat(Uint8Array.of(255, 216, 255)), "jpeg");
  assert.equal(inputFormat(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), "svg");
  assert.equal(inputFormat(Buffer.from("<svg>")), undefined);
  assert.equal(inputFormat(Buffer.from("RIFF....WEBP")), undefined);
  assert.equal(imageLabel("C:\\folder\\青空.PNG"), "青空");
  assert.equal(imageLabel("/dir/星のキー.jpeg"), "星のキー");
});
