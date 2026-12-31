<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../lib/api';
import { fail } from '../lib/toast';
import { fmtDate } from '../lib/util';
import type { Material, Offcut } from '../lib/types';
import { locale, num, t } from '../i18n';

const route = useRoute();
const offcuts = ref<Offcut[] | null>(null);
const materials = ref<Material[]>([]);
const filter = ref(typeof route.query.material === 'string' ? route.query.material : '');
const adding = ref(false);
const form = ref({ materialId: '', width: 1000, height: 500 });

onMounted(async () => {
  try {
    [offcuts.value, materials.value] = await Promise.all([api.get<Offcut[]>('/offcuts'), api.get<Material[]>('/materials')]);
    form.value.materialId = filter.value || materials.value[0]?.id || '';
  } catch (e) {
    fail(e);
  }
});

const shown = computed(() => (offcuts.value ?? []).filter((o) => !filter.value || o.materialId === filter.value));
const area = computed(() => shown.value.reduce((s, o) => s + o.width * o.height, 0) / 1e6);
const sheetOf = (id: string) => materials.value.find((m) => m.id === id);

/** Thumbnail: the offcut drawn to scale inside its material's full sheet, so size is obvious at a glance. */
function thumb(o: Offcut) {
  const m = sheetOf(o.materialId);
  const W = m?.sheetWidth ?? Math.max(o.width, o.height);
  const H = m?.sheetHeight ?? Math.min(o.width, o.height);
  return { W, H, w: Math.min(o.width, W), h: Math.min(o.height, H) };
}

async function add() {
  try {
    const o = await api.post<Offcut>('/offcuts', form.value);
    offcuts.value = [o, ...(offcuts.value ?? [])];
    adding.value = false;
  } catch (e) {
    fail(e);
  }
}

async function discard(o: Offcut) {
  try {
    await api.del(`/offcuts/${o.id}`);
    offcuts.value = (offcuts.value ?? []).filter((x) => x.id !== o.id);
  } catch (e) {
    fail(e);
  }
}
</script>

<template>
  <header class="page-head">
    <div>
      <h1>{{ t('offcutsTitle') }}</h1>
      <p>{{ t('offcutsIntro') }}</p>
    </div>
    <button v-if="!adding" type="button" class="btn primary" :disabled="!materials.length" @click="adding = true">{{ t('addOffcut') }}</button>
  </header>

  <div class="stack">
    <form v-if="adding" class="panel" @submit.prevent="add">
      <div class="inline-form">
        <label>{{ t('material') }}
          <select v-model="form.materialId" required>
            <option v-for="m in materials" :key="m.id" :value="m.id">{{ m.name }} {{ m.thicknessMm }}</option>
          </select>
        </label>
        <label>{{ t('width') }}<input v-model.number="form.width" type="number" min="10" max="6000" required /></label>
        <label>{{ t('height') }}<input v-model.number="form.height" type="number" min="10" max="6000" required /></label>
        <div class="page-actions">
          <button type="button" class="btn ghost" @click="adding = false">{{ t('cancel') }}</button>
          <button class="btn primary">{{ t('save') }}</button>
        </div>
      </div>
    </form>

    <div class="bar-row">
      <select v-model="filter" :aria-label="t('material')" class="filter">
        <option value="">{{ t('navMaterials') }}</option>
        <option v-for="m in materials" :key="m.id" :value="m.id">{{ m.name }} {{ m.thicknessMm }}</option>
      </select>
      <span class="saved-note">{{ t('totalArea', { n: shown.length, m: num(area, 2) }) }}</span>
    </div>

    <p v-if="!offcuts" class="loading">…</p>
    <p v-else-if="!shown.length" class="panel empty-note">{{ t('emptyOffcuts') }}</p>
    <ul v-else class="cards">
      <li v-for="o in shown" :key="o.id" class="panel card">
        <svg class="thumb" :viewBox="`0 0 ${thumb(o).W} ${thumb(o).H}`" aria-hidden="true">
          <rect :width="thumb(o).W" :height="thumb(o).H" class="ghost" />
          <rect :width="thumb(o).w" :height="thumb(o).h" class="piece" />
        </svg>
        <div class="info">
          <strong>{{ num(o.width) }} × {{ num(o.height) }}</strong>
          <span>{{ o.material.name }} {{ o.material.thicknessMm }} {{ t('mm') }}</span>
          <small>
            <RouterLink v-if="o.producedBy" :to="`/projects/${o.producedBy.projectId}`">{{ t('fromProject') }}</RouterLink>
            <template v-else>{{ t('manual') }}</template>
            · {{ fmtDate(o.createdAt, locale()) }}
          </small>
        </div>
        <button type="button" class="link muted" @click="discard(o)">{{ t('discard') }}</button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.bar-row { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.filter { width: auto; min-width: 200px; }
.empty-note { color: var(--muted); text-align: center; padding: 36px; margin: 0; }
.cards { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
.card { display: grid; grid-template-columns: 92px minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 14px 16px; }
.thumb { width: 92px; height: auto; display: block; }
.thumb .ghost { fill: none; stroke: var(--line-strong); stroke-width: 18; stroke-dasharray: 60 40; }
.thumb .piece { fill: #D9B07A; }
.info { min-width: 0; display: grid; gap: 1px; }
.info strong { font-size: 16px; font-variant-numeric: tabular-nums; }
.info span { color: var(--text-2); font-size: 13px; }
.info small { color: var(--muted); font-size: 12px; }
.info small a { color: var(--accent-2); }
</style>
