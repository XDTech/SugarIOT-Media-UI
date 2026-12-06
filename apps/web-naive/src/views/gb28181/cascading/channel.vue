<script lang="ts" setup>
import type { VbenFormProps } from '@vben/common-ui';

import type { VxeGridProps } from '#/adapter/vxe-table';

import { computed, nextTick, ref } from 'vue';
import { useRoute } from 'vue-router';

import { Page, useVbenModal } from '@vben/common-ui';

import {
  NAlert,
  NButton,
  NCard,
  NModal,
  NPopconfirm,
  NSelect,
  NTag,
  NTree,
} from 'naive-ui';

import { dialog, message } from '#/adapter/naive';
import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  fetchCancelCascadingChannels,
  fetchCascadingChannelPageList,
  fetchCascadingPageList,
  fetchCascadingUnsharedChannelPageList,
  fetchRepushCascadingCatalog,
  fetchSetCascadingChannelEnabled,
  fetchShareCascadingChannels,
  fetchShareCascadingChannelsByFilter,
} from '#/api/core/gb';
import { antdDelete, antdEdit, MdiRefresh } from '#/icons/index';

import ChannelShareFormModal from './components/channel-share-form-modal.vue';

const route = useRoute();

const sourceTypeOptions = [
  { label: '全部来源', value: '' },
  { label: 'GB28181 RTP', value: 'GB' },
  { label: 'Proxy', value: 'PROXY' },
  { label: 'Live', value: 'LIVE' },
];
const onlineOptions = [
  { label: '全部状态', value: '' },
  { label: '在线', value: 'ONLINE' },
  { label: '离线', value: 'OFFLINE' },
  { label: '未知', value: 'UNKNOWN' },
];
const sharedStatusOptions = [
  { label: '全部状态', value: '' },
  { label: '已共享（启用）', value: 'true' },
  { label: '已停用', value: 'false' },
];
const pushStatusOptions = [
  { label: '全部状态', value: '' },
  { label: '待推送', value: 'PENDING' },
  { label: '推送中', value: 'PUSHING' },
  { label: '推送成功', value: 'SUCCESS' },
  { label: '推送失败', value: 'FAILED' },
  { label: '待删除', value: 'DELETING' },
];

/** 当前上级平台（路由 query 带入，或在顶部下拉选择） */
const platformId = ref<any>(route.query.platformId ?? null);
const platformList = ref<any[]>([]);
const platformOptions = computed(() =>
  platformList.value.map((p: any) => ({ label: p.name, value: p.id })),
);
const platformInfo = computed(
  () =>
    platformList.value.find(
      (p: any) => String(p.id) === String(platformId.value),
    ) ?? {},
);
/** 顶部平台注册状态：由后端列表接口下发真实 sipclient 运行态，仅做中文映射 */
const registerStatusMap: Record<string, { text: string; type: string }> = {
  online: { text: '在线', type: 'success' },
  offline: { text: '离线', type: 'error' },
  registering: { text: '注册中', type: 'warning' },
  error: { text: '异常', type: 'error' },
  disabled: { text: '已停用', type: 'default' },
};

const registerStatus = computed(() => {
  const code =
    platformInfo.value.registerStatus ||
    (platformInfo.value.enabled === false ? 'disabled' : 'offline');
  return registerStatusMap[code] ?? { text: '离线', type: 'error' };
});

/** 加载平台列表；无 query 时默认选中第一个 */
async function loadPlatformList() {
  try {
    const res: any = await fetchCascadingPageList({ pi: 1, ps: 1000 });
    platformList.value = res?.data ?? [];
    const matched = platformList.value.find(
      (p: any) => String(p.id) === String(platformId.value),
    );
    if (matched) {
      platformId.value = matched.id;
    } else if (platformList.value.length > 0) {
      platformId.value = platformList.value[0].id;
    }
  } catch {
    // 平台列表加载失败不影响页面骨架
  }
}

function handlePlatformChange() {
  refreshAll();
}

/** 默认展示已共享通道 */
const activeTab = ref<'shared' | 'unshared'>('shared');
const sharedCount = ref(0);
const unsharedCount = ref(0);

async function loadCounts() {
  if (!platformId.value) {
    sharedCount.value = 0;
    unsharedCount.value = 0;
    return;
  }
  try {
    const [sharedRes, unsharedRes]: any[] = await Promise.all([
      fetchCascadingChannelPageList({
        pi: 1,
        ps: 1,
        platformId: platformId.value,
      }),
      fetchCascadingUnsharedChannelPageList({
        pi: 1,
        ps: 1,
        platformId: platformId.value,
      }),
    ]);
    sharedCount.value = Number(sharedRes?.total ?? 0);
    unsharedCount.value = Number(unsharedRes?.total ?? 0);
  } catch {
    // 统计失败不影响表格使用
  }
}

function switchTab(tab: 'shared' | 'unshared') {
  activeTab.value = tab;
  nextTick(() => {
    const tables = [gridApi.grid, sharedGridApi.grid] as any[];
    tables.forEach((table) => table?.recalculate?.());
  });
}

/** 读取当前平台的查询参数 */
function withPlatform(values: Record<string, any> = {}) {
  const result: Record<string, any> = { ...values };
  for (const key of Object.keys(result)) {
    if (result[key] === '' || result[key] === undefined || result[key] === null)
      delete result[key];
  }
  return { ...result, platformId: platformId.value };
}

// ===== 未共享通道（三来源聚合） =====
const unsharedFormOptions: VbenFormProps = {
  collapsed: false,
  schema: [
    {
      component: 'Select',
      fieldName: 'sourceType',
      label: '视频来源',
      componentProps: { options: sourceTypeOptions },
    },
    {
      component: 'Input',
      fieldName: 'deviceName',
      label: '设备名称',
      componentProps: { placeholder: '请输入设备名称' },
    },
    {
      component: 'Input',
      fieldName: 'channelName',
      label: '通道名称',
      componentProps: { placeholder: '请输入通道名称' },
    },
    {
      component: 'Input',
      fieldName: 'channelCode',
      label: '通道编号',
      componentProps: { placeholder: '请输入通道编号' },
    },
    {
      component: 'Select',
      fieldName: 'onlineStatus',
      label: '在线状态',
      componentProps: { options: onlineOptions },
    },
  ],
};

function onlineTag(status: string) {
  return status === 'ONLINE'
    ? 'success'
    : status === 'OFFLINE'
      ? 'error'
      : 'default';
}

function onlineText(status: string) {
  return status === 'ONLINE' ? '在线' : status === 'OFFLINE' ? '离线' : '未知';
}

/** 目录推送状态：后端枚举值翻译成中文，与筛选下拉保持一致 */
const pushStatusTextMap: Record<string, string> = {
  PENDING: '待推送',
  PUSHING: '推送中',
  SUCCESS: '推送成功',
  FAILED: '推送失败',
  DELETING: '待删除',
};

function pushStatusText(status: string) {
  return pushStatusTextMap[status] ?? status ?? '-';
}

function pushStatusTag(status: string) {
  if (status === 'SUCCESS') return 'success';
  if (status === 'FAILED') return 'error';
  if (status === 'DELETING') return 'default';
  return 'warning';
}

const unsharedGridOptions: VxeGridProps = {
  columns: [
    { type: 'checkbox', width: 50, fixed: 'left' },
    { title: '序号', type: 'seq', width: 60 },
    {
      title: '设备名称',
      field: 'deviceName',
      minWidth: 140,
      slots: { default: 'deviceName' },
    },
    { title: '通道名称', field: 'channelName', minWidth: 160 },
    { title: '本地通道编号', field: 'channelCode', minWidth: 190 },
    {
      title: '视频来源',
      field: 'sourceTypeLabel',
      width: 130,
      slots: { default: 'sourceType' },
    },
    { title: '媒体服务器', field: 'mediaServer', minWidth: 130 },
    {
      title: '在线状态',
      field: 'onlineStatus',
      width: 110,
      slots: { default: 'status' },
    },
    {
      title: '操作',
      field: 'action',
      fixed: 'right',
      width: 100,
      slots: { default: 'action' },
    },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: {},
  proxyConfig: {
    response: { result: 'data', total: 'total' },
    ajax: {
      query: async ({ page }, formValues) => {
        if (!platformId.value) return { data: [], total: 0 };
        const res: any = await fetchCascadingUnsharedChannelPageList(
          withPlatform({
            pi: page.currentPage,
            ps: page.pageSize,
            ...formValues,
          }),
        );
        return { data: res?.data ?? [], total: Number(res?.total ?? 0) };
      },
    },
  },
  toolbarConfig: { custom: true, refresh: true, zoom: true },
};

const [Grid, gridApi] = useVbenVxeGrid({
  formOptions: unsharedFormOptions,
  gridOptions: unsharedGridOptions,
});

// ===== 已共享通道 =====
const sharedFormOptions: VbenFormProps = {
  collapsed: false,
  schema: [
    {
      component: 'Select',
      fieldName: 'sourceType',
      label: '视频来源',
      componentProps: { options: sourceTypeOptions },
    },
    {
      component: 'Input',
      fieldName: 'channelName',
      label: '上级通道名称',
      componentProps: { placeholder: '请输入上级通道名称' },
    },
    {
      component: 'Input',
      fieldName: 'channelCode',
      label: '上级通道编号',
      componentProps: { placeholder: '请输入上级通道编号' },
    },
    {
      component: 'Select',
      fieldName: 'enabled',
      label: '共享状态',
      componentProps: { options: sharedStatusOptions },
    },
    {
      component: 'Select',
      fieldName: 'pushStatus',
      label: '目录推送状态',
      componentProps: { options: pushStatusOptions },
    },
  ],
};

const sharedGridOptions: VxeGridProps = {
  columns: [
    { type: 'checkbox', width: 50, fixed: 'left' },
    { title: '序号', type: 'seq', width: 60 },
    { title: '本地通道名称', field: 'localChannelName', minWidth: 150 },
    { title: '本地通道编号', field: 'localChannelCode', minWidth: 180 },
    {
      title: '视频来源',
      field: 'sourceTypeLabel',
      width: 120,
      slots: { default: 'sourceType' },
    },
    { title: '上级通道编号', field: 'channelCode', minWidth: 180 },
    { title: '上级通道名称', field: 'channelName', minWidth: 150 },
    {
      title: '在线状态',
      field: 'onlineStatus',
      width: 100,
      slots: { default: 'status' },
    },
    {
      title: '目录推送',
      field: 'pushStatus',
      width: 110,
      slots: { default: 'pushStatus' },
    },
    {
      title: '最近推送',
      field: 'lastPushTime',
      width: 170,
      formatter: 'formatDateTime',
    },
    {
      title: '是否启用',
      field: 'enabled',
      width: 100,
      slots: { default: 'sharedStatus' },
    },
    {
      title: '操作',
      field: 'action',
      fixed: 'right',
      width: 220,
      slots: { default: 'sharedAction' },
    },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: {},
  proxyConfig: {
    response: { result: 'data', total: 'total' },
    ajax: {
      query: async ({ page }, formValues) => {
        if (!platformId.value) return { data: [], total: 0 };
        const res: any = await fetchCascadingChannelPageList(
          withPlatform({
            pi: page.currentPage,
            ps: page.pageSize,
            ...formValues,
          }),
        );
        return { data: res?.data ?? [], total: Number(res?.total ?? 0) };
      },
    },
  },
  toolbarConfig: { custom: true, refresh: true, zoom: true },
};

const [SharedGrid, sharedGridApi] = useVbenVxeGrid({
  formOptions: sharedFormOptions,
  gridOptions: sharedGridOptions,
});

// ===== 共享信息表单弹窗 =====
const [shareModal, shareModalApi] = useVbenModal({
  connectedComponent: ChannelShareFormModal,
  onOpenChange: (open) => {
    if (!open && shareModalApi.getData()?.refresh) {
      refreshAll();
    }
  },
});

function openShareForm(channel: any) {
  shareModalApi.setData({
    operator: 'add',
    platformId: platformId.value,
    channel,
  });
  shareModalApi.setState({ title: `共享通道 - ${channel.channelName ?? ''}` });
  shareModalApi.open();
}

function openEditShared(row: any) {
  shareModalApi.setData({ operator: 'edit', id: row.id });
  shareModalApi.setState({ title: `编辑共享信息 - ${row.channelName ?? ''}` });
  shareModalApi.open();
}

function shareOne(row: any) {
  openShareForm(row);
}

/** 构造共享请求体（sourceType + sourceId 定位本地通道） */
function buildSharePayload(ch: any) {
  return {
    platformId: platformId.value,
    sourceType: ch.sourceType ?? 'GB',
    sourceId: ch.sourceId,
    channelCode: ch.channelCode,
    channelName: ch.channelName,
    manufacturer: ch.manufacturer,
    model: ch.model,
    owner: ch.owner,
    civilCode: ch.civilCode,
    address: ch.address,
    lng: ch.lng,
    lat: ch.lat,
    remark: ch.remark,
    enabled: true,
  };
}

function showBatchResult(result: any, action: string) {
  const success = Number(result?.success ?? 0);
  const fail = Number(result?.fail ?? 0);
  if (fail > 0) {
    const reasons = (result?.failures ?? [])
      .slice(0, 3)
      .map((f: any) => `${f.channelName ?? f.sourceId}：${f.reason}`)
      .join('；');
    message.warning(
      `${action}：成功 ${success} 条，失败 ${fail} 条。${reasons}`,
    );
  } else {
    message.success(`${action}：成功 ${success} 条`);
  }
}

/** 批量共享（勾选行） */
async function shareBatch() {
  const rows = gridApi.grid.getCheckboxRecords();
  if (rows.length === 0) {
    message.warning('请先勾选要共享的通道');
    return;
  }
  try {
    const res: any = await fetchShareCascadingChannels({
      platformId: platformId.value,
      items: rows.map(buildSharePayload),
    });
    showBatchResult(res, '批量共享');
  } catch {
    message.error('批量共享失败');
  }
  refreshAll();
}

/** 按筛选条件批量共享 */
async function shareByFilter() {
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title: '按筛选条件共享',
      content: '将共享当前筛选条件下所有未共享通道，确定继续吗？',
      positiveText: '确定',
      negativeText: '取消',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
    });
  });
  if (!ok) return;
  const formValues = gridApi.formApi.getValues() as Record<string, any>;
  try {
    const res: any = await fetchShareCascadingChannelsByFilter(
      withPlatform(formValues),
    );
    showBatchResult(res, '按筛选条件共享');
  } catch {
    message.error('按筛选条件共享失败');
  }
  refreshAll();
}

/** 按设备共享 */
const deviceShareModal = ref(false);
const deviceTreeData = ref<any[]>([]);
const checkedDeviceKeys = ref<any[]>([]);

async function openDeviceShare() {
  const res: any = await fetchCascadingUnsharedChannelPageList({
    pi: 1,
    ps: 100_000,
    platformId: platformId.value,
  });
  const channels = res?.data ?? [];
  const map = new Map<string, any>();
  channels.forEach((ch: any) => {
    const key =
      ch.deviceCode || ch.deviceName || `${ch.sourceType}_${ch.sourceId}`;
    if (!map.has(key)) {
      map.set(key, {
        label: `${ch.deviceName || '无设备'}（${ch.sourceTypeLabel}）`,
        key,
        type: 'group',
        children: [],
      });
    }
    map.get(key).children.push({
      label: `${ch.channelName}（${ch.channelCode}）`,
      key: `${key}::${ch.sourceType}::${ch.sourceId}`,
      type: 'channel',
      raw: ch,
    });
  });
  deviceTreeData.value = [...map.values()];
  checkedDeviceKeys.value = [];
  deviceShareModal.value = true;
}

async function doDeviceShare() {
  if (checkedDeviceKeys.value.length === 0) {
    message.warning('请先勾选设备');
    return;
  }
  const keys = new Set(checkedDeviceKeys.value.map(String));
  const channels: any[] = [];
  deviceTreeData.value.forEach((group: any) => {
    if (keys.has(String(group.key))) {
      channels.push(...group.children.map((c: any) => c.raw));
    }
  });
  if (channels.length === 0) {
    message.warning('所选设备下没有可共享的通道');
    return;
  }
  try {
    const res: any = await fetchShareCascadingChannels({
      platformId: platformId.value,
      items: channels.map(buildSharePayload),
    });
    showBatchResult(res, '按设备共享');
  } catch {
    message.error('按设备共享失败');
  }
  deviceShareModal.value = false;
  refreshAll();
}

/** 全部共享 */
async function shareAll() {
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title: '全部共享',
      content: '将当前筛选条件下所有未共享通道共享给该上级平台，确定继续吗？',
      positiveText: '确定',
      negativeText: '取消',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
    });
  });
  if (!ok) return;
  try {
    const res: any = await fetchShareCascadingChannelsByFilter({
      platformId: platformId.value,
    });
    showBatchResult(res, '全部共享');
  } catch {
    message.error('全部共享失败');
  }
  refreshAll();
}

// ===== 已共享操作 =====
async function removeShared(ids: any[]) {
  if (ids.length === 0) {
    message.warning('请先勾选要取消共享的通道');
    return;
  }
  try {
    const res: any = await fetchCancelCascadingChannels(ids.map(Number));
    showBatchResult(res, '取消共享');
  } catch {
    message.error('取消共享失败');
  }
  refreshAll();
}

function unshareSelected() {
  const rows = sharedGridApi.grid.getCheckboxRecords();
  removeShared(rows.map((r: any) => r.id));
}

async function unshareAll() {
  try {
    const res: any = await fetchCascadingChannelPageList({
      pi: 1,
      ps: 100_000,
      platformId: platformId.value,
    });
    const ids = (res?.data ?? []).map((c: any) => c.id);
    if (ids.length > 0) await removeShared(ids);
  } catch {
    message.error('取消共享失败');
  }
}

async function toggleEnabled(row: any) {
  try {
    await fetchSetCascadingChannelEnabled(row.id, !row.enabled);
    message.success(row.enabled ? '已停用共享' : '已启用共享');
  } catch {
    message.error('操作失败');
  }
  refreshAll();
}

async function repushSelected() {
  const rows = sharedGridApi.grid.getCheckboxRecords();
  if (rows.length === 0) {
    message.warning('请先勾选要重新推送的通道');
    return;
  }
  try {
    const res: any = await fetchRepushCascadingCatalog(
      rows.map((r: any) => r.id),
    );
    showBatchResult(res, '重新推送目录');
  } catch {
    message.error('重新推送目录失败');
  }
  refreshAll();
}

function showDetail(row: any) {
  dialog.info({
    title: '通道详情',
    content: [
      `本地通道：${row.localChannelName ?? '-'}（${row.localChannelCode ?? '-'}）`,
      `视频来源：${row.sourceTypeLabel ?? row.sourceType ?? '-'}`,
      `上级通道：${row.channelName ?? '-'}（${row.channelCode ?? '-'}）`,
      `在线状态：${onlineText(row.onlineStatus)}`,
      `目录推送：${pushStatusText(row.pushStatus)}`,
      `最近推送：${row.lastPushTime ?? '-'}`,
    ].join('\n'),
  });
}

function refreshAll() {
  gridApi.query();
  sharedGridApi.query();
  loadCounts();
}

loadPlatformList().then(() => {
  refreshAll();
});
</script>

<template>
  <Page auto-content-height content-class="flex flex-col">
    <!-- 顶部平台概览 -->
    <NCard size="small" class="platform-header mb-3 shrink-0">
      <div class="flex flex-wrap items-center gap-4">
        <div class="platform-badge">
          <span class="icon-[mdi--server-network]"></span>
        </div>
        <div class="min-w-0 flex-1">
          <div class="platform-caption">当前上级平台</div>
          <div class="platform-title">
            {{ platformInfo.name || '未选择平台' }}
          </div>
          <div class="platform-meta">
            <span>平台编号：{{ platformInfo.platformId || '-' }}</span>
            <span class="mx-2 opacity-40">|</span>
            <span class="inline-flex items-center gap-1">
              注册状态：<NTag
                :type="registerStatus.type as any"
                size="small"
                round
                :bordered="false"
                >{{ registerStatus.text }}</NTag
              >
            </span>
          </div>
        </div>
        <div class="platform-switch">
          <div class="mb-1 text-xs opacity-70">切换平台</div>
          <NSelect
            v-model:value="platformId"
            :options="platformOptions"
            size="small"
            placeholder="请选择上级平台"
            class="w-48"
            @update:value="handlePlatformChange"
          />
        </div>
        <div class="platform-stats flex items-center gap-5">
          <div class="text-center">
            <div class="text-xs opacity-70">已共享通道</div>
            <div class="text-primary text-xl font-bold">{{ sharedCount }}</div>
          </div>
          <div class="text-center">
            <div class="text-xs opacity-70">未共享通道</div>
            <div class="text-xl font-bold">{{ unsharedCount }}</div>
          </div>
          <NButton size="small" quaternary @click="refreshAll">
            <template #icon><MdiRefresh /></template>
          </NButton>
        </div>
      </div>
    </NCard>

    <NAlert type="info" :bordered="false" class="mb-3 shrink-0">
      共享信息与目录信息独立维护，不改变原始通道档案。
    </NAlert>

    <!-- 视图切换：分段标签 -->
    <div class="channel-view-switch shrink-0">
      <div class="channel-seg" role="tablist" aria-label="通道共享视图切换">
        <button
          type="button"
          role="tab"
          class="channel-seg-item"
          :class="{ 'is-active': activeTab === 'shared' }"
          :aria-selected="activeTab === 'shared'"
          @click="switchTab('shared')"
        >
          <span class="icon-[mdi--check-circle] channel-seg-icon"></span>
          <span class="channel-seg-label">已共享通道</span>
          <span class="channel-seg-count">{{ sharedCount }}</span>
        </button>
        <button
          type="button"
          role="tab"
          class="channel-seg-item"
          :class="{ 'is-active': activeTab === 'unshared' }"
          :aria-selected="activeTab === 'unshared'"
          @click="switchTab('unshared')"
        >
          <span class="icon-[mdi--view-grid] channel-seg-icon"></span>
          <span class="channel-seg-label">未共享通道</span>
          <span class="channel-seg-count">{{ unsharedCount }}</span>
        </button>
      </div>
      <span class="channel-view-hint">
        {{
          activeTab === 'shared'
            ? '查看并管理当前平台已共享的通道'
            : '将本平台三种来源的通道共享给当前上级平台'
        }}
      </span>
    </div>

    <div class="channel-panes flex min-h-0 flex-1 flex-col">
      <!-- 已共享通道 -->
      <div
        v-show="activeTab === 'shared'"
        class="channel-pane flex min-h-0 flex-1 flex-col"
      >
        <SharedGrid table-title="已共享通道列表">
          <template #toolbar-tools>
            <div class="flex gap-2">
              <NButton
                size="small"
                quaternary
                type="primary"
                @click="repushSelected"
              >
                重新推送目录
              </NButton>
              <NButton
                size="small"
                quaternary
                type="error"
                @click="unshareSelected"
              >
                批量取消共享
              </NButton>
              <NPopconfirm @positive-click="unshareAll">
                <template #trigger>
                  <NButton size="small" quaternary type="error">
                    全部取消共享
                  </NButton>
                </template>
                确定取消该平台下所有通道共享吗？
              </NPopconfirm>
            </div>
          </template>
          <template #sourceType="{ row }">
            <NTag size="small" round :bordered="false">
              {{ row.sourceTypeLabel ?? row.sourceType }}
            </NTag>
          </template>
          <template #status="{ row }">
            <NTag
              :type="onlineTag(row.onlineStatus)"
              size="small"
              round
              :bordered="false"
            >
              {{ onlineText(row.onlineStatus) }}
            </NTag>
          </template>
          <template #pushStatus="{ row }">
            <NTag
              :type="pushStatusTag(row.pushStatus)"
              size="small"
              round
              :bordered="false"
            >
              {{ pushStatusText(row.pushStatus) }}
            </NTag>
          </template>
          <template #sharedStatus="{ row }">
            <NTag
              :type="row.enabled !== false ? 'success' : 'default'"
              size="small"
              round
              :bordered="false"
            >
              {{ row.enabled !== false ? '已共享' : '已停用' }}
            </NTag>
          </template>
          <template #sharedAction="{ row }">
            <div class="flex items-center gap-1">
              <NButton
                size="small"
                quaternary
                type="primary"
                @click="showDetail(row)"
              >
                详情
              </NButton>
              <NButton
                size="small"
                quaternary
                type="primary"
                @click="toggleEnabled(row)"
              >
                {{ row.enabled !== false ? '停用' : '启用' }}
              </NButton>
              <NButton
                circle
                quaternary
                size="small"
                type="primary"
                @click="openEditShared(row)"
              >
                <template #icon><antdEdit /></template>
              </NButton>
              <NPopconfirm @positive-click="removeShared([row.id])">
                <template #trigger>
                  <NButton circle quaternary size="small" type="error">
                    <template #icon><antdDelete /></template>
                  </NButton>
                </template>
                确定取消该通道共享吗？
              </NPopconfirm>
            </div>
          </template>
        </SharedGrid>
      </div>

      <!-- 未共享通道 -->
      <div
        v-show="activeTab === 'unshared'"
        class="channel-pane flex min-h-0 flex-1 flex-col"
      >
        <Grid table-title="未共享通道列表">
          <template #toolbar-tools>
            <div class="flex gap-2">
              <NButton
                size="small"
                quaternary
                type="primary"
                @click="shareBatch"
              >
                批量共享
              </NButton>
              <NButton
                size="small"
                quaternary
                type="primary"
                @click="shareByFilter"
              >
                按筛选共享
              </NButton>
              <NButton
                size="small"
                quaternary
                type="primary"
                @click="openDeviceShare"
              >
                按设备共享
              </NButton>
              <NButton size="small" quaternary type="primary" @click="shareAll">
                全部共享
              </NButton>
            </div>
          </template>
          <template #deviceName="{ row }">
            <span
              :class="row.deviceName ? '' : 'text-gray-400'"
              :title="row.deviceName || '该来源无关联设备'"
            >
              {{ row.deviceName || '—' }}
            </span>
          </template>
          <template #sourceType="{ row }">
            <NTag size="small" round :bordered="false">
              {{ row.sourceTypeLabel ?? row.sourceType }}
            </NTag>
          </template>
          <template #status="{ row }">
            <NTag
              :type="onlineTag(row.onlineStatus)"
              size="small"
              round
              :bordered="false"
            >
              {{ onlineText(row.onlineStatus) }}
            </NTag>
          </template>
          <template #action="{ row }">
            <NButton
              size="small"
              quaternary
              type="primary"
              @click="shareOne(row)"
            >
              共享
            </NButton>
          </template>
        </Grid>
      </div>
    </div>

    <shareModal />

    <!-- 按设备共享弹窗 -->
    <NModal
      v-model:show="deviceShareModal"
      preset="card"
      title="按设备共享"
      class="w-[560px]"
      :bordered="false"
    >
      <div class="mb-2 text-xs opacity-70">
        勾选设备后，将共享该设备下所有符合条件的通道
      </div>
      <NTree
        v-model:checked-keys="checkedDeviceKeys"
        :data="deviceTreeData"
        checkable
        check-strategy="parent"
        cascading
        :default-expand-all="false"
        block-line
      />
      <template #footer>
        <div class="flex justify-end gap-2">
          <NButton @click="deviceShareModal = false">取消</NButton>
          <NButton type="primary" @click="doDeviceShare">确定共享</NButton>
        </div>
      </template>
    </NModal>
  </Page>
</template>

<style scoped>
.platform-header {
  background: linear-gradient(
    135deg,
    rgb(32 128 240 / 8%),
    rgb(32 128 240 / 1%)
  );
  border: 1px solid rgb(32 128 240 / 16%);
  border-radius: 12px;
}

.platform-badge {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  color: #2080f0;
  background: rgb(32 128 240 / 14%);
  border-radius: 12px;
}

.platform-badge span {
  font-size: 28px;
  line-height: 1;
}

.platform-caption {
  margin-bottom: 2px;
  font-size: 12px;
  opacity: 0.7;
}

.platform-title {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.3px;
}

.platform-meta {
  margin-top: 4px;
  font-size: 12px;
  opacity: 0.75;
}

.platform-switch {
  padding-left: 20px;
  border-left: 1px solid var(--n-border-color, rgb(32 128 240 / 16%));
}

.platform-stats {
  padding-left: 20px;
  border-left: 1px solid var(--n-border-color, rgb(32 128 240 / 16%));
}

/* 视图切换：胶囊容器 + 图标 + 数量徽标（参考安全生产平台监测预警页） */
.channel-view-switch {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 12px;
}

.channel-seg {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  padding: 4px;
  background: #eef2f7;
  border: 1px solid #dbe3ec;
  border-radius: 12px;
  box-shadow: inset 0 1px 2px rgb(15 23 42 / 5%);
}

.channel-seg-item {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  justify-content: center;
  min-width: 160px;
  padding: 8px 16px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1;
  color: #64748b;
  cursor: pointer;
  user-select: none;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 9px;
  transition: all 0.2s ease;
}

.channel-seg-item:hover:not(.is-active) {
  color: #0f172a;
  background: rgb(255 255 255 / 75%);
}

.channel-seg-item:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 2px;
}

.channel-seg-item.is-active {
  color: #fff;
  background: linear-gradient(135deg, #2563eb, #1d4ed8);
  border-color: transparent;
  box-shadow: 0 4px 12px rgb(37 99 235 / 35%);
  transform: translateY(-1px);
}

.channel-seg-icon {
  display: inline-flex;
  font-size: 17px;
}

.channel-seg-label {
  white-space: nowrap;
}

.channel-seg-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 20px;
  padding: 0 6px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  color: #475569;
  background: #e2e8f0;
  border-radius: 10px;
  transition: all 0.2s ease;
}

.channel-seg-item.is-active .channel-seg-count {
  color: #fff;
  background: rgb(255 255 255 / 24%);
}

.channel-view-hint {
  font-size: 12px;
  color: #94a3b8;
}

/* pane 撑满 Page 剩余高度，表格 height:auto 才能取到确定父高 */
.channel-pane {
  width: 100%;
}
</style>
