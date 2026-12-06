<!-- eslint-disable no-unused-vars -->
<script lang="ts" setup>
import type { VxeGridProps } from '#/adapter/vxe-table';

import { computed, ref } from 'vue';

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
import {
  fetchChannelPageList,
  fetchDelChannel,
  fetchSendBye,
} from '#/api/core/gb';
import {
  antdDelete,
  antdDisconnect,
  antdEdit,
  MdiRefresh,
  MsPlay,
  SecurityIcon,
} from '#/icons/index';
import { copyToClipboard } from '#/utils/util';

import PlayerComponent from '../../player/index.vue';
import ChannelFormModal from '../components/channel-form-modal.vue';

interface RowType {
  [key: string]: any;
}

/** 统计（基于当前页数据，接口就绪后可改为全量统计） */
const stats = ref({ total: 0, online: 0, playing: 0, pull: 0 });
const currentRows = ref<any[]>([]);

/** 查询区：默认折叠，折叠态只保留一个快速名称输入 */
const filtersExpanded = ref(false);
const quickName = ref('');
const queryParams = ref<Record<string, any>>({});

// 展开态的全部查询条件
const statusOptions = [
  { label: '全部状态', value: '' },
  { label: '在线', value: 'online' },
  { label: '离线', value: 'offline' },
];
const ptzOptions = [
  { label: '全部类型', value: '' },
  { label: '球机', value: '1' },
  { label: '半球', value: '2' },
  { label: '固定枪机', value: '3' },
  { label: '遥控枪机', value: '4' },
];
const boolOptions = [
  { label: '全部', value: '' },
  { label: '是', value: 'true' },
  { label: '否', value: 'false' },
];
const syncedOptions = [
  { label: '全部', value: '' },
  { label: '已同步', value: 'true' },
  { label: '未同步', value: 'false' },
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
      label: '通道名称',
      componentProps: { placeholder: '请输入通道名称', clearable: true },
    },
    {
      component: 'Input',
      fieldName: 'channelCode',
      label: '通道编号',
      componentProps: { placeholder: '请输入国标通道编号', clearable: true },
    },
    {
      component: 'Input',
      fieldName: 'deviceName',
      label: '设备名称',
      componentProps: { placeholder: '请输入所属设备名称', clearable: true },
    },
    {
      component: 'Input',
      fieldName: 'deviceCode',
      label: '设备编号',
      componentProps: { placeholder: '请输入设备国标编号', clearable: true },
    },
    {
      component: 'Input',
      fieldName: 'manufacturer',
      label: '厂商',
      componentProps: { placeholder: '请输入厂商', clearable: true },
    },
    {
      component: 'Input',
      fieldName: 'model',
      label: '型号',
      componentProps: { placeholder: '请输入型号', clearable: true },
    },
    {
      component: 'Select',
      fieldName: 'status',
      label: '通道状态',
      componentProps: { options: statusOptions },
    },
    {
      component: 'Select',
      fieldName: 'ptzType',
      label: 'PTZ 类型',
      componentProps: { options: ptzOptions },
    },
    {
      component: 'Select',
      fieldName: 'enablePull',
      label: '自动拉流',
      componentProps: { options: boolOptions },
    },
    {
      component: 'Select',
      fieldName: 'synced',
      label: '同步状态',
      componentProps: { options: syncedOptions },
    },
  ],
});

/** 折叠态快速查询 */
function handleQuickSearch() {
  queryParams.value = { name: quickName.value || undefined };
  gridApi.query();
}

/** 展开态完整查询 */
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

/** 展开/收起时同步名称条件，避免切换后条件丢失 */
async function toggleFilters() {
  if (filtersExpanded.value) {
    const values: Record<string, any> = await searchFormApi.getValues();
    quickName.value = values.name ?? '';
  } else {
    await searchFormApi.setValues({ name: quickName.value });
  }
  filtersExpanded.value = !filtersExpanded.value;
}

// 同步状态派生值
function isSynced(row: any) {
  return !!row.syncTime;
}
const syncedRate = computed(() => {
  if (!currentRows.value.length) return 0;
  return Math.round(
    (currentRows.value.filter(isSynced).length / currentRows.value.length) * 100,
  );
});

const gridOptions: VxeGridProps<RowType> = {
  columns: [
    { title: '序号', type: 'seq', width: 56, fixed: 'left' },
    {
      title: '通道名称',
      field: 'channelName',
      minWidth: 180,
      fixed: 'left',
      slots: { default: 'name' },
    },
    {
      title: '通道编号',
      field: 'channelCode',
      minWidth: 190,
      slots: { default: 'channelCode' },
    },
    {
      field: 'deviceName',
      title: '所属设备',
      minWidth: 160,
      slots: { default: 'deviceName' },
    },
    {
      field: 'deviceCode',
      title: '设备编号',
      minWidth: 190,
      slots: { default: 'deviceCode' },
    },
    {
      title: '厂商',
      field: 'manufacturer',
      minWidth: 130,
    },
    {
      title: '地址',
      field: 'address',
      minWidth: 150,
    },
    {
      title: '类型',
      field: 'model',
      minWidth: 110,
    },
    {
      field: 'status',
      title: '通道状态',
      width: 100,
      slots: { default: 'status' },
    },
    {
      field: 'playStatus',
      title: '播放状态',
      width: 110,
      slots: { default: 'playStatus' },
    },
    {
      field: 'enablePull',
      title: '自动拉流',
      width: 100,
      slots: { default: 'enablePull' },
      titlePrefix: { content: '设备注册后是否自动拉流' },
    },
    {
      field: 'enableMp4',
      title: 'MP4录制',
      width: 100,
      slots: { default: 'enableMp4' },
    },
    {
      field: 'autoClose',
      title: '无人观看',
      width: 120,
      slots: { default: 'autoClose' },
      titlePrefix: { content: '无人观看时候的处理' },
    },
    {
      title: '经度',
      field: 'lng',
      minWidth: 130,
    },
    {
      title: '纬度',
      field: 'lat',
      minWidth: 130,
    },
    {
      title: 'PTZ类型',
      field: 'ptzType',
      width: 110,
      slots: { default: 'ptzType' },
    },
    {
      field: 'syncTime',
      title: '同步时间',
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
  proxyConfig: {
    response: {
      result: 'data',
      total: 'total',
    },
    ajax: {
      query: async ({ page }) => {
        try {
          loading(true);
          const res: any = await fetchChannelPageList({
            pi: page.currentPage,
            ps: page.pageSize,
            ...queryParams.value,
          });
          const rows = (res?.data ?? []).map((row: any) => ({
            ...row,
            playStatus: row.playStatus === 'online' || row.playStatus === true ? 'online' : 'offline',
          }));
          currentRows.value = rows;
          stats.value = {
            total: res?.total ?? rows.length,
            online: rows.filter((r: any) => r.status === 'online').length,
            playing: rows.filter((r: any) => r.playStatus === 'online').length,
            pull: rows.filter((r: any) => r.enablePull).length,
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

async function deleteItem(id: string) {
  loading(true);
  try {
    await fetchDelChannel(id);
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

const operator = ref('edit');

const [regModal, modalApi] = useVbenModal({
  connectedComponent: ChannelFormModal,
  onOpenChange: (open) => {
    if (!open && modalApi.getData()?.refresh) {
      gridApi.query();
    }
  },
});

const item = ref();
const title = ref();
function openPlayer(i: any) {
  item.value = i;
  title.value = `【${i.channelName}】视频预览`;
  playerModalAPI.open();
}

async function closePlayer(row: any) {
  try {
    await fetchSendBye(row.id);
    gridApi.query();
    message.success('操作成功');
  } catch {
    // ignore
  }
}

// 播放成功回调，修改状态为 offline
function playSuccess(id: string) {
  const data = gridApi.grid.getData();
  const target = data.find((row: any) => row.id === id);
  if (target && target.playStatus !== 'online') {
    target.playStatus = 'online';
  }
}

function openRegister(id: any) {
  operator.value = 'edit';
  modalApi.setState({ title: '编辑配置' });
  modalApi.setData({ operator: operator.value, id });
  modalApi.open();
}

async function copy(text: string) {
  await copyToClipboard(text);
  message.success('复制成功');
}

const ptzLabel: Record<number, string> = {
  1: '球机',
  2: '半球',
  3: '固定枪机',
  4: '遥控枪机',
};
</script>

<template>
  <Page auto-content-height content-class="flex flex-col">
    <!-- 渐变身份卡 -->
    <div
      class="mb-3 flex flex-wrap items-center gap-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3.5 text-white shadow-sm shrink-0"
    >
      <span class="icon-[mdi--video-wireless-outline] text-2xl opacity-90"></span>
      <div class="min-w-0 flex-1">
        <div class="text-base font-semibold">国标通道管理</div>
        <div class="mt-0.5 text-xs text-white/80">
          统一管理 GB/T 28181 视频通道的在线状态、拉流与录制策略
        </div>
      </div>
      <span class="shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-medium">
        共 {{ stats.total }} 个通道
      </span>
      <NButton
        size="small"
        class="!border-white/40 !bg-white/10 !text-white shrink-0"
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
            <div class="stat-badge"><span class="icon-[mdi--format-list-bulleted]"></span></div>
            <div class="stat-content">
              <div class="stat-label">通道总数</div>
              <div class="stat-value">{{ stats.total }}</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-online">
          <div class="stat-card-inner">
            <div class="stat-badge"><span class="icon-[mdi--check-circle-outline]"></span></div>
            <div class="stat-content">
              <div class="stat-label">在线通道<span class="stat-scope">本页</span></div>
              <div class="stat-value">{{ stats.online }}</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-playing">
          <div class="stat-card-inner">
            <div class="stat-badge"><span class="icon-[mdi--play-circle-outline]"></span></div>
            <div class="stat-content">
              <div class="stat-label">播放中<span class="stat-scope">本页</span></div>
              <div class="stat-value">{{ stats.playing }}</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-pull">
          <div class="stat-card-inner">
            <div class="stat-badge"><span class="icon-[mdi--download-circle-outline]"></span></div>
            <div class="stat-content">
              <div class="stat-label">自动拉流<span class="stat-scope">本页</span></div>
              <div class="stat-value">{{ stats.pull }}</div>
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
          <NTag v-if="syncedRate" size="small" round :bordered="false" type="default">
            本页同步率 {{ syncedRate }}%
          </NTag>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <NInput
            v-if="!filtersExpanded"
            v-model:value="quickName"
            size="small"
            placeholder="输入通道名称快速查询"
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

    <!-- 表格：flex-1 min-h-0 撑满剩余空间 -->
    <div class="min-h-0 flex-1">
      <Grid table-title="通道列表" table-title-help="通道状态与播放状态由国标信令和媒体服务实时同步">
        <template #name="{ row }">
          <div class="flex items-center gap-1.5">
            <span class="icon-[mdi--video-outline] text-primary"></span>
            <NText strong>{{ row.channelName }}</NText>
          </div>
        </template>

        <template #channelCode="{ row }">
          <NTag round size="small" type="info" class="cursor-pointer" @click="copy(row.channelCode)">
            {{ row.channelCode }}
          </NTag>
        </template>

        <template #deviceName="{ row }">
          <NText depth="2">{{ row.deviceName || '-' }}</NText>
        </template>

        <template #deviceCode="{ row }">
          <NTag round size="small" type="success" class="cursor-pointer" @click="copy(row.deviceCode)">
            {{ row.deviceCode }}
          </NTag>
        </template>

        <template #status="{ row }">
          <NTag :type="row.status === 'online' ? 'success' : 'error'" size="small" round :bordered="false">
            <template #icon>
              <span class="status-dot" :style="{ backgroundColor: row.status === 'online' ? '#18a058' : '#d03050' }"></span>
            </template>
            {{ row.status === 'online' ? '在线' : '离线' }}
          </NTag>
        </template>

        <template #playStatus="{ row }">
          <NTag :type="row.playStatus === 'online' ? 'success' : 'default'" size="small" round :bordered="false">
            {{ row.playStatus === 'online' ? '正在播放' : '暂未播放' }}
          </NTag>
        </template>

        <template #enableMp4="{ row }">
          <NTag :type="row.enableMp4 ? 'success' : 'default'" size="small" round :bordered="false">
            {{ row.enableMp4 ? '开启' : '关闭' }}
          </NTag>
        </template>

        <template #enablePull="{ row }">
          <NTag :type="row.enablePull ? 'success' : 'default'" size="small" round :bordered="false">
            {{ row.enablePull ? '开启' : '关闭' }}
          </NTag>
        </template>

        <template #autoClose="{ row }">
          <NTag
            :type="row.autoClose === 'no' ? 'error' : row.autoClose === 'ignore' ? 'primary' : 'default'"
            size="small"
            round
            :bordered="false"
          >
            {{ row.autoClose === 'no' ? '关闭推流' : row.autoClose === 'ignore' ? '保持开启' : row.autoClose }}
          </NTag>
        </template>

        <template #ptzType="{ row }">
          <NTag size="small" :bordered="false">{{ ptzLabel[row.ptzType] || '-' }}</NTag>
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
                  确定关闭国标流吗？
                </NPopconfirm>
              </template>
              关闭国标流
            </NTooltip>

            <NTooltip trigger="hover">
              <template #trigger>
                <NButton circle quaternary size="small" type="primary" @click="openRegister(row.id)">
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

    <playerModal :title="title" class="h-[600px] w-[800px]">
      <PlayerComponent
        v-model:model-value="item"
        types="gb"
        @play-success="playSuccess"
      />
    </playerModal>

    <regModal />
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
.stat-online {
  --stat-rgb: 32, 128, 240;
}
.stat-playing {
  --stat-rgb: 124, 58, 237;
}
.stat-pull {
  --stat-rgb: 240, 160, 0;
}
.status-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
</style>
