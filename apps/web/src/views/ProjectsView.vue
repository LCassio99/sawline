<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../lib/api';
import { fail } from '../lib/toast';
import { fmtDate } from '../lib/util';
import type { ProjectListItem, ProjectStatus } from '../lib/types';
import { locale, t } from '../i18n';

const router = useRouter();
const projects = ref<ProjectListItem[] | null>(null);
const filter = ref<ProjectStatus | 'ALL'>('ALL');
const creating = ref(false);
const form = ref({ name: '', customer: '' });

onMounted(async () => {
  try {
    projects.value = await api.get<ProjectListItem[]>('/projects');
  } catch (e) {
    fail(e);
  }
});

const shown = computed(() => (projects.value ?? []).filter((p) => filter.value === 'ALL' || p.status === filter.value));
const FILTERS: (ProjectStatus | 'ALL')[] = ['ALL', 'DRAFT', 'QUOTED', 'IN_PRODUCTION', 'DONE'];
const countOf = (f: ProjectStatus | 'ALL') => (projects.value ?? []).filter((p) => f === 'ALL' || p.status === f).length;

async function create() {
  try {
    const p = await api.post<{ id: string }>('/projects', form.value);
    router.push(`/projects/${p.id}`);
  } catch (e) {
    fail(e);
  }
}
</script>

<template>
  <header class="page-head">
    <div><h1>{{ t('projectsTitle') }}</h1></div>
    <button v-if="!creating" type="button" class="btn primary" @click="creating = true">{{ t('newProject') }}</button>
  </header>

  <form v-if="creating" class="panel create" @submit.prevent="create">
    <div class="inline-form">
      <label>{{ t('projectName') }}<input v-model.trim="form.name" required minlength="2" maxlength="100" autofocus /></label>
      <label>{{ t('customer') }}<input v-model.trim="form.customer" required minlength="2" maxlength="100" /></label>
      <div class="page-actions">
        <button type="button" class="btn ghost" @click="creating = false">{{ t('cancel') }}</button>
        <button class="btn primary">{{ t('create') }}</button>
      </div>
    </div>
  </form>

  <div class="filters" role="tablist">
    <button v-for="f in FILTERS" :key="f" type="button" role="tab" class="chip-btn" :aria-selected="filter === f" @click="filter = f">
      {{ f === 'ALL' ? t('navProjects') : t(`status_${f}`) }} <b>{{ countOf(f) }}</b>
    </button>
  </div>

  <section class="panel">
    <p v-if="!projects" class="loading">…</p>
    <p v-else-if="!projects.length" class="loading">{{ t('emptyProjects') }}</p>
    <div v-else class="table-wrap">
      <table class="list">
        <thead>
          <tr>
            <th>{{ t('projectName') }}</th>
            <th>{{ t('status') }}</th>
            <th class="num">{{ t('parts') }}</th>
            <th>{{ t('lastPlan') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in shown" :key="p.id">
            <td><RouterLink :to="`/projects/${p.id}`" class="row-link">{{ p.name }}<span class="sub">{{ p.customer }}</span></RouterLink></td>
            <td><span class="pill" :class="p.status">{{ t(`status_${p.status}`) }}</span></td>
            <td class="num">{{ p._count.parts }}</td>
            <td>
              <RouterLink v-if="p.plans[0]?.status === 'DONE'" :to="`/plans/${p.plans[0].id}`" class="link">{{ fmtDate(p.plans[0].createdAt, locale()) }}</RouterLink>
              <span v-else class="sub">—</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.create { margin-bottom: 16px; }
.filters { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
.filters .chip-btn[aria-selected="true"] { background: var(--accent); color: #0B1324; border-color: var(--accent); }
.filters b { margin-left: 4px; font-variant-numeric: tabular-nums; opacity: 0.8; }
.table-wrap { overflow-x: auto; }
.list { min-width: 560px; }
</style>
