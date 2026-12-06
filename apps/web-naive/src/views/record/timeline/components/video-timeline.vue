<!-- eslint-disable vue/custom-event-name-casing -->
/* stylelint-disable order/properties-order */
<!-- eslint-disable prettier/prettier -->
<!-- eslint-disable perfectionist/sort-object-types -->
<script setup lang="ts">
import { computed, ref } from 'vue';

import { NButton, NSpace, useThemeVars } from 'naive-ui';

export interface TimelineClip {
  /** 录像片段唯一标识 */
  id: string;
  /** 相对当天 0 点的秒数（0 - 86400） */
  startSec: number;
  /** 相对当天 0 点的结束秒数（0 - 86400） */
  endSec: number;
  /** ok：可播放；error：文件缺失或媒体服务器离线 */
  status: 'error' | 'ok';
  playUrl?: string;
  fileName?: string;
}

const props = withDefaults(
  defineProps<{
    /** 当前播放位置，相对当天 0 点的秒数 */
    currentSec: number;
    /** 录像片段集合 */
    clips: TimelineClip[];
    /** 视窗起始，相对秒 */
    viewStart?: number;
    /** 视窗结束，相对秒 */
    viewEnd?: number;
    /** 当前选中片段 */
    activeClipId?: string;
    loading?: boolean;
  }>(),
  {
    viewStart: 0,
    viewEnd: 86_400,
    activeClipId: undefined,
    loading: false,
  },
);

const emit = defineEmits<{
  /** 定位到相对秒 */
  seek: [sec: number];
  'update:viewStart': [value: number];
  'update:viewEnd': [value: number];
  /** 拖动指针状态变化 */
  'pointer-dragging': [dragging: boolean];
}>();

const DAY = 86_400;
const MIN_SPAN = 30;

const themeVars = useThemeVars();
const cssVars = computed(() => ({
  '--tl-card': themeVars.value.cardColor,
  '--tl-border': themeVars.value.borderColor,
  '--tl-text': themeVars.value.textColor1,
  '--tl-text2': themeVars.value.textColor2,
  '--tl-primary': themeVars.value.primaryColor,
  '--tl-success': themeVars.value.successColor,
  '--tl-error': themeVars.value.errorColor,
  '--tl-warning': themeVars.value.warningColor,
}));

const trackRef = ref<HTMLElement | null>(null);
const hoverSec = ref<null | number>(null);
const panning = ref(false);
const panMoved = ref(false);
const panStartX = ref(0);
const panStartView = ref({ start: 0, end: DAY });

const span = computed(() => Math.max(1, props.viewEnd - props.viewStart));
const toPct = (sec: number) => ((sec - props.viewStart) / span.value) * 100;
const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** 根据视窗跨度自动选择合适的刻度间隔 */
const tickStep = computed(() => {
  const s = span.value;
  if (s > 12 * 3600) return 3600;
  if (s > 6 * 3600) return 1800;
  if (s > 2 * 3600) return 900;
  if (s > 3600) return 300;
  if (s > 900) return 60;
  return 30;
});

const ticks = computed(() => {
  const step = tickStep.value;
  const list: { label: string; major: boolean; sec: number }[] = [];
  const first = Math.ceil(props.viewStart / step) * step;
  for (let t = first; t <= props.viewEnd; t += step) {
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const label = step >= 3600 ? `${pad(h)}:00` : `${pad(h)}:${pad(m)}`;
    list.push({ label, major: m === 0 && h % 2 === 0, sec: t });
  }
  return list;
});

/** 裁剪到当前视窗内的片段 */
const visibleClips = computed(() =>
  props.clips
    .filter(
      (clip) => clip.endSec > props.viewStart && clip.startSec < props.viewEnd,
    )
    .map((clip) => {
      const start = Math.max(clip.startSec, props.viewStart);
      const end = Math.min(clip.endSec, props.viewEnd);
      return {
        ...clip,
        left: toPct(start),
        width: Math.max(0.12, toPct(end) - toPct(start)),
      };
    }),
);

const pointerPct = computed(() => clamp(toPct(props.currentSec), 0, 100));

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function fmt(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

function secFromClientX(clientX: number) {
  const el = trackRef.value;
  if (!el) return 0;
  const rect = el.getBoundingClientRect();
  const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
  return clamp(Math.round(props.viewStart + ratio * span.value), 0, DAY);
}

function onHover(e: PointerEvent) {
  hoverSec.value = secFromClientX(e.clientX);
}

function onLeave() {
  hoverSec.value = null;
}

/* ---------- 指针拖动 ---------- */
let dragging = false;

function onPointerDown(e: PointerEvent) {
  e.stopPropagation();
  dragging = true;
  emit('pointer-dragging', true);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
}

function onPointerMove(e: PointerEvent) {
  if (!dragging) return;
  emit('seek', secFromClientX(e.clientX));
}

function onPointerUp() {
  if (!dragging) return;
  dragging = false;
  emit('pointer-dragging', false);
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
}

/* ---------- 视窗平移 / 点击定位 ---------- */
function onTrackPointerDown(e: PointerEvent) {
  if ((e.target as HTMLElement).closest('.tl-pointer')) return;
  panning.value = true;
  panMoved.value = false;
  panStartX.value = e.clientX;
  panStartView.value = { start: props.viewStart, end: props.viewEnd };
  window.addEventListener('pointermove', onTrackPointerMove);
  window.addEventListener('pointerup', onTrackPointerUp);
}

function onTrackPointerMove(e: PointerEvent) {
  if (!panning.value || !trackRef.value) return;
  const rect = trackRef.value.getBoundingClientRect();
  const delta = ((panStartX.value - e.clientX) / rect.width) * span.value;
  if (Math.abs(e.clientX - panStartX.value) > 3) panMoved.value = true;
  const start = clamp(panStartView.value.start + delta, 0, DAY - span.value);
  emit('update:viewStart', start);
  emit('update:viewEnd', start + span.value);
}

function onTrackPointerUp(e: PointerEvent) {
  if (!panning.value) return;
  panning.value = false;
  window.removeEventListener('pointermove', onTrackPointerMove);
  window.removeEventListener('pointerup', onTrackPointerUp);
  if (!panMoved.value && !dragging) {
    emit('seek', secFromClientX(e.clientX));
  }
}

/* ---------- 缩放 ---------- */
function zoom(factor: number, anchorSec?: number) {
  const anchor =
    anchorSec ?? props.currentSec ?? props.viewStart + span.value / 2;
  const nextSpan = clamp(span.value * factor, MIN_SPAN, DAY);
  const ratio = (anchor - props.viewStart) / span.value;
  const start = clamp(anchor - ratio * nextSpan, 0, DAY - nextSpan);
  emit('update:viewStart', start);
  emit('update:viewEnd', start + nextSpan);
}

function onWheel(e: WheelEvent) {
  e.preventDefault();
  zoom(e.deltaY > 0 ? 1.3 : 0.75, secFromClientX(e.clientX));
}

function resetView() {
  emit('update:viewStart', 0);
  emit('update:viewEnd', DAY);
}
</script>

<template>
  <div :style="cssVars" class="video-timeline">
    <div class="tl-toolbar">
      <NSpace align="center" size="small" wrap>
        <span class="tl-view-label">
          视窗 {{ fmt(viewStart) }} — {{ fmt(viewEnd) }}
        </span>
        <span class="tl-legend">
          <i class="tl-legend-dot ok"></i>有录像
          <i class="tl-legend-dot error"></i>异常
          <i class="tl-legend-dot empty"></i>无录像
        </span>
      </NSpace>
      <NSpace size="small">
        <NButton quaternary size="tiny" title="放大" @click="zoom(0.5)">
          <span class="icon-[ant-design--zoom-in-outlined]"></span>
        </NButton>
        <NButton quaternary size="tiny" title="缩小" @click="zoom(2)">
          <span class="icon-[ant-design--zoom-out-outlined]"></span>
        </NButton>
        <NButton quaternary size="tiny" title="查看全天" @click="resetView">
          全天
        </NButton>
      </NSpace>
    </div>

    <div class="tl-ruler">
      <div
        v-for="tick in ticks"
        :key="tick.sec"
        :class="{ major: tick.major }"
        :style="{ left: `${toPct(tick.sec)}%` }"
        class="tl-tick"
      >
        <span class="tl-tick-label">{{ tick.label }}</span>
      </div>
    </div>

    <div
      ref="trackRef"
      :class="{ loading }"
      class="tl-track"
      @pointerdown="onTrackPointerDown"
      @pointerleave="onLeave"
      @pointermove="onHover"
      @wheel="onWheel"
    >
      <div
        v-for="clip in visibleClips"
        :key="clip.id"
        :class="{
          error: clip.status === 'error',
          active: clip.id === activeClipId,
        }"
        :style="{ left: `${clip.left}%`, width: `${clip.width}%` }"
        :title="`${clip.fileName || '录像片段'}\n${fmt(clip.startSec)} - ${fmt(clip.endSec)}`"
        class="tl-clip"
      >
        <span v-if="clip.width > 9" class="tl-clip-text">
          {{ fmt(clip.startSec) }}
        </span>
      </div>

      <div
        :style="{ left: `${pointerPct}%` }"
        class="tl-pointer"
        title="拖动定位"
        @pointerdown="onPointerDown"
      >
        <span class="tl-pointer-head"></span>
      </div>

      <div
        v-if="hoverSec !== null"
        :style="{ left: `${clamp(toPct(hoverSec), 3, 97)}%` }"
        class="tl-hover-tip"
      >
        {{ fmt(hoverSec) }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.video-timeline {
  user-select: none;
}

.tl-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.tl-view-label {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--tl-text2);
}

.tl-legend {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font-size: 12px;
  color: var(--tl-text2);
}

.tl-legend-dot {
  display: inline-block;
  width: 12px;
  height: 8px;
  margin-left: 6px;
  vertical-align: middle;
  border-radius: 2px;
}

.tl-legend-dot.ok {
  background: linear-gradient(180deg, #5ad99b, #18a058);
}

.tl-legend-dot.error {
  background: repeating-linear-gradient(
    45deg,
    #d03050,
    #d03050 3px,
    #ff7a94 3px,
    #ff7a94 6px
  );
}

.tl-legend-dot.empty {
  background: var(--tl-card);
  border: 1px solid var(--tl-border);
}

.tl-ruler {
  position: relative;
  height: 20px;
  margin-bottom: 2px;
}

.tl-tick {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1px solid var(--tl-border);
  opacity: 0.7;
}

.tl-tick.major {
  border-left-width: 2px;
  opacity: 1;
}

.tl-tick-label {
  position: absolute;
  top: 1px;
  left: 4px;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--tl-text2);
  white-space: nowrap;
}

.tl-tick.major .tl-tick-label {
  font-weight: 600;
  color: var(--tl-text);
}

.tl-track {
  position: relative;
  height: 54px;
  overflow: hidden;
  touch-action: none;
  cursor: crosshair;
  background: repeating-linear-gradient(
      90deg,
      transparent,
      transparent calc(12.5% - 1px),
      var(--tl-border) calc(12.5% - 1px),
      var(--tl-border) 12.5%
    ),
    var(--tl-card);
  border: 1px solid var(--tl-border);
  border-radius: 8px;
}

.tl-track.loading {
  opacity: 0.55;
}

.tl-clip {
  position: absolute;
  top: 8px;
  bottom: 8px;
  overflow: hidden;
  cursor: pointer;
  background: linear-gradient(180deg, #5ad99b, #18a058);
  border-radius: 4px;
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 20%);
  transition: filter 0.15s;
}

.tl-clip:hover {
  filter: brightness(1.12);
}

.tl-clip.error {
  background: repeating-linear-gradient(
    45deg,
    #d03050,
    #d03050 5px,
    #ff7a94 5px,
    #ff7a94 10px
  );
}

.tl-clip.active {
  z-index: 2;
  filter: brightness(1.15);
  outline: 2px solid var(--tl-primary);
  outline-offset: 1px;
}

.tl-clip-text {
  display: block;
  padding: 0 4px;
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  line-height: 36px;
  color: #fff;
  text-shadow: 0 1px 2px rgb(0 0 0 / 35%);
  white-space: nowrap;
}

.tl-pointer {
  position: absolute;
  top: -2px;
  bottom: -2px;
  z-index: 5;
  width: 2px;
  cursor: ew-resize;
  background: var(--tl-primary);
  box-shadow: 0 0 6px var(--tl-primary);
}

.tl-pointer-head {
  position: absolute;
  top: -4px;
  left: 50%;
  width: 12px;
  height: 12px;
  background: var(--tl-primary);
  border-radius: 50%;
  box-shadow: 0 1px 4px rgb(0 0 0 / 30%);
  transform: translateX(-50%);
}

.tl-hover-tip {
  position: absolute;
  top: 2px;
  z-index: 6;
  padding: 1px 6px;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: #fff;
  pointer-events: none;
  background: rgb(0 0 0 / 65%);
  border-radius: 4px;
  transform: translateX(-50%);
}
</style>
