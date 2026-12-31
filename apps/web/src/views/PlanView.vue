<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import CutSequence from '../components/CutSequence.vue';
import SheetCanvas from '../components/SheetCanvas.vue';
import { api, auth } from '../lib/api';
import { fail } from '../lib/toast';
import type { Plan } from '../lib/types';
import { money, num, pct, t } from '../i18n';

const props = defineProps<{ id: string }>();

interface PieceRow { code: string; materialId: string; sheetIndex: number; slot: number; cutAt: string | null }

const plan = ref<Plan | null>(null);
const pieces = ref<PieceRow[]>([]);
const mat = ref(0);
const sheetIdx = ref(0);
const step = ref<number | null>(null);
const hovered = ref<string | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;

async function load() {
  try {
    plan.value = await api.get<Plan>(`/plans/${props.id}`);
    if (plan.value.status === 'DONE') pieces.value = await api.get<PieceRow[]>(`/plans/${props.id}/pieces`);
    // Keep polling while solving, and slowly while the shop floor is cutting, so the drawing stays live.
    const p = plan.value;
    const live = p.status === 'QUEUED' || p.status === 'RUNNING';
    const cutting = p.status === 'DONE' && p.production.cut < p.production.total;
    if (live || cutting) timer = setTimeout(load, live ? 700 : 5000);
  } catch (e) {
    fail(e);
  }
}
onMounted(load);
onBeforeUnmount(() => clearTimeout(timer));

const result = computed(() => plan.value?.result ?? null);
const current = computed(() => result.value?.materials[mat.value] ?? null);
const layout = computed(() => current.value?.plan.sheets[sheetIdx.value] ?? null);
const currency = computed(() => result.value?.currency ?? 'USD');

// Which pieces of the visible sheet are already cut (by placement slot).
const cutSlots = computed(() => {
  const m = current.value;
  if (!m) return new Set<number>();
  return new Set(pieces.value.filter((p) => p.cutAt && p.materialId === m.materialId && p.sheetIndex === sheetIdx.value).map((p) => p.slot));
});
const sheetDone = (i: number) => {
  const m = current.value;
  if (!m) return false;
  const all = pieces.value.filter((p) => p.materialId === m.materialId && p.sheetIndex === i);
  return all.length > 0 && all.every((p) => p.cutAt);
};

watch(mat, () => (sheetIdx.value = 0));
watch([mat, sheetIdx], () => (step.value = null));

const open = (file: string) => api.open(`/plans/${props.id}/${file}`).catch(fail);
const isOwner = computed(() => auth.user?.role === 'OWNER');
</script>

<template>
  <p v-if="!plan" class="loading">…</p>
  <template v-else>
    <header class="page-head">
      <div>
        <RouterLink v-if="isOwner" :to="`/projects/${plan.project.id}`" class="crumb">← {{ plan.project.name }}</RouterLink>
        <h1>{{ plan.project.name }}</h1>
        <p>{{ plan.project.customer }} · <span class="pill" :class="plan.project.status">{{ t(`status_${plan.project.status}`) }}</span></p>
      </div>
      <div v-if="plan.status === 'DONE'" class="page-actions">
        <button type="button" class="btn ghost" @click="open('labels.pdf')">{{ t('labelsPdf') }}</button>
        <button type="button" class="btn primary" @click="open('cutting-plan.pdf')">{{ t('cuttingPlanPdf') }}</button>
      </div>
    </header>

    <div v-if="plan.status === 'QUEUED' || plan.status === 'RUNNING'" class="panel job" role="status">
      <span>{{ plan.status === 'QUEUED' ? t('queued') : t('optimizing', { p: plan.progress }) }}</span>
      <span class="progress"><i :style="{ width: `${Math.max(4, plan.progress)}%` }"></i></span>
    </div>
    <p v-else-if="plan.status === 'FAILED'" class="alert">{{ t('failed', { e: plan.error ?? '' }) }}</p>

    <div v-else-if="result" class="stack">
      <dl class="kpis six">
        <div><dt>{{ t('newSheets') }}</dt><dd>{{ result.totals.newSheets }}</dd></div>
        <div><dt>{{ t('stockSheets') }}</dt><dd>{{ result.totals.stockSheets }}</dd></div>
        <div>
          <dt>{{ t('yield') }}</dt><dd>{{ pct(result.totals.utilization) }}</dd>
          <span class="bar"><i :style="{ width: `${result.totals.utilization * 100}%` }"></i></span>
        </div>
        <div><dt>{{ t('cuts') }}</dt><dd>{{ num(result.totals.cutLength / 1000, 1) }} <small class="unit">{{ t('m') }}</small></dd></div>
        <div><dt>{{ t('cost') }}</dt><dd>{{ money(result.totals.cost, currency) }}</dd></div>
        <div class="save"><dt>{{ t('savings') }}</dt><dd>{{ money(result.totals.savings, currency) }}</dd></div>
      </dl>

      <section class="panel prod">
        <span><strong>{{ t('production') }}</strong> · {{ t('piecesCut', { c: plan.production.cut, t: plan.production.total }) }}</span>
        <span class="progress" :class="{ ok: plan.production.cut === plan.production.total }"><i :style="{ width: `${(plan.production.cut / Math.max(1, plan.production.total)) * 100}%` }"></i></span>
        <RouterLink to="/shop" class="link">{{ t('navShop') }}</RouterLink>
      </section>

      <div class="mat-tabs" role="tablist" :aria-label="t('material')">
        <button v-for="(m, i) in result.materials" :key="m.materialId" type="button" role="tab" :aria-selected="mat === i" @click="mat = i">
          <strong>{{ m.name }} {{ m.thicknessMm }}</strong>
          <span>{{ m.plan.newSheets }} + {{ m.plan.stockUsed.length }} · {{ pct(m.plan.utilization) }}</span>
        </button>
      </div>

      <div v-if="current && layout" class="grid-2 board">
        <section class="panel">
          <div class="panel-head">
            <h2>{{ t('layout') }}</h2>
            <div class="tabs" role="tablist">
              <button
                v-for="(s, i) in current.plan.sheets" :key="i" type="button" role="tab" :aria-selected="sheetIdx === i"
                :class="{ stock: s.source.type === 'stock', done: sheetDone(i) }" :title="s.source.type === 'stock' ? t('offcutSheet') : ''" @click="sheetIdx = i"
              >{{ i + 1 }}</button>
            </div>
          </div>
          <p v-if="current.plan.unplaced.length" class="alert">
            {{ t('tooBig') }} {{ current.plan.unplaced.map((u) => `${u.label} ${u.width}×${u.height}`).join(', ') }}
          </p>
          <div class="canvas-wrap">
            <SheetCanvas :layout="layout" :index="sheetIdx" :hovered-id="hovered" :step="step" :cut="cutSlots" @hover="hovered = $event" />
          </div>
          <p class="sheet-meta">
            <span>
              {{ t('sheetN', { n: sheetIdx + 1 }) }} · {{ layout.width }} × {{ layout.height }} {{ t('mm') }}
              <b v-if="layout.source.type === 'stock'" class="tag">{{ t('offcutSheet') }}</b>
            </span>
            <span>{{ pct(layout.usedArea / (layout.width * layout.height)) }}</span>
          </p>
        </section>

        <div class="stack">
          <section class="panel">
            <div class="panel-head"><h2>{{ t('sequence') }}</h2></div>
            <CutSequence v-model="step" :layout="layout" />
          </section>

          <section class="panel">
            <div class="panel-head"><h2>{{ t('quote') }}</h2><span class="saved-note">{{ current.name }} {{ current.thicknessMm }}</span></div>
            <table class="quote">
              <tbody>
                <tr v-for="l in current.quote.lines" :key="l.key">
                  <th>{{ t(`line_${l.key}`) }}<small>{{ l.key === 'sheets' ? num(l.quantity) : `${num(l.quantity, 1)} ${t('m')}` }}</small></th>
                  <td>{{ money(l.amount, currency) }}</td>
                </tr>
              </tbody>
              <tfoot><tr><th>{{ t('total') }}</th><td>{{ money(current.quote.total, currency) }}</td></tr></tfoot>
            </table>
            <p class="foot">
              <span v-if="current.savings > 0" class="ok">{{ t('savings') }}: {{ money(current.savings, currency) }}</span>
              <span v-if="current.offcutsProduced">{{ t('offcutsProduced', { n: current.offcutsProduced }) }}</span>
              <span>{{ t('solvedIn', { n: current.plan.strategiesTried, ms: num(current.plan.solveMs) }) }}</span>
            </p>
          </section>
        </div>
      </div>
    </div>
  </template>
</template>

<style scoped>
.page-head p { display: flex; align-items: center; gap: 8px; }
.job { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 16px; padding: 14px 18px; font-variant-numeric: tabular-nums; }
.kpis.six { grid-template-columns: repeat(6, minmax(0, 1fr)); }
.kpis dd { font-size: 23px; }
.kpis .unit { display: inline; font-size: 14px; }
.kpis .save dd { color: var(--ok); }
.prod { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 18px; padding: 14px 18px; font-variant-numeric: tabular-nums; color: var(--text-2); }
.prod strong { color: var(--text); }
.mat-tabs { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; }
.mat-tabs button { flex: none; text-align: left; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 10px 14px; color: var(--text); cursor: pointer; font-family: var(--sans); }
.mat-tabs button:hover { border-color: var(--line-strong); }
.mat-tabs button[aria-selected="true"] { border-color: var(--accent); background: rgba(108, 151, 255, 0.08); }
.mat-tabs strong { display: block; font-size: 14px; }
.mat-tabs span { display: block; font-size: 12.5px; color: var(--muted); font-variant-numeric: tabular-nums; }
.board { grid-template-columns: minmax(0, 1.6fr) minmax(300px, 1fr); }
.tabs { flex-wrap: wrap; }
.tabs button.stock { border-style: dashed; }
.tabs button.done:not([aria-selected="true"]) { color: var(--ok); border-color: rgba(61, 214, 140, 0.5); }
.tag { margin-left: 6px; font-size: 11.5px; font-weight: 600; color: #FFD166; background: rgba(255, 209, 102, 0.1); padding: 1px 7px; border-radius: 999px; }
.foot { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 14px 0 0; font-size: 12.5px; color: var(--muted); }
.foot .ok { color: var(--ok); font-weight: 600; }
@media (max-width: 1280px) { .kpis.six { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 1100px) { .board { grid-template-columns: 1fr; } }
@media (max-width: 560px) { .kpis.six { grid-template-columns: repeat(2, minmax(0, 1fr)); } .prod { grid-template-columns: 1fr; gap: 8px; } }
</style>
