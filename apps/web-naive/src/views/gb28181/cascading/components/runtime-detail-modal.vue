<script setup lang="ts">
import { computed, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import {
  NAlert,
  NButton,
  NCard,
  NDescriptions,
  NDescriptionsItem,
  NEmpty,
  NGrid,
  NGridItem,
  NSpin,
  NTag,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  fetchCascadingInfo,
  fetchCascadingRuntime,
  fetchCascadingRegister,
  fetchCascadingUnregister,
  fetchCascadingRestart,
} from '#/api/core/gb';

const loading = ref(false);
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
    try {
      platform.value = (await fetchCascadingInfo(d.id)) ?? {};
      await loadRuntime(d.id);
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
  } catch {
    message.warning(`${actions[action].name}操作失败`);
  }
}
</script>

<template>
  <Modal title="级联运行详情" class="w-[900px]">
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

      <!-- 运行态：后端接口就绪后自动展示 -->
      <template v-if="hasRuntime">
        <NGrid :x-gap="12" :y-gap="12" cols="1 m:2">
          <NGridItem>
            <NCard title="注册状态" size="small">
              <NDescriptions :column="1" size="small">
                <NDescriptionsItem label="当前状态">
                  <NTag :type="runtime.registerStatus === 'online' ? 'success' : 'default'" size="small">
                    {{ runtime.registerStatus || '-' }}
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
            注册 / 注销 / 心跳保活已接入 SIP 客户端；目录查询与通知、INVITE 点播与 RTP 推流、BYE 结束会话、订阅状态（报警 / 目录 / 移动位置）与运行日志仍在建设中。
          </div>
        </div>
      </NAlert>
    </NSpin>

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
</template>
