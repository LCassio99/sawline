import { createRouter, createWebHistory } from 'vue-router';
import { auth, session } from './lib/api';

declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean;
    ownerOnly?: boolean;
  }
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: () => import('./views/LoginView.vue'), meta: { public: true } },
    { path: '/', component: () => import('./views/DashboardView.vue'), meta: { ownerOnly: true } },
    { path: '/projects', component: () => import('./views/ProjectsView.vue'), meta: { ownerOnly: true } },
    { path: '/projects/:id', component: () => import('./views/ProjectView.vue'), meta: { ownerOnly: true }, props: true },
    { path: '/plans/:id', component: () => import('./views/PlanView.vue'), props: true },
    { path: '/materials', component: () => import('./views/MaterialsView.vue') },
    { path: '/offcuts', component: () => import('./views/OffcutsView.vue') },
    { path: '/shop', component: () => import('./views/ShopFloorView.vue') },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
});

// The API is the real gate (deny by default + roles); this only keeps people on screens they can use.
router.beforeEach(async (to) => {
  await session.restore();
  if (to.meta.public) return auth.user ? '/' : true;
  if (!auth.user) return { path: '/login', query: to.fullPath !== '/' ? { next: to.fullPath } : {} };
  if (to.meta.ownerOnly && auth.user.role !== 'OWNER') return '/shop';
  return true;
});
