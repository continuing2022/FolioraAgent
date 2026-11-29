<template>
  <div class="message-actions">
    <button type="button" class="copy-button" @click="copyReply">
      <Copy :size="15" aria-hidden="true" />
      {{ t("copy_reply") }}
    </button>
    <span class="copy-status" role="status">
      {{ feedback ? t(feedback) : "" }}
    </span>
  </div>
</template>

<script setup>
import { Copy } from "lucide-vue-next";
import { onUnmounted, ref } from "vue";
import { t } from "@/i18n";
import { copyText } from "@/utils/clipboard";

const props = defineProps({ content: { type: String, required: true } });
const feedback = ref("");
let copying = false;
let resetTimer;

async function copyReply(event) {
  if (copying) return;
  const button = event.currentTarget;
  copying = true;
  clearTimeout(resetTimer);
  feedback.value = "";
  let result;
  try {
    await copyText(props.content);
    result = "reply_copied";
  } catch {
    result = "reply_copy_failed";
  } finally {
    copying = false;
  }
  if (!button.isConnected) return;
  feedback.value = result;
  resetTimer = setTimeout(() => { feedback.value = ""; }, 2000);
}

onUnmounted(() => clearTimeout(resetTimer));
</script>

<style scoped>
.message-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  color: #765e48;
  font-size: 13px;
}

.copy-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.copy-button:hover {
  background: #f3e9dc;
  color: #724313;
}

.copy-button:focus-visible {
  outline: 2px solid #b96d20;
  outline-offset: 2px;
}

@media (pointer: coarse) {
  .copy-button { min-height: 44px; }
}
</style>
