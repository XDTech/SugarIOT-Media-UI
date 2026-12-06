<script lang="ts" setup>
import { computed, ref } from 'vue';

import { Page } from '@vben/common-ui';

import { NButton, NEmpty, NInput, NPagination, NSpin, NTag } from 'naive-ui';

import { fetchDeviceList } from '#/api/core/gb';
import { MdiRefresh } from '#/icons/index';

import SipLogPanel from '../components/sip-log-panel.vue';

/** 左侧设备列表，右侧该设备的 SIP 日志台账 */
const devices = ref<any[]>([]);
const total = ref(0);
const loading = ref(false);
const keyword = ref('');
const query = ref<Record<string, any>>({ pi: 1, ps: 20 });
const selected = ref<any>(null);

const selectedId = computed(() => selected.value?.deviceId ?? null);
const selectedName = computed(() => selected.value?.name || selected.value?.deviceName || '');
const selectedCode = computed(() => selected.value?.deviceId || '');

function statusOf(row: any) {
  return row.status === '1' || row.status === true;
}

async function loadDevices() {
  loading.value = true;
  try {
    const res: any = await fetchDeviceList({
      ...query.value,
      name: keyword.value || undefined,
    });
    const list = res?.data ?? [];
    devices.value = list;
    total.value = res?.total ?? 0;
    // 默认选中第一条；若当前选中项仍在列表则保持
    if (!selected.value || !list.some((d: any) => d.deviceId === selected.value?.deviceId)) {
      selected.value = list[0] ?? null;
    }
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  query.value.pi = 1;
  loadDevices();
}
function handleReset() {
  keyword.value = '';
  query.value.pi = 1;
  loadDevices();
}
function handlePage(page: number) {
  query.value.pi = page;
  loadDevices();
}
function handlePageSize(size: number) {
  query.value.ps = size;
  query.value.pi = 1;
  loadDevices();
}
function selectDevice(row: any) {
  selected.value = row;
}

loadDevices();
</script>

<template>
  <Page>
    <!-- 渐变身份卡 -->
    <div
      class="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white shadow-sm"
    >
      <span class="icon-[mdi--file-document-multiple-outline] text-2xl opacity-90"></span>
      <div class="min-w-0 flex-1">
        <div class="text-base font-semibold">国标设备日志台账</div>
        <div class="mt-0.5 text-xs text-white/80">
          按设备维度追溯 GB/T 28181 注册、心跳、目录、点播等 SIP 通信报文
        </div>
      </div>
      <span class="shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-medium">
        共 {{ total }} 台设备
      </span>
    </div>

    <!-- 主从布局：左侧设备列表，右侧日志明细 -->
    <div class="ledger-layout flex min-h-0 flex-1 gap-4">
      <!-- 左侧设备列表 -->
      <div class="ledger-side flex w-[300px] shrink-0 flex-col overflow-hidden rounded-xl border border-gray-200/80 bg-white dark:border-gray-700 dark:bg-gray-900/40">
        <div class="border-b border-gray-200/80 p-3 dark:border-gray-700">
          <div class="mb-2 flex items-center gap-2 text-sm font-semibold">
            <span class="icon-[mdi--devices] text-primary"></span>
            设备列表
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
            <NButton size="small" quaternary @click="loadDevices">
              <template #icon><MdiRefresh /></template>
            </NButton>
            <NButton size="small" quaternary @click="handleReset">重置</NButton>
          </div>
        </div>

        <NSpin :show="loading" class="min-h-0 flex-1">
          <div class="device-list h-full overflow-auto p-2">
            <button
              v-for="row in devices"
              :key="row.deviceId"
              type="button"
              class="device-item mb-1.5 w-full rounded-lg border px-3 py-2 text-left transition-colors"
              :class="
                selectedId === row.deviceId
                  ? 'device-item-active border-blue-400 bg-blue-50 dark:bg-blue-900/20'
                  : 'border-transparent hover:bg-gray-50 dark:hover:bg-gray-800/60'
              "
              @click="selectDevice(row)"
            >
              <div class="flex items-center gap-2">
                <span class="min-w-0 flex-1 truncate text-sm font-medium">
                  {{ row.name || row.deviceName || row.deviceId }}
                </span>
                <NTag size="small" round :bordered="false" :type="statusOf(row) ? 'success' : 'error'">
                  {{ statusOf(row) ? '在线' : '离线' }}
                </NTag>
              </div>
              <div class="mt-1 flex items-center gap-2 text-xs opacity-60">
                <span class="truncate">{{ row.deviceId }}</span>
                <span v-if="row.host" class="ml-auto shrink-0">{{ row.host }}</span>
              </div>
            </button>
            <NEmpty v-if="!loading && !devices.length" class="py-10" description="暂无设备" />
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
          scope="device"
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
.device-item-active {
  box-shadow: inset 3px 0 0 rgb(59 130 246);
}
</style>
