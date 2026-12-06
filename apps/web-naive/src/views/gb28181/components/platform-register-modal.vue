<script setup lang="ts">
import { ref } from 'vue';
import { useBoolean } from 'vue-hooks-plus';

import { useVbenModal } from '@vben/common-ui';
import { useUserStore } from '@vben/stores';

import { NButton, NSpace } from 'naive-ui';

import { useVbenForm } from '#/adapter/form';
import { message } from '#/adapter/naive';
import {
  fetchCreateDevice,
  fetchDeviceInfo,
  fetchUpdateDevice,
} from '#/api/core/gb';

const userStore = useUserStore();

const tenantCode = ref('');

const [loading, { setTrue, setFalse }] = useBoolean(false);
const [Form, formApi] = useVbenForm({
  showDefaultActions: false,
  commonConfig: {
    // 所有表单项
    componentProps: {
      class: 'w-full',
    },
    labelClass: 'w-1/5',
  },

  schema: [
    {
      component: 'Input',
      fieldName: 'id',
      label: 'id',
      dependencies: {
        show: false,
        triggerFields: ['none'],
      },
    },
    {
      component: 'Input',
      fieldName: 'name',
      label: '平台名称',
      componentProps: {
        placeholder: '请输入平台名称',
      },
      help: '平台名称',
      rules: 'required',
    },

    {
      component: 'Input',
      fieldName: 'platformId',
      label: '国标ID',
      componentProps: {
        placeholder: '对方28181平台ID',
      },
      help: '对方28181平台ID',
      rules: 'required',
    },

    {
      component: 'Input',
      fieldName: 'manufacturer',
      label: '设备制造商',
      componentProps: {
        placeholder: '设备制造商',
      },
      help: '设备制造商',
      rules: 'required',
    },

    {
      component: 'Input',
      fieldName: 'domain',
      label: '对方域',
      componentProps: {
        placeholder: '对方28181平台域',
      },
      help: '对方28181平台域',
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'serverIp',
      label: '服务器地址',
      componentProps: {
        placeholder: '对方SIP服务器IP',
      },
      help: '对方SIP服务器IP',
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'serverPort',
      label: '服务端口',
      componentProps: {
        placeholder: '对方SIP端口',
      },
      help: '对方SIP端口',
      rules: 'required',
    },

    {
      component: 'Input',
      fieldName: 'username',
      label: '用户名',
      componentProps: {
        placeholder: '用户名',
      },
      help: '用户名',
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'password',
      label: '密码',
      componentProps: {
        placeholder: '密码',
      },
      help: '密码',
      rules: 'required',
    },

    {
      component: 'InputNumber',
      fieldName: 'timeoutSec',
      label: '注册有效期（秒）',
      help: '请输入注册有效期，单位秒',
      componentProps: {
        placeholder: '请输入注册有效期',
        min: 1,
        precision: 0,
      },
      rules: 'required',
    },

    {
      component: 'Select',
      fieldName: 'netType',
      label: '连接方式',
      componentProps: {
        placeholder: '请选择连接方式',
        options: [
          {
            label: '公网',
            value: 'public_net',
          },
          {
            label: '内网',
            value: 'private_net',
          },
        ],
      },
      help: '通过那种方式对接',

      rules: 'selectRequired',
    },

    {
      component: 'Select',
      fieldName: 'enabled',
      label: '是否启用',
      defaultValue: 'true',
      help: '是否启用，启用后平台自动注册',
      componentProps: {
        allowClear: true,
        class: 'w-full',
        filterOption: true,
        options: [
          {
            label: '启用',
            value: 'true',
          },
          {
            label: '关闭',
            value: 'false',
          },
        ],
        placeholder: '请选择',
        showSearch: true,
      },
      rules: 'selectRequired',
    },
  ],
});
const [Modal, modalApi] = useVbenModal({
  onOpened: () => {},
  async onOpenChange(isOpen: boolean) {
    if (isOpen) {
      tenantCode.value = `${userStore.userInfo?.tenantCode}0000111`;
      const d = modalApi.getData<Record<string, any>>();

      let f: any = {};
      if (d.operator === 'edit') {
        f = await fetchDeviceInfo(d.id);
        f.deviceId = f.deviceId.slice(tenantCode.value.length);
      }

      await formApi.setValues({ ...f });
    }
  },
});

function closeDrawer() {
  modalApi.close();
}
async function handleSubmit() {
  const { valid } = await formApi.validate();
  if (!valid) return;
  setTrue();
  const d = modalApi.getData<Record<string, any>>();
  try {
    const f = await formApi.getValues();
    await (d.operator === 'edit' ? fetchUpdateDevice(f) : fetchCreateDevice(f));
    message.success('操作成功');
    modalApi.setData({ refresh: true });
    closeDrawer();
  } finally {
    setFalse();
  }
}
</script>

<template>
  <Modal class="h-[580px] w-[700px]">
    <Form />

    <template #footer>
      <NSpace :size="16" justify="end">
        <NButton type="error" @click="closeDrawer">
          <template #icon>
            <span class="icon-[ant-design--close-outlined]"></span>
          </template>
          关闭
        </NButton>
        <NButton
          :disabled="loading"
          :loading="loading"
          type="primary"
          @click="handleSubmit"
        >
          <template #icon>
            <span class="icon-[ant-design--save-outlined]"></span>
          </template>

          提交
        </NButton>
      </NSpace>
    </template>
  </Modal>
</template>

<style scoped></style>
