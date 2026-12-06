<script setup lang="ts">
import { computed, h, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import moment from 'moment';
import {
  NAlert,
  NButton,
  NCard,
  NDataTable,
  NDescriptions,
  NDescriptionsItem,
  NEmpty,
  NGrid,
  NGridItem,
  NModal,
  NPagination,
  NSelect,
  NSpin,
  NTabPane,
  NTabs,
  NTag,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  fetchCascadingInfo,
  fetchCascadingRegister,
  fetchCascadingRestart,
  fetchCascadingRuntime,
  fetchCascadingUnregister,
  fetchGbSipLogPageList,
} from '#/api/core/gb';

const loading = ref(false);
const activeTab = ref('runtime');
const platform = ref<Record<string, any>>({});
const runtime = ref<Record<string, any>>({});

/** 后端返回真实运行态数据后展示详情 */
const hasRuntime = computed(() => Object.keys(runtime.value).length > 0);

async function loadRuntime(id: number | string) {
  runtime.value = (await fetchCascadingRuntime(id)) ?? {};
}

const [Modal, modalApi] = useVbenModal({
  async onOpenChange(isOpen: boolean) {
    if (!isOpen) return;
    const d = modalApi.getData<Record<string, any>>();
    loading.value = true;
    activeTab.value = 'runtime';
    try {
      platform.value = (await fetchCascadingInfo(d.id)) ?? {};
      await loadRuntime(d.id);
      await loadLogs();
    } finally {
      loading.value = false;
    }
  },
});

function closeModal() {
  modalApi.close();
}

/** 注册 / 注销 / 重启注册：请求已发出，注册结果异步由 SIP 响应更新 */
async function sipAction(action: 'register' | 'unregister' | 'restart') {
  const d = modalApi.getData<Record<string, any>>();
  const actions = {
    register: { fn: fetchCascadingRegister, name: '立即注册' },
    unregister: { fn: fetchCascadingUnregister, name: '注销' },
    restart: { fn: fetchCascadingRestart, name: '重启注册' },
  };
  try {
    await actions[action].fn(d.id);
    message.success(`${actions[action].name}请求已提交`);
    // 注册结果由 SIP 响应异步更新，稍等后刷新运行态
    await new Promise((resolve) => setTimeout(resolve, 500));
    await loadRuntime(d.id);
    await loadLogs();
  } catch {
    message.warning(`${actions[action].name}操作失败`);
  }
}

// ===== 级联 SIP 日志 =====
const directionOptions = [
  { label: '全部方向', value: '' },
  { label: '收到', value: 'IN' },
  { label: '发出', value: 'OUT' },
];
const messageTypeOptions = [
  { label: '全部类型', value: '' },
  { label: '注册', value: 'REGISTER' },
  { label: '消息', value: 'MESSAGE' },
  { label: '响应', value: 'RESPONSE' },
];

const emptyLogQuery = () => ({ pi: 1, ps: 10, direction: '', messageType: '' });
const logQuery = ref(emptyLogQuery());
const logList = ref<any[]>([]);
const logTotal = ref(0);
const logLoading = ref(false);
const detailVisible = ref(false);
const detailRow = ref<any>(null);

function directionText(value: string) {
  return value === 'IN' ? '收到' : '发出';
}
function directionType(value: string): 'info' | 'success' {
  return value === 'IN' ? 'info' : 'success';
}
function resultType(value: string): 'success' | 'error' | 'default' {
  return value === 'FAIL' ? 'error' : value === 'SUCCESS' ? 'success' : 'default';
}
function resultText(value: string) {
  return value === 'FAIL' ? '失败' : value === 'SUCCESS' ? '成功' : '记录';
}

/** 注册状态码 → 中文，与上级平台列表保持一致 */
const registerStatusMap: Record<string, { text: string; type: string }> = {
  online: { text: '在线', type: 'success' },
  offline: { text: '离线', type: 'error' },
  registering: { text: '注册中', type: 'warning' },
  error: { text: '异常', type: 'error' },
  disabled: { text: '已停用', type: 'default' },
};
function registerStatusText(value: string) {
  return registerStatusMap[value]?.text ?? value ?? '-';
}
function registerStatusTag(value: string) {
  return registerStatusMap[value]?.type ?? 'default';
}

/** SIP 消息类型 → 中文 */
const messageTypeMap: Record<string, string> = {
  REGISTER: '注册',
  MESSAGE: '消息',
  RESPONSE: '响应',
  NOTIFY: '通知',
  INVITE: '邀请',
  BYE: '结束',
  ACK: '确认',
  CANCEL: '取消',
};
function messageTypeText(value: string) {
  return messageTypeMap[value] ?? value ?? '-';
}

const logColumns = [
  {
    title: '时间',
    key: 'createdAt',
    width: 160,
    render: (row: any) =>
      row.createdAt ? moment(row.createdAt).format('YYYY/MM/DD HH:mm:ss') : '-',
  },
  {
    title: '方向',
    key: 'direction',
    width: 80,
    render: (row: any) =>
      h(
        NTag,
        { size: 'small', round: true, bordered: false, type: directionType(row.direction) },
        { default: () => directionText(row.direction) },
      ),
  },
  {
    title: '类型',
    key: 'messageType',
    width: 110,
    render: (row: any) => messageTypeText(row.messageType),
  },
  { title: '事件', key: 'event', minWidth: 180 },
  {
    title: '结果',
    key: 'result',
    width: 80,
    render: (row: any) =>
      h(
        NTag,
        { size: 'small', round: true, bordered: false, type: resultType(row.result) },
        { default: () => resultText(row.result) },
      ),
  },
  {
    title: '详情',
    key: 'action',
    width: 70,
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
        { default: () => '查看' },
      ),
  },
];

async function loadLogs() {
  const d = modalApi.getData<Record<string, any>>();
  if (!d?.id) return;
  logLoading.value = true;
  try {
    const res: any = await fetchGbSipLogPageList({
      ...logQuery.value,
      platformId: d.id,
    });
    logList.value = res?.data ?? [];
    logTotal.value = res?.total ?? 0;
  } finally {
    logLoading.value = false;
  }
}

function resetLogQuery() {
  logQuery.value = emptyLogQuery();
  loadLogs();
}
function updateLogPage(page: number) {
  logQuery.value.pi = page;
  loadLogs();
}
function updateLogPageSize(size: number) {
  logQuery.value.ps = size;
  logQuery.value.pi = 1;
  loadLogs();
}
</script>

<template>
  <Modal title="级联运行详情" class="w-[900px]">
    <NTabs v-model:value="activeTab" type="line">
      <NTabPane name="runtime" tab="运行概况">
        <NSpin :show="loading">
          <NAlert type="info" :bordered="true" class="mb-4">
            注册在线不代表视频流一定正常。注册状态与媒体推流状态分别管理；平台在线但无视频流属于正常情况。
          </NAlert>

          <!-- 基本信息 -->
          <NCard title="平台配置" size="small" class="mb-4">
            <NDescriptions :column="2" bordered size="small" label-placement="left" label-width="120">
              <NDescriptionsItem label="平台名称">{{ platform.name || '-' }}</NDescriptionsItem>
              <NDescriptionsItem label="上级平台编号">{{ platform.platformId || '-' }}</NDescriptionsItem>
              <NDescriptionsItem label="SIP 服务器">
                {{ platform.serverIp ? `${platform.serverIp}:${platform.serverPort ?? ''}` : '-' }}
              </NDescriptionsItem>
              <NDescriptionsItem label="本地注册编号">{{ platform.deviceId || '-' }}</NDescriptionsItem>
              <NDescriptionsItem label="传输方式">{{ platform.transport || '-' }}</NDescriptionsItem>
              <NDescriptionsItem label="注册有效期">{{ platform.expires ? `${platform.expires}s` : '-' }}</NDescriptionsItem>
            </NDescriptions>
          </NCard>

          <!-- 运行态 -->
          <template v-if="hasRuntime">
            <NGrid :x-gap="12" :y-gap="12" cols="1 m:2">
              <NGridItem>
                <NCard title="注册状态" size="small">
                  <NDescriptions :column="1" size="small">
                    <NDescriptionsItem label="当前状态">
                      <NTag :type="registerStatusTag(runtime.registerStatus) as any" size="small">
                        {{ registerStatusText(runtime.registerStatus) }}
                      </NTag>
                    </NDescriptionsItem>
                    <NDescriptionsItem label="最近注册时间">{{ runtime.lastRegisterTime || '-' }}</NDescriptionsItem>
                    <NDescriptionsItem label="最近心跳时间">{{ runtime.lastHeartbeatTime || '-' }}</NDescriptionsItem>
                    <NDescriptionsItem label="注册失败原因">{{ runtime.registerError || '-' }}</NDescriptionsItem>
                  </NDescriptions>
                </NCard>
              </NGridItem>
              <NGridItem>
                <NCard title="媒体推流状态" size="small">
                  <NDescriptions :column="1" size="small">
                    <NDescriptionsItem label="当前推流数量">{{ runtime.pushCount ?? 0 }}</NDescriptionsItem>
                    <NDescriptionsItem label="媒体服务器">{{ runtime.mediaServerId || '-' }}</NDescriptionsItem>
                    <NDescriptionsItem label="推流异常信息">{{ runtime.pushError || '-' }}</NDescriptionsItem>
                  </NDescriptions>
                </NCard>
              </NGridItem>
            </NGrid>
          </template>
          <NEmpty v-else description="暂无运行态数据，请先执行一次注册" class="py-8" />

          <NAlert type="warning" :bordered="false" class="mt-4">
            <template #icon>
              <span class="icon-[ant-design--info-circle-outlined]"></span>
            </template>
            <div>
              <div class="font-semibold mb-1">能力边界</div>
              <div class="text-xs opacity-80">
                注册 / 注销 / 心跳保活已接入 SIP 客户端；目录查询与通知、INVITE 点播与 RTP 推流、BYE 结束会话等能力按实际情况接入。
              </div>
            </div>
          </NAlert>
        </NSpin>
      </NTabPane>

      <NTabPane name="log" tab="日志">
        <div class="mb-3 flex flex-wrap items-center gap-2">
          <NSelect
            v-model:value="logQuery.direction"
            :options="directionOptions"
            size="small"
            class="!w-[120px]"
          />
          <NSelect
            v-model:value="logQuery.messageType"
            :options="messageTypeOptions"
            size="small"
            class="!w-[120px]"
          />
          <NButton size="small" type="primary" @click="loadLogs">查询</NButton>
          <NButton size="small" @click="resetLogQuery">重置</NButton>
          <NButton size="small" quaternary @click="loadLogs">刷新</NButton>
          <span class="ml-auto text-xs opacity-60">共 {{ logTotal }} 条</span>
        </div>
        <NSpin :show="logLoading">
          <div class="max-h-[380px] overflow-auto">
            <NDataTable
              :columns="logColumns"
              :data="logList"
              :bordered="true"
              :single-line="false"
              size="small"
              :row-key="(row: any) => row.id"
            />
          </div>
          <div class="mt-3 flex justify-end">
            <NPagination
              :page="logQuery.pi"
              :page-size="logQuery.ps"
              :item-count="logTotal"
              :page-slot="5"
              @update:page="updateLogPage"
              @update:page-size="updateLogPageSize"
            />
          </div>
        </NSpin>
      </NTabPane>
    </NTabs>

    <template #footer>
      <div class="flex justify-between items-center w-full">
        <div class="flex gap-2">
          <NButton size="small" quaternary type="primary" @click="sipAction('register')">
            <template #icon><span class="icon-[mdi--login]"></span></template>
            立即注册
          </NButton>
          <NButton size="small" quaternary type="warning" @click="sipAction('unregister')">
            <template #icon><span class="icon-[mdi--logout]"></span></template>
            注销
          </NButton>
          <NButton size="small" quaternary type="info" @click="sipAction('restart')">
            <template #icon><span class="icon-[mdi--restart]"></span></template>
            重启注册
          </NButton>
        </div>
        <NButton type="primary" @click="closeModal">关闭</NButton>
      </div>
    </template>
  </Modal>

  <NModal v-model:show="detailVisible" preset="card" title="SIP 报文详情" class="w-[720px]">
    <div class="mb-2 text-xs opacity-60">
      {{ detailRow?.event }} · {{ messageTypeText(detailRow?.messageType) }} ·
      {{ detailRow?.createdAt ? moment(detailRow.createdAt).format('YYYY/MM/DD HH:mm:ss') : '' }}
    </div>
    <pre class="max-h-[55vh] overflow-auto whitespace-pre-wrap break-all text-xs">{{
      detailRow?.detail || '无报文内容'
    }}</pre>
  </NModal>
</template>
