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
        path: '/platform',
        component: () => import('#/views/gb28181/device/index.vue'),
        meta: {
          icon: 'lucide:server',
          title: '上级平台管理',
        },
      },
      {
        name: 'GbCascadeChannel',
        path: '/channel',
        component: () => import('#/views/gb28181/device/index.vue'),
        meta: {
          icon: 'lucide:share-2',
          title: '通道共享管理',
        },
      },
    ],
  },
];

export default routes;
