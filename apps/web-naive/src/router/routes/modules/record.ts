import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  {
    meta: {
      icon: 'icon-park:record-player',
      keepAlive: true,
      order: 1100,
      title: '录像管理',
    },
    name: 'record',

    path: '/record',
    children: [
      {
        name: 'video_record_timeline',
        meta: {
          icon: 'icon-park:video',
          title: '视频录像',
        },
        path: '/record/timeline',
        component: () => import('#/views/record/timeline/index.vue'),
      },
      {
        name: 'record_storage',
        meta: {
          icon: 'icon-park:hard-disk',
          title: '录像存储配置',
        },
        path: '/record/storage',
        component: () => import('#/views/record/storage/index.vue'),
      },
      {
        name: 'video_record',
        meta: {
          icon: 'icon-park:videocamera-one',
          title: '录像列表',
        },
        path: '/record/video',
        component: () => import('#/views/record/index.vue'),
      },
    ],
  },
];

export default routes;
