import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  {
    meta: {
      icon: 'lucide:network',
      order: 901,
      title: '国标级联管理',
    },
    name: 'GbCascade',
    path: '/gb-cascade',
    children: [
      {
        name: 'GbCascadePlatform',
        path: '/gb-cascade/platform',
        component: () => import('#/views/gb28181/cascading/index.vue'),
        meta: {
          icon: 'lucide:server',
          title: '上级平台管理',
        },
      },
      {
        name: 'GbCascadeChannel',
        path: '/gb-cascade/channel',
        component: () => import('#/views/gb28181/cascading/channel.vue'),
        meta: {
          icon: 'lucide:share-2',
          title: '通道共享管理',
        },
      },
      {
        name: 'GbCascadeLog',
        path: '/gb-cascade/log',
        component: () => import('#/views/gb28181/cascading/log.vue'),
        meta: {
          icon: 'lucide:scroll-text',
          title: '级联平台日志',
        },
      },
    ],
  },
];

export default routes;
