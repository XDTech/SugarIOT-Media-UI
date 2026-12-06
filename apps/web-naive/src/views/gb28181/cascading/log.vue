<script lang="ts" setup>
import { computed, ref } from 'vue';

import { Page } from '@vben/common-ui';

import { NButton, NEmpty, NInput, NPagination, NSpin, NTag } from 'naive-ui';

import { fetchCascadingPageList } from '#/api/core/gb';
import { MdiRefresh } from '#/icons/index';

import SipLogPanel from '../components/sip-log-panel.vue';

/** 左侧上级平台列表，右侧该平台的 SIP 日志台账 */
const platforms = ref<any[]>([]);
const total = ref(0);
const loading = ref(false);
const keyword = ref('');
const query = ref<Record<string, any>>({ pi: 1, ps: 20 });
const selected = ref<any>(null);

const selectedId = computed(() => selected.value?.id ?? null);
const selectedName = computed(() => selected.value?.name || '');
const selectedCode = computed(() => selected.value?.platformId || '');

/**
 * 注册状态映射（与上级平台管理页 cascading/index.vue 保持一致）。
 * 后端 registerStatus 下发的是小写值：online/offline/registering/error/disabled。
 * 之前台账页误用了大写 key，导致所有平台都 fallthrough 到「离线」。
 */
const registerStatusMap: Record<string, { text: string; type: 'success' | 'error' | 'warning' | 'info' | 'default' }> = {
  online: { text: '在线', type: 'success' },
  offline: { text: '离线', type: 'error' },
  registering: { text: '注册中', type: 'warning' },
  error: { text: '异常', type: 'error' },
  disabled: { text: '已停用', type: 'default' },
};
function statusOf(row: any) {
  // 后端未下发时按 enabled 派生，避免老数据展示为空；大小写兜底增强健壮性。
  const raw = row.registerStatus || (row.enabled === false ? 'disabled' : 'offline');
  const code = String(raw).toLowerCase();
  return registerStatusMap[code] || { text: '离线', type: 'error' as const };
}

async function loadPlatforms() {
  loading.value = true;
  try {
    const res: any = await fetchCascadingPageList({
      ...query.value,
      name: keyword.value || undefined,
    });
    const list = res?.data ?? [];
    platforms.value = list;
    total.value = res?.total ?? 0;
    if (!selected.value || !list.some((p: any) => p.id === selected.value?.id)) {
      selected.value = list[0] ?? null;
    }
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  query.value.pi = 1;
  loadPlatforms();
}
function handleReset() {
  keyword.value = '';
  query.value.pi = 1;
  loadPlatforms();
}
function handlePage(page: number) {
  query.value.pi = page;
  loadPlatforms();
}
function handlePageSize(size: number) {
  query.value.ps = size;
  query.value.pi = 1;
  loadPlatforms();
}
function selectPlatform(row: any) {
  selected.value = row;
}

loadPlatforms();
</script>

<template>
  <Page>
    <!-- 渐变身份卡 -->
    <div
      class="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-700 px-5 py-4 text-white shadow-sm"
    >
      <span class="icon-[lucide--scroll-text] text-2xl opacity-90"></span>
      <div class="min-w-0 flex-1">
        <div class="text-base font-semibold">级联平台日志台账</div>
        <div class="mt-0.5 text-xs text-white/80">
          按上级平台维度追溯注册、心跳、目录推送、点播与级联推流等 SIP 通信报文
        </div>
      </div>
      <span class="shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-medium">
        共 {{ total }} 个平台
      </span>
    </div>

    <!-- 主从布局：左侧平台列表，右侧日志明细 -->
    <div class="ledger-layout flex min-h-0 flex-1 gap-4">
      <!-- 左侧平台列表 -->
      <div class="ledger-side flex w-[300px] shrink-0 flex-col overflow-hidden rounded-xl border border-gray-200/80 bg-white dark:border-gray-700 dark:bg-gray-900/40">
        <div class="border-b border-gray-200/80 p-3 dark:border-gray-700">
          <div class="mb-2 flex items-center gap-2 text-sm font-semibold">
            <span class="icon-[lucide--server] text-primary"></span>
            上级平台列表
          </div>
          <div class="flex items-center gap-2">
            <NInput
              v-model:value="keyword"
              size="small"
              clearable
              placeholder="名称/编号"
              @keyup.enter="handleSearch"
            />
            <NButton size="small" type="primary" @click="handleSearch">
              <template #icon><span class="icon-[mdi--magnify]"></span></template>
            </NButton>
            <NButton size="small" quaternary @click="loadPlatforms">
              <template #icon><MdiRefresh /></template>
            </NButton>
            <NButton size="small" quaternary @click="handleReset">重置</NButton>
          </div>
        </div>

        <NSpin :show="loading" class="min-h-0 flex-1">
          <div class="platform-list h-full overflow-auto p-2">
            <button
              v-for="row in platforms"
              :key="row.id"
              type="button"
              class="platform-item mb-1.5 w-full rounded-lg border px-3 py-2 text-left transition-colors"
              :class="
                selectedId === row.id
                  ? 'platform-item-active border-cyan-400 bg-cyan-50 dark:bg-cyan-900/20'
                  : 'border-transparent hover:bg-gray-50 dark:hover:bg-gray-800/60'
              "
              @click="selectPlatform(row)"
            >
              <div class="flex items-center gap-2">
                <span class="min-w-0 flex-1 truncate text-sm font-medium">
                  {{ row.name || row.platformId }}
                </span>
                <NTag size="small" round :bordered="false" :type="statusOf(row).type">
                  {{ statusOf(row).text }}
                </NTag>
              </div>
              <div class="mt-1 flex items-center gap-2 text-xs opacity-60">
                <span class="truncate">{{ row.platformId }}</span>
                <span v-if="row.serverIp" class="ml-auto shrink-0">{{ row.serverIp }}:{{ row.serverPort }}</span>
              </div>
            </button>
            <NEmpty v-if="!loading && !platforms.length" class="py-10" description="暂无平台" />
          </div>
        </NSpin>

        <div class="border-t border-gray-200/80 p-2 dark:border-gray-700">
          <NPagination
            :page="query.pi"
            :page-size="query.ps"
            :item-count="total"
            :page-slot="3"
            size="small"
            @update:page="handlePage"
            @update:page-size="handlePageSize"
          />
        </div>
      </div>

      <!-- 右侧日志明细 -->
      <div class="ledger-main flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-gray-200/80 bg-white p-3 dark:border-gray-700 dark:bg-gray-900/40">
        <SipLogPanel
          scope="platform"
          :target-id="selectedId"
          :target-name="selectedName"
          :target-code="selectedCode"
        />
      </div>
    </div>
  </Page>
</template>

<style scoped>
.ledger-layout {
  min-height: 520px;
}
.platform-item-active {
  box-shadow: inset 3px 0 0 rgb(8 145 178);
}
</style>
