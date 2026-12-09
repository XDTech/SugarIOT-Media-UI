<!-- eslint-disable no-unused-vars -->
<script lang="ts" setup>
import type { VxeGridProps } from '#/adapter/vxe-table';

import { ref } from 'vue';

import { Page, useVbenModal } from '@vben/common-ui';

import {
  NButton,
  NCard,
  NGrid,
  NGridItem,
  NInput,
  NPopconfirm,
  NTag,
  NText,
  NTooltip,
} from 'naive-ui';

import { useVbenForm } from '#/adapter/form';
import { message } from '#/adapter/naive';
import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { fetchClosePush, fetchDeletePush, fetchPushList } from '#/api';
import { fetchSendBye } from '#/api/core/gb';
import {
  antdDelete,
  antdDisconnect,
  antdEdit,
  MdiRefresh,
  MsPlay,
  SecurityIcon,
} from '#/icons/index';
import dayjs, { formatDuration } from '#/utils/dayjs-util';
import { copyToClipboard, getStreamPrefix } from '#/utils/util';

import PlayerComponent from '../player/index.vue';
import StreamPushFormModal from './components/stream-push-form-modal.vue';

interface RowType {
  [key: string]: any;
}

const tenantCodePrefix = ref(getStreamPrefix());
const types = ref();

/** 统计（基于当前页） */
const stats = ref({ total: 0, online: 0, viewers: 0 });

/** 查询区：默认折叠 */
const filtersExpanded = ref(false);
const quickName = ref('');
const queryParams = ref<Record<string, any>>({});

const typesOptions = [
  { label: '全部类型', value: '' },
  { label: 'RTP', value: 'rtp' },
  { label: 'Proxy', value: 'proxy' },
  { label: 'Live', value: 'live' },
];
const statusOptions = [
  { label: '全部状态', value: '' },
  { label: '正在推流', value: 'online' },
  { label: '暂未推流', value: 'offline' },
];

const [SearchForm, searchFormApi] = useVbenForm({
  showDefaultActions: false,
  layout: 'vertical',
  wrapperClass: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-1',
  commonConfig: { componentProps: { class: 'w-full' } },
  schema: [
    {
      component: 'Input',
      fieldName: 'name',
      label: '名称',
      componentProps: { placeholder: '请输入名称', clearable: true },
    },
    {
      component: 'Input',
      fieldName: 'app',
      label: '应用名',
      componentProps: { placeholder: '请输入应用名', clearable: true },
    },
    {
      component: 'Input',
      fieldName: 'stream',
      label: '流地址',
      componentProps: { placeholder: '请输入流标识', clearable: true },
    },
    {
      component: 'Select',
      fieldName: 'status',
      label: '推流状态',
      componentProps: { options: statusOptions },
    },
    {
      component: 'Select',
      fieldName: 'types',
      label: '推流类型',
      componentProps: { options: typesOptions },
    },
    {
      component: 'Input',
      fieldName: 'schema',
      label: '推流方式',
      componentProps: { placeholder: '请输入推流协议', clearable: true },
    },
    {
      component: 'Input',
      fieldName: 'originTypeStr',
      label: '产生源类型',
      componentProps: { placeholder: '请输入产生源类型', clearable: true },
    },
  ],
});

function handleQuickSearch() {
  queryParams.value = { name: quickName.value || undefined };
  gridApi.query();
}

async function handleSearch() {
  const values: Record<string, any> = await searchFormApi.getValues();
  queryParams.value = Object.fromEntries(
    Object.entries(values).filter(
      ([, v]) => v !== '' && v !== undefined && v !== null,
    ),
  );
  gridApi.query();
}

async function handleReset() {
  await searchFormApi.resetForm();
  quickName.value = '';
  queryParams.value = {};
  gridApi.query();
}

async function toggleFilters() {
  if (filtersExpanded.value) {
    const values: Record<string, any> = await searchFormApi.getValues();
    quickName.value = values.name ?? '';
  } else {
    await searchFormApi.setValues({ name: quickName.value });
  }
  filtersExpanded.value = !filtersExpanded.value;
}

const gridOptions: VxeGridProps<RowType> = {
  columns: [
    { title: '序号', type: 'seq', width: 56, fixed: 'left' },
    {
      title: '名称',
      field: 'name',
      minWidth: 180,
      fixed: 'left',
      slots: { default: 'name' },
    },
    {
      field: 'app',
      title: '应用名',
      minWidth: 130,
      slots: { default: 'app' },
    },
    {
      field: 'stream',
      title: '流地址',
      minWidth: 200,
      slots: { default: 'stream' },
    },
    {
      field: 'status',
      title: '状态',
      width: 110,
      slots: { default: 'status' },
    },
    {
      field: 'totalReaderCount',
      title: '观看人数',
      width: 110,
      slots: { default: 'totalReaderCount' },
    },
    {
      field: 'bytesSpeed',
      title: '速度',
      minWidth: 130,
    },
    {
      field: 'schema',
      title: '推流方式',
      width: 120,
      slots: { default: 'schema' },
    },
    {
      field: 'originTypeStr',
      title: '产生源类型',
      minWidth: 140,
    },
    {
      field: 'aliveSecond',
      title: '持续时间',
      width: 130,
      slots: { default: 'aliveSecond' },
    },
    {
      field: 'pushAt',
      title: '最近推流时间',
      formatter: 'formatDateTime',
      minWidth: 170,
    },
    {
      field: 'createAt',
      title: '创建时间',
      formatter: 'formatDateTime',
      minWidth: 170,
    },
    {
      field: 'updateAt',
      title: '更新时间',
      formatter: 'formatDateTime',
      minWidth: 170,
    },
    {
      field: 'action',
      fixed: 'right',
      slots: { default: 'action' },
      title: '操作',
      width: 210,
    },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: {},
  exportConfig: {},
  importConfig: {},
  proxyConfig: {
    response: {
      result: 'data',
      total: 'total',
    },
    ajax: {
      query: async ({ page }) => {
        try {
          loading(true);
          const res: any = await fetchPushList({
            pi: page.currentPage,
            ps: page.pageSize,
            ...queryParams.value,
          });
          const rows = res?.data ?? [];
          stats.value = {
            total: res?.total ?? rows.length,
            online: rows.filter((r: any) => r.status === 'online').length,
            viewers: rows.reduce(
              (sum: number, r: any) => sum + (Number(r.totalReaderCount) || 0),
              0,
            ),
          };
          return { data: rows, total: res?.total ?? rows.length };
        } finally {
          setTimeout(() => loading(false), 200);
        }
      },
    },
  },
  toolbarConfig: {
    custom: true,
    export: true,
    import: false,
    refresh: true,
    zoom: true,
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });

function loading(params: boolean) {
  gridApi.setLoading(params);
}

const [streamModal, streamModalAPI] = useVbenModal({
  connectedComponent: StreamPushFormModal,
  onOpenChange: (open) => {
    if (!open && streamModalAPI.getData()?.refresh) {
      gridApi.reload();
    }
  },
});

function edit(item: any) {
  streamModalAPI.setState({ title: `编辑【${item.name}】` });
  streamModalAPI.setData({ operator: 'edit', ...item });
  streamModalAPI.open();
}

async function deleteItem(id: string) {
  loading(true);
  try {
    await fetchDeletePush(id);
    message.success('操作成功');
    gridApi.query();
  } finally {
    loading(false);
  }
}

// 播放器 modal
const [playerModal, playerModalAPI] = useVbenModal({
  draggable: true,
  footer: false,
});

const item = ref();
const title = ref();
function openPlayer(i: any) {
  item.value = i;
  title.value = `【${i.name}】视频预览`;
  types.value = i.app;
  playerModalAPI.open();
}

async function closePlayer(row: any) {
  loading(true);
  try {
    await (row.app === 'rtp'
      ? fetchSendBye(row.relevanceId)
      : fetchClosePush(row.id));
    gridApi.query();
    message.success('操作成功');
  } finally {
    loading(false);
  }
}

function playSuccess(_id: string) {
  // ignore
}

async function copy(text: string) {
  await copyToClipboard(text);
  message.success('复制成功');
}
</script>

<template>
  <Page auto-content-height content-class="flex flex-col">
    <!-- 渐变身份卡 -->
    <div
      class="mb-3 flex shrink-0 flex-wrap items-center gap-3 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-5 py-3.5 text-white shadow-sm"
    >
      <span
        class="icon-[mdi--upload-network-outline] text-2xl opacity-90"
      ></span>
      <div class="min-w-0 flex-1">
        <div class="text-base font-semibold">推流代理管理</div>
        <div class="mt-0.5 text-xs text-white/80">
          统一管理向 流媒体服务推送视频流的任务与实时状态
        </div>
      </div>
      <span
        class="shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-medium"
      >
        共 {{ stats.total }} 条推流
      </span>
      <NButton
        size="small"
        class="shrink-0 !border-white/40 !bg-white/10 !text-white"
        @click="gridApi.query()"
      >
        <template #icon><MdiRefresh /></template>
        <span class="text-white">刷新</span>
      </NButton>
    </div>

    <!-- 统计卡片 -->
    <NGrid :cols="4" :x-gap="12" :y-gap="12" class="mb-3 shrink-0">
      <NGridItem>
        <NCard size="small" class="stat-card stat-total">
          <div class="stat-card-inner">
            <div class="stat-badge">
              <span class="icon-[mdi--format-list-bulleted]"></span>
            </div>
            <div class="stat-content">
              <div class="stat-label">推流总数</div>
              <div class="stat-value">{{ stats.total }}</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-online">
          <div class="stat-card-inner">
            <div class="stat-badge">
              <span class="icon-[mdi--check-circle-outline]"></span>
            </div>
            <div class="stat-content">
              <div class="stat-label">
                正在推流<span class="stat-scope">本页</span>
              </div>
              <div class="stat-value">{{ stats.online }}</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-viewers">
          <div class="stat-card-inner">
            <div class="stat-badge">
              <span class="icon-[mdi--eye-outline]"></span>
            </div>
            <div class="stat-content">
              <div class="stat-label">
                观看人数<span class="stat-scope">本页</span>
              </div>
              <div class="stat-value">{{ stats.viewers }}</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-help">
          <div class="stat-card-inner">
            <div class="stat-badge">
              <span class="icon-[mdi--information-outline]"></span>
            </div>
            <div class="stat-content">
              <div class="stat-label">状态说明</div>
              <div class="stat-hint">实时同步</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
    </NGrid>

    <!-- 查询区（默认折叠） -->
    <div
      class="mb-3 shrink-0 rounded-xl border border-gray-200/80 bg-gray-50/40 p-3.5 dark:border-gray-700 dark:bg-gray-900/30"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 text-sm font-semibold">
          <span class="icon-[mdi--magnify] text-primary"></span>
          筛选条件
          <NTag
            v-if="!filtersExpanded"
            size="small"
            round
            :bordered="false"
            type="info"
          >
            常用
          </NTag>
          <NTag v-else size="small" round :bordered="false" type="success">
            全部条件
          </NTag>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <NInput
            v-if="!filtersExpanded"
            v-model:value="quickName"
            size="small"
            placeholder="输入名称快速查询"
            clearable
            class="!w-[220px]"
            @keyup.enter="handleQuickSearch"
          />
          <NButton size="small" @click="handleReset">
            <template #icon><span class="icon-[mdi--restore]"></span></template>
            重置
          </NButton>
          <NButton
            size="small"
            type="primary"
            @click="filtersExpanded ? handleSearch() : handleQuickSearch()"
          >
            <template #icon><span class="icon-[mdi--magnify]"></span></template>
            查询
          </NButton>
          <NButton size="small" quaternary @click="toggleFilters">
            <template #icon>
              <span
                :class="
                  filtersExpanded
                    ? 'icon-[mdi--chevron-up]'
                    : 'icon-[mdi--chevron-down]'
                "
              ></span>
            </template>
            {{ filtersExpanded ? '收起' : '展开' }}
          </NButton>
        </div>
      </div>
      <div v-show="filtersExpanded" class="mt-3">
        <SearchForm />
      </div>
    </div>

    <!-- 表格 -->
    <div class="min-h-0 flex-1">
      <Grid
        table-title="推流列表"
        table-title-help="状态、观看人数与速度由 流媒体服务实时同步"
      >
        <template #name="{ row }">
          <div class="flex items-center gap-1.5">
            <span
              class="icon-[mdi--upload-network-outline] text-primary"
            ></span>
            <NText strong>{{ row.name }}</NText>
          </div>
        </template>

        <template #app="{ row }">
          <NTag round size="small" type="info" :bordered="false">
            {{ row.app }}
          </NTag>
        </template>

        <template #stream="{ row }">
          <NTag
            round
            size="small"
            type="info"
            :bordered="false"
            class="cursor-pointer"
            @click="copy(row.stream)"
          >
            {{
              row.app === 'rtp'
                ? row.stream
                : row.stream?.slice(tenantCodePrefix.length)
            }}
          </NTag>
        </template>

        <template #status="{ row }">
          <NTag
            :type="row.status === 'online' ? 'success' : 'error'"
            size="small"
            round
            :bordered="false"
          >
            <template #icon>
              <span
                class="status-dot"
                :style="{
                  backgroundColor:
                    row.status === 'online' ? '#18a058' : '#d03050',
                }"
              ></span>
            </template>
            {{ row.status === 'online' ? '正在推流' : '暂未推流' }}
          </NTag>
        </template>

        <template #totalReaderCount="{ row }">
          <NTag
            :type="row.totalReaderCount > 0 ? 'success' : 'default'"
            size="small"
            round
            :bordered="false"
          >
            {{ row.totalReaderCount ?? 0 }}
          </NTag>
        </template>

        <template #schema="{ row }">
          <NTag round size="small" type="primary" :bordered="false">
            {{ row.schema }}
          </NTag>
        </template>

        <template #aliveSecond="{ row }">
          <NTag round size="small" type="primary" :bordered="false">
            {{
              formatDuration(dayjs.duration(row.aliveSecond, 'seconds')) || '0'
            }}
          </NTag>
        </template>

        <template #action="{ row }">
          <div class="flex items-center gap-1">
            <NTooltip trigger="hover">
              <template #trigger>
                <NButton
                  circle
                  quaternary
                  size="small"
                  type="primary"
                  @click="openPlayer(row)"
                >
                  <template #icon><MsPlay /></template>
                </NButton>
              </template>
              播放流
            </NTooltip>
            <NTooltip trigger="hover">
              <template #trigger>
                <NButton
                  circle
                  quaternary
                  size="small"
                  type="info"
                  @click="copy(row.secret)"
                >
                  <template #icon><SecurityIcon /></template>
                </NButton>
              </template>
              复制鉴权码
            </NTooltip>
            <NTooltip trigger="hover">
              <template #trigger>
                <NPopconfirm @positive-click="closePlayer(row)">
                  <template #trigger>
                    <NButton circle quaternary size="small" type="warning">
                      <template #icon><antdDisconnect /></template>
                    </NButton>
                  </template>
                  确定关闭推流吗？
                </NPopconfirm>
              </template>
              关闭推流
            </NTooltip>
            <NTooltip trigger="hover">
              <template #trigger>
                <NButton
                  circle
                  quaternary
                  size="small"
                  type="primary"
                  @click="edit(row)"
                >
                  <template #icon><antdEdit /></template>
                </NButton>
              </template>
              编辑
            </NTooltip>
            <NPopconfirm @positive-click="deleteItem(row.id)">
              <template #trigger>
                <NButton circle quaternary size="small" type="error">
                  <template #icon><antdDelete /></template>
                </NButton>
              </template>
              确定要删除吗？
            </NPopconfirm>
          </div>
        </template>
      </Grid>
    </div>

    <streamModal />

    <playerModal :title="title" class="h-[600px] w-[800px]">
      <PlayerComponent
        v-model:model-value="item"
        :types="types"
        @play-success="playSuccess"
      />
    </playerModal>
  </Page>
</template>

<style scoped>
.stat-card {
  background: linear-gradient(
    135deg,
    rgba(var(--stat-rgb), 0.1),
    rgba(var(--stat-rgb), 0.02)
  );
  border: 1px solid rgba(var(--stat-rgb), 0.16);
  border-radius: 12px;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease;
}

.stat-card:hover {
  box-shadow: 0 6px 16px rgba(var(--stat-rgb), 0.16);
  transform: translateY(-2px);
}

.stat-card-inner {
  display: flex;
  gap: 14px;
  align-items: center;
  min-height: 46px;
}

.stat-badge {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 46px;
  color: rgb(var(--stat-rgb));
  background: rgba(var(--stat-rgb), 0.14);
  border-radius: 12px;
}

.stat-badge span {
  font-size: 24px;
  line-height: 1;
}

.stat-content {
  min-width: 0;
}

.stat-label {
  margin-bottom: 3px;
  font-size: 12px;
  white-space: nowrap;
  opacity: 0.7;
}

.stat-scope {
  margin-left: 6px;
  font-size: 10px;
  opacity: 0.7;
}

.stat-value {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.5px;
}

.stat-hint {
  font-size: 18px;
  font-weight: 600;
  opacity: 0.8;
}

.stat-total {
  --stat-rgb: 24, 160, 88;
}

.stat-online {
  --stat-rgb: 32, 128, 240;
}

.stat-viewers {
  --stat-rgb: 124, 58, 237;
}

.stat-help {
  --stat-rgb: 240, 160, 0;
}

.status-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
</style>
