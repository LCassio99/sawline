<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import BrandMark from './components/BrandMark.vue';
import LangSwitch from './components/LangSwitch.vue';
import { auth, session } from './lib/api';
import { toast } from './lib/toast';
import { t, type MessageKey } from './i18n';

const route = useRoute();
const router = useRouter();

// Icons are 24-unit strokes; kept inline so the app ships no icon font.
const ICONS: Record<string, string> = {
  dash: 'M4 13h6V4H4zM14 20h6v-9h-6zM14 4v4h6V4zM4 20h6v-3H4z',
  projects: 'M4 6h16M4 12h16M4 18h10',
  materials: 'M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',
  offcuts: 'M4 4h10v6h6v10H4z',
  shop: 'M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M8 12h8',
};
const nav = computed(() => {
  const all: { to: string; key: MessageKey; icon: string; owner?: boolean }[] = [
    { to: '/', key: 'navDashboard', icon: ICONS.dash, owner: true },
    { to: '/projects', key: 'navProjects', icon: ICONS.projects, owner: true },
    { to: '/materials', key: 'navMaterials', icon: ICONS.materials },
    { to: '/offcuts', key: 'navOffcuts', icon: ICONS.offcuts },
    { to: '/shop', key: 'navShop', icon: ICONS.shop },
  ];
  return all.filter((i) => !i.owner || auth.user?.role === 'OWNER');
});

const initials = computed(() => (auth.user?.name ?? '').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase());
const bare = computed(() => route.meta.public || !auth.user);

async function logout() {
  await session.logout();
  router.push('/login');
}
</script>

<template>
  <RouterView v-if="bare" />
  <div v-else class="shell">
    <aside class="side">
      <BrandMark :sub="auth.user?.workshopName" />
      <nav class="nav" aria-label="Main">
        <RouterLink v-for="i in nav" :key="i.to" :to="i.to" :exact-active-class="i.to === '/' ? 'router-link-active' : ''" :active-class="i.to === '/' ? '' : 'router-link-active'">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path :d="i.icon" /></svg>
          {{ t(i.key) }}
        </RouterLink>
      </nav>
      <div class="side-foot">
        <div class="who">
          <span class="avatar" aria-hidden="true">{{ initials }}</span>
          <div>
            <strong>{{ auth.user?.name }}</strong>
            <span>{{ auth.user ? t(`role${auth.user.role}`) : '' }} · {{ auth.user?.email }}</span>
          </div>
        </div>
        <div class="row">
          <LangSwitch />
          <button type="button" class="link muted" @click="logout">{{ t('logout') }}</button>
        </div>
      </div>
    </aside>

    <div>
      <header class="mobile-top">
        <BrandMark :sub="auth.user?.workshopName" />
        <div class="row" style="display: flex; gap: 10px; align-items: center">
          <LangSwitch />
          <button type="button" class="link muted" @click="logout">{{ t('logout') }}</button>
        </div>
      </header>
      <main class="main">
        <RouterView :key="route.fullPath" />
      </main>
    </div>
  </div>

  <div v-if="toast" class="toast" :class="{ bad: toast.bad }" role="status">{{ toast.text }}</div>
</template>
