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

import { message } from '#/adapter/naive';
import { useVbenForm } from '#/adapter/form';
import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { fetchClosePull, fetchDelPull, fetchPullList } from '#/api';
import {
  antdDelete,
  antdDisconnect,
  antdEdit,
  MdiPlus,
  MdiRefresh,
  MsPlay,
  SecurityIcon,
} from '#/icons/index';
import { copyToClipboard, getStreamPrefix } from '#/utils/util';

import PlayerComponent from '../player/index.vue';
import StreamPullFormModal from './components/stream-pull-form-modal.vue';

interface RowType {
  [key: string]: any;
}

const tenantCodePrefix = ref(getStreamPrefix());

/** 统计（基于当前页） */
const stats = ref({ total: 0, playing: 0, pull: 0, mp4: 0 });

/** 查询区：默认折叠 */
const filtersExpanded = ref(false);
const quickName = ref('');
const queryParams = ref<Record<string, any>>({});

const playerTypeOptions = [
  { label: '全部方式', value: '' },
  { label: '分配节点', value: 'manual' },
  { label: '负载均衡', value: 'balance' },
];
const boolOptions = [
  { label: '全部', value: '' },
  { label: '是', value: 'true' },
  { label: '否', value: 'false' },
];
const statusOptions = [
  { label: '全部状态', value: '' },
  { label: '正在拉流', value: '0' },
  { label: '暂未拉流', value: '1' },
];
const autoCloseOptions = [
  { label: '全部', value: '' },
  { label: '关闭拉流', value: 'no' },
  { label: '保持开启', value: 'ignore' },
  { label: '是', value: 'yes' },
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
      label: '拉流状态',
      componentProps: { options: statusOptions },
    },
    {
      component: 'Select',
      fieldName: 'playerType',
      label: '播放方式',
      componentProps: { options: playerTypeOptions },
    },
    {
      component: 'Select',
      fieldName: 'enablePull',
      label: '自动拉流',
      componentProps: { options: boolOptions },
    },
    {
      component: 'Select',
      fieldName: 'enableMp4',
      label: 'MP4录制',
      componentProps: { options: boolOptions },
    },
    {
      component: 'Select',
      fieldName: 'enableHls',
      label: 'HLS录制',
      componentProps: { options: boolOptions },
    },
    {
      component: 'Select',
      fieldName: 'enableAudio',
      label: '音频',
      componentProps: { options: boolOptions },
    },
    {
      component: 'Select',
      fieldName: 'autoClose',
      label: '无人观看',
      componentProps: { options: autoCloseOptions },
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
      minWidth: 190,
      slots: { default: 'stream' },
    },
    {
      field: 'status',
      title: '状态',
      width: 110,
      slots: { default: 'status' },
    },
    {
      field: 'url',
      title: '拉流地址',
      minWidth: 260,
      slots: { default: 'url' },
    },
    {
      field: 'timeoutSec',
      title: '超时时间(秒)',
      width: 130,
      titlePrefix: { content: '拉流超时时间' },
    },
    {
      field: 'playerType',
      title: '播放方式',
      width: 110,
      slots: { default: 'playerType' },
    },
    {
      field: 'nodeName',
      title: '播放节点',
      minWidth: 130,
      slots: { default: 'nodeName' },
    },
    {
      field: 'enablePull',
      title: '自动拉流',
      width: 100,
      slots: { default: 'enablePull' },
      titlePrefix: { content: '添加、程序启动后自动拉流' },
    },
    {
      field: 'enableAudio',
      title: '音频',
      width: 90,
      slots: { default: 'enableAudio' },
    },
    {
      field: 'enableMp4',
      title: 'MP4录制',
      width: 100,
      slots: { default: 'enableMp4' },
    },
    {
      field: 'enableHls',
      title: 'HLS录制',
      width: 100,
      slots: { default: 'enableHls' },
    },
    {
      field: 'autoClose',
      title: '无人观看',
      width: 120,
      slots: { default: 'autoClose' },
      titlePrefix: { content: '无人观看时候的处理' },
    },
    {
      field: 'createdAt',
      title: '创建时间',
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
          const res: any = await fetchPullList({
            pi: page.currentPage,
            ps: page.pageSize,
            ...queryParams.value,
          });
          const rows = res?.data ?? [];
          stats.value = {
            total: res?.total ?? rows.length,
            playing: rows.filter((r: any) => r.status === '0').length,
            pull: rows.filter((r: any) => r.enablePull).length,
            mp4: rows.filter((r: any) => r.enableMp4).length,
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
  connectedComponent: StreamPullFormModal,
  onOpenChange: (open) => {
    if (!open && streamModalAPI.getData()?.refresh) {
      gridApi.reload();
    }
  },
});

function add() {
  streamModalAPI.setState({ title: '添加拉流代理' });
  streamModalAPI.setData({ operator: 'add' });
  streamModalAPI.open();
}

function edit(item: any) {
  streamModalAPI.setState({ title: `编辑【${item.name}】` });
  streamModalAPI.setData({ operator: 'edit', ...item });
  streamModalAPI.open();
}

async function deleteItem(id: string) {
  loading(true);
  try {
    await fetchDelPull(id);
    message.success('操作成功');
    gridApi.query();
  } finally {
    loading(false);
  }
}

// 播放器 modal
const [playerModal, playerModalAPI] = useVbenModal({
  footer: false,
  draggable: true,
});

const item = ref();
const title = ref();
function openPlayer(i: any) {
  item.value = i;
  title.value = `【${i.name}】视频预览`;
  playerModalAPI.open();
}

async function closePlayer(row: any) {
  loading(true);
  try {
    await fetchClosePull(row.id);
    gridApi.query();
    message.success('操作成功');
  } finally {
    loading(false);
  }
}

function playSuccess(id: string) {
  const data = gridApi.grid.getData();
  const target = data.find((row: any) => row.id === id);
  if (target && target.status !== '0') {
    target.status = '0';
  }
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
      class="mb-3 flex flex-wrap items-center gap-3 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-5 py-3.5 text-white shadow-sm shrink-0"
    >
      <span class="icon-[mdi--download-network-outline] text-2xl opacity-90"></span>
      <div class="min-w-0 flex-1">
        <div class="text-base font-semibold">拉流代理管理</div>
        <div class="mt-0.5 text-xs text-white/80">
          统一管理第三方视频源的低延时拉流代理与录制策略
        </div>
      </div>
      <span class="shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-medium">
        共 {{ stats.total }} 条代理
      </span>
      <div class="flex shrink-0 items-center gap-2">
        <NButton
          size="small"
          class="!border-0 !bg-white/95 !text-cyan-600 shadow-sm"
          @click="add"
        >
          <template #icon><MdiPlus /></template>
          添加拉流代理
        </NButton>
        <NButton
          size="small"
          class="!border-white/40 !bg-white/10 !text-white"
          @click="gridApi.query()"
        >
          <template #icon><MdiRefresh /></template>
          <span class="text-white">刷新</span>
        </NButton>
      </div>
    </div>

    <!-- 统计卡片 -->
    <NGrid :cols="4" :x-gap="12" :y-gap="12" class="mb-3 shrink-0">
      <NGridItem>
        <NCard size="small" class="stat-card stat-total">
          <div class="stat-card-inner">
            <div class="stat-badge"><span class="icon-[mdi--format-list-bulleted]"></span></div>
            <div class="stat-content">
              <div class="stat-label">代理总数</div>
              <div class="stat-value">{{ stats.total }}</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-playing">
          <div class="stat-card-inner">
            <div class="stat-badge"><span class="icon-[mdi--play-circle-outline]"></span></div>
            <div class="stat-content">
              <div class="stat-label">正在拉流<span class="stat-scope">本页</span></div>
              <div class="stat-value">{{ stats.playing }}</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-pull">
          <div class="stat-card-inner">
            <div class="stat-badge"><span class="icon-[mdi--auto-download]"></span></div>
            <div class="stat-content">
              <div class="stat-label">自动拉流<span class="stat-scope">本页</span></div>
              <div class="stat-value">{{ stats.pull }}</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-mp4">
          <div class="stat-card-inner">
            <div class="stat-badge"><span class="icon-[mdi--record-circle-outline]"></span></div>
            <div class="stat-content">
              <div class="stat-label">MP4录制<span class="stat-scope">本页</span></div>
              <div class="stat-value">{{ stats.mp4 }}</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
    </NGrid>

    <!-- 查询区（默认折叠） -->
    <div
      class="mb-3 rounded-xl border border-gray-200/80 bg-gray-50/40 p-3.5 dark:border-gray-700 dark:bg-gray-900/30 shrink-0"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 text-sm font-semibold">
          <span class="icon-[mdi--magnify] text-primary"></span>
          筛选条件
          <NTag v-if="!filtersExpanded" size="small" round :bordered="false" type="info">常用</NTag>
          <NTag v-else size="small" round :bordered="false" type="success">全部条件</NTag>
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
          <NButton size="small" type="primary" @click="filtersExpanded ? handleSearch() : handleQuickSearch()">
            <template #icon><span class="icon-[mdi--magnify]"></span></template>
            查询
          </NButton>
          <NButton size="small" quaternary @click="toggleFilters">
            <template #icon>
              <span :class="filtersExpanded ? 'icon-[mdi--chevron-up]' : 'icon-[mdi--chevron-down]'"></span>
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
      <Grid table-title="拉流代理列表" table-title-help="状态与播放节点由 ZLM 媒体服务实时同步">
        <template #name="{ row }">
          <div class="flex items-center gap-1.5">
            <span class="icon-[mdi--download-network-outline] text-primary"></span>
            <NText strong>{{ row.name }}</NText>
          </div>
        </template>

        <template #app="{ row }">
          <NTag round size="small" type="info" :bordered="false">{{ row.app }}</NTag>
        </template>

        <template #stream="{ row }">
          <NTag round size="small" type="info" :bordered="false" class="cursor-pointer" @click="copy(row.stream)">
            {{ row.stream?.slice(tenantCodePrefix.length) }}
          </NTag>
        </template>

        <template #url="{ row }">
          <NText type="info" class="cursor-pointer" @click="copy(row.url)">{{ row.url }}</NText>
        </template>

        <template #status="{ row }">
          <NTag :type="row.status === '0' ? 'success' : 'error'" size="small" round :bordered="false">
            <template #icon>
              <span class="status-dot" :style="{ backgroundColor: row.status === '0' ? '#18a058' : '#d03050' }"></span>
            </template>
            {{ row.status === '0' ? '正在拉流' : '暂未拉流' }}
          </NTag>
        </template>

        <template #playerType="{ row }">
          <NTag :type="row.playerType === 'manual' ? 'success' : 'primary'" size="small" round :bordered="false">
            {{ row.playerType === 'manual' ? '分配节点' : '负载均衡' }}
          </NTag>
        </template>

        <template #nodeName="{ row }">
          <NTag :type="row.nodeName ? 'primary' : 'default'" size="small" round :bordered="false">
            {{ row.nodeName || '未分配' }}
          </NTag>
        </template>

        <template #enablePull="{ row }">
          <NTag :type="row.enablePull ? 'success' : 'default'" size="small" round :bordered="false">
            {{ row.enablePull ? '开启' : '关闭' }}
          </NTag>
        </template>
        <template #enableAudio="{ row }">
          <NTag :type="row.enableAudio ? 'success' : 'default'" size="small" round :bordered="false">
            {{ row.enableAudio ? '开启' : '关闭' }}
          </NTag>
        </template>
        <template #enableHls="{ row }">
          <NTag :type="row.enableHls ? 'success' : 'default'" size="small" round :bordered="false">
            {{ row.enableHls ? '开启' : '关闭' }}
          </NTag>
        </template>
        <template #enableMp4="{ row }">
          <NTag :type="row.enableMp4 ? 'success' : 'default'" size="small" round :bordered="false">
            {{ row.enableMp4 ? '开启' : '关闭' }}
          </NTag>
        </template>
        <template #autoClose="{ row }">
          <NTag
            :type="row.autoClose === 'no' ? 'error' : row.autoClose === 'ignore' ? 'primary' : 'default'"
            size="small"
            round
            :bordered="false"
          >
            {{ row.autoClose === 'no' ? '关闭拉流' : row.autoClose === 'ignore' ? '保持开启' : row.autoClose }}
          </NTag>
        </template>

        <template #action="{ row }">
          <div class="flex items-center gap-1">
            <NTooltip trigger="hover">
              <template #trigger>
                <NButton circle quaternary size="small" type="primary" @click="openPlayer(row)">
                  <template #icon><MsPlay /></template>
                </NButton>
              </template>
              播放流
            </NTooltip>
            <NTooltip trigger="hover">
              <template #trigger>
                <NPopconfirm @positive-click="closePlayer(row)">
                  <template #trigger>
                    <NButton circle quaternary size="small" type="warning">
                      <template #icon><antdDisconnect /></template>
                    </NButton>
                  </template>
                  确定关闭拉流代理吗？
                </NPopconfirm>
              </template>
              关闭拉流代理
            </NTooltip>
            <NTooltip trigger="hover">
              <template #trigger>
                <NButton circle quaternary size="small" type="primary" @click="edit(row)">
                  <template #icon><antdEdit /></template>
                </NButton>
              </template>
              编辑
            </NTooltip>
            <NTooltip trigger="hover">
              <template #trigger>
                <NButton circle quaternary size="small" type="info" @click="copy(row.secret)">
                  <template #icon><SecurityIcon /></template>
                </NButton>
              </template>
              复制鉴权码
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
        types="proxy"
        @play-success="playSuccess"
      />
    </playerModal>
  </Page>
</template>

<style scoped>
.stat-card {
  border-radius: 12px;
  background: linear-gradient(135deg, rgba(var(--stat-rgb), 0.1), rgba(var(--stat-rgb), 0.02));
  border: 1px solid rgba(var(--stat-rgb), 0.16);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 16px rgba(var(--stat-rgb), 0.16);
}
.stat-card-inner {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 46px;
}
.stat-badge {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 46px;
  border-radius: 12px;
  background: rgba(var(--stat-rgb), 0.14);
  color: rgb(var(--stat-rgb));
  flex-shrink: 0;
}
.stat-badge span {
  font-size: 24px;
  line-height: 1;
}
.stat-content {
  min-width: 0;
}
.stat-label {
  font-size: 12px;
  opacity: 0.7;
  margin-bottom: 3px;
  white-space: nowrap;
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
.stat-total {
  --stat-rgb: 24, 160, 88;
}
.stat-playing {
  --stat-rgb: 32, 128, 240;
}
.stat-pull {
  --stat-rgb: 124, 58, 237;
}
.stat-mp4 {
  --stat-rgb: 240, 160, 0;
}
.status-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
</style>
