<script lang="ts" setup>
import type { VbenFormProps } from '@vben/common-ui';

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
  NPopconfirm,
  NTag,
  NText,
  NTooltip,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  fetchCascadingRegister,
  fetchCascadingRestart,
  fetchCascadingUnregister,
  fetchCascadingPageList,
  fetchDelCascading,
  fetchUpdateCascading,
} from '#/api/core/gb';
import { antdDelete, antdEdit, MdiPlus } from '#/icons/index';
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

// 搜索表单：平台名称 / 平台编号 / 注册状态 / 启用状态
const formOptions: VbenFormProps = {
  collapsed: false,
  schema: [
    {
      component: 'Input',
      fieldName: 'name',
      label: '平台名称',
      componentProps: { placeholder: '请输入平台名称' },
    },
    {
      component: 'Input',
      fieldName: 'platformId',
      label: '平台编号',
      componentProps: { placeholder: '请输入上级平台国标编号' },
    },
    {
      component: 'Select',
      fieldName: 'registerStatus',
      label: '注册状态',
      componentProps: {
        placeholder: '请选择注册状态',
        options: [
          { label: '在线', value: 'online' },
          { label: '离线', value: 'offline' },
          { label: '注册中', value: 'registering' },
          { label: '异常', value: 'error' },
          { label: '已停用', value: 'disabled' },
        ],
      },
    },
    {
      component: 'Select',
      fieldName: 'enabled',
      label: '启用状态',
      componentProps: {
        placeholder: '请选择启用状态',
        options: [
          { label: '启用', value: 'true' },
          { label: '停用', value: 'false' },
        ],
      },
    },
  ],
  submitOnEnter: true,
};

/**
 * 注册状态说明（需求）：
 * 在线 / 离线 / 注册中 / 已停用 / 异常
 * TODO(SIP): 真实注册状态依赖后端运行态接口；当前依据 enabled 派生展示为「已停用 / 离线」。
 */
function getRegisterStatus(row: any): { text: string; type: string; color: string } {
  if (row.enabled === false) return { text: '已停用', type: 'default', color: '#909399' };
  // TODO: 接入 runtime.registerStatus 后替换为真实状态
  return { text: '离线', type: 'error', color: '#d03050' };
}

const gridOptions: VxeGridProps = {
  columns: [
    { title: '序号', type: 'seq', width: 60, fixed: 'left' },
    {
      title: '平台名称',
      field: 'name',
      width: 200,
      fixed: 'left',
      slots: { default: 'name' },
    },
    {
      title: '上级平台国标编号',
      field: 'platformId',
      width: 210,
      slots: { default: 'platformId' },
    },
    {
      title: 'SIP 服务器',
      field: 'serverIp',
      width: 180,
      slots: { default: 'serverIp' },
    },
    {
      title: '本地注册编号',
      field: 'deviceId',
      width: 210,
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
      width: 180,
      slots: { default: 'lastRegisterTime' },
    },
    {
      title: '操作',
      field: 'action',
      fixed: 'right',
      width: 280,
      slots: { default: 'action' },
    },
  ],
  // height:'auto' 按父容器高度撑满。父容器由 Page(flex) + flex-1 min-h-0 包裹层
  // 提供确定高度，避免与内容互相撑高形成循环。不要改成 maxHeight 或去掉包裹层。
  height: 'auto',
  keepSource: true,
  pagerConfig: {},
  proxyConfig: {
    response: {
      result: 'data',
      total: 'total',
    },
    ajax: {
      query: async ({ page }, formValues) => {
        const res: any = await fetchCascadingPageList({
          pi: page.currentPage,
          ps: page.pageSize,
          ...formValues,
        });
        // 本地补充派生字段（后端分页接口目前不返回运行态与统计）
        const rows = (res?.data ?? []).map((row: any) => ({
          ...row,
          enabled: row.enabled === true || row.enabled === 'true',
        }));
        // 客户端筛选（注册状态为派生值，后端接口不支持该条件）
        let filtered = rows;
        if (formValues?.registerStatus) {
          filtered = rows.filter((row: any) => {
            const s = getRegisterStatus(row).text;
            const map: Record<string, string> = {
              online: '在线',
              offline: '离线',
              registering: '注册中',
              error: '异常',
              disabled: '已停用',
            };
            return s === map[formValues.registerStatus];
          });
        }
        if (formValues?.enabled !== undefined && formValues.enabled !== null && formValues.enabled !== '') {
          const expect = formValues.enabled === 'true' || formValues.enabled === true;
          filtered = filtered.filter((row: any) => row.enabled === expect);
        }
        // 更新统计（基于当前页数据，后端接口就绪后可改为全量统计接口）
        stats.value = {
          total: res?.total ?? rows.length,
          online: filtered.filter((r: any) => getRegisterStatus(r).text === '在线').length,
          offline: filtered.filter((r: any) => getRegisterStatus(r).text === '离线').length,
          disabled: filtered.filter((r: any) => !r.enabled).length,
          sharedChannels: 0, // TODO: 依赖共享通道统计接口
        };
        return { data: filtered, total: filtered.length };
      },
    },
  },
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: true,
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ formOptions, gridOptions });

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

/** TODO(SIP): 立即注册 / 注销 / 重启注册（后端已留空方法，真实 SIP 逻辑待实现） */
async function sipAction(action: 'register' | 'unregister' | 'restart', row: any) {
  const actions = {
    register: { fn: fetchCascadingRegister, name: '立即注册' },
    unregister: { fn: fetchCascadingUnregister, name: '注销' },
    restart: { fn: fetchCascadingRestart, name: '重启注册' },
  };
  try {
    await actions[action].fn(row.id);
    // 后端接口当前为空实现（仅占位），提示用户真实 SIP 逻辑尚未执行
    message.info(`${actions[action].name}请求已提交（SIP 逻辑待后端实现）`);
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
    <!-- 统计概览 -->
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
              <div class="stat-label">在线平台</div>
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
              <div class="stat-label">离线 / 异常</div>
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
              <div class="stat-label">已停用平台</div>
              <div class="stat-value">{{ stats.disabled }}</div>
            </div>
          </div>
        </NCard>
      </NGridItem>
    </NGrid>

    <!-- flex-1 min-h-0：为 height:auto 的表格提供确定高度，撑满剩余空间 -->
    <div class="min-h-0 flex-1">
    <Grid table-title="上级平台列表" table-title-help="本平台作为下级，主动向上级国标平台注册并共享视频资源">
      <template #toolbar-tools>
        <NButton type="primary" size="small" @click="openAdd">
          <template #icon><MdiPlus /></template>
          新增上级平台
        </NButton>
      </template>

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
            <span
              class="status-dot"
              :style="{ backgroundColor: getRegisterStatus(row).color }"
            ></span>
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
              <span
                :class="[s.icon, 'sub-icon', row.enabled ? 'sub-on' : 'sub-off']"
              ></span>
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
