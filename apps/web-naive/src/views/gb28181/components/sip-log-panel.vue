<script lang="ts" setup>
import { computed, h, ref, watch } from 'vue';

import moment from 'moment';
import {
  NButton,
  NDataTable,
  NDatePicker,
  NEmpty,
  NInput,
  NModal,
  NPagination,
  NSelect,
  NSpin,
  NTag,
} from 'naive-ui';

import { fetchGbSipLogPageList, fetchGbSipLogStat } from '#/api/core/gb';
import { MdiRefresh } from '#/icons/index';

/**
 * 国标 SIP 日志面板（台账右侧明细区）。
 * scope=device 传 deviceId，scope=platform 传 platformId，其余查询条件共用。
 */
const props = defineProps<{
  scope: 'device' | 'platform';
  targetCode?: string;
  targetId: null | number | string;
  targetName?: string;
}>();

const directionOptions = [
  { label: '全部方向', value: '' },
  { label: '收到 (IN)', value: 'IN' },
  { label: '发出 (OUT)', value: 'OUT' },
];
const messageTypeOptions = [
  { label: '全部类型', value: '' },
  { label: '注册', value: 'REGISTER' },
  { label: '消息', value: 'MESSAGE' },
  { label: '通知', value: 'NOTIFY' },
  { label: '点播/邀请', value: 'INVITE' },
  { label: '结束', value: 'BYE' },
  { label: '确认', value: 'ACK' },
  { label: '响应', value: 'RESPONSE' },
  { label: '取消', value: 'CANCEL' },
];
const resultOptions = [
  { label: '全部结果', value: '' },
  { label: '成功', value: 'SUCCESS' },
  { label: '失败', value: 'FAIL' },
  { label: '记录', value: 'INFO' },
];

const emptyQuery = () => ({
  pi: 1,
  ps: 10,
  direction: '',
  messageType: '',
  result: '',
  event: '',
  callId: '',
  keyword: '',
  timeRange: null as [number, number] | null,
});

const query = ref(emptyQuery());
const list = ref<any[]>([]);
const total = ref(0);
const loading = ref(false);
const stat = ref<Record<string, number>>({
  total: 0,
  success: 0,
  fail: 0,
  in: 0,
  out: 0,
});
const detailVisible = ref(false);
const detailRow = ref<any>(null);
const filtersExpanded = ref(false);

const messageTypeMap: Record<string, string> = {
  REGISTER: '注册',
  MESSAGE: '消息',
  RESPONSE: '响应',
  NOTIFY: '通知',
  INVITE: '邀请',
  BYE: '结束',
  ACK: '确认',
  CANCEL: '取消',
  CATALOG: '目录',
  HEARTBEAT: '心跳',
};
function messageTypeText(value: string) {
  return messageTypeMap[value] ?? value ?? '-';
}
function directionText(value: string) {
  return value === 'IN' ? '收到' : value === 'OUT' ? '发出' : '-';
}
function directionType(value: string): 'default' | 'info' | 'success' {
  return value === 'IN' ? 'info' : value === 'OUT' ? 'success' : 'default';
}
function resultType(value: string): 'default' | 'error' | 'success' {
  return value === 'FAIL'
    ? 'error'
    : value === 'SUCCESS'
      ? 'success'
      : 'default';
}
function resultText(value: string) {
  return value === 'FAIL' ? '失败' : value === 'SUCCESS' ? '成功' : '记录';
}

/** 组装查询参数：把选中对象 + 时间范围 + 其余条件一起传给后端 */
function buildParams() {
  const q = query.value;
  const params: Record<string, any> = {
    pi: q.pi,
    ps: q.ps,
    direction: q.direction || undefined,
    messageType: q.messageType || undefined,
    result: q.result || undefined,
    event: q.event || undefined,
    callId: q.callId || undefined,
    keyword: q.keyword || undefined,
  };
  if (props.scope === 'device') {
    params.deviceId = props.targetId || undefined;
  } else {
    params.platformId = props.targetId || undefined;
  }
  if (q.timeRange && q.timeRange.length === 2) {
    params.startTime = moment(q.timeRange[0]).format('YYYY-MM-DD HH:mm:ss');
    params.endTime = moment(q.timeRange[1]).format('YYYY-MM-DD HH:mm:ss');
  }
  return params;
}

async function loadData() {
  if (!props.targetId) {
    list.value = [];
    total.value = 0;
    stat.value = { total: 0, success: 0, fail: 0, in: 0, out: 0 };
    return;
  }
  loading.value = true;
  const params = buildParams();
  try {
    const [pageRes, statRes]: any[] = await Promise.all([
      fetchGbSipLogPageList(params),
      fetchGbSipLogStat(params),
    ]);
    list.value = pageRes?.data ?? [];
    total.value = pageRes?.total ?? 0;
    if (statRes?.data) {
      stat.value = statRes.data;
    }
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  query.value.pi = 1;
  loadData();
}
function handleReset() {
  query.value = emptyQuery();
  loadData();
}
function handlePage(page: number) {
  query.value.pi = page;
  loadData();
}
function handlePageSize(size: number) {
  query.value.ps = size;
  query.value.pi = 1;
  loadData();
}

const columns: any[] = [
  {
    title: '时间',
    key: 'createdAt',
    width: 150,
    render: (row: any) =>
      row.createdAt ? moment(row.createdAt).format('MM/DD HH:mm:ss') : '-',
  },
  {
    title: '方向',
    key: 'direction',
    width: 76,
    render: (row: any) =>
      h(
        NTag,
        {
          size: 'small',
          round: true,
          bordered: false,
          type: directionType(row.direction),
        },
        { default: () => directionText(row.direction) },
      ),
  },
  {
    title: '类型',
    key: 'messageType',
    width: 96,
    render: (row: any) => messageTypeText(row.messageType),
  },
  { title: '事件', key: 'event', minWidth: 180, ellipsis: { tooltip: true } },
  {
    title: '结果',
    key: 'result',
    width: 76,
    render: (row: any) =>
      h(
        NTag,
        {
          size: 'small',
          round: true,
          bordered: false,
          type: resultType(row.result),
        },
        { default: () => resultText(row.result) },
      ),
  },
  {
    title: 'Call-ID',
    key: 'callId',
    minWidth: 170,
    ellipsis: { tooltip: true },
    render: (row: any) => row.callId || '-',
  },
  {
    title: '远端点',
    key: 'remoteHost',
    minWidth: 130,
    render: (row: any) =>
      row.remoteHost
        ? `${row.remoteHost}${row.remotePort ? `:${row.remotePort}` : ''}`
        : '-',
  },
  {
    title: '操作',
    key: 'action',
    width: 68,
    fixed: 'right',
    render: (row: any) =>
      h(
        NButton,
        {
          size: 'tiny',
          quaternary: true,
          type: 'primary',
          onClick: () => {
            detailRow.value = row;
            detailVisible.value = true;
          },
        },
        { default: () => '报文' },
      ),
  },
];

const statCards = computed(() => [
  { label: '日志总数', value: stat.value.total ?? 0, cls: 'log-stat-total' },
  { label: '成功', value: stat.value.success ?? 0, cls: 'log-stat-success' },
  { label: '失败', value: stat.value.fail ?? 0, cls: 'log-stat-fail' },
  { label: '收到', value: stat.value.in ?? 0, cls: 'log-stat-in' },
  { label: '发出', value: stat.value.out ?? 0, cls: 'log-stat-out' },
]);

// 选中对象变化时重置页码并刷新
watch(
  () => props.targetId,
  () => {
    query.value.pi = 1;
    loadData();
  },
  { immediate: true },
);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <!-- 对象标题条 -->
    <div
      class="mb-3 flex flex-wrap items-center gap-3 rounded-xl bg-gradient-to-r from-slate-700 to-slate-900 px-4 py-3 text-white shadow-sm"
    >
      <span class="icon-[mdi--file-document-outline] text-xl opacity-90"></span>
      <div class="min-w-0 flex-1">
        <div class="text-sm font-semibold">
          {{ targetName || '未选择对象' }}
          <span
            v-if="targetCode"
            class="ml-2 text-xs font-normal text-white/70"
            >{{ targetCode }}</span
          >
        </div>
        <div class="mt-0.5 text-xs text-white/70">
          {{
            scope === 'device'
              ? '国标设备 SIP 通信日志'
              : '级联平台 SIP 通信日志'
          }}
          · 从左侧列表选择对象查看
        </div>
      </div>
      <NButton size="small" quaternary @click="loadData">
        <template #icon><MdiRefresh /></template>
        <span class="text-white">刷新</span>
      </NButton>
    </div>

    <template v-if="targetId">
      <!-- 统计卡 -->
      <div class="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <div
          v-for="card in statCards"
          :key="card.label"
          class="log-stat-card"
          :class="card.cls"
        >
          <div class="log-stat-card-body">
            <div class="log-stat-label">{{ card.label }}</div>
            <div class="log-stat-value">{{ card.value }}</div>
          </div>
          <span class="log-stat-icon"></span>
        </div>
      </div>

      <!-- 查询区 -->
      <div
        class="mb-3 rounded-xl border border-gray-200/80 bg-gray-50/40 p-3 dark:border-gray-700 dark:bg-gray-900/30"
      >
        <div class="flex flex-wrap items-center gap-2">
          <NInput
            v-model:value="query.keyword"
            size="small"
            clearable
            placeholder="关键字：事件/报文/Call-ID/对端"
            class="!w-[240px]"
            @keyup.enter="handleSearch"
          />
          <NSelect
            v-model:value="query.direction"
            :options="directionOptions"
            size="small"
            class="!w-[110px]"
          />
          <NSelect
            v-model:value="query.messageType"
            :options="messageTypeOptions"
            size="small"
            class="!w-[120px]"
          />
          <NButton size="small" type="primary" @click="handleSearch">
            <template #icon><span class="icon-[mdi--magnify]"></span></template>
            查询
          </NButton>
          <NButton size="small" @click="handleReset">重置</NButton>
          <NButton
            size="small"
            quaternary
            @click="filtersExpanded = !filtersExpanded"
          >
            {{ filtersExpanded ? '收起' : '更多' }}
          </NButton>
          <span class="ml-auto text-xs opacity-60">共 {{ total }} 条</span>
        </div>
        <div
          v-if="filtersExpanded"
          class="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-200/70 pt-3 dark:border-gray-700"
        >
          <NSelect
            v-model:value="query.result"
            :options="resultOptions"
            size="small"
            class="!w-[120px]"
          />
          <NInput
            v-model:value="query.event"
            size="small"
            clearable
            placeholder="事件摘要"
            class="!w-[150px]"
          />
          <NInput
            v-model:value="query.callId"
            size="small"
            clearable
            placeholder="Call-ID"
            class="!w-[170px]"
          />
          <NDatePicker
            v-model:value="query.timeRange"
            type="datetimerange"
            clearable
            size="small"
            class="!w-[300px]"
          />
        </div>
      </div>

      <!-- 日志表格（数据库分页） -->
      <NSpin :show="loading" class="min-h-0 flex-1">
        <div
          class="log-table-wrap min-h-0 flex-1 overflow-auto rounded-xl border border-gray-200/80 dark:border-gray-700"
        >
          <NDataTable
            :columns="columns"
            :data="list"
            :bordered="false"
            :single-line="false"
            size="small"
            :row-key="(row: any) => row.id"
            :scroll-x="1000"
            :loading="loading"
          />
        </div>
        <div class="mt-3 flex items-center justify-between">
          <span class="text-xs opacity-60">分页 · 第 {{ query.pi }} 页</span>
          <NPagination
            :page="query.pi"
            :page-size="query.ps"
            :item-count="total"
            :page-slot="5"
            :page-size-options="[10, 20, 50]"
            show-size-picker
            @update:page="handlePage"
            @update:page-size="handlePageSize"
          />
        </div>
      </NSpin>
    </template>

    <div
      v-else
      class="flex flex-1 items-center justify-center rounded-xl border border-dashed border-gray-300 dark:border-gray-700"
    >
      <NEmpty description="请从左侧选择一个对象查看日志" />
    </div>

    <!-- 报文详情 -->
    <NModal
      v-model:show="detailVisible"
      preset="card"
      title="SIP 报文详情"
      class="w-[720px]"
    >
      <div class="mb-2 text-xs opacity-60">
        {{ detailRow?.event }} · {{ messageTypeText(detailRow?.messageType) }} ·
        {{
          detailRow?.createdAt
            ? moment(detailRow.createdAt).format('YYYY/MM/DD HH:mm:ss')
            : ''
        }}
      </div>
      <pre
        class="max-h-[55vh] overflow-auto whitespace-pre-wrap break-all text-xs"
        >{{ detailRow?.detail || '无报文内容' }}</pre
      >
    </NModal>
  </div>
</template>

<style scoped>
.log-stat-card {
  --stat-rgb: 100 116 139;

  position: relative;
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 10px 12px;
  overflow: hidden;
  background: linear-gradient(
    135deg,
    rgba(var(--stat-rgb), 0.14),
    rgba(var(--stat-rgb), 0.02)
  );
  border: 1px solid rgba(var(--stat-rgb), 0.16);
  border-radius: 12px;
}

.log-stat-total {
  --stat-rgb: 79 70 229;
}

.log-stat-success {
  --stat-rgb: 16 185 129;
}

.log-stat-fail {
  --stat-rgb: 244 63 94;
}

.log-stat-in {
  --stat-rgb: 14 165 233;
}

.log-stat-out {
  --stat-rgb: 245 158 11;
}

.log-stat-card-body {
  min-width: 0;
}

.log-stat-label {
  font-size: 11px;
  opacity: 0.75;
}

.log-stat-value {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.2;
}

.log-stat-icon {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  margin-left: auto;
  background: linear-gradient(
    135deg,
    rgba(var(--stat-rgb), 0.25),
    rgb(var(--stat-rgb))
  );
  border-radius: 50%;
  box-shadow: 0 0 0 4px rgba(var(--stat-rgb), 0.08);
}

.log-table-wrap :deep(.n-data-table-th) {
  font-size: 12px;
}
</style>
