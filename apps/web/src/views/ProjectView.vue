<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import { optimize, toCsv, type CsvRow, type Strategy } from '@sawline/optimizer';
import ImportDialog from '../components/ImportDialog.vue';
import PartsTable from '../components/PartsTable.vue';
import { api } from '../lib/api';
import { fail, notify } from '../lib/toast';
import { newKey } from '../lib/util';
import type { EditablePart, Material, Plan, Project } from '../lib/types';
import { num, pct, t } from '../i18n';

const props = defineProps<{ id: string }>();
const router = useRouter();

const project = ref<Project | null>(null);
const materials = ref<Material[]>([]);
const rows = ref<EditablePart[]>([]);
const saved = ref('');
const hovered = ref<string | null>(null);
const importMaterial = ref('');
const importer = ref<InstanceType<typeof ImportDialog> | null>(null);

// optimization job
const job = ref<{ status: Plan['status']; progress: number; error: string | null } | null>(null);
let poll: ReturnType<typeof setTimeout> | undefined;

const fields = (r: EditablePart) => ({
  materialId: r.materialId, label: r.label, width: r.width, height: r.height, quantity: r.quantity,
  keepGrain: r.keepGrain, edgeLong: r.edgeLong, edgeShort: r.edgeShort,
});
const snapshot = () => JSON.stringify(rows.value.map(fields));
const dirty = computed(() => snapshot() !== saved.value);
const locked = computed(() => project.value?.status === 'IN_PRODUCTION' || project.value?.status === 'DONE');
const latest = computed(() => project.value?.plans[0]);

onMounted(async () => {
  try {
    const [p, m] = await Promise.all([api.get<Project>(`/projects/${props.id}`), api.get<Material[]>('/materials')]);
    project.value = p;
    materials.value = m;
    rows.value = p.parts.map((x) => ({ ...x, key: x.id }));
    saved.value = snapshot();
    importMaterial.value = m[0]?.id ?? '';
    if (latest.value && (latest.value.status === 'QUEUED' || latest.value.status === 'RUNNING')) follow(latest.value.id);
  } catch (e) {
    fail(e);
  }
});
onBeforeUnmount(() => clearTimeout(poll));
onBeforeRouteLeave(() => !dirty.value || window.confirm(t('unsaved')));

async function save() {
  try {
    // Saving new parts drops the old plan (it no longer matches); the API answers with the fresh project.
    const p = await api.put<Project>(`/projects/${props.id}/parts`, { parts: rows.value.map(fields) });
    project.value = p;
    rows.value = p.parts.map((x) => ({ ...x, key: x.id }));
    saved.value = snapshot();
    notify(t('savedOk'));
  } catch (e) {
    fail(e);
  }
}

async function run() {
  if (dirty.value) await save();
  if (dirty.value) return;
  try {
    const plan = await api.post<{ id: string }>(`/projects/${props.id}/plans`);
    follow(plan.id);
  } catch (e) {
    fail(e);
  }
}

/** The solver runs in a queue worker; poll until it settles, then open the plan. */
function follow(planId: string) {
  job.value = { status: 'QUEUED', progress: 0, error: null };
  const tick = async () => {
    try {
      const p = await api.get<Plan>(`/plans/${planId}`);
      job.value = { status: p.status, progress: p.progress, error: p.error };
      if (p.status === 'DONE') return router.push(`/plans/${planId}`);
      if (p.status === 'FAILED') return;
      poll = setTimeout(tick, 600);
    } catch (e) {
      fail(e);
      job.value = null;
    }
  };
  tick();
}

function onImport(csv: CsvRow[], mode: 'replace' | 'append') {
  const added = csv.map((r) => ({ ...r, key: newKey(), materialId: importMaterial.value, edgeLong: 0, edgeShort: 0 }));
  rows.value = mode === 'replace' ? added : [...rows.value, ...added];
}

function exportCsv() {
  const blob = new Blob([toCsv(rows.value)], { type: 'text/csv' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${project.value?.name ?? 'parts'}.csv` });
  a.click();
  URL.revokeObjectURL(a.href);
}

async function remove() {
  if (!window.confirm(t('confirmDelete'))) return;
  try {
    await api.del(`/projects/${props.id}`);
    saved.value = snapshot(); // nothing left to lose
    router.push('/projects');
  } catch (e) {
    fail(e);
  }
}

/**
 * Live estimate while typing: the same optimizer, in the browser, with a few strategies and new sheets only.
 * The authoritative plan (all strategies + offcut stock) runs on the server.
 */
const QUICK: Strategy[] = [
  { sort: 'area', fit: 'shortSide', split: 'shorterAxis' },
  { sort: 'longSide', fit: 'shortSide', split: 'maxArea' },
  { sort: 'height', fit: 'area', split: 'longerAxis' },
];
const estimate = ref<{ id: string; name: string; sheets: number; utilization: number; unplaced: number }[]>([]);
let debounce: ReturnType<typeof setTimeout> | undefined;
watch(
  [rows, materials],
  () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      estimate.value = materials.value.flatMap((m) => {
        const pieces = rows.value
          .filter((r) => r.materialId === m.id && r.width > 0 && r.height > 0 && r.quantity > 0)
          .map((r) => ({ id: r.key, label: r.label, width: r.width, height: r.height, quantity: r.quantity, keepGrain: m.hasGrain && r.keepGrain }));
        if (!pieces.length) return [];
        const plan = optimize(pieces, { width: m.sheetWidth, height: m.sheetHeight, kerf: m.kerf, trim: m.trim }, { strategies: QUICK });
        return [{ id: m.id, name: `${m.name} ${m.thicknessMm}`, sheets: plan.newSheets, utilization: plan.utilization, unplaced: plan.unplaced.length }];
      });
    }, 250);
  },
  { deep: true },
);
const totalPieces = computed(() => rows.value.reduce((s, r) => s + (r.quantity || 0), 0));
</script>

<template>
  <p v-if="!project" class="loading">…</p>
  <template v-else>
    <header class="page-head">
      <div>
        <RouterLink to="/projects" class="crumb">← {{ t('projectsTitle') }}</RouterLink>
        <h1>{{ project.name }}</h1>
        <p>{{ project.customer }} · <span class="pill" :class="project.status">{{ t(`status_${project.status}`) }}</span></p>
      </div>
      <div class="page-actions">
        <RouterLink v-if="latest?.status === 'DONE'" :to="`/plans/${latest.id}`" class="btn ghost">{{ t('lastPlan') }}</RouterLink>
        <button v-if="!locked" type="button" class="btn primary" :disabled="!rows.length || !!job && job.status !== 'FAILED'" @click="run">
          {{ latest ? t('reoptimize') : t('optimize') }}
        </button>
      </div>
    </header>

    <p v-if="locked" class="alert info">{{ t('inProductionLock') }}</p>

    <div v-if="job" class="panel job" role="status">
      <template v-if="job.status === 'FAILED'"><p class="alert">{{ t('failed', { e: job.error ?? '' }) }}</p></template>
      <template v-else>
        <span>{{ job.status === 'QUEUED' ? t('queued') : t('optimizing', { p: job.progress }) }}</span>
        <span class="progress"><i :style="{ width: `${Math.max(4, job.progress)}%` }"></i></span>
      </template>
    </div>

    <div class="grid-2 editor">
      <section class="panel">
        <div class="panel-head">
          <h2>{{ t('partsTitle') }} <span class="count">{{ totalPieces }}</span></h2>
          <div class="head-links">
            <span class="saved-note" :class="{ dirty }">{{ dirty ? t('unsaved') : t('savedOk') }}</span>
          </div>
        </div>
        <p v-if="!materials.length" class="alert">{{ t('noMaterials') }} <RouterLink to="/materials" class="link">{{ t('addMaterial') }}</RouterLink></p>
        <PartsTable v-model="rows" :materials="materials" :hovered-id="hovered" :readonly="locked" @hover="hovered = $event" />
        <div v-if="!locked" class="table-foot">
          <div class="import">
            <select v-model="importMaterial" :aria-label="t('material')">
              <option v-for="m in materials" :key="m.id" :value="m.id">{{ m.name }} {{ m.thicknessMm }}</option>
            </select>
            <button type="button" class="btn ghost sm" :disabled="!materials.length" @click="importer?.open()">{{ t('importCsv') }}</button>
            <button type="button" class="btn ghost sm" :disabled="!rows.length" @click="exportCsv">{{ t('exportCsv') }}</button>
          </div>
          <button type="button" class="btn primary sm" :disabled="!dirty" @click="save">{{ t('saveParts') }}</button>
        </div>
      </section>

      <aside class="stack side-col">
        <section class="panel">
          <div class="panel-head"><h2>{{ t('estimate') }}</h2></div>
          <p class="hint">{{ t('estimateHint') }}</p>
          <p v-if="!estimate.length" class="hint">{{ t('planEmpty') }}</p>
          <ul v-else class="est">
            <li v-for="e in estimate" :key="e.id">
              <span>{{ e.name }}</span>
              <span class="est-n"><b>{{ e.sheets }}</b> {{ t('line_sheets').toLowerCase() }}</span>
              <span class="est-u">{{ pct(e.utilization) }}</span>
              <span v-if="e.unplaced" class="est-bad">{{ t('tooBig') }} {{ num(e.unplaced) }}</span>
            </li>
          </ul>
        </section>
        <button v-if="!locked" type="button" class="link muted danger" @click="remove">{{ t('deleteProject') }}</button>
      </aside>
    </div>

    <ImportDialog ref="importer" @import="onImport" />
  </template>
</template>

<style scoped>
.page-head p { display: flex; align-items: center; gap: 8px; }
.alert.info { color: #FFE3A3; background: rgba(255, 209, 102, 0.08); border-color: rgba(255, 209, 102, 0.3); margin-bottom: 16px; }
.job { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 16px; margin-bottom: 16px; padding: 14px 18px; font-variant-numeric: tabular-nums; }
.job .alert { grid-column: 1 / -1; }
.editor { grid-template-columns: minmax(0, 2.2fr) minmax(260px, 1fr); }
.table-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; margin-top: 14px; }
.import { display: flex; gap: 8px; flex-wrap: wrap; }
.import select { width: auto; height: 34px; font-size: 13px; }
.side-col { position: sticky; top: 20px; }
.hint { margin: 0 0 12px; font-size: 13px; color: var(--muted); }
.est { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
.est li { display: grid; grid-template-columns: minmax(0, 1fr) auto 56px; gap: 4px 12px; align-items: baseline; padding: 9px 0; border-bottom: 1px solid var(--line-soft); font-variant-numeric: tabular-nums; }
.est li:last-child { border-bottom: 0; }
.est-n b { font-size: 18px; }
.est-n { color: var(--muted); font-size: 12.5px; }
.est-u { text-align: right; color: var(--ok); font-weight: 600; }
.est-bad { grid-column: 1 / -1; color: #FF8A8A; font-size: 12.5px; }
.danger { justify-self: start; }
.danger:hover { color: #FF8A8A; }
@media (max-width: 1100px) { .editor { grid-template-columns: 1fr; } .side-col { position: static; } }
</style>
