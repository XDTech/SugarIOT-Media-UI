<!-- eslint-disable no-use-before-define -->
<!-- eslint-disable prettier/prettier -->
<script setup lang="ts">
import type { TreeOption } from 'naive-ui';

import { computed, h, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import dayjs from 'dayjs';
import {
  NBadge,
  NButton,
  NDatePicker,
  NIcon,
  NInput,
  NInputGroup,
  NLayout,
  NLayoutContent,
  NLayoutSider,
  NSelect,
  NSlider,
  NSpace,
  NTag,
  NText,
  NTree,
  useThemeVars,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import { getScreenList } from '#/api';
import { getRecordClips } from '#/api/core/record';
import { formatBytes } from '#/utils/util';
import easyPlayer from '#/views/player/components/easy-player.vue';

import VideoTimeline from './components/video-timeline.vue';

defineOptions({ name: 'VideoRecordTimeline' });

interface Clip {
  absEnd: number;
  absStart: number;
  app: string;
  durationSec: number;
  fileName: string;
  fileSize: number;
  id: string;
  playUrl: string;
  startSec: number;
  endSec: number;
  status: 'error' | 'ok';
}

const DAY = 86_400;
const themeVars = useThemeVars();
const cssVars = computed(() => ({
  '--vr-card': themeVars.value.cardColor,
  '--vr-border': themeVars.value.borderColor,
  '--vr-text': themeVars.value.textColor1,
  '--vr-text2': themeVars.value.textColor2,
  '--vr-primary': themeVars.value.primaryColor,
  '--vr-success': themeVars.value.successColor,
  '--vr-error': themeVars.value.errorColor,
  '--vr-warning': themeVars.value.warningColor,
}));

/* ---------------- 查询条件 ---------------- */
const screenTree = ref<TreeOption[]>([]);
const allScreens = ref<any[]>([]);
const pattern = ref('');
const selectedKey = ref('');
const camera = ref<null | { app: string; name: string; stream: string }>(null);
const selectedDate = ref<number>(dayjs().startOf('day').valueOf());
const sourceFilter = ref<string>('all');
const loading = ref(false);

const sourceOptions = [
  { label: '全部来源', value: 'all' },
  { label: '国标录像 (rtp)', value: 'rtp' },
  { label: '代理录像 (proxy)', value: 'proxy' },
  { label: '直播录像 (live)', value: 'live' },
];

const onlineIcon = h(
  NBadge,
  { processing: true, type: 'success' },
  {
    value: () => h('span', { class: 'icon-[line-md--sun-rising-loop]' }),
  },
);
const offlineIcon = h(
  NBadge,
  { processing: true, type: 'error' },
  {
    value: () => h('span', { class: 'icon-[line-md--hazard-lights-off-loop]' }),
  },
);

function transformToTree(data: any[], parentId: string): TreeOption[] {
  return data
    .filter((node) => String(node.parentId) === parentId)
    .map((node) => {
      const children = transformToTree(data, String(node.id));
      return {
        children: children.length > 0 ? children : undefined,
        isLeaf: children.length === 0,
        item: node,
        key: String(node.id),
        label: node.name,
        prefix: () =>
          h(NIcon, null, {
            default: () =>
              h('span', {
                class:
                  node.nodeType === '0'
                    ? 'icon-[fxemoji--folder]'
                    : 'icon-[fxemoji--handheldvideocamera]',
              }),
          }),
        suffix: () => (node.status === 'online' ? onlineIcon : offlineIcon),
      };
    });
}

function findFirstLeaf(nodes: TreeOption[]): null | TreeOption {
  for (const node of nodes) {
    if (node.isLeaf && !node.children?.length) return node;
    const found = node.children ? findFirstLeaf(node.children) : null;
    if (found) return found;
  }
  return null;
}

async function loadCameras() {
  const res = await getScreenList();
  allScreens.value = Array.isArray(res) ? res : [];
  screenTree.value = transformToTree(allScreens.value, '0');
  if (!camera.value) {
    const first = findFirstLeaf(screenTree.value);
    if (first) selectCamera(first);
  }
}

function selectCamera(option: TreeOption) {
  const item = option.item as any;
  if (!item || item.nodeType === '0') return;
  camera.value = { app: item.app, name: item.name, stream: item.stream };
  selectedKey.value = String(item.id);
  void queryClips();
}

const nodeProps = ({ option }: { option: TreeOption }) => ({
  onClick: () => selectCamera(option),
});

/* ---------------- 录像查询 ---------------- */
const clips = ref<Clip[]>([]);
const day0 = computed(() => dayjs(selectedDate.value).startOf('day').unix());

async function queryClips() {
  if (!camera.value) {
    message.warning('请先在左侧选择摄像头');
    return;
  }
  loading.value = true;
  resetPlayer();
  viewStart.value = 0;
  viewEnd.value = DAY;
  try {
    const app =
      sourceFilter.value === 'all' ? camera.value.app : sourceFilter.value;
    // 向前/向后各扩展 1 小时，覆盖跨零点录像
    const startDate = day0.value - 3600;
    const endDate = day0.value + DAY + 3600;
    let all: any[] = [];
    let pi = 1;
    const ps = 1000;
    for (;;) {
      const res = await getRecordClips({
        app,
        endDate,
        pi,
        ps,
        startDate,
        stream: camera.value.stream,
      });
      const batch = res?.data ?? [];
      all = all.concat(batch);
      if (all.length >= Number(res?.total ?? 0) || batch.length < ps) break;
      pi += 1;
      if (pi > 20) break;
    }

    const base = day0.value;
    clips.value = all
      .map((row): Clip => {
        const start = Number(row.startTime);
        const duration = Number(row.timeLen ?? 0);
        const end = start + duration;
        return {
          absEnd: end,
          absStart: start,
          app: row.app,
          durationSec: duration,
          fileName: row.fileName,
          fileSize: Number(row.fileSize ?? 0),
          id: String(row.id ?? `${start}_${row.fileName}`),
          playUrl: row.playUrl ?? '',
          startSec: Math.max(0, Math.min(DAY, start - base)),
          endSec: Math.max(0, Math.min(DAY, end - base)),
          status: row.playUrl ? 'ok' : 'error',
        };
      })
      .filter((clip) => clip.endSec > clip.startSec)
      .sort((a, b) => a.startSec - b.startSec);

    if (clips.value.length > 0) {
      switchToClip(findPlayable(0), 0, false);
    } else {
      message.info('该日期暂无录像');
    }
  } finally {
    loading.value = false;
  }
}

function onDateChange(value: null | number) {
  if (value) void queryClips();
}

function setDate(offsetDays: number) {
  selectedDate.value = dayjs().startOf('day').add(offsetDays, 'day').valueOf();
  void queryClips();
}

/* ---------------- 播放调度 ---------------- */
const videoRef = ref<HTMLVideoElement | null>(null);
const stageRef = ref<HTMLElement | null>(null);
const activeIndex = ref(-1);
const currentAbsTime = ref(0);
const isPlaying = ref(false);
const videoReady = ref(false);
const videoLoading = ref(false);
const playRate = ref(1);
const volumePercent = ref(80);
const isScrubbing = ref(false);
const viewStart = ref(0);
const viewEnd = ref(DAY);

let pendingOffset = 0;
let pendingAutoPlay = false;

const activeClip = computed<Clip | null>(() =>
  activeIndex.value >= 0 ? (clips.value[activeIndex.value] ?? null) : null,
);
const activeClipId = computed(() => activeClip.value?.id ?? '');
const currentSec = computed(() =>
  Math.max(0, Math.min(DAY, currentAbsTime.value - day0.value)),
);

function findPlayable(startIdx: number) {
  for (let i = Math.max(0, startIdx); i < clips.value.length; i += 1) {
    const clip = clips.value[i];
    if (clip && clip.status === 'ok' && clip.playUrl) return i;
  }
  return -1;
}

function resetPlayer() {
  const video = videoRef.value;
  if (video) {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
  activeIndex.value = -1;
  currentAbsTime.value = day0.value;
  isPlaying.value = false;
  videoReady.value = false;
  videoLoading.value = false;
}

function switchToClip(index: number, offset = 0, autoplay = true) {
  if (index < 0 || index >= clips.value.length) return;
  const clip = clips.value[index];
  if (!clip?.playUrl) {
    message.warning('该录像文件不可用（媒体服务器离线或文件缺失）');
    return;
  }
  activeIndex.value = index;
  pendingOffset = Math.max(0, offset);
  pendingAutoPlay = autoplay;
  videoReady.value = false;
  videoLoading.value = true;
  currentAbsTime.value = clip.absStart + pendingOffset;
  const video = videoRef.value;
  if (!video) return;
  video.src = clip.playUrl;
  video.load();
}

function commitSeek(abs: number) {
  if (clips.value.length === 0) return;
  let idx = clips.value.findIndex(
    (clip) => abs >= clip.absStart && abs < clip.absEnd,
  );
  if (idx < 0) {
    idx = clips.value.findIndex((clip) => clip.absStart >= abs);
    if (idx < 0) {
      message.info('该时间点之后没有录像');
      return;
    }
    message.info(`${fmtClock(abs)} 无录像，已跳转到下一段可用录像`);
  }
  const playable = findPlayable(idx);
  if (playable < 0) {
    message.warning('后续录像片段均不可用');
    return;
  }
  const clip = clips.value[playable];
  if (!clip) return;
  const offset = Math.max(0, Math.min(clip.durationSec, abs - clip.absStart));
  if (playable === activeIndex.value && videoReady.value && videoRef.value) {
    const video = videoRef.value;
    try {
      video.currentTime = Math.min(offset, Math.max(0, video.duration - 0.2));
    } catch {
      /* 忽略 seek 异常 */
    }
  } else {
    switchToClip(playable, offset, isPlaying.value);
  }
}

function onTimelineSeek(sec: number) {
  const abs = day0.value + sec;
  currentAbsTime.value = abs;
  if (isScrubbing.value) return;
  commitSeek(abs);
}

function onPointerDragging(dragging: boolean) {
  isScrubbing.value = dragging;
  if (!dragging) commitSeek(currentAbsTime.value);
}

function onLoadedMetadata() {
  const video = videoRef.value;
  if (!video) return;
  videoReady.value = true;
  videoLoading.value = false;
  video.playbackRate = playRate.value;
  video.volume = volumePercent.value / 100;
  try {
    video.currentTime = Math.min(
      pendingOffset,
      Math.max(0, video.duration - 0.2),
    );
  } catch {
    /* 忽略 seek 异常 */
  }
  if (pendingAutoPlay) {
    video.play().catch(() => {
      isPlaying.value = false;
    });
  }
}

function onTimeUpdate() {
  const video = videoRef.value;
  const clip = activeClip.value;
  if (!video || !clip || isScrubbing.value) return;
  currentAbsTime.value = clip.absStart + (video.currentTime || 0);
}

function onEnded() {
  const next = findPlayable(activeIndex.value + 1);
  if (next >= 0) {
    switchToClip(next, 0, true);
  } else {
    isPlaying.value = false;
  }
}

function onVideoError() {
  videoLoading.value = false;
  videoReady.value = false;
  isPlaying.value = false;
  message.warning('当前录像无法播放（可能为 H.265 编码），可尝试兼容播放器');
}

function togglePlay() {
  if (!activeClip.value) {
    message.info('请先选择录像片段');
    return;
  }
  const video = videoRef.value;
  if (!video) return;
  if (video.paused) {
    video.play().catch(() => {
      isPlaying.value = false;
    });
  } else {
    video.pause();
  }
}

function prevClip() {
  const prev = activeIndex.value - 1;
  if (prev < 0) {
    message.info('已经是第一段录像');
    return;
  }
  const playable = findPlayable(prev);
  switchToClip(playable >= 0 ? playable : prev, 0, true);
}

function nextClip() {
  const next = findPlayable(activeIndex.value + 1);
  if (next < 0) {
    message.info('已经是最后一段录像');
    return;
  }
  switchToClip(next, 0, true);
}

function seekBy(seconds: number) {
  commitSeek(currentAbsTime.value + seconds);
}

function setRate(rate: number) {
  playRate.value = rate;
  if (videoRef.value) videoRef.value.playbackRate = rate;
}

function toggleMute() {
  volumePercent.value = volumePercent.value > 0 ? 0 : 80;
  if (videoRef.value) videoRef.value.volume = volumePercent.value / 100;
}

function toggleFullscreen() {
  const el = stageRef.value;
  if (!el) return;
  if (document.fullscreenElement) {
    void document.exitFullscreen();
  } else {
    void el.requestFullscreen?.();
  }
}

const clipProgress = computed(() => {
  if (!activeClip.value) return 0;
  return Math.max(
    0,
    Math.min(
      activeClip.value.durationSec,
      currentAbsTime.value - activeClip.value.absStart,
    ),
  );
});

function onClipProgress(value: number) {
  if (!activeClip.value) return;
  const abs = activeClip.value.absStart + value;
  currentAbsTime.value = abs;
  if (videoReady.value && videoRef.value) {
    try {
      videoRef.value.currentTime = value;
    } catch {
      /* 忽略 */
    }
  }
}

function fmtClock(sec: number) {
  const d = dayjs.unix(Math.floor(sec));
  return d.format('HH:mm:ss');
}

function fmtRange(clip: Clip) {
  return `${fmtClock(clip.absStart)} - ${fmtClock(clip.absEnd)}`;
}

function fmtDuration(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
    : `${m}:${String(ss).padStart(2, '0')}`;
}

/* ---------------- 统计 ---------------- */
const stats = computed(() => {
  const total = clips.value.length;
  const error = clips.value.filter((clip) => clip.status === 'error').length;
  const duration = clips.value.reduce((sum, clip) => sum + clip.durationSec, 0);
  const first = clips.value[0];
  const last = clips.value[clips.value.length - 1];
  return {
    coverage:
      total > 0 && first && last
        ? `${fmtClock(first.absStart)} - ${fmtClock(last.absEnd)}`
        : '--',
    duration,
    error,
    percent: Math.min(100, (duration / DAY) * 100),
    total,
    valid: total - error,
  };
});

function downloadClip(clip: Clip) {
  if (!clip.playUrl) return;
  const link = document.createElement('a');
  link.href = clip.playUrl;
  link.download = clip.fileName;
  link.target = '_blank';
  document.body.append(link);
  link.click();
  link.remove();
}

/* ---------------- 兼容播放器（H.265 降级） ---------------- */
const fallbackUrl = ref('');
const compatPlayer = ref<any>();
const [fallbackModal, fallbackModalApi] = useVbenModal({
  draggable: true,
  footer: false,
  onOpened: () => compatPlayer.value?.replay(fallbackUrl.value),
});

function openFallback() {
  if (!activeClip.value?.playUrl) return;
  fallbackUrl.value = activeClip.value.playUrl;
  fallbackModalApi.open();
}

/* ---------------- 键盘快捷键 ---------------- */
function onKeydown(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null;
  if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) {
    return;
  }
  switch (e.code) {
    case 'ArrowDown': {
      e.preventDefault();
      nextClip();
      break;
    }
    case 'ArrowLeft': {
      e.preventDefault();
      seekBy(-5);
      break;
    }
    case 'ArrowRight': {
      e.preventDefault();
      seekBy(5);
      break;
    }
    case 'ArrowUp': {
      e.preventDefault();
      prevClip();
      break;
    }
    case 'Space': {
      e.preventDefault();
      togglePlay();
      break;
    }
  }
}

watch(sourceFilter, () => void queryClips());
onMounted(() => {
  void loadCameras();
  window.addEventListener('keydown', onKeydown);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  resetPlayer();
});
</script>

<template>
  <div :style="cssVars" class="vr-page">
    <NLayout has-sider position="absolute">
      <NLayoutSider
        :collapsed-width="0"
        bordered
        class="vr-sider"
        collapse-mode="width"
        content-style="padding: 14px 12px;"
        show-trigger="arrow-circle"
        width="248"
      >
        <div class="sider-head">
          <span class="icon-[icon-park:videocamera-one] sider-head-icon"></span>
          <span>摄像头</span>
        </div>
        <NInputGroup class="mb-3">
          <NInput
            v-model:value="pattern"
            clearable
            placeholder="搜索摄像头"
            size="small"
          />
          <NButton size="small" title="刷新" @click="loadCameras">
            <span class="icon-[ant-design--reload-outlined]"></span>
          </NButton>
        </NInputGroup>
        <NTree
          :data="screenTree"
          :node-props="nodeProps"
          :pattern="pattern"
          :selected-keys="[selectedKey]"
          block-line
          class="vr-tree"
          show-line
          virtual-scroll
        />
      </NLayoutSider>

      <NLayoutContent class="vr-content">
        <div class="vr-main">
          <!-- 查询栏 -->
          <div class="vr-panel vr-toolbar">
            <NSpace align="center" size="medium" wrap>
              <div class="camera-badge">
                <span class="icon-[icon-park:videocamera-one]"></span>
                <NText strong>{{ camera?.name || '未选择摄像头' }}</NText>
              </div>
              <div class="filter-item">
                <span class="filter-label">日期</span>
                <NDatePicker
                  v-model:value="selectedDate"
                  :is-date-disabled="(ts: number) => ts > Date.now()"
                  clearable
                  format="yyyy-MM-dd"
                  size="small"
                  type="date"
                  @update:value="onDateChange"
                />
              </div>
              <NSpace size="small">
                <NButton size="tiny" @click="setDate(0)">今天</NButton>
                <NButton size="tiny" @click="setDate(-1)">昨天</NButton>
              </NSpace>
              <div class="filter-item">
                <span class="filter-label">来源</span>
                <NSelect
                  v-model:value="sourceFilter"
                  :options="sourceOptions"
                  size="small"
                  style="width: 140px"
                />
              </div>
              <NButton
                :loading="loading"
                size="small"
                type="primary"
                @click="queryClips"
              >
                <template #icon>
                  <span class="icon-[ant-design--search-outlined]"></span>
                </template>
                查询录像
              </NButton>
            </NSpace>
          </div>

          <!-- 统计条 -->
          <div class="stat-grid">
            <div class="stat-card">
              <div class="stat-label">录像片段</div>
              <div class="stat-value">
                {{ stats.total }}
                <span class="stat-unit">段</span>
              </div>
              <div class="stat-hint">
                <NTag
                  :type="stats.error ? 'error' : 'success'"
                  size="tiny"
                  bordered
                >
                  {{ stats.valid }} 可用 · {{ stats.error }} 异常
                </NTag>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-label">录像总时长</div>
              <div class="stat-value">
                {{ fmtDuration(stats.duration) }}
              </div>
              <div class="stat-hint">当日累计录制时长</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">覆盖范围</div>
              <div class="stat-value stat-value-sm">
                {{ stats.coverage }}
              </div>
              <div class="stat-hint">最早至最晚录像</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">录像完整度</div>
              <div class="stat-value">
                {{ stats.percent.toFixed(1) }}<span class="stat-unit">%</span>
              </div>
              <div class="stat-hint">
                <div class="cover-bar">
                  <div
                    :style="{ width: `${stats.percent}%` }"
                    class="cover-fill"
                  ></div>
                </div>
              </div>
            </div>
          </div>

          <!-- 播放器 -->
          <div class="vr-panel player-panel">
            <div ref="stageRef" class="player-stage">
              <video
                ref="videoRef"
                class="player-video"
                playsinline
                @ended="onEnded"
                @error="onVideoError"
                @loadedmetadata="onLoadedMetadata"
                @pause="isPlaying = false"
                @play="isPlaying = true"
                @timeupdate="onTimeUpdate"
              ></video>

              <div class="player-topbar">
                <span class="player-live-tag">
                  <span class="icon-[icon-park:record-player]"></span>
                  录像回放
                </span>
                <span class="player-clock">{{ fmtClock(currentAbsTime) }}</span>
              </div>

              <div v-if="!activeClip" class="player-mask">
                <span class="icon-[icon-park:video] player-mask-icon"></span>
                <p>选择摄像头与日期后，点击时间轴开始回放</p>
              </div>
              <div v-else-if="videoLoading" class="player-mask">
                <span class="player-spinner"></span>
                <p>正在加载录像…</p>
              </div>
              <div
                v-else-if="!videoReady"
                class="player-mask player-mask-action"
                @click="togglePlay"
              >
                <span
                  class="icon-[ant-design--caret-right-filled] player-big-play"
                ></span>
                <p>点击播放</p>
              </div>
              <div
                v-else-if="!isPlaying"
                class="player-mask player-mask-action player-mask-transparent"
                @click="togglePlay"
              >
                <span
                  class="icon-[ant-design--caret-right-filled] player-big-play"
                ></span>
              </div>

              <div class="player-bottom-info">
                <NText :depth="2" class="clip-name">
                  {{ activeClip?.fileName || '—' }}
                </NText>
                <NText :depth="3" class="clip-range">
                  {{ activeClip ? fmtRange(activeClip) : '' }}
                </NText>
              </div>
            </div>

            <!-- 控制栏 -->
            <div class="control-bar">
              <div class="control-progress">
                <NSlider
                  :disabled="!activeClip"
                  :max="activeClip?.durationSec || 1"
                  :value="clipProgress"
                  :tooltips="false"
                  size="small"
                  @update:value="onClipProgress"
                />
              </div>
              <div class="control-row">
                <NSpace align="center" size="small">
                  <NButton quaternary title="上一段 (↑)" @click="prevClip">
                    <span
                      class="icon-[ant-design--step-backward-filled] ctrl-icon"
                    ></span>
                  </NButton>
                  <NButton
                    circle
                    size="large"
                    type="primary"
                    @click="togglePlay"
                  >
                    <template #icon>
                      <span
                        :class="
                          isPlaying
                            ? 'icon-[ant-design--pause-outlined]'
                            : 'icon-[ant-design--caret-right-filled]'
                        "
                        class="ctrl-icon"
                      ></span>
                    </template>
                  </NButton>
                  <NButton quaternary title="下一段 (↓)" @click="nextClip">
                    <span
                      class="icon-[ant-design--step-forward-filled] ctrl-icon"
                    ></span>
                  </NButton>
                  <span class="time-display">
                    {{ fmtClock(currentAbsTime) }}
                    <span class="time-sep">/</span>
                    <span class="time-total">
                      {{
                        activeClip ? fmtClock(activeClip.absEnd) : '--:--:--'
                      }}
                    </span>
                  </span>
                </NSpace>

                <NSpace align="center" size="small">
                  <NSelect
                    :options="[
                      { label: '0.5x', value: 0.5 },
                      { label: '1x', value: 1 },
                      { label: '2x', value: 2 },
                      { label: '4x', value: 4 },
                      { label: '8x', value: 8 },
                    ]"
                    :value="playRate"
                    size="small"
                    style="width: 72px"
                    @update:value="setRate"
                  />
                  <div class="volume-wrap">
                    <NButton
                      quaternary
                      size="small"
                      title="静音"
                      @click="toggleMute"
                    >
                      <span
                        :class="
                          volumePercent > 0
                            ? 'icon-[ant-design--sound-outlined]'
                            : 'icon-[ant-design--mute-outlined]'
                        "
                        class="ctrl-icon"
                      ></span>
                    </NButton>
                    <NSlider
                      v-model:value="volumePercent"
                      :tooltips="false"
                      class="volume-slider"
                      size="small"
                      @update:value="
                        (v: number) => videoRef && (videoRef.volume = v / 100)
                      "
                    />
                  </div>
                  <NButton
                    quaternary
                    size="small"
                    title="兼容播放器"
                    @click="openFallback"
                  >
                    <span
                      class="icon-[ant-design--code-outlined] ctrl-icon"
                    ></span>
                  </NButton>
                  <NButton
                    quaternary
                    size="small"
                    title="全屏"
                    @click="toggleFullscreen"
                  >
                    <span
                      class="icon-[ant-design--fullscreen-outlined] ctrl-icon"
                    ></span>
                  </NButton>
                </NSpace>
              </div>
            </div>
          </div>

          <!-- 时间轴 -->
          <div class="vr-panel timeline-panel">
            <div class="panel-title">
              <span class="icon-[ant-design--field-time-outlined]"></span>
              全天录像时间轴
              <NText :depth="3" class="panel-title-hint">
                点击或拖动指针定位 · 滚轮缩放 · 拖动空白处平移
              </NText>
            </div>
            <VideoTimeline
              :active-clip-id="activeClipId"
              :clips="
                clips.map((c) => ({
                  endSec: c.endSec,
                  fileName: c.fileName,
                  id: c.id,
                  playUrl: c.playUrl,
                  startSec: c.startSec,
                  status: c.status,
                }))
              "
              :current-sec="currentSec"
              :loading="loading"
              :view-end="viewEnd"
              :view-start="viewStart"
              @pointer-dragging="onPointerDragging"
              @seek="onTimelineSeek"
              @update:view-end="viewEnd = $event"
              @update:view-start="viewStart = $event"
            />
          </div>

          <!-- 录像片段列表 -->
          <div class="vr-panel clip-panel">
            <div class="panel-title">
              <span class="icon-[ant-design--unordered-list-outlined]"></span>
              录像片段
              <NText :depth="3" class="panel-title-hint">
                共 {{ stats.total }} 段，点击定位播放
              </NText>
            </div>
            <div class="clip-list">
              <div v-if="clips.length === 0" class="clip-empty">
                <span class="icon-[ant-design--inbox-outlined]"></span>
                <p>{{ loading ? '正在加载录像…' : '该日期暂无录像数据' }}</p>
              </div>
              <div
                v-for="(clip, index) in clips"
                :key="clip.id"
                :class="{ active: clip.id === activeClipId }"
                class="clip-row"
                @click="commitSeek(clip.absStart)"
              >
                <div class="clip-index">{{ index + 1 }}</div>
                <div class="clip-main">
                  <div class="clip-row-title">
                    <NText :depth="clip.status === 'ok' ? 1 : 3" strong>
                      {{ fmtRange(clip) }}
                    </NText>
                    <NTag
                      :type="clip.status === 'ok' ? 'success' : 'error'"
                      bordered
                      size="tiny"
                    >
                      {{ clip.status === 'ok' ? '可播放' : '异常' }}
                    </NTag>
                  </div>
                  <div class="clip-row-sub">
                    {{ clip.fileName }} · {{ fmtDuration(clip.durationSec) }} ·
                    {{ formatBytes(clip.fileSize) }}
                  </div>
                </div>
                <NButton
                  quaternary
                  size="small"
                  title="下载"
                  @click.stop="downloadClip(clip)"
                >
                  <span
                    class="icon-[ant-design--download-outlined] ctrl-icon"
                  ></span>
                </NButton>
              </div>
            </div>
          </div>
        </div>
      </NLayoutContent>
    </NLayout>

    <fallbackModal
      :title="`兼容播放器 - ${activeClip?.fileName || ''}`"
      class="h-[560px] w-[820px]"
    >
      <easyPlayer ref="compatPlayer" :is-live="false" class="h-full" />
    </fallbackModal>
  </div>
</template>

<style scoped>
@keyframes vr-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 900px) {
  .stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.vr-page {
  position: relative;
  width: 100%;
  height: 100%;
  background: var(--vr-card);
}

.vr-sider {
  background: var(--vr-card);
}

.sider-head {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--vr-text);
}

.sider-head-icon {
  font-size: 18px;
  color: var(--vr-primary);
}

.vr-tree {
  max-height: calc(100vh - 210px);
  overflow: auto;
}

.vr-content {
  background: transparent;
}

.vr-main {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 100%;
  padding: 14px 16px 20px;
}

.vr-panel {
  padding: 12px 14px;
  background: var(--vr-card);
  border: 1px solid var(--vr-border);
  border-radius: 10px;
}

.vr-toolbar {
  display: flex;
  align-items: center;
  min-height: 54px;
}

.camera-badge {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  padding: 4px 12px;
  background: color-mix(in srgb, var(--vr-primary) 12%, transparent);
  border-radius: 20px;
}

.camera-badge span {
  font-size: 16px;
  color: var(--vr-primary);
}

.filter-item {
  display: inline-flex;
  gap: 8px;
  align-items: center;
}

.filter-label {
  font-size: 13px;
  color: var(--vr-text2);
}

/* 统计 */
.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.stat-card {
  min-width: 0;
  padding: 12px 16px;
  background: var(--vr-card);
  border: 1px solid var(--vr-border);
  border-radius: 10px;
}

.stat-label {
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--vr-text2);
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
  color: var(--vr-text);
}

.stat-value-sm {
  padding-top: 4px;
  font-size: 17px;
}

.stat-unit {
  margin-left: 3px;
  font-size: 13px;
  font-weight: 400;
  color: var(--vr-text2);
}

.stat-hint {
  min-height: 18px;
  margin-top: 4px;
  font-size: 11px;
  color: var(--vr-text2);
}

.cover-bar {
  width: 100%;
  height: 5px;
  overflow: hidden;
  background: var(--vr-border);
  border-radius: 3px;
}

.cover-fill {
  height: 100%;
  background: linear-gradient(90deg, #18a058, #5ad99b);
  border-radius: 3px;
  transition: width 0.3s;
}

/* 播放器 */
.player-panel {
  padding: 10px;
}

.player-stage {
  position: relative;
  width: 100%;
  height: clamp(260px, 42vh, 520px);
  overflow: hidden;
  background: #000;
  border-radius: 8px;
}

.player-video {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: #000;
}

.player-topbar {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  pointer-events: none;
  background: linear-gradient(180deg, rgb(0 0 0 / 60%), transparent);
}

.player-live-tag {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  padding: 3px 9px;
  font-size: 12px;
  color: #fff;
  background: rgb(0 0 0 / 45%);
  border-radius: 4px;
}

.player-clock {
  padding: 3px 9px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: #fff;
  background: rgb(0 0 0 / 45%);
  border-radius: 4px;
}

.player-mask {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: rgb(255 255 255 / 75%);
  background: #000;
}

.player-mask p {
  margin: 0;
}

.player-mask-icon {
  font-size: 46px;
  color: rgb(255 255 255 / 35%);
}

.player-mask-action {
  cursor: pointer;
  background: rgb(0 0 0 / 15%);
}

.player-mask-transparent {
  background: transparent;
}

.player-big-play {
  font-size: 64px;
  color: rgb(255 255 255 / 88%);
  filter: drop-shadow(0 2px 8px rgb(0 0 0 / 60%));
}

.player-spinner {
  width: 34px;
  height: 34px;
  border: 3px solid rgb(255 255 255 / 25%);
  border-top-color: #fff;
  border-radius: 50%;
  animation: vr-spin 0.8s linear infinite;
}

.player-bottom-info {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  padding: 18px 14px 8px;
  pointer-events: none;
  background: linear-gradient(0deg, rgb(0 0 0 / 65%), transparent);
}

.clip-name,
.clip-range {
  font-size: 12px;
  color: rgb(255 255 255 / 85%) !important;
}

.clip-range {
  font-variant-numeric: tabular-nums;
}

/* 控制栏 */
.control-bar {
  padding: 6px 6px 0;
}

.control-progress {
  padding: 0 6px;
}

.control-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.ctrl-icon {
  font-size: 18px;
  line-height: 1;
}

.time-display {
  margin-left: 6px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: var(--vr-text);
  white-space: nowrap;
}

.time-sep {
  margin: 0 4px;
  color: var(--vr-text2);
}

.time-total {
  color: var(--vr-text2);
}

.volume-wrap {
  display: flex;
  gap: 2px;
  align-items: center;
}

.volume-slider {
  width: 72px;
}

/* 面板标题 */
.panel-title {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-bottom: 10px;
  font-size: 14px;
  font-weight: 600;
  color: var(--vr-text);
}

.panel-title > span {
  font-size: 16px;
  color: var(--vr-primary);
}

.panel-title-hint {
  margin-left: 6px;
  font-size: 12px;
  font-weight: 400;
}

.timeline-panel {
  padding-bottom: 16px;
}

/* 片段列表 */
.clip-panel {
  padding-bottom: 8px;
}

.clip-list {
  max-height: 220px;
  overflow: auto;
}

.clip-row {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 8px 10px;
  cursor: pointer;
  border: 1px solid transparent;
  border-radius: 8px;
  transition: background 0.15s;
}

.clip-row:hover {
  background: color-mix(in srgb, var(--vr-primary) 8%, transparent);
}

.clip-row.active {
  background: color-mix(in srgb, var(--vr-primary) 14%, transparent);
  border-color: color-mix(in srgb, var(--vr-primary) 40%, transparent);
}

.clip-index {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--vr-text2);
  background: var(--vr-border);
  border-radius: 50%;
}

.clip-row.active .clip-index {
  color: #fff;
  background: var(--vr-primary);
}

.clip-main {
  flex: 1;
  min-width: 0;
}

.clip-row-title {
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 13px;
}

.clip-row-sub {
  margin-top: 2px;
  overflow: hidden;
  font-size: 11px;
  color: var(--vr-text2);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.clip-empty {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  justify-content: center;
  padding: 28px 0;
  font-size: 13px;
  color: var(--vr-text2);
}

.clip-empty span {
  font-size: 34px;
}

.clip-empty p {
  margin: 0;
}
</style>
