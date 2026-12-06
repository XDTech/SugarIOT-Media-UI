<script setup lang="ts">
import { computed, ref } from 'vue';
import { useBoolean } from 'vue-hooks-plus';

import { useVbenModal } from '@vben/common-ui';

import { NButton, NTag } from 'naive-ui';

import { useVbenForm } from '#/adapter/form';
import { message } from '#/adapter/naive';
import {
  fetchCascadingChannelInfo,
  fetchCreateCascadingChannel,
  fetchUpdateCascadingChannel,
} from '#/api/core/gb';

const [loading, { setTrue, setFalse }] = useBoolean(false);
const isEdit = ref(false);
const sourceTypeLabel = ref('');
const localInfo = ref<Record<string, any>>({});

const sourceTypeOptions = [
  { label: 'GB28181 RTP', value: 'GB' },
  { label: 'Proxy', value: 'PROXY' },
  { label: 'Live', value: 'LIVE' },
];

const shareTitle = computed(
  () => localInfo.value.localChannelName || localInfo.value.channelName || '共享通道',
);

/** 可编辑字段：上级平台目录信息，两列网格 */
const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  layout: 'vertical',
  wrapperClass: 'grid-cols-1 md:grid-cols-2 gap-x-6',
  commonConfig: {
    componentProps: { class: 'w-full' },
  },
  schema: [
    {
      component: 'Input',
      fieldName: 'channelCode',
      label: '上级通道国标编号',
      componentProps: {
        placeholder: '默认使用本地通道编号，可手动填写',
        maxlength: 20,
      },
      help: '需符合 GB/T 28181 编码规范；同一上级平台下不允许重复',
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'channelName',
      label: '上级通道名称',
      componentProps: { placeholder: '默认使用本地通道名称', maxlength: 64 },
      help: '上级平台目录中显示的名称，默认继承本地通道',
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'manufacturer',
      label: '厂商',
      componentProps: { placeholder: '默认继承本地通道档案' },
    },
    {
      component: 'Input',
      fieldName: 'model',
      label: '型号',
      componentProps: { placeholder: '默认继承本地通道档案' },
    },
    {
      component: 'Input',
      fieldName: 'owner',
      label: '所有者',
      componentProps: { placeholder: '默认继承本地通道档案' },
    },
    {
      component: 'Input',
      fieldName: 'civilCode',
      label: '行政区划代码',
      componentProps: { placeholder: '默认继承本地通道档案' },
    },
    {
      component: 'Input',
      fieldName: 'address',
      label: '安装地址',
      componentProps: { placeholder: '默认继承本地通道档案' },
    },
    {
      component: 'Input',
      fieldName: 'lng',
      label: '经度',
      componentProps: { placeholder: '默认继承本地通道档案' },
    },
    {
      component: 'Input',
      fieldName: 'lat',
      label: '纬度',
      componentProps: { placeholder: '默认继承本地通道档案' },
    },
    {
      component: 'InputTextArea',
      fieldName: 'remark',
      label: '备注',
      componentProps: { placeholder: '可选', rows: 2 },
    },
    {
      component: 'Select',
      fieldName: 'enabled',
      label: '是否启用共享',
      defaultValue: true,
      componentProps: {
        options: [
          { label: '启用', value: true },
          { label: '停用', value: false },
        ],
      },
    },
  ],
});

const [Modal, modalApi] = useVbenModal({
  async onOpenChange(isOpen: boolean) {
    if (!isOpen) return;
    const d = modalApi.getData<Record<string, any>>();
    isEdit.value = d?.operator === 'edit';

    if (isEdit.value && d.id) {
      const info: any = (await fetchCascadingChannelInfo(d.id)) ?? {};
      sourceTypeLabel.value = sourceTypeOptions.find(
        (o) => o.value === info.sourceType,
      )?.label ?? '';
      localInfo.value = {
        localDeviceName: info.localDeviceName ?? info.deviceName,
        localChannelName: info.localChannelName ?? '',
        localChannelCode: info.localChannelCode ?? '',
        mediaServer: info.mediaServer ?? '',
        onlineStatus: info.onlineStatus ?? '',
      };
      await formApi.setValues({
        channelCode: info.channelCode,
        channelName: info.channelName,
        manufacturer: info.manufacturer,
        model: info.model,
        owner: info.owner,
        civilCode: info.civilCode,
        address: info.address,
        lng: info.lng,
        lat: info.lat,
        remark: info.remark,
        enabled: info.enabled ?? true,
      });
    } else if (d?.channel) {
      const c = d.channel;
      sourceTypeLabel.value = sourceTypeOptions.find(
        (o) => o.value === c.sourceType,
      )?.label ?? '';
      localInfo.value = {
        localDeviceName: c.deviceName,
        localChannelName: c.channelName,
        localChannelCode: c.channelCode,
        mediaServer: c.mediaServer,
        onlineStatus:
          c.onlineStatus === 'ONLINE'
            ? '在线'
            : c.onlineStatus === 'OFFLINE'
              ? '离线'
              : '未知',
      };
      await formApi.setValues({
        channelCode: c.channelCode,
        channelName: c.channelName,
        manufacturer: c.manufacturer,
        model: c.model,
        owner: c.owner,
        civilCode: c.civilCode,
        address: c.address,
        lng: c.lng,
        lat: c.lat,
        enabled: true,
      });
    }
  },
});

function closeModal() {
  modalApi.close();
}

async function handleSubmit() {
  const { valid } = await formApi.validate();
  if (!valid) return;
  setTrue();
  try {
    const d = modalApi.getData<Record<string, any>>();
    const v: Record<string, any> = await formApi.getValues();
    const payload: Record<string, any> = {
      channelCode: v.channelCode,
      channelName: v.channelName,
      manufacturer: v.manufacturer,
      model: v.model,
      owner: v.owner,
      civilCode: v.civilCode,
      address: v.address,
      lng: v.lng,
      lat: v.lat,
      remark: v.remark,
      enabled: v.enabled,
    };
    if (isEdit.value) {
      await fetchUpdateCascadingChannel({ ...payload, id: d.id });
      message.success('共享信息已更新');
    } else {
      const channel = d?.channel ?? {};
      await fetchCreateCascadingChannel({
        ...payload,
        platformId: d?.platformId,
        sourceType: channel.sourceType ?? 'GB',
        sourceId: channel.sourceId,
      });
      message.success('共享成功');
    }
    modalApi.setData({ refresh: true });
    closeModal();
  } finally {
    setFalse();
  }
}
</script>

<template>
  <Modal class="w-[820px]">
    <div class="px-1 pb-1">
      <!-- 身份卡 -->
      <div
        class="mb-4 flex items-center gap-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white shadow-sm"
      >
        <span class="icon-[ant-design--share-alt-outlined] text-2xl opacity-90"></span>
        <div class="min-w-0 flex-1">
          <div class="truncate text-base font-semibold">
            共享通道 · {{ shareTitle }}
          </div>
          <div class="mt-0.5 text-xs text-white/80">
            配置上级平台看到的目录信息，本地原始档案不会被修改
          </div>
        </div>
        <span
          v-if="sourceTypeLabel"
          class="shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-medium"
        >
          {{ sourceTypeLabel }}
        </span>
      </div>

      <!-- 分区一：本地通道信息（只读描述列表） -->
      <div
        class="mb-4 overflow-hidden rounded-xl border border-gray-200/80 dark:border-gray-700"
      >
        <div
          class="flex items-center gap-2 bg-gray-50/80 px-4 py-2.5 text-sm font-semibold dark:bg-gray-800/50"
        >
          <span class="icon-[ant-design--database-outlined] text-primary"></span>
          本地通道信息
          <span class="text-xs font-normal text-gray-400">来自原始业务表 · 只读</span>
        </div>
        <div class="grid grid-cols-2 gap-x-6 gap-y-3 px-4 py-4">
          <div class="min-w-0">
            <div class="mb-1 text-xs text-gray-400">设备名称</div>
            <div
              class="truncate text-sm font-medium"
              :title="localInfo.localDeviceName || ''"
            >
              {{ localInfo.localDeviceName || '-' }}
            </div>
          </div>
          <div class="min-w-0">
            <div class="mb-1 text-xs text-gray-400">本地通道名称</div>
            <div
              class="truncate text-sm font-medium"
              :title="localInfo.localChannelName || ''"
            >
              {{ localInfo.localChannelName || '-' }}
            </div>
          </div>
          <div class="min-w-0">
            <div class="mb-1 text-xs text-gray-400">本地通道编号</div>
            <div
              class="truncate text-sm font-medium"
              :title="localInfo.localChannelCode || ''"
            >
              {{ localInfo.localChannelCode || '-' }}
            </div>
          </div>
          <div class="min-w-0">
            <div class="mb-1 text-xs text-gray-400">媒体服务器</div>
            <div class="truncate text-sm font-medium" :title="localInfo.mediaServer || ''">
              {{ localInfo.mediaServer || '-' }}
            </div>
          </div>
          <div class="min-w-0">
            <div class="mb-1 text-xs text-gray-400">当前在线状态</div>
            <NTag
              :type="localInfo.onlineStatus === '在线' ? 'success' : 'default'"
              size="small"
              round
              :bordered="false"
            >
              {{ localInfo.onlineStatus || '未知' }}
            </NTag>
          </div>
        </div>
      </div>

      <!-- 分区二：上级平台通道信息（可编辑） -->
      <div
        class="mb-1 overflow-hidden rounded-xl border border-gray-200/80 dark:border-gray-700"
      >
        <div
          class="flex items-center gap-2 bg-gray-50/80 px-4 py-2.5 text-sm font-semibold dark:bg-gray-800/50"
        >
          <span class="icon-[ant-design--edit-outlined] text-primary"></span>
          上级平台通道信息
          <span class="text-xs font-normal text-gray-400">共享目录信息 · 可编辑</span>
        </div>
        <div class="px-4 pb-4 pt-4">
          <Form />
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-3">
        <NButton type="error" @click="closeModal">
          <template #icon>
            <span class="icon-[ant-design--close-outlined]"></span>
          </template>
          关闭
        </NButton>
        <NButton :disabled="loading" :loading="loading" type="primary" @click="handleSubmit">
          <template #icon>
            <span class="icon-[ant-design--save-outlined]"></span>
          </template>
          提交
        </NButton>
      </div>
    </template>
  </Modal>
</template>
