<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { api } from '../lib/api';
import { fail } from '../lib/toast';
import type { Dashboard, ProjectStatus, Workshop } from '../lib/types';
import { money, num, pct, t } from '../i18n';

const data = ref<Dashboard | null>(null);
const workshop = ref<Workshop | null>(null);

onMounted(async () => {
  try {
    [data.value, workshop.value] = await Promise.all([api.get<Dashboard>('/dashboard'), api.get<Workshop>('/workshop')]);
  } catch (e) {
    fail(e);
  }
});

const STAGES: ProjectStatus[] = ['DRAFT', 'QUOTED', 'IN_PRODUCTION', 'DONE'];
const active = computed(() => (data.value ? (data.value.projects.QUOTED ?? 0) + (data.value.projects.IN_PRODUCTION ?? 0) : 0));
</script>

<template>
  <header class="page-head">
    <div>
      <h1>{{ t('dashTitle') }}</h1>
    </div>
    <div class="page-actions">
      <RouterLink to="/shop" class="btn ghost">{{ t('navShop') }}</RouterLink>
      <RouterLink to="/projects" class="btn primary">{{ t('newProject') }}</RouterLink>
    </div>
  </header>

  <p v-if="!data" class="loading">…</p>
  <div v-else class="stack">
    <dl class="kpis">
      <div>
        <dt>{{ t('activeProjects') }}</dt>
        <dd>{{ active }}</dd>
        <small>{{ t('status_IN_PRODUCTION') }}: {{ data.projects.IN_PRODUCTION ?? 0 }}</small>
      </div>
      <div>
        <dt>{{ t('piecesWeek') }}</dt>
        <dd>{{ num(data.piecesCutThisWeek) }}</dd>
      </div>
      <div>
        <dt>{{ t('savings30') }}</dt>
        <dd>{{ workshop ? money(data.last30Days.savings, workshop.currency) : '—' }}</dd>
        <small>{{ t('sheets30') }}: {{ data.last30Days.newSheets }}</small>
      </div>
      <div>
        <dt>{{ t('yield30') }}</dt>
        <dd>{{ data.last30Days.plans ? pct(data.last30Days.utilization) : '—' }}</dd>
        <span class="bar"><i :style="{ width: `${data.last30Days.utilization * 100}%` }"></i></span>
      </div>
    </dl>

    <div class="grid-2">
      <section class="panel">
        <div class="panel-head"><h2>{{ t('inProduction') }}</h2></div>
        <p v-if="!data.inProduction.length" class="muted-line">{{ t('noneInProduction') }}</p>
        <ul v-else class="jobs">
          <li v-for="j in data.inProduction" :key="j.id">
            <RouterLink :to="`/plans/${j.planId}`" class="job">
              <span class="job-name"><strong>{{ j.name }}</strong><small>{{ j.customer }}</small></span>
              <span class="job-progress">
                <span class="progress" :class="{ ok: j.cut === j.total }"><i :style="{ width: `${(j.cut / j.total) * 100}%` }"></i></span>
                <small>{{ t('piecesCut', { c: j.cut, t: j.total }) }}</small>
              </span>
            </RouterLink>
          </li>
        </ul>
      </section>

      <div class="stack">
        <section class="panel">
          <div class="panel-head"><h2>{{ t('navProjects') }}</h2></div>
          <!-- The pipeline as one bar: where the work is sitting right now -->
          <div class="pipeline" role="img" :aria-label="STAGES.map((s) => `${t(`status_${s}`)}: ${data?.projects[s] ?? 0}`).join(', ')">
            <i v-for="s in STAGES" :key="s" :class="s" :style="{ flexGrow: data.projects[s] ?? 0 }"></i>
          </div>
          <ul class="legend">
            <li v-for="s in STAGES" :key="s"><span class="pill" :class="s">{{ t(`status_${s}`) }}</span><b>{{ data.projects[s] ?? 0 }}</b></li>
          </ul>
        </section>

        <RouterLink to="/offcuts" class="panel stock">
          <span>
            <h2>{{ t('offcutsStock') }}</h2>
            <small>{{ t('totalArea', { n: data.offcutsInStock.count, m: num(data.offcutsInStock.areaM2, 2) }) }}</small>
          </span>
          <b>{{ data.offcutsInStock.count }}</b>
        </RouterLink>
      </div>
    </div>
  </div>
</template>

<style scoped>
.muted-line { color: var(--muted); margin: 8px 0; }
.jobs { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.job { display: grid; grid-template-columns: minmax(0, 1fr) minmax(140px, 220px); gap: 16px; align-items: center; padding: 12px; margin: 0 -12px; border-radius: 10px; color: var(--text); text-decoration: none; }
.job:hover { background: var(--surface-2); }
.job-name strong, .job-name small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.job-name small, .job-progress small { color: var(--muted); font-size: 12.5px; }
.job-progress { display: grid; gap: 6px; font-variant-numeric: tabular-nums; }
.pipeline { display: flex; gap: 3px; height: 12px; border-radius: 6px; overflow: hidden; background: var(--line); }
.pipeline i { flex-basis: 0; min-width: 0; }
.pipeline .DRAFT { background: #4A5672; }
.pipeline .QUOTED { background: var(--accent); }
.pipeline .IN_PRODUCTION { background: #FFD166; }
.pipeline .DONE { background: var(--ok); }
.legend { list-style: none; margin: 14px 0 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 10px 16px; }
.legend li { display: flex; justify-content: space-between; align-items: center; }
.legend b { font-variant-numeric: tabular-nums; }
.stock { display: flex; justify-content: space-between; align-items: center; color: var(--text); text-decoration: none; }
.stock:hover { border-color: var(--line-strong); }
.stock h2 { margin: 0 0 2px; }
.stock small { color: var(--muted); }
.stock b { font-size: 30px; font-weight: 650; letter-spacing: -0.02em; }
@media (max-width: 560px) { .job { grid-template-columns: 1fr; gap: 8px; } }
</style>
