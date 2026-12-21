<script setup lang="ts">
/** A passcode prompt followed by a transparent, noninteractive viewport. */
import { computed, onUnmounted, provide, ref, shallowRef } from "vue";
import type { DisplayFrame, DisplayLayout } from "@shared/browserDisplay";
import { RECONNECT_MS, STALE_MS } from "@shared/browserDisplay";
import DecorationImage from "@/components/DecorationImage.vue";
import KeyboardButton from "@/components/KeyboardButton.vue";
import Mouse from "@/components/Mouse.vue";
import { displayImageKey } from "@/composables/visualizer/useDisplayImage";
import { createFramePresenter, loadImages, readMessages, request } from "./client";

const code = ref("");
const error = ref("");
const busy = ref(false);
const paired = ref(false);
const layout = shallowRef<DisplayLayout>();
const frame = shallowRef<DisplayFrame>();
const images = new Map<string, string>();
const lifetime = new AbortController();
const viewport = shallowRef({ w: innerWidth, h: innerHeight });
provide(displayImageKey, id => images.get(id) ?? "");

window.addEventListener("resize", () => {
  viewport.value = { w: innerWidth, h: innerHeight };
}, { signal: lifetime.signal });

const items = computed(() => layout.value?.items.map((item, i) =>
  item.type === "key" ? { ...item, id: String(i), codeMap: [] } : { ...item, id: String(i) }
) ?? []);

const canvas = computed(() => {
  if (!layout.value) return {};
  const { width, height } = layout.value;
  const scale = Math.min(viewport.value.w / width, viewport.value.h / height);
  // Zoom before painting so adjacent nine-slice edges share device pixels.
  return { width: width + "px", height: height + "px", zoom: scale };
});

/** Do not show a stale key or an authentication prompt on top of a live feed. */
const clearDisplay = (): void => {
  layout.value = undefined;
  frame.value = undefined;
  images.forEach(url => URL.revokeObjectURL(url));
  images.clear();
};

/** Reconnect only from the original page, for a bounded interruption. */
const watchDisplay = async (token: string): Promise<void> => {
  let disconnectedAt = 0;
  while (!lifetime.signal.aborted) {
    const connection = new AbortController();
    const present = createFramePresenter(next => { frame.value = next; }, connection.signal);
    const abort = () => connection.abort();
    lifetime.signal.addEventListener("abort", abort, { once: true });
    let watchdog = window.setTimeout(abort, disconnectedAt ? STALE_MS : RECONNECT_MS);
    let acknowledging = false;
    let ended = false;
    try {
      const response = await request("view", {}, connection.signal, token);
      if (response.status === 503) {
        paired.value = false;
        error.value = "入力を取得できません。アプリのメッセージを確認してください。";
        return;
      }
      if (response.status === 401 || response.status === 403) return;
      if (response.ok && response.body) {
        await readMessages(response.body, message => {
          if (connection.signal.aborted) return;
          window.clearTimeout(watchdog);
          watchdog = window.setTimeout(abort, STALE_MS);
          if (message.type === "layout") {
            disconnectedAt = 0;
            void loadImages(message.layout.assets, token, connection.signal, images)
              .then(() => {
                if (!connection.signal.aborted) layout.value = message.layout;
              })
              .catch(() => {
                if (!connection.signal.aborted) {
                  ended = true;
                  abort();
                }
              });
          } else if (message.type === "frame") {
            present(message.frame);
          } else if (message.type === "ping" && !acknowledging) {
            acknowledging = true;
            void request("view", { ack: true }, connection.signal, token)
              .then(reply => { if (!reply.ok) abort(); })
              .catch(abort)
              .finally(() => { acknowledging = false; });
          } else if (message.type === "end") {
            ended = true;
          }
        });
      }
    } catch {
      // Unexpected EOF, a missing heartbeat and a network switch all clear the overlay.
    } finally {
      window.clearTimeout(watchdog);
      lifetime.signal.removeEventListener("abort", abort);
      abort();
      clearDisplay();
    }
    disconnectedAt ||= Date.now();
    if (ended || lifetime.signal.aborted || Date.now() - disconnectedAt >= RECONNECT_MS) return;
    await new Promise(resolve => window.setTimeout(resolve, 500));
  }
};

/** Exchange the six-character string once, keeping leading zeroes intact. */
const connect = async (): Promise<void> => {
  if (busy.value || !/^[0-9]{6}$/.test(code.value)) return;
  busy.value = true;
  error.value = "";
  try {
    const response = await request("session", { passcode: code.value }, lifetime.signal);
    if (!response.ok) {
      error.value = response.status === 410
        ? "パスコードが無効です。アプリで再発行してください。"
        : response.status === 429
          ? "少し待ってからもう一度入力してください。"
          : "パスコードが正しくありません。6桁の数字を確認してください。";
      return;
    }
    const { token } = await response.json() as { token: string };
    paired.value = true;
    void watchDisplay(token);
  } catch {
    error.value = "接続できません。アプリの待ち受け状態を確認してください。";
  } finally {
    code.value = "";
    busy.value = false;
  }
};

/** Dispose of requests when leaving the display page. */
const dispose = (): void => {
  lifetime.abort();
  clearDisplay();
};
window.addEventListener("pagehide", dispose, { once: true });
onUnmounted(dispose);
</script>

<template>
  <main v-if="!paired" class="entry">
    <form class="panel" @submit.prevent="connect">
      <h1>KeMoSika</h1>
      <label for="passcode">アプリに表示された6桁のパスコードを入力してください。</label>
      <div class="controls">
        <input id="passcode" v-model="code" :readonly="busy" type="password" inputmode="numeric"
          autocomplete="off" pattern="[0-9]{6}" minlength="6" maxlength="6"
          required autofocus aria-label="パスコード" />
        <button type="submit" :disabled="busy || !/^[0-9]{6}$/.test(code)">接続</button>
      </div>
      <p v-if="error" role="alert">{{ error }}</p>
    </form>
  </main>
  <div v-else-if="layout && frame" class="stage" inert>
    <div class="canvas" :style="canvas">
      <template v-for="(item, i) in items" :key="i">
        <KeyboardButton v-if="item.type === 'key'" :key-data="item"
          :shift-pressed="frame.shifted.includes(i)" :is-down="frame.lit.includes(i)" />
        <DecorationImage v-else-if="item.type === 'decoration'" :item="item" />
        <Mouse v-else :data="item" :states="frame.mouse" :motion="frame.motion" />
      </template>
    </div>
  </div>
</template>

<style scoped lang="scss">
:global(body) { margin: 0; background: transparent; }
.stage, .entry {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
}
.stage { overflow: hidden; grid-template: 100% / 100%; pointer-events: none; }
.canvas { position: relative; }
.entry { padding: 12px; overflow: auto; color: #edf4f5; background: #191b1e; }
.panel {
  width: min(100%, 384px);
  display: grid;
  gap: 16px;
  padding: 24px;
  border: 1px solid #3c4145;
  border-radius: 12px;
  background: #25282b;
}
h1 { margin: 0; font-size: 20px; }
label { color: #c2cbd0; font-size: 14px; line-height: 1.6; }
.controls { display: flex; gap: 12px; }
.controls input, .controls button { height: 44px; border: 0; border-radius: 8px; }
input {
  min-width: 0;
  flex: 1;
  text-align: center;
  letter-spacing: 8px;
  padding-left: 8px;
  font-size: 20px;
  background: #17191b;
  color: white;
  outline-color: #67c7d9;
}
.controls button { padding: 0 24px; font-weight: 700; background: #67c7d9; color: #08191c; cursor: pointer; }
.controls button:disabled { opacity: 0.5; cursor: default; }
p { margin: 0; color: #ffaca3; font-size: 13px; }
@media (max-height: 215px), (max-width: 380px) {
  .entry { padding: 4px; }
  .panel { gap: 8px; padding: 8px; }
  h1 { display: none; }
  label { font-size: 12px; }
}
</style>
