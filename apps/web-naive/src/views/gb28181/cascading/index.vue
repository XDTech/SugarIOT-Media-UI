<script lang="ts" setup>
import type { VxeGridProps } from '#/adapter/vxe-table';

import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';

import { Page, useVbenModal } from '@vben/common-ui';

import moment from 'moment';
import {
  NButton,
  NCard,
  NDropdown,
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
  fetchCascadingRegister,
  fetchCascadingRestart,
  fetchCascadingUnregister,
  fetchCascadingPageList,
  fetchDelCascading,
  fetchUpdateCascading,
} from '#/api/core/gb';
import { antdDelete, antdEdit, MdiPlus, MdiRefresh } from '#/icons/index';
import { copyToClipboard } from '#/utils/util';

import PlatformFormModal from './components/platform-form-modal.vue';
import RuntimeDetailModal from './components/runtime-detail-modal.vue';

const router = useRouter();

/** 顶部统计 */
const stats = ref({
  total: 0,
  online: 0,
  offline: 0,
  disabled: 0,
  sharedChannels: 0,
});

/** 查询区：默认折叠 */
const filtersExpanded = ref(false);
const quickName = ref('');
const queryParams = ref<Record<string, any>>({});

const registerStatusOptions = [
  { label: '全部状态', value: '' },
  { label: '在线', value: 'online' },
  { label: '离线', value: 'offline' },
  { label: '注册中', value: 'registering' },
  { label: '异常', value: 'error' },
  { label: '已停用', value: 'disabled' },
];
const enabledOptions = [
  { label: '全部', value: '' },
  { label: '启用', value: 'true' },
  { label: '停用', value: 'false' },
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
      label: '平台名称',
      componentProps: { placeholder: '请输入平台名称', clearable: true },
    },
    {
      component: 'Input',
      fieldName: 'platformId',
      label: '平台编号',
      componentProps: { placeholder: '请输入上级平台国标编号', clearable: true },
    },
    {
      component: 'Select',
      fieldName: 'registerStatus',
      label: '注册状态',
      componentProps: { options: registerStatusOptions },
    },
    {
      component: 'Select',
      fieldName: 'enabled',
      label: '启用状态',
      componentProps: { options: enabledOptions },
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

/**
 * 注册状态说明：在线 / 离线 / 注册中 / 异常 / 已停用
 * 状态值由后端从 sipclient 会话（registerStatus）下发，这里只做中文与样式映射。
 * 后端兼容兜底：未下发时按 enabled 派生，避免老数据展示为空。
 */
const registerStatusMap: Record<string, { text: string; type: string; color: string }> = {
  online: { text: '在线', type: 'success', color: '#18a058' },
  offline: { text: '离线', type: 'error', color: '#d03050' },
  registering: { text: '注册中', type: 'warning', color: '#f0a020' },
  error: { text: '异常', type: 'error', color: '#d03050' },
  disabled: { text: '已停用', type: 'default', color: '#909399' },
};

function getRegisterStatus(row: any): { text: string; type: string; color: string } {
  const code = row.registerStatus || (row.enabled === false ? 'disabled' : 'offline');
  return registerStatusMap[code] ?? { text: '离线', type: 'error', color: '#d03050' };
}

const gridOptions: VxeGridProps = {
  columns: [
    { title: '序号', type: 'seq', width: 60, fixed: 'left' },
    {
      title: '平台名称',
      field: 'name',
      minWidth: 180,
      fixed: 'left',
      slots: { default: 'name' },
    },
    {
      title: '上级平台国标编号',
      field: 'platformId',
      minWidth: 190,
      slots: { default: 'platformId' },
    },
    {
      title: 'SIP 服务器',
      field: 'serverIp',
      minWidth: 170,
      slots: { default: 'serverIp' },
    },
    {
      title: '本地注册编号',
      field: 'deviceId',
      minWidth: 190,
      slots: { default: 'deviceId' },
    },
    {
      title: '传输方式',
      field: 'transport',
      width: 100,
      slots: { default: 'transport' },
    },
    {
      title: '注册状态',
      field: 'registerStatus',
      width: 120,
      slots: { default: 'registerStatus' },
    },
    {
      title: '共享通道',
      field: 'channelCount',
      width: 110,
      slots: { default: 'channelCount' },
    },
    {
      title: '订阅状态',
      field: 'subscribe',
      width: 150,
      slots: { default: 'subscribe' },
    },
    {
      title: '是否启用',
      field: 'enabled',
      width: 110,
      slots: { default: 'enabled' },
    },
    {
      title: '最后注册时间',
      field: 'lastRegisterTime',
      minWidth: 170,
      slots: { default: 'lastRegisterTime' },
    },
    {
      title: '操作',
      field: 'action',
      fixed: 'right',
      width: 240,
      slots: { default: 'action' },
    },
  ],
  // height:'auto' 依赖父容器确定高度，由 Page(flex) + flex-1 min-h-0 包裹层提供。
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
        const f = queryParams.value;
        // 后端分页接口仅支持 pi/ps；名称/编号/注册状态/启用状态全部客户端筛选。
        // 平台数量通常不多，先取全量再筛选分页。
        const res: any = await fetchCascadingPageList({ pi: 1, ps: 10000 });
        const allRows = (res?.data ?? []).map((row: any) => ({
          ...row,
          enabled: row.enabled === true || row.enabled === 'true',
        }));

        let filtered = allRows.filter((row: any) => {
          if (f.name && !String(row.name || '').toLowerCase().includes(String(f.name).toLowerCase())) return false;
          if (f.platformId && !String(row.platformId || '').includes(String(f.platformId))) return false;
          if (f.registerStatus && row.registerStatus !== f.registerStatus) return false;
          if (f.enabled !== undefined && f.enabled !== null && f.enabled !== '') {
            const expect = f.enabled === 'true' || f.enabled === true;
            if (row.enabled !== expect) return false;
          }
          return true;
        });

        // 统计基于全量（不受当前页影响），更符合"总览"语义
        const statusOf = (r: any) => getRegisterStatus(r).text;
        stats.value = {
          total: allRows.length,
          online: allRows.filter((r: any) => statusOf(r) === '在线').length,
          offline: allRows.filter((r: any) => statusOf(r) === '离线' || statusOf(r) === '异常').length,
          disabled: allRows.filter((r: any) => !r.enabled).length,
          sharedChannels: allRows.reduce((sum: number, r: any) => sum + Number(r.channelCount || 0), 0),
        };

        // 手工分页
        const from = Math.max((page.currentPage - 1) * page.pageSize, 0);
        const to = from + page.pageSize;
        const pageRows = from >= filtered.length ? [] : filtered.slice(from, to);
        return { data: pageRows, total: filtered.length };
      },
    },
  },
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: true,
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });

// 新增 / 编辑弹窗
const [formModal, formModalApi] = useVbenModal({
  connectedComponent: PlatformFormModal,
  onOpenChange: (open) => {
    if (!open && formModalApi.getData()?.refresh) {
      gridApi.query();
    }
  },
});

function openAdd() {
  formModalApi.setData({ operator: 'add' });
  formModalApi.setState({ title: '新增上级平台' });
  formModalApi.open();
}

function openEdit(row: any) {
  formModalApi.setData({ operator: 'edit', id: row.id });
  formModalApi.setState({ title: '编辑上级平台' });
  formModalApi.open();
}

async function copy(text: string) {
  await copyToClipboard(text);
  message.success('复制成功');
}

// 运行详情弹窗
const [runtimeModal, runtimeModalApi] = useVbenModal({
  connectedComponent: RuntimeDetailModal,
});

function openRuntime(row: any) {
  runtimeModalApi.setData({ id: row.id });
  runtimeModalApi.setState({ title: `【${row.name}】运行详情` });
  runtimeModalApi.open();
}

function goChannelShare(row: any) {
  router.push({ name: 'GbCascadeChannel', query: { platformId: String(row.id), name: row.name } });
}

// 启用 / 停用
async function toggleEnabled(row: any) {
  await fetchUpdateCascading({
    id: row.id,
    enabled: !row.enabled,
  });
  message.success(row.enabled ? '已停用' : '已启用');
  gridApi.query();
}

async function sipAction(action: 'register' | 'unregister' | 'restart', row: any) {
  const actions = {
    register: { fn: fetchCascadingRegister, name: '立即注册' },
    unregister: { fn: fetchCascadingUnregister, name: '注销' },
    restart: { fn: fetchCascadingRestart, name: '重启注册' },
  };
  try {
    await actions[action].fn(row.id);
    message.success(`${actions[action].name}操作成功`);
    gridApi.query();
  } catch {
    message.warning(`${actions[action].name}操作失败`);
  }
}

async function delPlatform(row: any) {
  await fetchDelCascading(row.id);
  message.success('删除成功');
  gridApi.query();
}

const dropdownOptions = [
  { label: '通道共享', key: 'share' },
  { label: '运行详情', key: 'runtime' },
  { label: '立即注册', key: 'register' },
  { label: '注销', key: 'unregister' },
  { label: '重启注册', key: 'restart' },
];

function handleDropdown(key: string, row: any) {
  switch (key) {
    case 'share': goChannelShare(row); break;
    case 'runtime': openRuntime(row); break;
    case 'register': sipAction('register', row); break;
    case 'unregister': sipAction('unregister', row); break;
    case 'restart': sipAction('restart', row); break;
  }
}

// 订阅状态图标（TODO: 真实订阅状态依赖 SIP 目录/报警/移动位置订阅请求）
const subscribeIcons = computed(() => [
  { name: '报警订阅', icon: 'icon-[mdi--bell-outline]' },
  { name: '目录订阅', icon: 'icon-[mdi--folder-outline]' },
  { name: '移动位置订阅', icon: 'icon-[mdi--map-marker-outline]' },
]);
</script>

<template>
  <Page auto-content-height content-class="flex flex-col">
    <!-- 渐变身份卡 -->
    <div
      class="mb-3 flex flex-wrap items-center gap-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3.5 text-white shadow-sm shrink-0"
    >
      <span class="icon-[mdi--server-network] text-2xl opacity-90"></span>
      <div class="min-w-0 flex-1">
        <div class="text-base font-semibold">上级平台管理</div>
        <div class="mt-0.5 text-xs text-white/80">
          本平台作为下级，主动向上级国标平台注册并共享视频资源
        </div>
      </div>
      <span class="shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-medium">
        共 {{ stats.total }} 个平台
      </span>
      <div class="flex shrink-0 items-center gap-2">
        <NButton
          size="small"
          class="!border-0 !bg-white/95 !text-blue-600 shadow-sm"
          @click="openAdd"
        >
          <template #icon><MdiPlus /></template>
          新增上级平台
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
            <div class="stat-badge"><span class="icon-[mdi--server-network]"></span></div>
            <div class="stat-content">
              <div class="stat-label">上级平台总数</div>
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
              <div class="stat-label">在线平台<span class="stat-scope">本页</span></div>
              <div class="stat-value">{{ stats.online }}</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-offline">
          <div class="stat-card-inner">
            <div class="stat-badge"><span class="icon-[mdi--close-circle-outline]"></span></div>
            <div class="stat-content">
              <div class="stat-label">离线 / 异常<span class="stat-scope">本页</span></div>
              <div class="stat-value">{{ stats.offline }}</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-disabled">
          <div class="stat-card-inner">
            <div class="stat-badge"><span class="icon-[mdi--pause-circle-outline]"></span></div>
            <div class="stat-content">
              <div class="stat-label">已停用平台<span class="stat-scope">本页</span></div>
              <div class="stat-value">{{ stats.disabled }}</div>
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
            placeholder="输入平台名称快速查询"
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

    <!-- 表格：flex-1 min-h-0 撑满剩余空间 -->
    <div class="min-h-0 flex-1">
      <Grid table-title="上级平台列表" table-title-help="本平台作为下级，主动向上级国标平台注册并共享视频资源">
        <template #name="{ row }">
          <div class="flex items-center gap-2">
            <span class="icon-[mdi--server-outline] text-primary"></span>
            <NText strong>{{ row.name }}</NText>
          </div>
        </template>

        <template #platformId="{ row }">
          <NTag round size="small" type="info" class="cursor-pointer" @click="copy(row.platformId)">
            {{ row.platformId }}
          </NTag>
        </template>

        <template #serverIp="{ row }">
          <NText depth="2">{{ row.serverIp }}:{{ row.serverPort }}</NText>
        </template>

        <template #deviceId="{ row }">
          <NTag round size="small" type="success" class="cursor-pointer" @click="copy(row.deviceId)">
            {{ row.deviceId }}
          </NTag>
        </template>

        <template #transport="{ row }">
          <NTag size="small" :bordered="false">{{ row.transport || 'UDP' }}</NTag>
        </template>

        <template #registerStatus="{ row }">
          <NTag :type="getRegisterStatus(row).type as any" size="small" round :bordered="false">
            <template #icon>
              <span class="status-dot" :style="{ backgroundColor: getRegisterStatus(row).color }"></span>
            </template>
            {{ getRegisterStatus(row).text }}
          </NTag>
        </template>

        <template #channelCount="{ row }">
          <NText strong type="info">{{ row.channelCount ?? 0 }}</NText>
        </template>

        <template #subscribe="{ row }">
          <div class="flex gap-1">
            <NTooltip v-for="s in subscribeIcons" :key="s.name" trigger="hover">
              <template #trigger>
                <span :class="[s.icon, 'sub-icon', row.enabled ? 'sub-on' : 'sub-off']"></span>
              </template>
              {{ s.name }}：{{ row.enabled ? '待 SIP 订阅' : '未启用' }}
            </NTooltip>
          </div>
        </template>

        <template #enabled="{ row }">
          <NPopconfirm @positive-click="toggleEnabled(row)">
            <template #trigger>
              <NTag
                :type="row.enabled ? 'success' : 'default'"
                size="small"
                round
                :bordered="false"
                class="cursor-pointer"
              >
                {{ row.enabled ? '已启用' : '已停用' }}
              </NTag>
            </template>
            {{ row.enabled ? '确定停用该平台吗？' : '确定启用该平台吗？' }}
          </NPopconfirm>
        </template>

        <template #lastRegisterTime="{ row }">
          <NText depth="3">
            {{ row.lastRegisterTime ? moment(row.lastRegisterTime).format('YYYY/MM/DD HH:mm:ss') : '暂无记录' }}
          </NText>
        </template>

        <template #action="{ row }">
          <div class="flex items-center gap-1">
            <NTooltip trigger="hover">
              <template #trigger>
                <NButton circle quaternary size="small" type="primary" @click="openEdit(row)">
                  <template #icon><antdEdit /></template>
                </NButton>
              </template>
              编辑
            </NTooltip>

            <NTooltip trigger="hover">
              <template #trigger>
                <NButton circle quaternary size="small" type="primary" @click="goChannelShare(row)">
                  <template #icon><span class="icon-[mdi--share-variant-outline]"></span></template>
                </NButton>
              </template>
              通道共享
            </NTooltip>

            <NTooltip trigger="hover">
              <template #trigger>
                <NButton circle quaternary size="small" type="info" @click="openRuntime(row)">
                  <template #icon><span class="icon-[mdi--monitor-eye]"></span></template>
                </NButton>
              </template>
              运行详情
            </NTooltip>

            <NDropdown
              trigger="hover"
              :options="dropdownOptions"
              @select="(key) => handleDropdown(String(key), row)"
            >
              <NButton circle quaternary size="small" type="default">
                <template #icon><span class="icon-[mdi--dots-vertical]"></span></template>
              </NButton>
            </NDropdown>

            <NPopconfirm @positive-click="delPlatform(row)">
              <template #trigger>
                <NButton circle quaternary size="small" type="error">
                  <template #icon><antdDelete /></template>
                </NButton>
              </template>
              确定删除该上级平台吗？删除会同时清理共享关系。
            </NPopconfirm>
          </div>
        </template>
      </Grid>
    </div>

    <formModal />
    <runtimeModal />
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
.stat-offline {
  --stat-rgb: 208, 48, 80;
}
.stat-disabled {
  --stat-rgb: 240, 160, 0;
}
.status-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.sub-icon {
  font-size: 18px;
  cursor: help;
}
.sub-on {
  color: #18a058;
}
.sub-off {
  color: #c0c4cc;
}
</style>
