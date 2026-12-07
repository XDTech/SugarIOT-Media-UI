import { requestClient } from '#/api/request';

export async function getRecordList(form: any) {
  return requestClient.get('/record/page/list', { params: form });
}

/* ==================== 录像存储配置（租户端） ==================== */

/** 录像存储策略 */
export interface RecordPolicy {
  id: string;
  tenantId: string;
  enabled: boolean;
  retentionDays: number;
  cleanupInterval: number;
  lastCleanupTime: string | null;
  remark: string | null;
}

/** 读取当前租户的录像存储策略 */
export async function getRecordPolicy() {
  return requestClient.get<RecordPolicy>('/record/storage/policy');
}

/** 更新当前租户的录像存储策略 */
export async function updateRecordPolicy(data: {
  enabled: boolean;
  retentionDays: number;
  cleanupInterval: number;
  remark?: string;
}) {
  return requestClient.put('/record/storage/policy', data);
}

/** 录像存储统计 */
export async function getRecordStorageStat() {
  return requestClient.get<Record<string, any>>('/record/storage/stat');
}

/** 清理日志分页 */
export async function getCleanupLogPage(params: {
  pi: number;
  ps: number;
  cleanupType?: string;
  status?: string;
}) {
  return requestClient.get('/record/storage/cleanup/log/page/list', { params });
}

/** 手动执行清理（租户级） */
export async function manualCleanup() {
  return requestClient.post('/record/storage/cleanup/manual');
}

/**
 * 查询指定摄像头某一天（可按 app / stream 过滤）的完整录像片段列表。
 * 后端仅有 /record/page/list 分页接口，这里用较大的 ps 一次性取回当天全部片段，
 * 供视频录像时间轴按真实时间绘制使用。返回体为 { data, total, ... }。
 */
export async function getRecordClips(params: {
  app?: string;
  endDate: number;
  pi?: number;
  ps?: number;
  startDate: number;
  stream?: string;
}) {
  const { pi = 1, ps = 1000, ...rest } = params;
  return requestClient.get('/record/page/list', {
    params: { pi, ps, ...rest },
  }) as Promise<{ data: RecordClip[]; total: number }>;
}

export interface RecordClip {
  app: string;
  fileName: string;
  filePath: string;
  fileSize: string;
  /** 媒体服务器在线时才有值；为空表示录像不可用/文件缺失 */
  playUrl: string;
  /** 秒级 unix 时间戳（后端 Long 序列化为字符串） */
  startTime: string;
  stream: string;
  /** 录像时长，单位秒，后端序列化为字符串 */
  timeLen: string;
  [key: string]: any;
}
