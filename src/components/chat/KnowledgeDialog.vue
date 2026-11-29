<template>
  <el-dialog
    v-model="visible"
    class="knowledge-dialog"
    :title="zh ? '我的知识库' : 'My knowledge base'"
    width="min(560px, calc(100vw - 24px))"
    append-to-body
    align-center
    :show-close="!saving"
    :close-on-click-modal="false"
    :close-on-press-escape="!saving"
    @open="loadSources"
  >
    <div class="knowledge-imports">
      <div class="knowledge-card knowledge-file-card">
        <span class="knowledge-icon"><Upload :size="17" aria-hidden="true" /></span>
        <div class="knowledge-card-copy">
          <strong>{{ zh ? "文件上传" : "File upload" }}</strong>
          <p>{{ zh ? "PDF、DOCX、Markdown、TXT · 单个文件最多 5 MB" : "PDF, DOCX, Markdown, TXT · Up to 5 MB per file" }}</p>
        </div>
        <el-button :disabled="busy || full" @click="chooseFile()">
          {{ zh ? "选择文件" : "Choose file" }}
        </el-button>
      </div>
      <input ref="fileInput" type="file" hidden accept=".pdf,.docx,.md,.txt" @change="onFileSelected" />
      <form class="knowledge-card knowledge-link-card" @submit.prevent="addLink">
        <div class="knowledge-card-heading">
          <span class="knowledge-icon"><Link2 :size="17" aria-hidden="true" /></span>
          <strong>{{ zh ? "公开链接" : "Public link" }}</strong>
        </div>
        <div class="knowledge-link-fields">
          <el-input
            v-model="url"
            :disabled="busy || full"
            type="url"
            maxlength="2048"
            :aria-label="zh ? '公开资料链接' : 'Public source URL'"
            :placeholder="zh ? '粘贴公开网页或文件链接' : 'Paste a public webpage or file URL'"
          />
          <el-button native-type="submit" type="primary" :disabled="busy || full || !url.trim()">
            {{ zh ? "导入链接" : "Import link" }}
          </el-button>
        </div>
      </form>
    </div>

    <p v-if="operationError" class="knowledge-operation-error" role="alert">
      <CircleAlert :size="16" aria-hidden="true" />
      {{ operationError }}
    </p>

    <section class="knowledge-library">
      <div class="knowledge-library-heading">
        <h2>{{ zh ? "已添加的资料" : "Sources" }}</h2>
        <span v-if="!loading && !listError" class="knowledge-count">{{ sources.length }} / {{ maxSources }}</span>
      </div>
      <div v-if="loading" class="knowledge-state" role="status">
        {{ zh ? "正在加载资料…" : "Loading sources…" }}
      </div>
      <div v-else-if="listError" class="knowledge-card knowledge-state knowledge-state-error">
        <span class="knowledge-icon"><CircleAlert :size="17" aria-hidden="true" /></span>
        <div class="knowledge-card-copy" role="alert">
          <strong>{{ zh ? "暂时无法加载资料" : "Could not load sources" }}</strong>
          <p>{{ listError }}</p>
        </div>
        <el-button size="small" :disabled="saving" @click="loadSources">
          {{ zh ? "重新加载" : "Reload" }}
        </el-button>
      </div>
      <div v-else-if="!sources.length" class="knowledge-state knowledge-empty">
        <BookOpen :size="19" aria-hidden="true" />
        <span>{{ zh ? "还没有资料。上传文件或导入链接后即可在聊天中使用。" : "Upload a file or import a link to use it in chat." }}</span>
      </div>
      <ul v-else class="knowledge-sources">
        <li v-for="source in sources" :key="source.id" class="knowledge-card knowledge-source">
          <span class="knowledge-icon">
            <component :is="source.kind === 'file' ? FileText : Link2" :size="16" aria-hidden="true" />
          </span>
          <div class="knowledge-source-name">
            <a v-if="source.url" :href="source.url" target="_blank" rel="noopener noreferrer" :title="source.name">{{ source.name }}</a>
            <strong v-else :title="source.name">{{ source.name }}</strong>
            <small>{{ dateLabel(source.updatedAt) }}</small>
          </div>
          <div class="knowledge-source-actions">
            <el-button v-if="source.kind === 'file'" size="small" :disabled="busy" @click="chooseFile(source.id)">{{ zh ? "替换文件" : "Replace" }}</el-button>
            <el-button v-else size="small" :disabled="busy" @click="changeSource(() => refreshKnowledgeLink(source.id))">{{ zh ? "重新抓取" : "Refresh" }}</el-button>
            <el-button size="small" text type="danger" :disabled="busy" @click="removeSource(source)">{{ zh ? "删除" : "Delete" }}</el-button>
          </div>
        </li>
      </ul>
    </section>
    <p class="knowledge-note">
      {{ zh ? "开启「参考知识库」后，相关资料片段会发送给当前选择的模型。" : "When enabled, relevant excerpts are sent to the selected model." }}
    </p>

    <template #footer>
      <div class="knowledge-footer">
        <span v-if="saving" role="status">{{ zh ? "正在处理资料…" : "Processing source…" }}</span>
        <el-button :disabled="saving" @click="visible = false">{{ t("close") }}</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, ref } from "vue";
import { ElMessageBox } from "element-plus";
import { BookOpen, CircleAlert, FileText, Link2, Upload } from "lucide-vue-next";
import { deleteKnowledge, importKnowledgeLink, listKnowledge, refreshKnowledgeLink, uploadKnowledge } from "@/api/knowledge";
import { locale, t } from "@/i18n";

const visible = defineModel({ type: Boolean, required: true });
const emit = defineEmits(["added"]);
const zh = computed(() => locale.value === "zh");
const sources = ref([]);
const maxSources = ref(30);
const full = computed(() => sources.value.length >= maxSources.value);
const fileInput = ref(null);
const url = ref("");
const listError = ref("");
const operationError = ref("");
const loading = ref(false);
const saving = ref(false);
const busy = computed(() => saving.value || loading.value || Boolean(listError.value));
let replacementId = null;

async function loadSources() {
  if (loading.value) return;
  loading.value = true;
  listError.value = "";
  operationError.value = "";
  try {
    const data = await listKnowledge();
    sources.value = data.sources;
    maxSources.value = data.maxSources;
  } catch (failure) {
    if (failure.status === 404) {
      listError.value = zh.value
        ? "当前连接的后端没有知识库接口，请确认后端版本和 API 地址。"
        : "The connected backend has no knowledge base endpoint. Check its version and API address.";
    } else {
      listError.value = zh.value ? "请检查网络或服务连接后重试。" : "Check your connection and try again.";
    }
  } finally {
    loading.value = false;
  }
}

async function changeSource(action) {
  if (busy.value) return;
  operationError.value = "";
  saving.value = true;
  try {
    await action();
    await loadSources();
  } catch (failure) {
    operationError.value = failure.message || (zh.value ? "操作失败，请重试" : "Could not update the source");
  } finally {
    saving.value = false;
  }
}

function chooseFile(id = null) {
  replacementId = id;
  fileInput.value?.click();
}

function onFileSelected(event) {
  const [file] = event.target.files;
  const id = replacementId;
  event.target.value = "";
  replacementId = null;
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    operationError.value = zh.value ? "文件不能超过 5 MB" : "The file must be 5 MB or smaller";
    return;
  }
  void changeSource(async () => {
    await uploadKnowledge(file, id);
    if (!id) emit("added");
  });
}

function addLink() {
  const value = url.value.trim();
  if (full.value || !value) return;
  return changeSource(async () => {
    await importKnowledgeLink(value);
    url.value = "";
    emit("added");
  });
}

async function removeSource(source) {
  try {
    await ElMessageBox.confirm(
      zh.value ? "删除这条资料？之后的知识库检索将不再使用它。" : "Delete this source from future knowledge base searches?",
      source.name,
      { type: "warning", confirmButtonText: zh.value ? "删除" : "Delete", cancelButtonText: t("cancel") },
    );
  } catch {
    return;
  }
  await changeSource(() => deleteKnowledge(source.id));
}

function dateLabel(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString(locale.value, { dateStyle: "medium", timeStyle: "short" });
}
</script>

<style lang="scss" scoped>
.knowledge-imports,
.knowledge-sources {
  display: grid;
  gap: 10px;
}

.knowledge-card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--cupro-border);
  border-radius: 14px;
  background: var(--el-dialog-bg-color);
}

.knowledge-icon {
  display: inline-grid;
  width: 34px;
  height: 34px;
  place-items: center;
  color: var(--cupro-text-main);
  border-radius: 10px;
  background: #ffedd6;
}

.knowledge-card-copy strong,
.knowledge-card-heading strong,
.knowledge-library-heading h2,
.knowledge-source-name > :is(a, strong) {
  color: var(--cupro-text-main);
  font-size: 14px;
  font-weight: 600;
}

.knowledge-card-copy p,
.knowledge-note,
.knowledge-source-name small,
.knowledge-footer span {
  color: #856845;
  font-size: 12px;
  line-height: 1.55;
}

.knowledge-card-copy p {
  margin: 4px 0 0;
}

.knowledge-link-card {
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}

.knowledge-card-heading,
.knowledge-link-fields,
.knowledge-library-heading,
.knowledge-source-actions,
.knowledge-footer {
  display: flex;
  align-items: center;
  gap: 10px;
}

.knowledge-link-fields :deep(.el-input) {
  min-width: 0;
}

.knowledge-link-fields :deep(.el-input__wrapper) {
  min-height: 36px;
  border-radius: 10px;
  background: #fffdf9;
  box-shadow: 0 0 0 1px var(--cupro-border) inset;
}

.knowledge-link-fields :deep(.el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 1px var(--cupro-accent) inset,
    0 0 0 3px var(--cupro-shadow);
}

.knowledge-link-fields :deep(.el-input__inner::placeholder) {
  color: #856845;
}

.knowledge-card :deep(.el-button) {
  border-radius: 9px;
  font-weight: 600;
}

.knowledge-card :deep(.el-button:not(.el-button--small)) {
  height: 36px;
}

.knowledge-link-fields :deep(.el-button--primary:not(.is-disabled)) {
  color: #552900;
}

.knowledge-link-fields :deep(.el-button--primary.is-disabled) {
  color: #856952;
  border: 1px solid var(--cupro-border);
  background: #f9eee1;
  box-shadow: none;
}

.knowledge-library {
  margin-top: 22px;
}

.knowledge-library-heading {
  justify-content: space-between;
  margin-bottom: 9px;
}

.knowledge-library-heading h2 {
  margin: 0;
}

.knowledge-count {
  color: #856845;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.knowledge-state {
  padding: 13px 14px;
  color: #856845;
  border: 1px dashed var(--cupro-border-strong);
  border-radius: 14px;
  font-size: 13px;
  line-height: 1.55;
}

.knowledge-empty {
  display: flex;
  align-items: center;
  gap: 10px;
}

.knowledge-empty svg,
.knowledge-operation-error svg {
  flex-shrink: 0;
}

.knowledge-state-error {
  border-style: solid;
  background: #fff3e4;
}

.knowledge-operation-error {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 12px 0 0;
  color: var(--color-error, #b42318);
  overflow-wrap: anywhere;
}

.knowledge-sources {
  padding: 0;
  margin: 0;
  list-style: none;
}

.knowledge-source-name {
  min-width: 0;
}

.knowledge-source-name > * {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.knowledge-source-name a:hover {
  text-decoration: underline;
}

.knowledge-source-actions {
  gap: 4px;
}

.knowledge-source-actions :deep(.el-button) {
  margin-left: 0;
}

.knowledge-note {
  margin: 14px 0 0;
}

.knowledge-footer {
  justify-content: flex-end;
}

.knowledge-footer span {
  margin-right: auto;
}

@media (max-width: 380px) {
  .knowledge-file-card,
  .knowledge-source,
  .knowledge-state-error {
    grid-template-columns: auto minmax(0, 1fr);
    row-gap: 8px;
  }

  :is(.knowledge-file-card, .knowledge-state-error) > :deep(.el-button),
  .knowledge-source-actions {
    grid-column: 2;
    justify-self: start;
  }
}
</style>
