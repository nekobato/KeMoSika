<script setup lang="ts">
/** Control sharing independently of the local visualizer window. */
import { computed, onMounted, onUnmounted, ref, shallowRef } from "vue";
import type { DisplayStatus } from "@shared/app-api";
import type { LayoutData } from "@shared/types";

const props = defineProps<{ layout?: LayoutData; source: "builtin" | "user" | null }>();
const emit = defineEmits<{ active: [value: boolean] }>();
const api = window.kemosikaApi;
const open = ref(false);
const allowNetwork = ref(false);
const selected = ref("");
const busy = ref(false);
const message = ref("");
const copied = ref("");
const state = shallowRef<DisplayStatus>({ networks: [] });
const active = computed(() => state.value.active);
const networks = computed(() => state.value.networks);
const address = computed(() => networks.value.length === 1
  ? networks.value[0].address
  : networks.value.find(n => n.address === selected.value)?.address);
const now = ref(Date.now());
const timeLeft = computed(() => {
  const seconds = Math.max(0, Math.ceil(((active.value?.expiresAt ?? 0) - now.value) / 1000));
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
});
const status = computed(() => {
  if (active.value?.streaming) return "接続中";
  if (active.value?.peer) return "接続を確認中";
  if (active.value?.passcode) return "接続待ち";
  return "再発行が必要です";
});
let polling: number | undefined;
let copyTimeout: number | undefined;
let revision = 0;

/** Do not allow a delayed status response to overwrite a stop or renewal. */
const update = async (action?: () => Promise<DisplayStatus>): Promise<void> => {
  if (busy.value) return;
  const current = ++revision;
  if (action) {
    busy.value = true;
    message.value = "";
  }
  try {
    const next = await (action ? action() : api.getBrowserDisplay());
    if (revision === current) {
      if (state.value.active && !next.active) {
        allowNetwork.value = false;
        selected.value = "";
      }
      state.value = next;
      emit("active", !!next.active);
    }
  } catch {
    message.value = "ブラウザ表示を確認できません。画面を開き直してください。";
  } finally {
    if (action) busy.value = false;
    now.value = Date.now();
  }
};

onMounted(() => {
  void update();
  polling = window.setInterval(() => {
    if (open.value || active.value) void update();
  }, 1000);
});
onUnmounted(() => {
  clearInterval(polling);
  clearTimeout(copyTimeout);
});

/** Only selection metadata crosses IPC. The main process reads the saved layout. */
const start = (): void => {
  const { layout, source } = props;
  if (!layout || !source || (allowNetwork.value && !address.value)) return;
  void update(() => api.startBrowserDisplay({
    source, layoutId: layout.id, address: allowNetwork.value ? address.value : undefined
  }));
};

/** Copy just the reusable public URL, never the passcode. */
const copy = async (url: string): Promise<void> => {
  try {
    await navigator.clipboard.writeText(url);
    copied.value = url;
    clearTimeout(copyTimeout);
    copyTimeout = window.setTimeout(() => { copied.value = ""; }, 1800);
  } catch {
    message.value = "コピーできませんでした。URLを選択してコピーしてください。";
  }
};
</script>

<template>
  <ElButton class="float-action-button" data-testid="browser-display-button"
    :disabled="!active && !layout" @click="open = true">
    <svg class="action-icon" width="16" height="16" viewBox="0 0 16 16" fill="none"
      stroke="currentColor" stroke-width="1.4" aria-hidden="true">
      <rect x="1.5" y="2" width="13" height="12" rx="2" />
      <path d="M2 5.5h12M4 4h1m1 0h1" />
    </svg>
    <span class="action-label">ブラウザ表示</span>
    <span v-if="active" class="dot" :aria-label="status" />
  </ElButton>
  <ElDialog v-model="open" append-to-body align-center :z-index="5000"
    title="ブラウザ表示" width="min(484px, calc(100vw - 32px))"
    class="browser-display-dialog" @open="message = ''; update()">
    <div class="content">
      <div class="meta">
        <strong>{{ active?.layoutName ?? layout?.name }}</strong>
        <span>{{ active?.width ?? layout?.width }} × {{ active?.height ?? layout?.height }}</span>
      </div>
      <template v-if="!active">
        <div>
          <ElCheckbox v-model="allowNetwork" :disabled="busy">
            同じネットワークのほかの端末からも接続を許可する
          </ElCheckbox>
          <p v-if="!allowNetwork">このPCのブラウザからのみ接続できます。</p>
          <template v-else>
            <ElSelect v-if="networks.length > 1" v-model="selected" :teleported="false"
              aria-label="ネットワーク" placeholder="ネットワークを選択">
              <ElOption v-for="item in networks" :key="item.address" :value="item.address"
                :label="item.name + '  ·  ' + item.address" />
            </ElSelect>
            <p v-if="!networks.length" class="warning">利用できるネットワークがありません。接続を確認してください。</p>
            <p v-else class="warning">通信は暗号化されません。信頼できるネットワークでのみお使いください。</p>
          </template>
        </div>
      </template>
      <template v-else>
        <div class="connection" role="status">
          <span class="dot" />{{ status }}
          <span v-if="active.peer">{{ active.peer === "127.0.0.1" ? "このPC" : active.peer }}</span>
        </div>
        <div class="url-list">
          <div v-for="(url, i) in active.urls" :key="url" class="url">
            <div><small>{{ i ? "ほかの端末" : "このPC" }}</small><code>{{ url }}</code></div>
            <ElButton @click="copy(url)">{{ copied === url ? "コピー済み" : "URLをコピー" }}</ElButton>
          </div>
        </div>
        <template v-if="active.passcode">
          <div class="passcode">
            <span>パスコード</span>
            <b>{{ active.passcode }}</b>
            <span>残り {{ timeLeft }}</span>
          </div>
          <p>表示したい端末のブラウザでURLを開き、この6桁のパスコードを入力してください。</p>
        </template>
        <p v-else-if="active.peer">パスコードを再発行すると、現在の接続は終了します。</p>
        <p v-else>接続するにはパスコードを再発行してください。</p>
      </template>
      <p v-if="message || state.error" role="alert" class="warning">{{ message || state.error }}</p>
    </div>
    <template #footer>
      <ElButton v-if="!active" class="start-button" type="primary" :loading="busy"
        :disabled="!layout || (allowNetwork && !address)" @click="start">待ち受けを開始</ElButton>
      <template v-else>
        <ElButton :disabled="busy" @click="update(api.renewBrowserPasscode)">パスコードを再発行</ElButton>
        <ElButton :disabled="busy" @click="update(api.stopBrowserDisplay)">ブラウザ表示を終了</ElButton>
      </template>
    </template>
  </ElDialog>
</template>

<style scoped lang="scss">
:global(.el-dialog.browser-display-dialog) {
  --el-dialog-bg-color: #242629;
  --el-dialog-border-radius: 12px;
  --el-dialog-padding-primary: 24px;
  --el-color-primary: var(--kmsk-accent);
  --el-text-color-primary: #f3f4f5;
  --el-text-color-regular: #dde2e6;
  --el-checkbox-text-color: #e2e6e9;
  --el-fill-color-blank: #33373b;
  --el-border-color: #51565c;
}
.start-button { --el-button-text-color: #0c2124; --el-button-hover-text-color: #0c2124; font-weight: 600; }
.content { display: grid; gap: 16px; color: #eef1f3; font-variant-numeric: tabular-nums; }
.meta, .url, .connection, .passcode { display: flex; align-items: center; gap: 8px; }
.meta, .url, .passcode { justify-content: space-between; }
.meta strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.meta span, small, p, .passcode span { color: #b6bfc5; font-size: 13px; }
.meta span { flex-shrink: 0; }
p { margin: 0; line-height: 1.6; }
.warning { color: #ffc591; margin-top: 8px; }
.connection { color: var(--kmsk-accent); }
.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--kmsk-accent); }
.action-icon { margin-right: 8px; }
.action-label + .dot { margin-left: 8px; }
.url-list { display: grid; gap: 12px; }
code { display: block; user-select: all; font-size: 13px; margin-top: 4px; overflow-wrap: anywhere; }
.passcode { padding: 16px; border-radius: 8px; background: #191b1e; }
.passcode b { font-size: 28px; letter-spacing: 4px; user-select: all; }
</style>
