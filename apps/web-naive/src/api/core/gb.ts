import qs from 'qs';

import { requestClient } from '#/api/request';

export async function fetchDeviceList(form: any) {
  const data = await requestClient.get(`/gb/device/page/list`, {
    params: form,
  });

  return data;
}

/**
 * 国标 SIP 通信日志多维分页查询（数据库分页）
 * 设备台账传 deviceId，级联平台台账传 platformId
 */
export async function fetchGbSipLogPageList(form: any) {
  return requestClient.get(`/gb/sip/log/page/list`, {
    params: form,
  });
}

/**
 * 按当前查询条件统计 SIP 日志概况（总数/成功/失败/收到/发出）
 */
export async function fetchGbSipLogStat(form: any) {
  return requestClient.get(`/gb/sip/log/stat`, {
    params: form,
  });
}

export async function fetchCreateDevice(form: any) {
  return requestClient.post('/gb/device/register', form);
}

export async function fetchDeviceInfo(deviceId: any) {
  return requestClient.get(`/gb/device/${deviceId}`);
}

export async function fetchUpdateDevice(form: any) {
  return requestClient.put('/gb/device/register', form);
}
export async function fetchSyncInfo(deviceId: any) {
  return requestClient.get(`/gb/device/sync/info/catalog/${deviceId}`);
}
export async function fetchDelDevice(deviceId: any) {
  return requestClient.delete(`/gb/device/${deviceId}`);
}

export async function fetchChannelList(deviceId: any) {
  return requestClient.get(`/gb/channel/list/${deviceId}`);
}

export async function fetchChannelInvite(channelId: any) {
  return requestClient.get(`/gb/channel/invite/${channelId}`);
}

export async function fetchChannelPageList(form: any) {
  const data = await requestClient.get(`/gb/channel/page/list`, {
    params: form,
  });

  return data;
}

export async function fetchSystemConfig() {
  return requestClient.get('/gb/device/system/config');
}

export async function fetchSendBye(channelId: string) {
  return requestClient.post(`/gb/channel/send/bye/${channelId}`);
}

export async function fetchDelChannel(channelId: any) {
  return requestClient.delete(`/gb/channel/${channelId}`);
}

export async function fetchChannel(channelId: any) {
  return requestClient.get(`/gb/channel/${channelId}`);
}

export async function fetchUpdateChannel(channel: any) {
  return requestClient.put(`/gb/channel`, null, {
    params: channel,
  });
}

export async function fetchPtz(
  deviceCode: any,
  channelCode: any,
  directions: any,
  speed: any,
) {
  const param = qs.stringify({ directions }, { arrayFormat: 'repeat' });
  return requestClient.get(
    `/gb/channel/ptz/${deviceCode}/${channelCode}/${speed}?${param}`,
  );
}

// ====国标级联=====

export async function fetchCascadingPageList(form: any) {
  const data = await requestClient.get(`/gb/platform/page/list`, {
    params: form,
  });

  return data;
}

/**
 * 获取上级平台详情
 */
export async function fetchCascadingInfo(id: number | string) {
  return requestClient.get(`/gb/platform/${id}`);
}

/**
 * 新增上级平台
 */
export async function fetchCreateCascading(form: any) {
  return requestClient.post('/gb/platform', form);
}

/**
 * 编辑上级平台
 */
export async function fetchUpdateCascading(form: any) {
  return requestClient.put('/gb/platform', form);
}

/**
 * 删除上级平台
 */
export async function fetchDelCascading(id: number | string) {
  return requestClient.delete(`/gb/platform/${id}`);
}

/**
 * 查询共享通道列表（分页）
 */
export async function fetchCascadingChannelPageList(form: any) {
  const data = await requestClient.get(`/gb/platform/channel/page/list`, {
    params: form,
  });

  return data;
}

/**
 * 查询未共享通道列表（三来源聚合：GB28181 RTP / Proxy / Live）
 */
export async function fetchCascadingUnsharedChannelPageList(form: any) {
  return requestClient.get(`/gb/platform/channel/unshared/page/list`, {
    params: form,
  });
}

/**
 * 批量共享通道（逐条校验，返回成功/失败明细）
 */
export async function fetchShareCascadingChannels(form: any) {
  return requestClient.post('/gb/platform/channel/share', form);
}

/**
 * 按筛选条件批量共享
 */
export async function fetchShareCascadingChannelsByFilter(form: any) {
  return requestClient.post('/gb/platform/channel/share/filter', form);
}

/**
 * 批量取消共享
 */
export async function fetchCancelCascadingChannels(ids: number[]) {
  return requestClient.post('/gb/platform/channel/cancel/batch', { ids });
}

/**
 * 启用 / 停用共享
 */
export async function fetchSetCascadingChannelEnabled(id: number | string, enabled: boolean) {
  return requestClient.post(`/gb/platform/channel/${id}/enabled`, null, {
    params: { enabled },
  });
}

/**
 * 批量重新推送目录
 */
export async function fetchRepushCascadingCatalog(ids: number[]) {
  return requestClient.post('/gb/platform/channel/push/batch', { ids });
}

/**
 * 上级平台重连后补发待推送目录
 */
export async function fetchResyncCascadingCatalog(platformId: number | string) {
  return requestClient.post(`/gb/platform/channel/resync/${platformId}`);
}

/**
 * 获取共享通道详情
 */
export async function fetchCascadingChannelInfo(id: number | string) {
  return requestClient.get(`/gb/platform/channel/${id}`);
}

/**
 * 新增共享通道
 */
export async function fetchCreateCascadingChannel(form: any) {
  return requestClient.post('/gb/platform/channel', form);
}

/**
 * 编辑共享通道
 */
export async function fetchUpdateCascadingChannel(form: any) {
  return requestClient.put('/gb/platform/channel', form);
}

/**
 * 取消共享通道
 */
export async function fetchDelCascadingChannel(id: number | string) {
  return requestClient.delete(`/gb/platform/channel/${id}`);
}

// ==================== SIP 操作 ====================
// 说明：后端 GbPlatformController 已提供对应空方法占位（返回成功），
// 真实 SIP 逻辑（注册 / 注销 / 心跳 / 目录 / 点播 / 订阅）待后端 SIP 模块实现。

/**
 * 立即注册 —— POST /gb/platform/register/{id}
 * TODO: 后端 SIP 注册逻辑待实现
 */
export async function fetchCascadingRegister(id: number | string) {
  return requestClient.post(`/gb/platform/register/${id}`);
}

/**
 * 注销 —— POST /gb/platform/unregister/{id}
 * TODO: 后端 SIP 注销逻辑待实现
 */
export async function fetchCascadingUnregister(id: number | string) {
  return requestClient.post(`/gb/platform/unregister/${id}`);
}

/**
 * 重启注册 —— POST /gb/platform/restart/{id}
 * TODO: 后端 SIP 重启注册逻辑待实现
 */
export async function fetchCascadingRestart(id: number | string) {
  return requestClient.post(`/gb/platform/restart/${id}`);
}

/**
 * 查询级联运行状态 —— GET /gb/platform/runtime/{id}
 * 返回注册状态、心跳、SIP 连接、订阅、推流等运行态信息
 * TODO: 后端运行态数据待实现，当前返回空对象
 */
export async function fetchCascadingRuntime(id: number | string) {
  return requestClient.get(`/gb/platform/runtime/${id}`);
}
