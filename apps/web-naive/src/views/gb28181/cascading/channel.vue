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
  fetchCascadingChannelPageList,
  fetchCascadingPageList,
  fetchChannelPageList,
  fetchCreateCascadingChannel,
  fetchDelCascadingChannel,
} from '#/api/core/gb';
import { antdDelete, antdEdit, MdiRefresh } from '#/icons/index';

import ChannelShareFormModal from './components/channel-share-form-modal.vue';

const route = useRoute();

/** 当前上级平台（路由 query 带入，或在顶部下拉选择） */
const platformId = ref<any>(route.query.platformId ?? null);
const platformList = ref<any[]>([]);
const platformOptions = computed(() =>
  platformList.value.map((p: any) => ({ label: p.name, value: p.id })),
);
const platformInfo = computed(
  () => platformList.value.find((p: any) => String(p.id) === String(platformId.value)) ?? {},
);
const registerStatus = computed(() => (platformInfo.value.enabled === false ? '已停用' : '离线'));

/** 加载平台列表；无 query 时默认选中第一个，并把 query 的字符串 id 归一成列表里的原始类型 */
async function loadPlatformList() {
  try {
    const res: any = await fetchCascadingPageList({ pi: 1, ps: 1000 });
    platformList.value = res?.data ?? [];
    const matched = platformList.value.find((p: any) => String(p.id) === String(platformId.value));
    if (matched) {
      platformId.value = matched.id;
    } else if (platformList.value.length) {
      platformId.value = platformList.value[0].id;
    }
  } catch {
    // 平台列表加载失败不影响页面骨架
  }
}

/** 切换上级平台后重新查询两个表格 */
function handlePlatformChange() {
  refreshAll();
}

/** 默认展示已共享通道 */
const activeTab = ref<'unshared' | 'shared'>('shared');
const sharedCount = ref(0);
const unsharedCount = ref(0);

/** 统计两个视图的数量；按当前平台、当前租户口径，切换到分段标签时展示 */
async function loadCounts() {
  if (!platformId.value) {
    sharedCount.value = 0;
    unsharedCount.value = 0;
    return;
  }
  try {
    const [sharedRes, channelRes]: any[] = await Promise.all([
      fetchCascadingChannelPageList({ pi: 1, ps: 10000 }),
      fetchChannelPageList({ pi: 1, ps: 10000 }),
    ]);
    const sharedRows = (sharedRes?.data ?? []).filter(
      (c: any) => String(c.platformId) === String(platformId.value),
    );
    sharedCount.value = sharedRows.length;
    const sharedMediaIds = new Set(sharedRows.map((c: any) => String(c.mediaId)));
    unsharedCount.value = (channelRes?.data ?? []).filter(
      (r: any) => !sharedMediaIds.has(String(r.id)),
    ).length;
  } catch {
    // 统计失败不影响表格使用
  }
}

function switchTab(tab: 'unshared' | 'shared') {
  activeTab.value = tab;
  // 隐藏的 pane 显示后需要重新计算表格高度，否则 height:auto 仍按隐藏时的 0 计算
  nextTick(() => {
    const tables = [gridApi.grid, sharedGridApi.grid] as any[];
    tables.forEach((table) => table?.recalculate?.());
  });
}

// ===== 未共享通道 =====
const unsharedFormOptions: VbenFormProps = {
  collapsed: false,
  schema: [
    { component: 'Input', fieldName: 'deviceName', label: '设备名称', componentProps: { placeholder: '请输入设备名称' } },
    { component: 'Input', fieldName: 'deviceCode', label: '设备编号', componentProps: { placeholder: '请输入设备编号' } },
    { component: 'Input', fieldName: 'channelName', label: '通道名称', componentProps: { placeholder: '请输入通道名称' } },
    { component: 'Input', fieldName: 'channelCode', label: '通道编号', componentProps: { placeholder: '请输入通道编号' } },
    {
      component: 'Select',
      fieldName: 'status',
      label: '在线状态',
      componentProps: {
        placeholder: '请选择',
        options: [
          { label: '在线', value: 'online' },
          { label: '离线', value: 'offline' },
        ],
      },
    },
  ],
};

const unsharedGridOptions: VxeGridProps = {
  columns: [
    { type: 'checkbox', width: 50, fixed: 'left' },
    { title: '序号', type: 'seq', width: 60 },
    { field: 'deviceName', title: '设备名称', width: 180 },
    { field: 'deviceCode', title: '设备编号', width: 200 },
    { field: 'channelName', title: '通道名称', width: 180 },
    { field: 'channelCode', title: '本地通道编号', width: 210 },
    { title: '通道类型', field: 'model', width: 120 },
    { title: '在线状态', field: 'status', width: 110, slots: { default: 'status' } },
    { title: '所属分组', field: 'owner', width: 140 },
    { title: '操作', field: 'action', fixed: 'right', width: 140, slots: { default: 'action' } },
  ],
  // height:'auto' 按父容器高度撑满。父容器由 Page(flex) + NTabs(pane 高度 100%)
  // 提供确定高度，避免与内容互相撑高形成循环。不要改成 maxHeight 或去掉包裹层。
  height: 'auto',
  keepSource: true,
  pagerConfig: {},
  proxyConfig: {
    response: { result: 'data', total: 'total' },
    ajax: {
      query: async ({ page }, formValues) => {
        if (!platformId.value) return { data: [], total: 0 };
        const res: any = await fetchChannelPageList({
          pi: page.currentPage,
          ps: page.pageSize,
          ...formValues,
        });
        // 过滤掉已经共享给当前平台的通道
        const sharedRes: any = await fetchCascadingChannelPageList({ pi: 1, ps: 10000 });
        const sharedMediaIds = new Set(
          (sharedRes?.data ?? [])
            .filter((c: any) => String(c.platformId) === String(platformId.value))
            .map((c: any) => String(c.mediaId)),
        );
        const rows = (res?.data ?? []).filter(
          (r: any) => !sharedMediaIds.has(String(r.id)),
        );
        return { data: rows, total: rows.length };
      },
    },
  },
  toolbarConfig: { custom: true, refresh: true, zoom: true },
};

const [Grid, gridApi] = useVbenVxeGrid({ formOptions: unsharedFormOptions, gridOptions: unsharedGridOptions });

// ===== 已共享通道 =====
const sharedFormOptions: VbenFormProps = {
  collapsed: false,
  schema: [
    { component: 'Input', fieldName: 'channelName', label: '通道名称', componentProps: { placeholder: '上级平台通道名称' } },
    { component: 'Input', fieldName: 'channelCode', label: '通道编号', componentProps: { placeholder: '上级平台通道编号' } },
  ],
};

const sharedGridOptions: VxeGridProps = {
  columns: [
    { type: 'checkbox', width: 50, fixed: 'left' },
    { title: '序号', type: 'seq', width: 60 },
    { title: '本地设备名称', field: 'localDeviceName', width: 160 },
    { title: '本地通道名称', field: 'localChannelName', width: 160 },
    { title: '本地通道编号', field: 'localChannelCode', width: 200 },
    { title: '上级通道编号', field: 'channelCode', width: 200 },
    { title: '上级通道名称', field: 'channelName', width: 180 },
    { title: '共享状态', field: 'enabled', width: 110, slots: { default: 'sharedStatus' } },
    { title: '最后同步时间', field: 'syncTime', width: 180, formatter: 'formatDateTime' },
    { title: '操作', field: 'action', fixed: 'right', width: 160, slots: { default: 'sharedAction' } },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: {},
  proxyConfig: {
    response: { result: 'data', total: 'total' },
    ajax: {
      query: async ({ page }, formValues) => {
        if (!platformId.value) return { data: [], total: 0 };
        const res: any = await fetchCascadingChannelPageList({
          pi: page.currentPage,
          ps: page.pageSize,
        });
        let rows = (res?.data ?? []).filter(
          (c: any) => String(c.platformId) === String(platformId.value),
        );
        if (formValues?.channelName) {
          rows = rows.filter((c: any) => (c.channelName ?? '').includes(formValues.channelName));
        }
        if (formValues?.channelCode) {
          rows = rows.filter((c: any) => (c.channelCode ?? '').includes(formValues.channelCode));
        }
        return { data: rows, total: rows.length };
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
      gridApi.query();
      sharedGridApi.query();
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

/** 单个共享 */
function shareOne(row: any) {
  openShareForm(row);
}

/** 构造共享请求体 */
function buildSharePayload(ch: any) {
  return {
    platformId: platformId.value,
    mediaId: ch.id,
    app: 'rtp', // 国标通道共享固定为 rtp，与后端 AppEnum 对应
    channelCode: ch.channelCode,
    channelName: ch.channelName,
    manufacturer: ch.manufacturer,
    model: ch.model,
    owner: ch.owner,
    civilCode: ch.civilCode,
    address: ch.address,
    lng: ch.lng,
    lat: ch.lat,
    parental: ch.parental,
    parentId: ch.parentId,
    safetyWay: ch.safetyWay,
    registerWay: ch.registerWay,
    secrecy: ch.secrecy,
    ptzType: ch.ptzType,
    syncTime: ch.syncTime,
  };
}

/** 批量共享（使用勾选行） */
async function shareBatch() {
  const rows = gridApi.grid.getCheckboxRecords();
  if (!rows.length) {
    message.warning('请先勾选要共享的通道');
    return;
  }
  let success = 0;
  for (const row of rows) {
    try {
      await fetchCreateCascadingChannel(buildSharePayload(row));
      success++;
    } catch {
      // 单条失败不影响其他
    }
  }
  message.success(`批量共享完成，成功 ${success}/${rows.length} 条`);
  refreshAll();
}

/** 按设备共享 */
const deviceShareModal = ref(false);
const deviceTreeData = ref<any[]>([]);
const checkedDeviceKeys = ref<any[]>([]);

async function openDeviceShare() {
  const res: any = await fetchChannelPageList({ pi: 1, ps: 10000 });
  const channels = res?.data ?? [];
  // 以设备分组构造树
  const map = new Map<string, any>();
  channels.forEach((ch: any) => {
    const key = ch.deviceCode ?? 'unknown';
    if (!map.has(key)) {
      map.set(key, {
        label: `${ch.deviceName ?? key}（${key}）`,
        key,
        type: 'group',
        children: [],
      });
    }
    map.get(key).children.push({
      label: `${ch.channelName}（${ch.channelCode}）`,
      key: `${key}::${ch.id}`,
      type: 'channel',
      raw: ch,
    });
  });
  deviceTreeData.value = [...map.values()];
  checkedDeviceKeys.value = [];
  deviceShareModal.value = true;
}

async function doDeviceShare() {
  if (!checkedDeviceKeys.value.length) {
    message.warning('请先勾选设备');
    return;
  }
  const keys = new Set(checkedDeviceKeys.value.map(String));
  let channels: any[] = [];
  deviceTreeData.value.forEach((group: any) => {
    if (keys.has(String(group.key))) {
      channels = channels.concat(group.children.map((c: any) => c.raw));
    }
  });
  if (!channels.length) {
    message.warning('所选设备下没有可共享的通道');
    return;
  }
  let success = 0;
  for (const ch of channels) {
    try {
      await fetchCreateCascadingChannel(buildSharePayload(ch));
      success++;
    } catch {
      // ignore
    }
  }
  message.success(`按设备共享完成，成功 ${success}/${channels.length} 条`);
  deviceShareModal.value = false;
  refreshAll();
}

/** 全部共享 */
async function shareAll() {
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title: '全部共享',
      content: '将当前租户下所有未共享的有效通道共享给该上级平台，确定继续吗？',
      positiveText: '确定',
      negativeText: '取消',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
    });
  });
  if (!ok) return;
  const res: any = await fetchChannelPageList({ pi: 1, ps: 10000 });
  const channels = res?.data ?? [];
  let success = 0;
  for (const ch of channels) {
    try {
      await fetchCreateCascadingChannel(buildSharePayload(ch));
      success++;
    } catch {
      // ignore
    }
  }
  message.success(`全部共享完成，成功 ${success}/${channels.length} 条`);
  refreshAll();
}

/** 取消共享（批量 / 单个 / 全部） */
async function removeShared(ids: any[]) {
  if (!ids.length) {
    message.warning('请先勾选要取消共享的通道');
    return;
  }
  let success = 0;
  for (const id of ids) {
    try {
      await fetchDelCascadingChannel(id);
      success++;
    } catch {
      // ignore
    }
  }
  message.success(`取消共享完成，成功 ${success}/${ids.length} 条`);
  refreshAll();
}

function unshareSelected() {
  const rows = sharedGridApi.grid.getCheckboxRecords();
  removeShared(rows.map((r: any) => r.id));
}

async function unshareAll() {
  const ok = await new Promise<boolean>((resolve) => {
    dialog.warning({
      title: '全部取消共享',
      content: '将取消该上级平台下所有通道的共享，确定继续吗？',
      positiveText: '确定',
      negativeText: '取消',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
    });
  });
  if (!ok) return;
  const res: any = await fetchCascadingChannelPageList({ pi: 1, ps: 10000 });
  const ids = (res?.data ?? [])
    .filter((c: any) => String(c.platformId) === String(platformId.value))
    .map((c: any) => c.id);
  await removeShared(ids);
}

function refreshAll() {
  gridApi.query();
  sharedGridApi.query();
  loadCounts();
}

// 先加载平台列表（确定 platformId），再查询通道表格
loadPlatformList().then(() => {
  refreshAll();
});
</script>

<template>
  <Page auto-content-height content-class="flex flex-col">
    <!-- 顶部平台概览 -->
    <NCard size="small" class="mb-3 shrink-0 platform-header">
      <div class="flex items-center gap-4 flex-wrap">
        <!-- 平台图标徽章 -->
        <div class="platform-badge">
          <span class="icon-[mdi--server-network]"></span>
        </div>
        <!-- 当前平台身份 -->
        <div class="min-w-0 flex-1">
          <div class="platform-caption">当前上级平台</div>
          <div class="platform-title">{{ platformInfo.name || '未选择平台' }}</div>
          <div class="platform-meta">
            <span>平台编号：{{ platformInfo.platformId || '-' }}</span>
            <span class="mx-2 opacity-40">|</span>
            <span class="inline-flex items-center gap-1">
              注册状态：<NTag :type="registerStatus === '已停用' ? 'default' : 'error'" size="small" round :bordered="false">{{ registerStatus }}</NTag>
            </span>
          </div>
        </div>
        <!-- 切换平台下拉 -->
        <div class="platform-switch">
          <div class="text-xs opacity-70 mb-1">切换平台</div>
          <NSelect
            v-model:value="platformId"
            :options="platformOptions"
            size="small"
            placeholder="请选择上级平台"
            class="w-48"
            @update:value="handlePlatformChange"
          />
        </div>
        <!-- 共享统计 -->
        <div class="flex items-center gap-5 platform-stats">
          <div class="text-center">
            <div class="text-xs opacity-70">已共享设备</div>
            <div class="text-xl font-bold">-</div>
          </div>
          <div class="text-center">
            <div class="text-xs opacity-70">已共享通道</div>
            <div class="text-xl font-bold text-primary">{{ sharedCount }}</div>
          </div>
          <NButton size="small" quaternary @click="refreshAll">
            <template #icon><MdiRefresh /></template>
          </NButton>
        </div>
      </div>
    </NCard>

    <NAlert type="info" :bordered="false" class="mb-3 shrink-0">
      通道共享关系按上级平台独立管理。共享信息与本地通道档案分离；SIP 目录通知依赖上级平台在线状态（TODO：SIP 模块）。
    </NAlert>

    <!-- 视图切换：分段标签（样式对齐安全生产平台监测预警页） -->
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
        {{ activeTab === 'shared' ? '查看并管理当前平台已共享的通道' : '将本平台通道共享给当前上级平台' }}
      </span>
    </div>

    <!-- 手动控制 pane 显示，避免 NTabs 的内联像素高度破坏 flex 撑满 -->
    <div class="channel-panes flex min-h-0 flex-1 flex-col">
      <!-- 已共享通道（默认在前） -->
      <div v-show="activeTab === 'shared'" class="channel-pane flex min-h-0 flex-1 flex-col">
        <SharedGrid table-title="已共享通道列表">
          <template #toolbar-tools>
            <div class="flex gap-2">
              <NButton size="small" quaternary type="error" @click="unshareSelected">批量取消共享</NButton>
              <NPopconfirm @positive-click="unshareAll">
                <template #trigger>
                  <NButton size="small" quaternary type="error">全部取消共享</NButton>
                </template>
                确定取消该平台下所有通道共享吗？
              </NPopconfirm>
            </div>
          </template>
          <template #sharedStatus="{ row }">
            <NTag :type="row.enabled !== false ? 'success' : 'default'" size="small" round :bordered="false">
              {{ row.enabled !== false ? '已共享' : '已停用' }}
            </NTag>
          </template>
          <template #sharedAction="{ row }">
            <div class="flex items-center gap-1">
              <NButton circle quaternary size="small" type="primary" @click="openEditShared(row)">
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
      <div v-show="activeTab === 'unshared'" class="channel-pane flex min-h-0 flex-1 flex-col">
        <Grid table-title="未共享通道列表">
          <template #toolbar-tools>
            <div class="flex gap-2">
              <NButton size="small" quaternary type="primary" @click="shareBatch">批量共享</NButton>
              <NButton size="small" quaternary type="primary" @click="openDeviceShare">按设备共享</NButton>
              <NButton size="small" quaternary type="primary" @click="shareAll">全部共享</NButton>
            </div>
          </template>
          <template #status="{ row }">
            <NTag :type="row.status === 'online' ? 'success' : 'error'" size="small" round :bordered="false">
              {{ row.status === 'online' ? '在线' : '离线' }}
            </NTag>
          </template>
          <template #action="{ row }">
            <NButton size="small" quaternary type="primary" @click="shareOne(row)">共享</NButton>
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
      <div class="mb-2 text-xs opacity-70">勾选设备后，将共享该设备下所有符合条件的通道</div>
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
  background: linear-gradient(135deg, rgba(32, 128, 240, 0.08), rgba(32, 128, 240, 0.01));
  border: 1px solid rgba(32, 128, 240, 0.16);
  border-radius: 12px;
}
.platform-badge {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: 12px;
  background: rgba(32, 128, 240, 0.14);
  color: #2080f0;
  flex-shrink: 0;
}
.platform-badge span {
  font-size: 28px;
  line-height: 1;
}
.platform-caption {
  font-size: 12px;
  opacity: 0.7;
  margin-bottom: 2px;
}
.platform-title {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.3px;
}
.platform-meta {
  font-size: 12px;
  opacity: 0.75;
  margin-top: 4px;
}
.platform-switch {
  padding-left: 20px;
  border-left: 1px solid var(--n-border-color, rgba(32, 128, 240, 0.16));
}
.platform-stats {
  padding-left: 20px;
  border-left: 1px solid var(--n-border-color, rgba(32, 128, 240, 0.16));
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
