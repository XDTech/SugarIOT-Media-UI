<script lang="ts" setup>
import { h, ref, watch } from 'vue';

import { useUserStore } from '@vben/stores';

import moment from 'moment';
import {
  NButton,
  NDataTable,
  NDescriptions,
  NDescriptionsItem,
  NDivider,
  NModal,
  NPagination,
  NSelect,
  NSpin,
  NTabPane,
  NTabs,
  NTag,
  NText,
} from 'naive-ui';

import {
  fetchDeviceInfo,
  fetchGbSipLogPageList,
  fetchSystemConfig,
} from '#/api/core/gb';

const userStore = useUserStore();
const deviceId = defineModel();
const tenantCode = ref(userStore.userInfo?.tenantCode);
const defaultDevice = {
  id: '',
  name: '',
  deviceId: '',
  pwd: '',
  deviceType: '',
  nodeId: '',
  nodeHost: '',
  nodePort: '',
  host: '',
  port: '',
  transport: '',
  status: '0', // 默认状态
  deviceName: '',
  manufacturer: '',
  firmware: '',
  netType: '',
  model: '',
  channel: 0, // 默认通道为 0
  syncTime: '',
};

const device = ref<any>(defaultDevice);

const defaultConfig = {
  domain: '',
  id: '',
  ip: '',
  port: '',
  pwd: '',
  remoteIp: '',
};
const config = ref(defaultConfig);
async function getDeviceInfo() {
  device.value = await fetchDeviceInfo(deviceId.value);
}
getDeviceInfo();

async function getConfig() {
  config.value = await fetchSystemConfig();
}

getConfig();
function getContent(type: string) {
  switch (type) {
    case 'ip_camera': {
      return 'IP Camera';
    }
    case 'nvr': {
      return 'NVR';
    }

    default: {
      return '';
    }
  }
}

// ===== 国标 SIP 日志 =====
const activeTab = ref('basic');
const directionOptions = [
  { label: '全部方向', value: '' },
  { label: '收到', value: 'IN' },
  { label: '发出', value: 'OUT' },
];
const messageTypeOptions = [
  { label: '全部类型', value: '' },
  { label: '注册', value: 'REGISTER' },
  { label: '消息', value: 'MESSAGE' },
  { label: '点播', value: 'INVITE' },
  { label: '结束', value: 'BYE' },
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
  { title: '事件', key: 'event', minWidth: 170 },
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
    title: '操作',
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
        { default: () => '详情' },
      ),
  },
];

async function loadLogs() {
  const code = device.value?.deviceId;
  if (!code) {
    return;
  }
  logLoading.value = true;
  try {
    const res: any = await fetchGbSipLogPageList({ ...logQuery.value, deviceId: code });
    logList.value = res?.data ?? [];
    logTotal.value = res?.total ?? 0;
  } finally {
    logLoading.value = false;
  }
}

function handleTabChange(name: string) {
  activeTab.value = name;
  if (name === 'log') {
    loadLogs();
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

// 设备国标编号加载完成后，如果当前正在日志页则立即拉取
watch(
  () => device.value?.deviceId,
  (code) => {
    if (code && activeTab.value === 'log') {
      loadLogs();
    }
  },
);
</script>

<template>
  <NTabs :value="activeTab" type="line" @update:value="handleTabChange">
    <NTabPane name="basic" tab="基本信息">
      <NDescriptions bordered label-placement="top">
        <NDescriptionsItem label="设备名称">
          <NText depth="3"> {{ device.name }} </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="设备ID">
          <NText depth="3"> {{ device.deviceId }} </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="设备类型">
          <NText depth="3">
            {{ getContent(device.deviceType) }}
          </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="IP">
          <NText depth="3"> {{ device.host || '暂未同步' }} </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="Port">
          <NText depth="3"> {{ device.port }} </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="型号">
          <NText depth="3"> {{ device.model }} </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="厂家">
          <NText depth="3"> {{ device.manufacturer }} </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="状态">
          <NText depth="3">
            {{ device.status === '1' ? '在线' : '离线' }}
          </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="传输方式">
          <NText depth="3"> {{ device.transport }} </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="通道数量">
          <NText depth="3"> {{ device.channel }} </NText>
        </NDescriptionsItem>

        <NDescriptionsItem label="固件版本">
          <NText depth="3">
            {{ device.firmware }}
          </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="密码">
          <NText depth="3">
            {{ device.pwd }}
          </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="同步时间">
          <NText depth="3">
            {{
              device.syncTime
                ? `${moment(device.syncTime).format('YYYY/MM/DD HH:mm:ss')}`
                : '暂未同步 '
            }}
          </NText>
        </NDescriptionsItem>
      </NDescriptions>
    </NTabPane>

    <NTabPane name="sip" tab="国标对接">
      <NDivider title-placement="center"> SIP服务器配置 </NDivider>

      <NDescriptions :column="4" bordered label-placement="top">
        <NDescriptionsItem label="SIP服务器ID">
          <NText depth="3"> {{ config.id }} </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="SIP服务器域">
          <NText depth="3"> {{ config.domain }} </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="SIP服务器地址">
          <NText depth="3">
            {{ device.netType === 'private_net' ? config.ip : config.remoteIp }}
          </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="SIP服务器端口">
          <NText depth="3">
            {{ config.port }}
          </NText>
        </NDescriptionsItem>
      </NDescriptions>

      <NDivider title-placement="center"> 设备配置 </NDivider>

      <NDescriptions :column="4" bordered label-placement="top">
        <NDescriptionsItem label="SIP用户名">
          <NText depth="3"> {{ device.deviceId }} </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="SIP用户认证ID">
          <NText depth="3"> {{ device.deviceId }} </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="密码">
          <NText depth="3">
            {{ device.pwd ? device.pwd : config.pwd }}
          </NText>
        </NDescriptionsItem>
        <NDescriptionsItem label="心跳周期">
          <NText depth="3"> 10(秒) </NText>
        </NDescriptionsItem>
      </NDescriptions>

      <NDivider title-placement="center"> 通道配置 </NDivider>

      <NDescriptions :column="4" bordered label-placement="top">
        <NDescriptionsItem label="通道编码">
          <NText depth="3"> {{ `${tenantCode}0000132+{7位流水号}` }} </NText>
        </NDescriptionsItem>
      </NDescriptions>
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
        <div class="max-h-[430px] overflow-auto">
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

<style scoped></style>
