<template>
  <el-dialog class="model-settings-dialog" v-model="visible" :title="zh ? '模型服务设置' : 'Model services'" width="min(560px, calc(100vw - 32px))" :close-on-click-modal="false" destroy-on-close @closed="clearDrafts">
    <p class="settings-note">{{ zh ? '填写你自己的 API Key，模型调用费用由对应服务商账户承担。' : 'Use your own API keys. Model usage is billed to your provider account.' }}</p>
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    <div v-if="loading" role="status">{{ zh ? '正在加载…' : 'Loading…' }}</div>
    <template v-else>
      <form v-for="provider in providers" :key="provider.provider" class="provider-form" @submit.prevent="save(provider)">
        <div class="provider-heading">
          <strong :id="`provider-${provider.provider}`">{{ providerLabel(provider.provider) }}</strong>
          <div class="provider-status">
            <span>{{ provider.configured ? (zh ? '已配置' : 'Configured') : (zh ? '未配置' : 'Not configured') }}</span>
            <el-button v-if="loaded && provider.configured && !replacing[provider.provider]" size="small" :disabled="Boolean(busy)" @click="replacing[provider.provider] = true">{{ zh ? '替换' : 'Replace' }}</el-button>
          </div>
        </div>
        <template v-if="loaded && (!provider.configured || replacing[provider.provider])">
          <el-input v-model="drafts[provider.provider]" :aria-labelledby="`provider-${provider.provider}`" type="password" show-password autocomplete="new-password" :maxlength="512" :disabled="Boolean(busy)" :placeholder="provider.configured ? (zh ? '请输入新的 API Key' : 'Enter a new API key') : (zh ? '请输入 API Key' : 'Enter API key')" />
          <div class="provider-actions">
            <el-button native-type="submit" type="primary" :loading="busy === `save-${provider.provider}`" :disabled="Boolean(busy) || !drafts[provider.provider]?.trim()">{{ provider.configured ? (zh ? '确认替换' : 'Confirm replacement') : (zh ? '保存' : 'Save') }}</el-button>
            <template v-if="provider.configured">
              <el-button :disabled="Boolean(busy)" @click="clearDraft(provider.provider)">{{ zh ? '取消' : 'Cancel' }}</el-button>
              <el-button :loading="busy === `delete-${provider.provider}`" :disabled="Boolean(busy)" @click="remove(provider)">{{ zh ? '删除' : 'Delete' }}</el-button>
            </template>
          </div>
        </template>
      </form>
      <el-button v-if="!loaded" @click="load">{{ zh ? '重新加载' : 'Retry' }}</el-button>
    </template>
    <p class="settings-note">{{ zh ? '百炼 Key 用于 Qwen、图片理解和知识库向量检索；DeepSeek Key 用于 DeepSeek 对话，博查 Key 用于联网搜索。摘要使用当前模型所属服务商。只配置 DeepSeek 时可正常聊天，知识库检索需另配百炼 Key。未配置或失效时不会使用平台公用 Key。' : 'Bailian powers Qwen, vision and knowledge retrieval. DeepSeek powers DeepSeek chat, and Bocha powers web search. Summaries use the selected provider. Knowledge retrieval also requires a Bailian key. Platform keys are never used as a fallback.' }}</p>
    <template #footer><el-button @click="visible = false">{{ zh ? '关闭' : 'Close' }}</el-button></template>
  </el-dialog>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { locale } from "@/i18n";
import { getModelSettings, saveModelKey, deleteModelKey } from "@/api/modelSettings";

const visible = defineModel({ type: Boolean, default: false });
const zh = computed(() => locale.value === "zh");
const providers = ref([]);
const drafts = ref({});
const replacing = ref({});
const loading = ref(false);
const loaded = ref(false);
const busy = ref("");
const error = ref("");
function providerLabel(provider) {
  if (provider === "dashscope") return zh.value ? "通义千问（阿里云百炼）" : "Qwen (Alibaba Cloud Bailian)";
  if (provider === "bocha") return zh.value ? "博查联网搜索" : "Bocha Web Search";
  return "DeepSeek";
}
function clearDraft(provider) {
  delete drafts.value[provider];
  delete replacing.value[provider];
}
function clearDrafts() {
  drafts.value = {};
  replacing.value = {};
}
async function load() {
  loading.value = true;
  loaded.value = false;
  error.value = "";
  try {
    providers.value = (await getModelSettings()).providers;
    loaded.value = true;
  } catch (e) { error.value = e.message || (zh.value ? "加载失败" : "Failed to load"); }
  finally { loading.value = false; }
}
async function save(provider) {
  const key = drafts.value[provider.provider]?.trim();
  if (!loaded.value || busy.value || !key) return;
  busy.value = `save-${provider.provider}`;
  error.value = "";
  try {
    await saveModelKey(provider.provider, key);
    clearDraft(provider.provider);
    ElMessage.success(zh.value ? "已保存；下次调用将使用此 Key" : "Saved; the next request will use this key");
    await load();
  } catch (e) { error.value = e.message || (zh.value ? "保存失败" : "Failed to save"); }
  finally { busy.value = ""; }
}
async function remove(provider) {
  try {
    await ElMessageBox.confirm(zh.value ? "删除后，需要重新配置 Key 才能使用该服务。" : "You will need to add a key again to use this provider.", zh.value ? "删除 API Key" : "Delete API key", { confirmButtonText: zh.value ? "删除" : "Delete", cancelButtonText: zh.value ? "取消" : "Cancel", type: "warning" });
  } catch { return; }
  busy.value = `delete-${provider.provider}`;
  error.value = "";
  try {
    await deleteModelKey(provider.provider);
    clearDraft(provider.provider);
    await load();
  } catch (e) { error.value = e.message || (zh.value ? "删除失败" : "Failed to delete"); }
  finally { busy.value = ""; }
}
watch(visible, open => { clearDrafts(); if (open) load(); });
</script>

<style scoped>
.settings-note { color: var(--cupro-text-muted, #666); font-size: 13px; line-height: 1.7; margin: 0 0 20px; }
.provider-form { padding: 16px; margin-bottom: 12px; border: 1px solid var(--cupro-border); border-radius: 14px; background: var(--el-dialog-bg-color); }
.settings-note:last-child { margin-bottom: 0; }
.provider-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.provider-heading strong { font-weight: 600; color: var(--cupro-text-main, #222); }
.provider-status { display: flex; align-items: center; gap: 8px; color: var(--cupro-text-muted, #666); font-size: 12px; }
.provider-form :deep(.el-input) { margin-top: 10px; }
.provider-actions { display: flex; gap: 8px; margin-top: 12px; }
.provider-actions :deep(.el-button + .el-button) { margin-left: 0; }
.settings-error { color: var(--color-error, #b42318); font-size: 13px; }
</style>
