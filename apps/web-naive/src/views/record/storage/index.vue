<script lang="ts" setup>
import { computed, h, onMounted, reactive, ref } from 'vue';

import { Page } from '@vben/common-ui';

import {
  NButton,
  NCard,
  NDataTable,
  NForm,
  NFormItem,
  NGrid,
  NGridItem,
  NInput,
  NInputNumber,
  NModal,
  NPagination,
  NPopconfirm,
  NSelect,
  NSpace,
  NSpin,
  NSwitch,
  NTag,
  NText,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  getCleanupLogPage,
  getRecordPolicy,
  getRecordStorageStat,
  manualCleanup,
  updateRecordPolicy,
} from '#/api/core/record';
import { MdiRefresh } from '#/icons/index';
import { dateFormat, formatBytes } from '#/utils/util';

/** 策略表单 */
const policy = reactive({
  enabled: false,
  retentionDays: 30,
  cleanupInterval: 60,
  remark: '' as string,
  lastCleanupTime: null as null | string,
});
const policyLoading = ref(false);
const saving = ref(false);

/** 统计卡 */
const stat = reactive<Record<string, any>>({
  totalCount: 0,
  totalSize: 0,
  retentionDays: 30,
  expiredCount: 0,
  enabled: false,
  cleanupInterval: 60,
  lastCleanupTime: null,
  nextCleanupTime: null,
  lastReleasedSize: 0,
  lastCleanupStatus: null,
  failedCount: 0,
});

/** 清理日志表格 */
const logLoading = ref(false);
const logList = ref<any[]>([]);
const logTotal = ref(0);
const logQuery = reactive<{
  cleanupType: string;
  pi: number;
  ps: number;
  status: string;
}>({
  pi: 1,
  ps: 10,
  cleanupType: '',
  status: '',
});

const cleanupTypeOptions = [
  { label: '全部类型', value: '' },
  { label: '自动清理', value: 'AUTO' },
  { label: '手动清理', value: 'MANUAL' },
];
const statusOptions = [
  { label: '全部状态', value: '' },
  { label: '成功', value: 'SUCCESS' },
  { label: '部分成功', value: 'PARTIAL' },
  { label: '失败', value: 'FAILED' },
  { label: '执行中', value: 'RUNNING' },
];

const statusMap: Record<string, { text: string; type: string }> = {
  SUCCESS: { text: '成功', type: 'success' },
  PARTIAL: { text: '部分成功', type: 'warning' },
  FAILED: { text: '失败', type: 'error' },
  RUNNING: { text: '执行中', type: 'info' },
};
const typeMap: Record<string, string> = { AUTO: '自动', MANUAL: '手动' };

const detailVisible = ref(false);
const detailRow = ref<any>(null);
const manualLoading = ref(false);

function fmtTime(value: any) {
  if (!value) return '—';
  try {
    const num = Number(value);
    // 后端 java.util.Date 经 Jackson 序列化为「毫秒」时间戳（13 位），
    // 而公共 dateFormat 内部用 moment.unix() 按「秒」解析，直接传入会得到 5 万多年的年份。
    // 这里识别毫秒并换算成秒再交给 dateFormat；秒级时间戳保持原样。
    if (Number.isFinite(num) && Math.abs(num) >= 1e11) {
      return dateFormat(String(Math.floor(num / 1000)));
    }
    return dateFormat(typeof value === 'string' ? value : String(value));
  } catch {
    return String(value);
  }
}

async function loadPolicy() {
  policyLoading.value = true;
  try {
    const res: any = await getRecordPolicy();
    const data = res?.data ?? res;
    if (data) {
      policy.enabled = !!data.enabled;
      policy.retentionDays = data.retentionDays ?? 30;
      policy.cleanupInterval = data.cleanupInterval ?? 60;
      policy.remark = data.remark ?? '';
      policy.lastCleanupTime = data.lastCleanupTime ?? null;
    }
  } finally {
    policyLoading.value = false;
  }
}

async function loadStat() {
  const res: any = await getRecordStorageStat();
  const data = res?.data ?? res;
  if (data) {
    Object.assign(stat, data);
  }
}

async function loadLogs() {
  logLoading.value = true;
  try {
    const res: any = await getCleanupLogPage({ ...logQuery });
    logList.value = res?.data ?? [];
    logTotal.value = res?.total ?? 0;
  } finally {
    logLoading.value = false;
  }
}

async function refreshAll() {
  await Promise.all([loadPolicy(), loadStat(), loadLogs()]);
}

async function handleSavePolicy() {
  if (policy.retentionDays < 1) {
    message.warning('保留天数至少为 1 天');
    return;
  }
  if (policy.cleanupInterval < 1) {
    message.warning('清理间隔至少为 1 分钟');
    return;
  }
  saving.value = true;
  try {
    await updateRecordPolicy({
      enabled: policy.enabled,
      retentionDays: policy.retentionDays,
      cleanupInterval: policy.cleanupInterval,
      remark: policy.remark || undefined,
    });
    message.success('保存成功');
    await Promise.all([loadPolicy(), loadStat()]);
  } finally {
    saving.value = false;
  }
}

async function handleManualCleanup() {
  manualLoading.value = true;
  try {
    const res: any = await manualCleanup();
    if (res?.code === 0 || res?.data) {
      message.success('清理任务已执行完成');
    } else {
      message.warning(res?.msg ?? '清理未执行');
    }
    await Promise.all([loadStat(), loadLogs()]);
  } finally {
    manualLoading.value = false;
  }
}

function handleSearchLogs() {
  logQuery.pi = 1;
  loadLogs();
}
function handleResetLogs() {
  logQuery.cleanupType = '';
  logQuery.status = '';
  logQuery.pi = 1;
  loadLogs();
}
function openDetail(row: any) {
  detailRow.value = row;
  detailVisible.value = true;
}

const columns = [
  { title: '编号', key: 'id', width: 150, ellipsis: true },
  {
    title: '类型',
    key: 'cleanupType',
    width: 90,
    render: (row: any) => typeMap[row.cleanupType] ?? row.cleanupType,
  },
  {
    title: '状态',
    key: 'status',
    width: 100,
    render: (row: any) => {
      const s = statusMap[row.status] ?? { text: row.status, type: 'default' };
      return h(
        NTag,
        { type: s.type as any, size: 'small', round: true, bordered: false },
        () => s.text,
      );
    },
  },
  {
    title: '保留天数',
    key: 'retentionDays',
    width: 100,
    render: (row: any) => `${row.retentionDays} 天`,
  },
  {
    title: '待清理 / 成功 / 失败',
    key: 'counts',
    width: 180,
    render: (row: any) =>
      `${row.totalCount ?? 0} / ${row.successCount ?? 0} / ${row.failedCount ?? 0}`,
  },
  {
    title: '释放空间',
    key: 'deletedSize',
    width: 110,
    render: (row: any) => formatBytes(Number(row.deletedSize ?? 0)),
  },
  {
    title: '开始时间',
    key: 'startTime',
    width: 170,
    render: (row: any) => fmtTime(row.startTime),
  },
  {
    title: '结束时间',
    key: 'endTime',
    width: 170,
    render: (row: any) => fmtTime(row.endTime),
  },
  {
    title: '操作',
    key: 'actions',
    width: 90,
    fixed: 'right',
    render: (row: any) =>
      h(
        NButton,
        {
          size: 'small',
          quaternary: true,
          type: 'primary',
          onClick: () => openDetail(row),
        },
        () => '详情',
      ),
  },
];

const statCards = computed(() => [
  {
    label: '录像文件总数',
    value: String(stat.totalCount ?? 0),
    iconClass: 'icon-[mdi--file-video]',
    color: '#2563eb',
  },
  {
    label: '录像总容量',
    value: formatBytes(Number(stat.totalSize ?? 0)),
    iconClass: 'icon-[mdi--database]',
    color: '#7c3aed',
  },
  {
    label: '当前保留天数',
    value: `${stat.retentionDays ?? 0} 天`,
    iconClass: 'icon-[mdi--calendar-clock]',
    color: '#0891b2',
  },
  {
    label: '已过期录像',
    value: String(stat.expiredCount ?? 0),
    iconClass: 'icon-[mdi--clock-alert]',
    color: '#dc2626',
  },
  {
    label: '最近一次清理',
    value: fmtTime(stat.lastCleanupTime),
    iconClass: 'icon-[mdi--broom]',
    color: '#059669',
  },
  {
    label: '最近释放空间',
    value: formatBytes(Number(stat.lastReleasedSize ?? 0)),
    iconClass: 'icon-[mdi--trash-can]',
    color: '#d97706',
  },
  {
    label: '清理失败次数',
    value: String(stat.failedCount ?? 0),
    iconClass: 'icon-[mdi--alert-circle]',
    color: '#db2777',
  },
]);

onMounted(refreshAll);
</script>

<template>
  <Page>
    <!-- 渐变身份卡 -->
    <div
      class="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-4 text-white shadow-sm"
    >
      <span class="icon-[mdi--database-settings] text-2xl opacity-90"></span>
      <div class="min-w-0 flex-1">
        <div class="text-base font-semibold">录像存储配置</div>
        <div class="mt-0.5 text-xs text-white/80">
          统一维护录像的保留期限与自动覆盖策略，超时录像自动清理并同步释放存储空间
        </div>
      </div>
      <NButton size="small" ghost @click="refreshAll">
        <template #icon><MdiRefresh /></template>
        刷新
      </NButton>
    </div>

    <!-- 统计卡 -->
    <NGrid :cols="4" :x-gap="12" :y-gap="12" responsive="screen" class="mb-4">
      <NGridItem v-for="card in statCards" :key="card.label" :span="1">
        <div
          class="flex items-center gap-3 rounded-xl border border-gray-200/80 bg-white px-4 py-3 shadow-sm dark:border-gray-700 dark:bg-gray-900/40"
        >
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg text-white"
            :style="{ backgroundColor: card.color }"
            :class="card.iconClass"
          ></span>
          <div class="min-w-0">
            <div class="truncate text-xs opacity-60">{{ card.label }}</div>
            <div class="mt-0.5 truncate text-lg font-semibold">
              {{ card.value }}
            </div>
          </div>
        </div>
      </NGridItem>
    </NGrid>

    <!-- 策略配置 -->
    <NCard class="mb-4" title="录像存储策略" size="small">
      <template #header-extra>
        <NSpace align="center" :size="12">
          <NText depth="3" class="text-xs">
            自动覆盖：{{ policy.enabled ? '已开启' : '已关闭' }} · 下次清理
            {{ fmtTime(stat.nextCleanupTime) }}
          </NText>
          <NButton
            type="primary"
            size="small"
            :loading="saving"
            @click="handleSavePolicy"
          >
            保存策略
          </NButton>
        </NSpace>
      </template>
      <NSpin :show="policyLoading">
        <NForm label-placement="left" label-width="140" :show-feedback="false">
          <NGrid :cols="3" :x-gap="24" responsive="screen">
            <NGridItem>
              <NFormItem
                label="自动覆盖"
                :label-style="{ whiteSpace: 'nowrap' }"
              >
                <NSwitch v-model:value="policy.enabled">
                  <template #checked>开启</template>
                  <template #unchecked>关闭</template>
                </NSwitch>
              </NFormItem>
            </NGridItem>
            <NGridItem>
              <NFormItem
                label="保留天数（天）"
                :label-style="{ whiteSpace: 'nowrap' }"
              >
                <NInputNumber
                  v-model:value="policy.retentionDays"
                  :min="1"
                  :max="3650"
                  class="w-full"
                />
              </NFormItem>
            </NGridItem>
            <NGridItem>
              <NFormItem
                label="清理间隔（分钟）"
                :label-style="{ whiteSpace: 'nowrap' }"
              >
                <NInputNumber
                  v-model:value="policy.cleanupInterval"
                  :min="1"
                  :max="10080"
                  class="w-full"
                />
              </NFormItem>
            </NGridItem>
            <NGridItem :span="3">
              <NFormItem label="备注" :label-style="{ whiteSpace: 'nowrap' }">
                <NInput
                  v-model:value="policy.remark"
                  type="textarea"
                  :rows="2"
                  placeholder="可选：策略说明"
                />
              </NFormItem>
            </NGridItem>
          </NGrid>
        </NForm>
        <div class="mt-1 text-xs opacity-60">
          过期判定：录像结束时间（开始时间 + 时长）早于「当前时间 −
          保留天数」即视为过期；仅清理已结束的录像，正在录制或观看的录像将自动跳过到下一轮。
        </div>
      </NSpin>
    </NCard>

    <!-- 最近清理记录 -->
    <NCard title="最近清理记录" size="small">
      <template #header-extra>
        <NSpace align="center" :size="8">
          <NSelect
            v-model:value="logQuery.cleanupType"
            :options="cleanupTypeOptions"
            size="small"
            class="w-32"
            @update:value="handleSearchLogs"
          />
          <NSelect
            v-model:value="logQuery.status"
            :options="statusOptions"
            size="small"
            class="w-32"
            @update:value="handleSearchLogs"
          />
          <NButton size="small" quaternary @click="handleResetLogs">
            重置
          </NButton>
          <NButton size="small" quaternary @click="loadLogs">
            <template #icon><MdiRefresh /></template>
          </NButton>
          <NPopconfirm @positive-click="handleManualCleanup">
            <template #trigger>
              <NButton size="small" type="primary" :loading="manualLoading">
                立即清理
              </NButton>
            </template>
            确认按当前保留天数（{{ policy.retentionDays }}
            天）执行清理？预计清理
            {{ stat.expiredCount }} 条录像，操作不可恢复。
          </NPopconfirm>
        </NSpace>
      </template>
      <NSpin :show="logLoading">
        <NDataTable
          :columns="columns as any"
          :data="logList"
          :row-key="(row: any) => row.id"
          :bordered="false"
          size="small"
        />
        <div class="mt-3 flex justify-end">
          <NPagination
            v-model:page="logQuery.pi"
            v-model:page-size="logQuery.ps"
            :item-count="logTotal"
            :page-slot="5"
            size="small"
            show-size-picker
            :page-sizes="[10, 20, 50, 100]"
            @update:page="loadLogs"
            @update:page-size="loadLogs"
          />
        </div>
      </NSpin>
    </NCard>

    <!-- 详情弹窗 -->
    <NModal
      v-model:show="detailVisible"
      preset="dialog"
      title="清理记录详情"
      style="width: 620px"
    >
      <template v-if="detailRow">
        <div class="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <div><NText depth="3">编号：</NText>{{ detailRow.id }}</div>
          <div>
            <NText depth="3">类型：</NText
            >{{ typeMap[detailRow.cleanupType] ?? detailRow.cleanupType }}
          </div>
          <div>
            <NText depth="3">状态：</NText
            >{{ statusMap[detailRow.status]?.text ?? detailRow.status }}
          </div>
          <div>
            <NText depth="3">保留天数：</NText>{{ detailRow.retentionDays }} 天
          </div>
          <div>
            <NText depth="3">截止时间：</NText
            >{{ fmtTime(detailRow.cutoffTime) }}
          </div>
          <div>
            <NText depth="3">释放空间：</NText
            >{{ formatBytes(Number(detailRow.deletedSize ?? 0)) }}
          </div>
          <div>
            <NText depth="3">待清理：</NText>{{ detailRow.totalCount ?? 0 }}
          </div>
          <div>
            <NText depth="3">成功：</NText>{{ detailRow.successCount ?? 0 }}
          </div>
          <div>
            <NText depth="3">失败：</NText>{{ detailRow.failedCount ?? 0 }}
          </div>
          <div>
            <NText depth="3">开始时间：</NText
            >{{ fmtTime(detailRow.startTime) }}
          </div>
          <div>
            <NText depth="3">结束时间：</NText>{{ fmtTime(detailRow.endTime) }}
          </div>
        </div>
        <div
          v-if="detailRow.errorMessage"
          class="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-600 dark:bg-red-900/20"
        >
          <NText depth="3" class="font-semibold">错误信息：</NText>
          <div class="mt-1 whitespace-pre-wrap break-all">
            {{ detailRow.errorMessage }}
          </div>
        </div>
      </template>
    </NModal>
  </Page>
</template>
