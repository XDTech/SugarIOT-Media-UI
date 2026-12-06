<script setup lang="ts">
import { ref } from 'vue';
import { useBoolean } from 'vue-hooks-plus';

import { useVbenModal } from '@vben/common-ui';

import { NAlert, NButton, NSpace } from 'naive-ui';

import { useVbenForm } from '#/adapter/form';
import { message } from '#/adapter/naive';
import {
  fetchCascadingChannelInfo,
  fetchCreateCascadingChannel,
  fetchUpdateCascadingChannel,
  fetchChannel,
} from '#/api/core/gb';

const [loading, { setTrue, setFalse }] = useBoolean(false);
const isEdit = ref(false);

function group(title: string) {
  return {
    component: 'Divider' as const,
    fieldName: `group_${title}`,
    renderComponentContent: () => ({
      default: () => title,
    }),
  };
}

const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  layout: 'vertical',
  commonConfig: {
    componentProps: { class: 'w-full' },
  },
  schema: [
    // ===== 本地通道（只读展示）=====
    group('本地通道信息'),
    {
      component: 'Input',
      fieldName: 'localDeviceName',
      label: '本地设备名称',
      componentProps: { disabled: true },
    },
    {
      component: 'Input',
      fieldName: 'localChannelName',
      label: '本地通道名称',
      componentProps: { disabled: true },
    },
    {
      component: 'Input',
      fieldName: 'localChannelCode',
      label: '本地通道编号',
      componentProps: { disabled: true },
    },

    // ===== 上级平台展示信息（可编辑，与本地档案分离）=====
    group('上级平台展示信息'),
    {
      component: 'Input',
      fieldName: 'channelCode',
      label: '上级平台通道编号',
      componentProps: { placeholder: '推送给上级平台使用的国标通道编号' },
      help: '需符合 GB/T 28181 编码规范；同一上级平台下不允许重复',
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'channelName',
      label: '上级平台通道名称',
      componentProps: { placeholder: '上级平台看到的通道名称' },
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'manufacturer',
      label: '厂商',
      componentProps: { placeholder: '默认继承本地通道信息' },
    },
    {
      component: 'Input',
      fieldName: 'model',
      label: '型号',
      componentProps: { placeholder: '默认继承本地通道信息' },
    },
    {
      component: 'Input',
      fieldName: 'owner',
      label: '设备所有者',
      componentProps: { placeholder: '默认继承本地通道信息' },
    },
    {
      component: 'Input',
      fieldName: 'civilCode',
      label: '行政区划编码',
      componentProps: { placeholder: '默认继承本地通道信息' },
    },
    {
      component: 'Input',
      fieldName: 'address',
      label: '安装地址',
      componentProps: { placeholder: '默认继承本地通道信息' },
    },
    {
      component: 'Input',
      fieldName: 'lng',
      label: '经度',
      componentProps: { placeholder: '默认继承本地通道信息' },
    },
    {
      component: 'Input',
      fieldName: 'lat',
      label: '纬度',
      componentProps: { placeholder: '默认继承本地通道信息' },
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
      // 编辑共享通道：读取已有的共享关系
      const info: any = (await fetchCascadingChannelInfo(d.id)) ?? {};
      await formApi.setValues({ ...info, enabled: info.enabled ?? true });
    } else if (d?.channel) {
      // 新增共享：从本地通道继承默认展示信息
      const c = d.channel;
      let detail: any = {};
      if (c.id) {
        try {
          detail = (await fetchChannel(c.id)) ?? {};
        } catch {
          detail = c;
        }
      }
      await formApi.setValues({
        mediaId: c.id ?? detail.id,
        app: c.app ?? detail.app ?? 1,
        platformId: d.platformId,
        channelCode: c.channelCode ?? detail.channelCode,
        channelName: c.channelName ?? detail.channelName,
        manufacturer: c.manufacturer ?? detail.manufacturer,
        model: c.model ?? detail.model,
        owner: c.owner ?? detail.owner,
        civilCode: c.civilCode ?? detail.civilCode,
        address: c.address ?? detail.address,
        lng: c.lng ?? detail.lng,
        lat: c.lat ?? detail.lat,
        localDeviceName: c.deviceName ?? detail.deviceName,
        localChannelName: c.channelName ?? detail.channelName,
        localChannelCode: c.channelCode ?? detail.channelCode,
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
      ptzType: v.ptzType,
      syncTime: v.syncTime,
    };
    if (isEdit.value) {
      await fetchUpdateCascadingChannel({ ...payload, id: d.id });
      message.success('共享信息已更新');
    } else {
      // platformId/mediaId/app 不是表单可见字段（setValues 的影子字段会被 getValues 丢弃），
      // 直接从 modal data 取，避免提交时丢失导致后端 @NotNull 校验失败
      const channel = d?.channel ?? {};
      await fetchCreateCascadingChannel({
        ...payload,
        platformId: d?.platformId,
        mediaId: channel.id,
        app: 'rtp', // 国标通道共享固定为 rtp，与后端 AppEnum 对应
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
  <Modal class="w-[760px]">
    <NAlert type="info" :bordered="false" class="mb-4">
      共享信息（上级平台看到的编号与名称）与本地通道档案分离，修改不会影响本地原始信息。
    </NAlert>
    <Form />
    <template #footer>
      <NSpace :size="16" justify="end">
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
      </NSpace>
    </template>
  </Modal>
</template>
