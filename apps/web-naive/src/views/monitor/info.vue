<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { Page } from '@vben/common-ui';
import { MdiRefresh } from '@vben/icons';

import { NButton, NSpin } from 'naive-ui';

import { getOsInfo } from '#/api';

import ChartPane from './chart-pane.vue';

/**
 * 监测预警 - 系统监测。
 *
 * 服务器 CPU / 内存 / 磁盘 / JVM 运行指标全部以图表呈现：
 * 顶部四个仪表盘展示核心使用率，中部三组环形图展示资源构成，
 * 下方条形图展示各磁盘分区容量，底部为无法图表化的文本类基础信息。
 * 数据来自后端 /monitor，每 15 秒自动刷新一次。
 */
interface JVM {
  jdkVersion: string;
  jvmTotalMemory: string;
  jvmRuntime: string;
  jvmUseMemory: string;
  jvmMemory: string;
  jdkHome: string;
  jvmFreeMemory: string;
}

interface OS {
  osInfo: string;
  osArch: string;
  osName: string;
}

interface Memory {
  remainingMemory: string;
  useMemory: string;
  totalMemory: string;
  memoryUsage: string;
}

interface Cpu {
  cpuUserUse: string;
  totalCpu: number;
  cpuSysUse: string;
  cpuUseRate: string;
}

interface Disk {
  name: string;
  total: string;
  available: string;
  used: string;
  usageRate: string;
}

interface SystemInfo {
  jvm: JVM;
  os: OS;
  memory: Memory;
  cpu: Cpu;
  disk: Disk[];
}

const osInfo = ref<SystemInfo>();
const loading = ref(false);
let refreshTimer: ReturnType<typeof setInterval> | undefined;

/**
 * 后端返回 0~1 的比率字符串，统一转成 0~100 的百分比。
 * 必须保留 1 位小数：直接 n * 100 会产生 14.000000000000002 这类浮点误差，
 * 环形图 / 提示框会把长小数原样显示出来。
 */
function toPercent(value: any) {
  const n = Number(value);
  return Number.isFinite(n) ? fixed1(Math.min(100, Math.max(0, n * 100))) : 0;
}

function fixed1(value: number) {
  return Math.round(value * 10) / 10;
}

/** 把 "15.6 GB" / "512 MB" 统一折算成 GB，便于图表对比 */
function sizeInGb(value: any) {
  if (typeof value !== 'string') return 0;
  const match = value.trim().match(/^([\d.]+)\s*(B|KB|MB|GB|TB|PB)$/i);
  if (!match) return 0;
  const factor: Record<string, number> = {
    B: 1 / 1024 / 1024 / 1024,
    KB: 1 / 1024 / 1024,
    MB: 1 / 1024,
    GB: 1,
    TB: 1024,
    PB: 1024 * 1024,
  };
  const unit = (match[2] || '').toUpperCase();
  return fixed1(Number(match[1]) * (factor[unit] || 0));
}

function statusOf(value: number) {
  if (value >= 85) return { label: '过高', cls: 'danger' };
  if (value >= 65) return { label: '偏高', cls: 'warn' };
  return { label: '正常', cls: 'ok' };
}

function buildGauge(value: number, color: string): Record<string, any> {
  return {
    animationDuration: 700,
    series: [
      {
        type: 'gauge',
        startAngle: 210,
        endAngle: -30,
        min: 0,
        max: 100,
        radius: '98%',
        center: ['50%', '62%'],
        progress: {
          show: true,
          width: 10,
          roundCap: true,
          itemStyle: { color },
        },
        axisLine: {
          roundCap: true,
          lineStyle: { width: 10, color: [[1, '#e8edf5']] },
        },
        pointer: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        anchor: { show: false },
        title: { show: false },
        detail: {
          valueAnimation: true,
          offsetCenter: [0, '-4%'],
          formatter: (v: number) => `{a|${fixed1(v)}}{b|%}`,
          rich: {
            a: { fontSize: 27, fontWeight: 700, color: '#1e293b' },
            b: { fontSize: 13, color: '#94a3b8', padding: [0, 0, 0, 2] },
          },
        },
        data: [{ value: fixed1(value) }],
      },
    ],
  };
}

/** 统一的环形分布图配置 */
function buildDonut(
  data: any[],
  unit: string,
  color: string[],
): Record<string, any> {
  return {
    color,
    tooltip: {
      trigger: 'item',
      formatter: (p: any) =>
        `${p.name}<br/>${fixed1(Number(p.value) || 0)}${unit}`,
    },
    legend: {
      bottom: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 14,
      textStyle: { color: '#64748b', fontSize: 11 },
    },
    series: [
      {
        type: 'pie',
        radius: ['46%', '70%'],
        center: ['50%', '44%'],
        avoidLabelOverlap: true,
        minAngle: 3,
        itemStyle: { borderColor: '#fff', borderWidth: 3, borderRadius: 5 },
        label: {
          show: true,
          formatter: (p: any) =>
            `${p.name}\n${fixed1(Number(p.value) || 0)}${unit}`,
          color: '#475569',
          fontSize: 11,
          lineHeight: 15,
        },
        labelLine: { length: 8, length2: 8, lineStyle: { color: '#cbd5e1' } },
        emphasis: {
          scale: true,
          scaleSize: 4,
          label: { fontWeight: 700, color: '#1e293b' },
        },
        data,
      },
    ],
  };
}

const cpuRate = computed(() => toPercent(osInfo.value?.cpu?.cpuUseRate));
const memoryRate = computed(() => toPercent(osInfo.value?.memory?.memoryUsage));
const jvmRate = computed(() => toPercent(osInfo.value?.jvm?.jvmMemory));
const diskRate = computed(() => {
  const disks = osInfo.value?.disk || [];
  if (disks.length === 0) return 0;
  return fixed1(
    disks.reduce(
      (sum: number, item: Disk) => sum + toPercent(item.usageRate),
      0,
    ) / disks.length,
  );
});

const gauges = computed(() => [
  {
    key: 'cpu',
    title: 'CPU 使用率',
    desc: `${osInfo.value?.cpu?.totalCpu ?? '—'} 核逻辑处理器`,
    value: cpuRate.value,
    option: buildGauge(cpuRate.value, '#2080F0'),
  },
  {
    key: 'memory',
    title: '内存使用率',
    desc: `${osInfo.value?.memory?.useMemory || '—'} / ${osInfo.value?.memory?.totalMemory || '—'}`,
    value: memoryRate.value,
    option: buildGauge(memoryRate.value, '#18A058'),
  },
  {
    key: 'jvm',
    title: 'JVM 使用率',
    desc: `${osInfo.value?.jvm?.jvmUseMemory || '—'} / ${osInfo.value?.jvm?.jvmTotalMemory || '—'}`,
    value: jvmRate.value,
    option: buildGauge(jvmRate.value, '#8B5CF6'),
  },
  {
    key: 'disk',
    title: '磁盘使用率',
    desc: `${osInfo.value?.disk?.length ?? 0} 个分区 · 平均使用率`,
    value: diskRate.value,
    option: buildGauge(diskRate.value, '#F0A020'),
  },
]);

const cpuDonut = computed(() => {
  const cpu = osInfo.value?.cpu;
  const sys = toPercent(cpu?.cpuSysUse);
  const user = toPercent(cpu?.cpuUserUse);
  const idle = Math.max(0, fixed1(100 - sys - user));
  return buildDonut(
    [
      { name: '系统占用', value: sys },
      { name: '用户占用', value: user },
      { name: '空闲', value: idle },
    ],
    '%',
    ['#F0A020', '#2080F0', '#cbd5e1'],
  );
});

const memoryDonut = computed(() =>
  buildDonut(
    [
      { name: '已使用', value: sizeInGb(osInfo.value?.memory?.useMemory) },
      { name: '可用', value: sizeInGb(osInfo.value?.memory?.remainingMemory) },
    ],
    ' GB',
    ['#18A058', '#cbd5e1'],
  ),
);

const jvmDonut = computed(() =>
  buildDonut(
    [
      { name: '已使用', value: sizeInGb(osInfo.value?.jvm?.jvmUseMemory) },
      { name: '空闲', value: sizeInGb(osInfo.value?.jvm?.jvmFreeMemory) },
    ],
    ' GB',
    ['#8B5CF6', '#cbd5e1'],
  ),
);

const diskOption = computed(() => {
  const disks = osInfo.value?.disk || [];
  const names = disks.map((item: Disk) => {
    const name = String(item.name || '未命名');
    return name.length > 16 ? `${name.slice(0, 15)}…` : name;
  });
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any[]) => {
        const index = params[0]?.dataIndex ?? 0;
        const item = disks[index] || ({} as Disk);
        return `${item.name || '磁盘'}<br/>总量 ${item.total || '—'}<br/>已用 ${item.used || '—'}（${fixed1(toPercent(item.usageRate))}%）<br/>可用 ${item.available || '—'}`;
      },
    },
    legend: {
      data: ['已用', '可用'],
      top: 0,
      right: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: '#64748b', fontSize: 11 },
    },
    grid: { left: 8, right: 20, top: 34, bottom: 4, containLabel: true },
    xAxis: {
      type: 'value',
      name: 'GB',
      nameTextStyle: { color: '#94a3b8', fontSize: 11 },
      axisLabel: { color: '#94a3b8', fontSize: 11 },
      splitLine: { lineStyle: { color: '#f1f5f9' } },
    },
    yAxis: {
      type: 'category',
      data: names,
      inverse: true,
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { color: '#475569', fontSize: 11 },
    },
    series: [
      {
        name: '已用',
        type: 'bar',
        stack: 'total',
        barMaxWidth: 20,
        itemStyle: { color: '#2080F0', borderRadius: [4, 0, 0, 4] },
        data: disks.map((item: Disk) => sizeInGb(item.used)),
      },
      {
        name: '可用',
        type: 'bar',
        stack: 'total',
        barMaxWidth: 20,
        itemStyle: { color: '#e2e8f0', borderRadius: [0, 4, 4, 0] },
        data: disks.map((item: Disk) => sizeInGb(item.available)),
      },
    ],
  };
});

const infoItems = computed(() => [
  {
    label: 'CPU 核数',
    value: osInfo.value ? `${osInfo.value.cpu?.totalCpu ?? '—'} 核` : '—',
  },
  { label: '物理内存', value: osInfo.value?.memory?.totalMemory || '—' },
  {
    label: '磁盘分区',
    value: osInfo.value ? `${osInfo.value.disk?.length ?? 0} 个` : '—',
  },
  { label: '操作系统', value: osInfo.value?.os?.osName || '—' },
  { label: '系统架构', value: osInfo.value?.os?.osArch || '—' },
  { label: 'JDK 版本', value: osInfo.value?.jvm?.jdkVersion || '—' },
  { label: 'JVM 运行时长', value: osInfo.value?.jvm?.jvmRuntime || '—' },
  { label: 'JDK 路径', value: osInfo.value?.jvm?.jdkHome || '—' },
]);

async function load(showLoading = true) {
  if (showLoading) loading.value = true;
  try {
    osInfo.value = await getOsInfo();
  } catch {
    // 刷新失败时保留上一次采样的数据，不做清空
  } finally {
    if (showLoading) loading.value = false;
  }
}

onMounted(() => {
  void load();
  refreshTimer = setInterval(() => void load(false), 15_000);
});

onBeforeUnmount(() => {
  if (refreshTimer) clearInterval(refreshTimer);
});
</script>

<template>
  <Page>
    <div class="monitor-page">
      <div class="monitor-head">
        <div>
          <h2>系统监测</h2>
          <p>服务器与 JVM 运行指标实时可视 · 每 15 秒自动刷新</p>
        </div>
        <div class="head-actions">
          <span class="live-badge"><i></i> 实时监测中</span>
          <NButton size="small" secondary :loading="loading" @click="load()">
            <template #icon><MdiRefresh :size="15" /></template>
            刷新
          </NButton>
        </div>
      </div>

      <NSpin :show="loading">
        <div class="gauge-grid">
          <div v-for="item in gauges" :key="item.key" class="gauge-card">
            <div class="gauge-head">
              <span class="gauge-title">{{ item.title }}</span>
              <span class="gauge-status" :class="statusOf(item.value).cls">
                {{ statusOf(item.value).label }}
              </span>
            </div>
            <ChartPane :option="item.option" height="150px" />
            <div class="gauge-desc">{{ item.desc }}</div>
          </div>
        </div>

        <div class="chart-grid">
          <div class="panel-card">
            <div class="panel-head">
              <h3>CPU 资源构成</h3>
              <span>系统 / 用户 / 空闲</span>
            </div>
            <ChartPane :option="cpuDonut" height="230px" :empty="!osInfo" />
          </div>
          <div class="panel-card">
            <div class="panel-head">
              <h3>内存分布</h3>
              <span>已用 / 可用（GB）</span>
            </div>
            <ChartPane :option="memoryDonut" height="230px" :empty="!osInfo" />
          </div>
          <div class="panel-card">
            <div class="panel-head">
              <h3>JVM 内存分布</h3>
              <span>已用 / 空闲（GB）</span>
            </div>
            <ChartPane :option="jvmDonut" height="230px" :empty="!osInfo" />
          </div>
        </div>

        <div class="panel-card disk-card">
          <div class="panel-head">
            <h3>磁盘存储概览</h3>
            <span>各分区容量使用情况</span>
          </div>
          <ChartPane
            :option="diskOption"
            height="300px"
            :empty="!osInfo?.disk?.length"
            empty-text="暂无磁盘数据"
          />
        </div>

        <div class="panel-card info-card">
          <div class="panel-head">
            <h3>系统基础信息</h3>
          </div>
          <div class="info-grid">
            <div v-for="item in infoItems" :key="item.label" class="info-item">
              <span class="info-label">{{ item.label }}</span>
              <span class="info-value" :title="item.value">{{
                item.value
              }}</span>
            </div>
          </div>
        </div>
      </NSpin>
    </div>
  </Page>
</template>

<style scoped>
.monitor-page {
  padding: 2px 2px 20px;
}

.monitor-head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.monitor-head h2 {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
  color: #1e293b;
}

.monitor-head p {
  margin: 4px 0 0;
  font-size: 12px;
  color: #94a3b8;
}

.head-actions {
  display: flex;
  gap: 12px;
  align-items: center;
}

.live-badge {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  padding: 4px 10px;
  font-size: 11px;
  font-weight: 600;
  color: #18a058;
  background: #f0fdf4;
  border: 1px solid #c6f0d8;
  border-radius: 999px;
}

.live-badge i {
  width: 7px;
  height: 7px;
  background: #18a058;
  border-radius: 50%;
  box-shadow: 0 0 0 3px rgb(24 160 88 / 15%);
}

.gauge-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.gauge-card,
.panel-card {
  background: #fff;
  border: 1px solid #e8eef7;
  border-radius: 14px;
  box-shadow: 0 4px 16px rgb(30 64 175 / 5%);
}

.gauge-card {
  padding: 12px 12px 14px;
}

.gauge-head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}

.gauge-title {
  font-size: 13px;
  font-weight: 700;
  color: #334155;
}

.gauge-status {
  padding: 2px 8px;
  font-size: 10px;
  font-weight: 600;
  border-radius: 999px;
}

.gauge-status.ok {
  color: #18a058;
  background: #f0fdf4;
}

.gauge-status.warn {
  color: #f0a020;
  background: #fff7e6;
}

.gauge-status.danger {
  color: #d03050;
  background: #fef2f2;
}

.gauge-desc {
  margin-top: -4px;
  overflow: hidden;
  font-size: 11px;
  color: #94a3b8;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chart-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-top: 12px;
}

.panel-card {
  padding: 14px 16px 10px;
}

.panel-head {
  display: flex;
  gap: 10px;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 4px;
}

.panel-head h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: #1e293b;
}

.panel-head span {
  font-size: 11px;
  color: #94a3b8;
}

.disk-card,
.info-card {
  margin-top: 12px;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px 18px;
  padding: 6px 0 8px;
}

.info-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 8px 10px;
  background: #f8fafc;
  border-radius: 9px;
}

.info-label {
  font-size: 11px;
  color: #94a3b8;
}

.info-value {
  overflow: hidden;
  font-size: 12px;
  font-weight: 600;
  color: #334155;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 1200px) {
  .gauge-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .chart-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .info-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 760px) {
  .gauge-grid,
  .chart-grid,
  .info-grid {
    grid-template-columns: 1fr;
  }
}
</style>
