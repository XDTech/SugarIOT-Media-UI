<script setup lang="ts">
import { computed, ref } from 'vue';
import { useBoolean } from 'vue-hooks-plus';

import { useVbenModal } from '@vben/common-ui';

import { NAlert, NButton, NSpace } from 'naive-ui';

import { useVbenForm } from '#/adapter/form';
import { message } from '#/adapter/naive';
import {
  fetchCascadingInfo,
  fetchCreateCascading,
  fetchUpdateCascading,
} from '#/api/core/gb';

const [loading, { setTrue, setFalse }] = useBoolean(false);
const activeStep = ref(0);
const editId = ref<number | string | undefined>(undefined);

/**
 * 分步向导：把原来 30 个平铺字段拆成 4 个语义清晰的步骤。
 * 第 1 步是「对方平台信息」，第 2 步是「本平台注册身份」，
 * 用颜色 + 提示语明确区分，避免用户把两组国标编号填反。
 */
const steps = [
  { key: 'basic', title: '连接信息', subtitle: '对方平台', tone: 'info' },
  { key: 'register', title: '注册身份', subtitle: '本平台', tone: 'warning' },
  { key: 'media', title: '媒体与目录', subtitle: '扩展配置', tone: 'extension' },
  { key: 'advanced', title: '平台与高级', subtitle: '扩展配置', tone: 'extension' },
] as const;

const isLastStep = computed(() => activeStep.value === steps.length - 1);
const nextStepName = computed(() =>
  isLastStep.value ? '' : (steps[activeStep.value + 1]?.title ?? ''),
);

/** 所有表单共用的布局：每步两列，窄屏自动收成单列 */
const baseConfig = {
  showDefaultActions: false,
  layout: 'vertical' as const,
  wrapperClass: 'grid-cols-1 md:grid-cols-2 gap-x-6',
  commonConfig: {
    componentProps: { class: 'w-full' },
  },
};

// ============ 第 1 步：连接信息（对方平台） ============
const [BasicForm, basicFormApi] = useVbenForm({
  ...baseConfig,
  schema: [
    {
      component: 'Input',
      fieldName: 'name',
      label: '平台名称',
      componentProps: { placeholder: '例如：市公安局上级平台', maxlength: 64 },
      help: '仅用于本地管理和列表展示，可自定义',
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'platformId',
      label: '上级平台国标编号',
      componentProps: { placeholder: '例如：34020000002000000001', maxlength: 20 },
      help: '对方平台的 SIP ID，通常为 20 位国标编码',
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'domain',
      label: '平台域',
      componentProps: { placeholder: '例如：3402000000', maxlength: 20 },
      help: '对方平台的 SIP 域，通常为 10 位',
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'manufacturer',
      label: '平台厂商',
      componentProps: { placeholder: '例如：海康威视', maxlength: 64 },
    },
    {
      component: 'Input',
      fieldName: 'serverIp',
      label: 'SIP 服务器 IP',
      componentProps: { placeholder: '例如：192.168.1.100' },
      help: '上级平台 SIP 服务器的可达地址',
      rules: 'required',
    },
    {
      component: 'InputNumber',
      fieldName: 'serverPort',
      label: 'SIP 服务器端口',
      defaultValue: 5060,
      componentProps: { min: 1, max: 65535, precision: 0, class: 'w-full' },
      rules: 'required',
    },
    {
      component: 'Select',
      fieldName: 'transport',
      label: '信令传输方式',
      defaultValue: 'UDP',
      componentProps: {
        options: [
          { label: 'UDP（默认）', value: 'UDP' },
          { label: 'TCP', value: 'TCP' },
        ],
      },
    },
    {
      component: 'Select',
      fieldName: 'netType',
      label: '网络类型',
      defaultValue: 'private_net',
      componentProps: {
        options: [
          { label: '公网', value: 'public_net' },
          { label: '内网（默认）', value: 'private_net' },
        ],
      },
      help: '按与对方平台的实际网络连通方式选择',
    },
  ],
});

// ============ 第 2 步：注册身份（本平台） ============
const [RegisterForm, registerFormApi] = useVbenForm({
  ...baseConfig,
  schema: [
    {
      component: 'Input',
      fieldName: 'deviceId',
      label: '本地注册国标编号',
      componentProps: { placeholder: '例如：3402000000132000000001', maxlength: 20 },
      help: '本平台注册到上级时使用的 20 位国标设备编号',
      rules: 'required',
    },
    {
      component: 'Input',
      fieldName: 'username',
      label: 'SIP 认证用户名',
      componentProps: { placeholder: '对方分配的认证用户名' },
    },
    {
      component: 'Input',
      fieldName: 'password',
      label: 'SIP 认证密码',
      componentProps: {
        type: 'password',
        showPasswordOn: 'click',
        placeholder: '编辑时留空表示保持原密码',
      },
      help: '密码不会在编辑时回显，留空即不修改',
    },
    {
      component: 'InputNumber',
      fieldName: 'expires',
      label: '注册有效期（秒）',
      defaultValue: 3600,
      componentProps: { min: 60, precision: 0, class: 'w-full' },
      help: '注册消息中的 Expires；续注册周期应短于该值',
    },
    {
      component: 'Switch',
      fieldName: 'enabled',
      label: '启用此平台',
      defaultValue: true,
      help: '启用后将按配置主动向上级发起注册',
    },
  ],
});

// ============ 第 3 步：媒体与目录（扩展配置） ============
const [MediaForm, mediaFormApi] = useVbenForm({
  ...baseConfig,
  schema: [
    {
      component: 'Input',
      fieldName: 'sdpIp',
      label: 'SDP 发流 IP',
      componentProps: { placeholder: '向上级发送视频流使用的本地 IP' },
      help: 'SIP 信令 IP 与 SDP 发流 IP 可能不同，需分别配置',
    },
    {
      component: 'Select',
      fieldName: 'mediaTransport',
      label: '媒体传输方式',
      defaultValue: 'UDP',
      componentProps: {
        options: [
          { label: 'UDP', value: 'UDP' },
          { label: 'TCP', value: 'TCP' },
        ],
      },
    },
    {
      component: 'Switch',
      fieldName: 'rtcpEnabled',
      label: 'RTCP 保活',
      defaultValue: true,
    },
    {
      component: 'InputNumber',
      fieldName: 'catalogBatchSize',
      label: '目录分组数量',
      defaultValue: 1,
      componentProps: { min: 1, precision: 0, class: 'w-full' },
      help: '每条 Catalog 消息携带的通道数量',
    },
    {
      component: 'Select',
      fieldName: 'charset',
      label: '字符集',
      defaultValue: 'GB2312',
      componentProps: {
        options: [
          { label: 'GB2312（默认）', value: 'GB2312' },
          { label: 'UTF-8', value: 'UTF-8' },
        ],
      },
    },
    {
      component: 'Switch',
      fieldName: 'pushCatalogChange',
      label: '主动推送目录变化',
      defaultValue: true,
      help: '通道新增、删除、状态变化时通知上级平台',
    },
  ],
});

// ============ 第 4 步：平台信息与高级（扩展配置） ============
const [AdvancedForm, advancedFormApi] = useVbenForm({
  ...baseConfig,
  schema: [
    {
      component: 'Input',
      fieldName: 'civilCode',
      label: '行政区划编码',
      componentProps: { placeholder: '例如：340200' },
    },
    {
      component: 'Input',
      fieldName: 'model',
      label: '平台型号',
      componentProps: { placeholder: '平台型号' },
    },
    {
      component: 'Input',
      fieldName: 'installAddress',
      label: '平台安装地址',
      componentProps: { placeholder: '用于向上级推送本平台自身信息' },
    },
    {
      component: 'Input',
      fieldName: 'contact',
      label: '联系方式',
      componentProps: { placeholder: '联系人或联系电话' },
    },
    {
      component: 'Input',
      fieldName: 'description',
      label: '平台描述',
      componentProps: { placeholder: '平台用途等补充说明', type: 'textarea' },
      formItemClass: 'md:col-span-2',
    },
    {
      component: 'Switch',
      fieldName: 'pushAlarm',
      label: '报警消息推送',
      defaultValue: false,
    },
    {
      component: 'Switch',
      fieldName: 'subscribeCatalog',
      label: '目录订阅',
      defaultValue: true,
      help: '实际订阅状态以上级发起的请求为准',
    },
    {
      component: 'Switch',
      fieldName: 'subscribeMobilePosition',
      label: '移动位置订阅',
      defaultValue: false,
    },
    {
      component: 'Switch',
      fieldName: 'pushGroupInfo',
      label: '推送设备分组',
      defaultValue: true,
    },
    {
      component: 'Switch',
      fieldName: 'pushCivilCode',
      label: '推送行政区划',
      defaultValue: true,
    },
  ],
});

const formApis = [basicFormApi, registerFormApi, mediaFormApi, advancedFormApi];

/** 后端暂未声明的扩展字段，编辑时给一个合理展示值 */
function fillExtensionDefaults(v: Record<string, any>) {
  v.password = '';
  v.sdpIp = v.sdpIp ?? v.serverIp;
  v.mediaTransport = v.mediaTransport ?? 'UDP';
  v.rtcpEnabled = v.rtcpEnabled ?? true;
  v.catalogBatchSize = v.catalogBatchSize ?? 1;
  v.charset = v.charset ?? 'GB2312';
  v.pushCatalogChange = v.pushCatalogChange ?? true;
  v.subscribeCatalog = v.subscribeCatalog ?? true;
  v.pushGroupInfo = v.pushGroupInfo ?? true;
  v.pushCivilCode = v.pushCivilCode ?? true;
  v.enabled = v.enabled ?? true;
  return v;
}

function pick(obj: Record<string, any>, keys: string[]) {
  return keys.reduce((acc: Record<string, any>, key) => {
    acc[key] = obj[key];
    return acc;
  }, {});
}

const [Modal, modalApi] = useVbenModal({
  async onOpenChange(isOpen: boolean) {
    if (!isOpen) return;
    activeStep.value = 0;
    const d = modalApi.getData<Record<string, any>>();

    if (d?.operator === 'edit' && d.id) {
      const raw = (await fetchCascadingInfo(d.id)) ?? {};
      const v = fillExtensionDefaults({ ...raw });
      editId.value = v.id ?? d.id;

      await basicFormApi.setValues(
        pick(v, ['name', 'platformId', 'domain', 'manufacturer', 'serverIp', 'serverPort', 'transport', 'netType']),
      );
      await registerFormApi.setValues(
        pick(v, ['deviceId', 'username', 'password', 'expires', 'enabled']),
      );
      await mediaFormApi.setValues(
        pick(v, ['sdpIp', 'mediaTransport', 'rtcpEnabled', 'catalogBatchSize', 'charset', 'pushCatalogChange']),
      );
      await advancedFormApi.setValues(
        pick(v, ['civilCode', 'model', 'installAddress', 'contact', 'description', 'pushAlarm', 'subscribeCatalog', 'subscribeMobilePosition', 'pushGroupInfo', 'pushCivilCode']),
      );
    } else {
      editId.value = undefined;
      await Promise.all(formApis.map((api) => api.resetForm()));
    }
  },
});

function closeModal() {
  modalApi.close();
}

/** 下一步前先校验当前步骤，避免用户填到最后才发现前面有遗漏 */
async function nextStep() {
  const { valid } = await formApis[activeStep.value]!.validate();
  if (!valid) {
    message.warning('请先完善当前步骤的必填项');
    return;
  }
  if (!isLastStep.value) {
    activeStep.value += 1;
    return;
  }
  await handleSubmit();
}

function prevStep() {
  if (activeStep.value > 0) activeStep.value -= 1;
}

async function handleSubmit() {
  // 提交前再整体校验一遍，定位到第一个有问题的步骤
  for (let i = 0; i < formApis.length; i += 1) {
    const { valid } = await formApis[i]!.validate();
    if (!valid) {
      activeStep.value = i;
      message.warning(`请完善【${steps[i]!.title}】中的必填项`);
      return;
    }
  }

  setTrue();
  try {
    const values: Record<string, any> = {};
    for (const api of formApis) {
      Object.assign(values, await api.getValues());
    }

    // 只提交后端已声明的字段，避免扩展字段造成干扰
    // TODO: 后端补齐 GbPlatformModel 扩展字段后，放开下方完整字段提交
    const payload: Record<string, any> = {
      id: editId.value,
      name: values.name,
      platformId: values.platformId,
      domain: values.domain,
      manufacturer: values.manufacturer,
      serverIp: values.serverIp,
      serverPort: values.serverPort,
      transport: values.transport,
      netType: values.netType,
      deviceId: values.deviceId,
      username: values.username,
      password: values.password || undefined,
      expires: values.expires,
      enabled: values.enabled,
    };

    if (editId.value) {
      await fetchUpdateCascading(payload);
      message.success('保存成功');
    } else {
      await fetchCreateCascading(payload);
      message.success('新增成功');
    }
    modalApi.setData({ refresh: true });
    closeModal();
  } finally {
    setFalse();
  }
}
</script>

<template>
  <Modal class="w-[880px]">
    <div class="px-1 pb-1">
      <!-- 顶部引导横幅 -->
      <div
        class="mb-5 flex items-center gap-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white shadow-sm"
      >
        <span class="icon-[ant-design--info-circle-outlined] text-2xl opacity-90"></span>
        <div class="min-w-0 flex-1">
          <div class="text-base font-semibold">
            {{ editId ? '编辑上级平台' : '新增上级平台' }}
          </div>
          <div class="mt-0.5 text-xs text-white/80">
            按步骤完成配置，带 <span class="font-semibold text-white">*</span> 为必填项
          </div>
        </div>
        <div class="shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-medium">
          步骤 {{ activeStep + 1 }} / {{ steps.length }}
        </div>
      </div>

      <!-- 步骤条：可点击回退，已完成步骤打勾 -->
      <div class="mb-5 flex gap-2">
        <button
          v-for="(step, i) in steps"
          :key="step.key"
          type="button"
          class="flex flex-1 items-center gap-2 rounded-lg border px-3 py-2.5 text-left transition-all"
          :class="
            i === activeStep
              ? 'border-blue-500 bg-blue-50 shadow-sm dark:border-blue-400 dark:bg-blue-950/40'
              : i < activeStep
                ? 'border-green-200 bg-green-50/60 dark:border-green-800 dark:bg-green-950/20'
                : 'border-gray-200 bg-white hover:border-gray-300 dark:border-gray-700 dark:bg-gray-800'
          "
          @click="activeStep = i"
        >
          <span
            class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
            :class="
              i === activeStep
                ? 'bg-blue-600 text-white'
                : i < activeStep
                  ? 'bg-green-500 text-white'
                  : 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
            "
          >
            <span v-if="i < activeStep">✓</span>
            <template v-else>{{ i + 1 }}</template>
          </span>
          <span class="min-w-0">
            <span
              class="block truncate text-sm font-medium"
              :class="i === activeStep ? 'text-blue-700 dark:text-blue-300' : ''"
            >
              {{ step.title }}
            </span>
            <span class="block truncate text-[11px] text-gray-500">{{ step.subtitle }}</span>
          </span>
        </button>
      </div>

      <!-- 每步的语义提示：明确区分对方信息与本平台信息 -->
      <NAlert v-if="activeStep === 0" type="info" :bordered="false" class="mb-4">
        以下信息请向<strong>对方平台管理员</strong>获取，用于建立 SIP 连接。
      </NAlert>
      <NAlert v-else-if="activeStep === 1" type="warning" :bordered="false" class="mb-4">
        以下为<strong>本平台自身</strong>的注册身份信息，请与第 1 步的对方平台信息区分，切勿把两组国标编号填反。
      </NAlert>
      <NAlert v-else type="warning" :bordered="false" class="mb-4">
        以下为扩展配置项，后端字段待接入，当前填写暂不保存到数据库；字段已预留，后端补齐后即可生效。
      </NAlert>

      <!-- 表单区：用 v-show 保留各步骤已填数据 -->
      <div
        class="min-h-[320px] rounded-lg border border-gray-100 bg-gray-50/40 p-4 dark:border-gray-800 dark:bg-gray-900/30"
      >
        <BasicForm v-show="activeStep === 0" />
        <RegisterForm v-show="activeStep === 1" />
        <MediaForm v-show="activeStep === 2" />
        <AdvancedForm v-show="activeStep === 3" />
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-between gap-3">
        <span class="truncate text-xs text-gray-500">
          {{ isLastStep ? '请确认信息无误后提交' : `下一步：${nextStepName}` }}
        </span>
        <NSpace :size="12">
          <NButton @click="closeModal">
            <template #icon>
              <span class="icon-[ant-design--close-outlined]"></span>
            </template>
            取消
          </NButton>
          <NButton v-if="activeStep > 0" @click="prevStep">
            <template #icon>
              <span class="icon-[ant-design--step-backward-filled]"></span>
            </template>
            上一步
          </NButton>
          <NButton :disabled="loading" :loading="loading" type="primary" @click="nextStep">
            <template #icon>
              <span
                :class="
                  isLastStep
                    ? 'icon-[ant-design--save-outlined]'
                    : 'icon-[ant-design--step-forward-filled]'
                "
              ></span>
            </template>
            {{ isLastStep ? (editId ? '保存' : '完成新增') : '下一步' }}
          </NButton>
        </NSpace>
      </div>
    </template>
  </Modal>
</template>
