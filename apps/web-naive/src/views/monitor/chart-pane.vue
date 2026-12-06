/* stylelint-disable order/properties-order */
<script lang="ts" setup>
import type { EchartsUIType } from '@vben/plugins/echarts';

import { onMounted, ref, watch } from 'vue';

import { EchartsUI, useEcharts } from '@vben/plugins/echarts';

/** 统计图表容器：负责 ECharts 实例生命周期与尺寸联动，页面只提供 option。
 *  当 empty=true 时覆盖一层友好的「暂无数据」提示，避免空 option 看起来像图表没渲染出来。 */
const props = withDefaults(
  defineProps<{
    empty?: boolean;
    emptyHint?: string;
    emptyText?: string;
    height?: string;
    option: Record<string, any>;
  }>(),
  {
    height: '280px',
    empty: false,
    emptyText: '暂无数据',
    emptyHint: '',
  },
);

const chartRef = ref<EchartsUIType>();
const { renderEcharts } = useEcharts(chartRef);

/** empty 时无需绘制，等有数据后再渲染 */
function draw() {
  if (props.empty) return;
  void renderEcharts(props.option as any);
}

onMounted(draw);

watch(
  () => [props.option, props.empty],
  () => {
    if (props.empty) return;
    void renderEcharts(props.option as any);
  },
);
</script>

<template>
  <div class="chart-pane" :style="{ height }">
    <EchartsUI ref="chartRef" :height="height" />
    <div v-if="empty" class="chart-empty">
      <div class="chart-empty-art" aria-hidden="true">
        <svg width="104" height="88" viewBox="0 0 104 88" fill="none">
          <circle cx="52" cy="42" r="40" fill="url(#chartEmptyGlow)" />
          <ellipse
            cx="52"
            cy="74"
            rx="32"
            ry="4.5"
            fill="#a5b4fc"
            opacity="0.12"
          />
          <rect x="24" y="24" width="56" height="42" rx="8" fill="#eef2ff" />
          <rect
            x="24.75"
            y="24.75"
            width="54.5"
            height="40.5"
            rx="7.25"
            stroke="#a5b4fc"
            opacity="0.55"
            stroke-width="1.5"
            stroke-dasharray="4 4"
          />
          <rect
            x="35"
            y="43"
            width="8"
            height="15"
            rx="3"
            fill="#a5b4fc"
            opacity="0.55"
          />
          <rect
            x="48"
            y="36"
            width="8"
            height="22"
            rx="3"
            fill="#818cf8"
            opacity="0.75"
          />
          <rect
            x="61"
            y="47"
            width="8"
            height="11"
            rx="3"
            fill="#a5b4fc"
            opacity="0.55"
          />
          <path
            d="M32 34h9"
            stroke="#818cf8"
            opacity="0.5"
            stroke-width="2"
            stroke-linecap="round"
          />
          <circle cx="76" cy="22" r="10" fill="#e0e7ff" />
          <path
            d="M76 18v8M72 22h8"
            stroke="#6366f1"
            opacity="0.7"
            stroke-width="1.8"
            stroke-linecap="round"
          />
          <defs>
            <linearGradient
              id="chartEmptyGlow"
              x1="12"
              y1="2"
              x2="92"
              y2="82"
              gradientUnits="userSpaceOnUse"
            >
              <stop stop-color="#eef2ff" />
              <stop offset="1" stop-color="#f8fafc" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      <div class="chart-empty-title">{{ emptyText }}</div>
      <div v-if="emptyHint" class="chart-empty-hint">{{ emptyHint }}</div>
    </div>
  </div>
</template>

<style scoped>
.chart-pane {
  position: relative;
  width: 100%;
}

.chart-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: center;
  justify-content: center;
  color: #94a3b8;
}

.chart-empty-art {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 2px;
  color: #a5b4fc;
}

.chart-empty-title {
  margin-top: 2px;
  font-size: 14px;
  font-weight: 700;
  color: #475569;
}

.chart-empty-hint {
  max-width: 82%;
  margin-top: 2px;
  font-size: 11px;
  line-height: 1.6;
  color: #64748b;
  text-align: center;
}
</style>
