<script lang="ts" setup>
import { computed, h, ref } from 'vue';
import { useBoolean } from 'vue-hooks-plus';

import { Page, useVbenModal } from '@vben/common-ui';

import moment from 'moment';
import {
  NBadge,
  NButton,
  NCard,
  NEmpty,
  NGrid,
  NGridItem,
  NInput,
  NPagination,
  NPopconfirm,
  NSpin,
  NTag,
  NText,
  NTooltip,
  useMessage,
} from 'naive-ui';

import { useVbenForm } from '#/adapter/form';
import { fetchDelDevice, fetchDeviceList, fetchSyncInfo } from '#/api/core/gb';
import {
  antdDelete,
  antdEdit,
  MdiPlus,
  MdiRefresh,
  MdiRestart,
} from '#/icons/index';
import { copyToClipboard } from '#/utils/util';

import ChannelListModal from '../components/channel-list-modal.vue';
import DeviceInfoModal from '../components/device-info-modal.vue';
import RegisterModal from '../components/register-modal.vue';

const q = ref<Record<string, any>>({
  pi: 1,
  ps: 12,
});

const pageSizes = [
  { label: '12 每页', value: 12 },
  { label: '24 每页', value: 24 },
  { label: '36 每页', value: 36 },
  { label: '48 每页', value: 48 },
];

const totalItems = ref(0);
const message = useMessage();

const operator = ref('add');
const title = ref('新增国标设备');

const [loadingFlag, { setTrue: openLoading, setFalse: closeLoading }] =
  useBoolean();

const [regModal, modalApi] = useVbenModal({
  connectedComponent: RegisterModal,
  onOpenChange: (open) => {
    if (!open && modalApi.getData()?.refresh) {
      getList();
    }
  },
});

const [infoModal, infoModalApi] = useVbenModal({ footer: false });

const deviceList = ref<any[]>([]);
const deviceId = ref();
const infoTitle = ref('');

// ===== 统计 =====
const stats = computed(() => {
  const list = deviceList.value;
  return {
    total: totalItems.value,
    online: list.filter((d) => d.status === '1').length,
    offline: list.filter((d) => d.status === '0').length,
    synced: list.filter((d) => !!d.syncTime).length,
  };
});

const pageTotal = computed(() => deviceList.value.length);
const onlineRate = computed(() =>
  pageTotal.value ? Math.round((stats.value.online / pageTotal.value) * 100) : 0,
);
const offlineRate = computed(() =>
  pageTotal.value ? Math.round((stats.value.offline / pageTotal.value) * 100) : 0,
);
const syncedRate = computed(() =>
  pageTotal.value ? Math.round((stats.value.synced / pageTotal.value) * 100) : 0,
);

// 查询区默认折叠，只保留一个常用名称输入
const filtersExpanded = ref(false);
const quickName = ref('');

// ===== 查询表单 =====
const deviceTypeOptions = [
  { label: '全部类型', value: '' },
  { label: 'IP Camera', value: 'ip_camera' },
  { label: 'NVR', value: 'nvr' },
];
const transportOptions = [
  { label: '全部方式', value: '' },
  { label: 'UDP', value: 'UDP' },
  { label: 'TCP', value: 'TCP' },
];
const netTypeOptions = [
  { label: '全部网络', value: '' },
  { label: '公网', value: 'public_net' },
  { label: '内网', value: 'private_net' },
];
const statusOptions = [
  { label: '全部状态', value: '' },
  { label: '在线', value: '1' },
  { label: '离线', value: '0' },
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
      label: '设备名称',
      componentProps: { placeholder: '请输入设备名称', clearable: true },
    },
    {
      component: 'Input',
      fieldName: 'deviceId',
      label: '国标编号',
      componentProps: { placeholder: '请输入设备国标编号', clearable: true },
    },
    {
      component: 'Input',
      fieldName: 'host',
      label: '设备 IP',
      componentProps: { placeholder: '请输入设备 IP', clearable: true },
    },
    {
      component: 'Select',
      fieldName: 'deviceType',
      label: '设备类型',
      componentProps: { options: deviceTypeOptions },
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
      fieldName: 'transport',
      label: '传输方式',
      componentProps: { options: transportOptions },
    },
    {
      component: 'Select',
      fieldName: 'netType',
      label: '网络类型',
      componentProps: { options: netTypeOptions },
    },
    {
      component: 'Select',
      fieldName: 'status',
      label: '在线状态',
      componentProps: { options: statusOptions },
    },
    {
      component: 'Select',
      fieldName: 'synced',
      label: '同步状态',
      componentProps: { options: syncedOptions },
    },
  ],
});

async function handleSearch() {
  const values: Record<string, any> = await searchFormApi.getValues();
  q.value = { ...q.value, ...values, pi: 1 };
  await getList();
}

async function handleReset() {
  await searchFormApi.resetForm();
  quickName.value = '';
  q.value = { pi: 1, ps: q.value.ps };
  await getList();
}

/** 折叠态：只用设备名称快速查询 */
async function handleQuickSearch() {
  q.value = { ...q.value, name: quickName.value || undefined, pi: 1 };
  await getList();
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

async function getList() {
  openLoading();
  try {
    const res: any = await fetchDeviceList(q.value);
    deviceList.value = res?.data ?? [];
    totalItems.value = res?.total ?? 0;
  } finally {
    setTimeout(() => closeLoading(), 200);
  }
}

getList();

function openRegister() {
  operator.value = 'add';
  title.value = '新增国标设备';
  modalApi.setState({ title: title.value });
  modalApi.setData({ operator: operator.value });
  modalApi.open();
}

async function copy(text: string) {
  await copyToClipboard(text);
  message.success('复制成功');
}

function getContent(type: string) {
  switch (type) {
    case 'ip_camera':
      return 'IP Camera';
    case 'nvr':
      return 'NVR';
    default:
      return '';
  }
}

function getStatus(item: any) {
  const online = h(
    NTooltip,
    { trigger: 'hover' },
    {
      trigger: () =>
        h(
          NBadge,
          { processing: true, type: 'success', offset: [10, 0] as const },
          {
            default: () => item.name,
            value: () => h('span', { class: 'icon-[line-md--sun-rising-loop]' }),
          },
        ),
      default: () => '在线',
    },
  );
  const offline = h(
    NTooltip,
    { trigger: 'hover' },
    {
      trigger: () =>
        h(
          NBadge,
          { processing: true, type: 'error', offset: [10, 0] as const },
          {
            default: () => item.name,
            value: () =>
              h('span', { class: 'icon-[line-md--hazard-lights-off-loop]' }),
          },
        ),
      default: () => '离线',
    },
  );
  return item.status === '1' ? online : offline;
}

async function syncInfo(item: any) {
  try {
    await fetchSyncInfo(item.id);
    message.success('操作成功');
    getList();
  } catch {
    // ignore
  }
}

async function delDevice(item: any) {
  openLoading();
  try {
    await fetchDelDevice(item.id);
    message.success('操作成功');
  } catch {
    // ignore
  } finally {
    getList();
  }
}

function editInfo(id: any) {
  operator.value = 'edit';
  title.value = '编辑配置';
  modalApi.setState({ title: title.value });
  modalApi.setData({ operator: operator.value, id });
  modalApi.open();
}

const [channelModal, channelApi] = useVbenModal({
  connectedComponent: ChannelListModal,
  onOpenChange: (open) => {
    if (!open && channelApi.getData()?.refresh) {
      getList();
    }
  },
});

function openChannelList(id: any) {
  channelApi.setData({ id });
  channelApi.open();
}

function pageUpdate() {
  getList();
}
function pageUpdateSize() {
  q.value.pi = 1;
  getList();
}

const pageCount = computed(() => Math.ceil(totalItems.value / q.value.ps));

function openInfo(item: any) {
  deviceId.value = item.id;
  infoTitle.value = `【${item.name}】国标设备信息`;
  infoModalApi.open();
}
</script>

<template>
  <Page>
    <!-- 渐变身份卡（含操作按钮） -->
    <div
      class="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white shadow-sm"
    >
      <span class="icon-[mdi--server-network] text-2xl opacity-90"></span>
      <div class="min-w-0 flex-1">
        <div class="text-base font-semibold">国标设备管理</div>
        <div class="mt-0.5 text-xs text-white/80">
          统一管理与监测 GB/T 28181 设备的注册状态、通道资源与目录同步
        </div>
      </div>
      <span class="shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-medium">
        共 {{ totalItems }} 台设备
      </span>
      <div class="flex shrink-0 items-center gap-2">
        <NButton
          size="small"
          class="!border-0 !bg-white/95 !text-blue-600 shadow-sm"
          @click="openRegister"
        >
          <template #icon><MdiPlus /></template>
          新增设备
        </NButton>
        <NButton
          size="small"
          class="!border-white/40 !bg-white/10 !text-white"
          @click="getList"
        >
          <template #icon><MdiRefresh /></template>
          <span class="text-white">刷新</span>
        </NButton>
      </div>
    </div>

    <!-- 统计卡片 -->
    <NGrid :cols="4" :x-gap="12" class="mb-4">
      <NGridItem>
        <NCard size="small" class="stat-card stat-total">
          <div class="stat-card-inner">
            <div class="stat-badge"><span class="icon-[mdi--server-network]"></span></div>
            <div class="stat-content">
              <div class="stat-label">设备总数</div>
              <div class="stat-value">{{ stats.total }}<span class="stat-unit">台</span></div>
            </div>
          </div>
          <div class="stat-meter"><div class="stat-meter-fill" style="width: 100%"></div></div>
          <div class="stat-caption">已注册的全部国标设备</div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-online">
          <div class="stat-card-inner">
            <div class="stat-badge"><span class="icon-[mdi--check-circle-outline]"></span></div>
            <div class="stat-content">
              <div class="stat-label">在线设备<span class="stat-scope">本页</span></div>
              <div class="stat-value">{{ stats.online }}<span class="stat-unit">/ {{ pageTotal }}</span></div>
            </div>
          </div>
          <div class="stat-meter">
            <div class="stat-meter-fill" :style="{ width: `${onlineRate}%` }"></div>
          </div>
          <div class="stat-caption">在线率 {{ onlineRate }}%</div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-offline">
          <div class="stat-card-inner">
            <div class="stat-badge"><span class="icon-[mdi--close-circle-outline]"></span></div>
            <div class="stat-content">
              <div class="stat-label">离线设备<span class="stat-scope">本页</span></div>
              <div class="stat-value">{{ stats.offline }}<span class="stat-unit">/ {{ pageTotal }}</span></div>
            </div>
          </div>
          <div class="stat-meter">
            <div class="stat-meter-fill" :style="{ width: `${offlineRate}%` }"></div>
          </div>
          <div class="stat-caption">离线占比 {{ offlineRate }}%</div>
        </NCard>
      </NGridItem>
      <NGridItem>
        <NCard size="small" class="stat-card stat-synced">
          <div class="stat-card-inner">
            <div class="stat-badge"><span class="icon-[mdi--cloud-sync-outline]"></span></div>
            <div class="stat-content">
              <div class="stat-label">已同步<span class="stat-scope">本页</span></div>
              <div class="stat-value">{{ stats.synced }}<span class="stat-unit">/ {{ pageTotal }}</span></div>
            </div>
          </div>
          <div class="stat-meter">
            <div class="stat-meter-fill" :style="{ width: `${syncedRate}%` }"></div>
          </div>
          <div class="stat-caption">同步率 {{ syncedRate }}%</div>
        </NCard>
      </NGridItem>
    </NGrid>

    <!-- 查询区（默认折叠） -->
    <div
      class="mb-4 rounded-xl border border-gray-200/80 bg-gray-50/40 p-4 dark:border-gray-700 dark:bg-gray-900/30"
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
            placeholder="输入设备名称快速查询"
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
      <div v-show="filtersExpanded" class="mt-4">
        <SearchForm />
      </div>
    </div>

    <NSpin :show="loadingFlag">
      <template #icon>
        <span class="icon-[svg-spinners--6-dots-scale-middle]"></span>
      </template>
      <NCard v-if="deviceList.length > 0">
        <NGrid :x-gap="12" :y-gap="16" cols="1  m:2  l:3  xl:4" item-responsive responsive="screen">
          <NGridItem v-for="item in deviceList" :key="item.id">
            <NCard
              :segmented="{ content: true, footer: 'soft', action: false }"
              :title="() => getStatus(item)"
              hoverable
              class="h-full"
            >
              <template #header-extra>
                <NTooltip trigger="hover">
                  <template #trigger>
                    <NTag :bordered="true" round size="small" type="info">
                      {{ getContent(item.deviceType) }}
                      <template #icon>
                        <span class="icon-[logos--google-meet]"></span>
                      </template>
                    </NTag>
                  </template>
                  设备类型
                </NTooltip>
              </template>

              <div>
                <NText depth="3"> 设备ID: </NText>
                <NTag style="cursor: pointer" type="success" @click="copy(item.deviceId)">
                  {{ item.deviceId }}
                </NTag>
              </div>
              <div style="margin-top: 10px">
                <NText depth="3"> 设备IP: </NText>
                <NTag type="success">
                  {{ item.host ? `${item.host}:${item.port}` : '暂未注册' }}
                </NTag>
              </div>

              <template #footer>
                <NTooltip trigger="hover">
                  <template #trigger>
                    <NTag class="c-tag" size="small" type="info">
                      <template #icon><span class="icon-[fluent--channel-share-24-regular]"></span></template>
                      {{ item.channel }}
                    </NTag>
                  </template>
                  通道数量
                </NTooltip>
                <NTooltip trigger="hover">
                  <template #trigger>
                    <NTag class="c-tag" size="small" type="info">
                      <template #icon><span class="icon-[material-symbols-light--warehouse-outline-rounded]"></span></template>
                      {{ item.manufacturer }}
                    </NTag>
                  </template>
                  设备厂商
                </NTooltip>
                <NTooltip trigger="hover">
                  <template #trigger>
                    <NTag class="c-tag" size="small" type="info">
                      <template #icon><span class="icon-[line-md--downloading-loop]"></span></template>
                      {{ item.transport }}
                    </NTag>
                  </template>
                  传输方式
                </NTooltip>
              </template>

              <template #action>
                <div style="display: flex; gap: 5px; justify-content: flex-end">
                  <NTooltip trigger="hover">
                    <template #trigger>
                      <NButton quaternary size="tiny" type="success">
                        <template #icon><span class="icon-[line-md--cloud-alt-download-loop]"></span></template>
                        {{ item.syncTime ? moment(item.syncTime).format('YYYY/MM/DD HH:mm:ss') : '暂未同步' }}
                      </NButton>
                    </template>
                    最近同步时间
                  </NTooltip>

                  <NTooltip trigger="hover">
                    <template #trigger>
                      <NButton circle secondary size="small" type="info" @click="openChannelList(item.id)">
                        <template #icon><span class="icon-[mdi--video-wireless-outline]"></span></template>
                      </NButton>
                    </template>
                    视频通道
                  </NTooltip>

                  <NTooltip trigger="hover">
                    <template #trigger>
                      <NButton circle secondary size="small" type="info" @click="openInfo(item)">
                        <template #icon><span class="icon-[mdi--information-slab-circle-outline]"></span></template>
                      </NButton>
                    </template>
                    查看国标信息
                  </NTooltip>

                  <NPopconfirm @positive-click="syncInfo(item)">
                    <template #trigger>
                      <NTooltip trigger="hover">
                        <template #trigger>
                          <NButton circle secondary size="small" type="info">
                            <template #icon><MdiRestart /></template>
                          </NButton>
                        </template>
                        更新通道
                      </NTooltip>
                    </template>
                    同步设备信息以及通道，同步后会发送通知
                  </NPopconfirm>

                  <NButton circle secondary size="small" type="info" @click="editInfo(item.id)">
                    <template #icon><antdEdit /></template>
                  </NButton>

                  <NPopconfirm @positive-click="delDevice(item)">
                    <template #trigger>
                      <NButton circle secondary size="small" type="error">
                        <template #icon><antdDelete /></template>
                      </NButton>
                    </template>
                    确定删除吗
                  </NPopconfirm>
                </div>
              </template>
            </NCard>
          </NGridItem>
        </NGrid>

        <template #footer>
          <NPagination
            v-model:page="q.pi"
            v-model:page-size="q.ps"
            :page-count="pageCount"
            :page-sizes="pageSizes"
            show-size-picker
            style="float: right"
            @update:page="pageUpdate"
            @update:page-size="pageUpdateSize"
          />
        </template>
      </NCard>

      <NCard v-else>
        <NEmpty description="暂无国标设备" class="c-empty" />
      </NCard>
    </NSpin>

    <regModal />
    <channelModal />

    <infoModal :title="infoTitle" class="h-[600px] w-[800px]">
      <DeviceInfoModal :model-value="deviceId" />
    </infoModal>
  </Page>
</template>

<style scoped>
::v-deep(.n-card__action) {
  padding: 10px;
}

.c-tag {
  margin-right: 5px;
}

.c-btn {
  margin-left: 5px;
}

.c-empty {
  padding: 40px 0;
}

.stat-card {
  position: relative;
  overflow: hidden;
  border-radius: 14px;
  background: linear-gradient(135deg, rgba(var(--stat-rgb), 0.13), rgba(var(--stat-rgb), 0.02));
  border: 1px solid rgba(var(--stat-rgb), 0.18);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.stat-card::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 3px;
  background: rgb(var(--stat-rgb));
  opacity: 0.85;
}
.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(var(--stat-rgb), 0.18);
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
  border-radius: 13px;
  background: rgba(var(--stat-rgb), 0.16);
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
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  opacity: 0.72;
  margin-bottom: 2px;
  white-space: nowrap;
}
.stat-scope {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(var(--stat-rgb), 0.14);
  color: rgb(var(--stat-rgb));
  opacity: 1;
}
.stat-value {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.5px;
  color: rgb(var(--stat-rgb));
}
.stat-unit {
  margin-left: 4px;
  font-size: 12px;
  font-weight: 500;
  opacity: 0.6;
  letter-spacing: 0;
}
.stat-meter {
  margin-top: 10px;
  height: 4px;
  border-radius: 999px;
  background: rgba(var(--stat-rgb), 0.12);
  overflow: hidden;
}
.stat-meter-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(var(--stat-rgb), 0.55), rgb(var(--stat-rgb)));
  transition: width 0.35s ease;
}
.stat-caption {
  margin-top: 6px;
  font-size: 11px;
  opacity: 0.55;
}
.stat-total {
  --stat-rgb: 79, 70, 229;
}
.stat-online {
  --stat-rgb: 24, 160, 88;
}
.stat-offline {
  --stat-rgb: 208, 48, 80;
}
.stat-synced {
  --stat-rgb: 147, 51, 234;
}
</style>
