<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { api, auth } from '../lib/api';
import { fail, notify } from '../lib/toast';
import type { Material, Workshop } from '../lib/types';
import { money, num, t } from '../i18n';

type Draft = Omit<Material, 'id' | '_count'>;
const blank = (): Draft => ({ name: '', thicknessMm: 18, sheetWidth: 2750, sheetHeight: 1850, kerf: 3, trim: 10, hasGrain: false, pricePerSheet: 0 });

const materials = ref<Material[] | null>(null);
const workshop = ref<Workshop | null>(null);
const editing = ref<string | 'new' | null>(null);
const draft = ref<Draft>(blank());
const isOwner = computed(() => auth.user?.role === 'OWNER');

onMounted(async () => {
  try {
    [materials.value, workshop.value] = await Promise.all([api.get<Material[]>('/materials'), api.get<Workshop>('/workshop')]);
  } catch (e) {
    fail(e);
  }
});

function startEdit(m?: Material) {
  editing.value = m?.id ?? 'new';
  draft.value = m ? { name: m.name, thicknessMm: m.thicknessMm, sheetWidth: m.sheetWidth, sheetHeight: m.sheetHeight, kerf: m.kerf, trim: m.trim, hasGrain: m.hasGrain, pricePerSheet: m.pricePerSheet } : blank();
}

async function saveMaterial() {
  try {
    if (editing.value === 'new') {
      const m = await api.post<Material>('/materials', draft.value);
      materials.value = [...(materials.value ?? []), { ...m, _count: { offcuts: 0 } }];
    } else {
      const m = await api.patch<Material>(`/materials/${editing.value}`, draft.value);
      materials.value = (materials.value ?? []).map((x) => (x.id === m.id ? { ...x, ...m } : x));
    }
    editing.value = null;
    notify(t('saved'));
  } catch (e) {
    fail(e);
  }
}

async function archive(m: Material) {
  try {
    await api.del(`/materials/${m.id}`);
    materials.value = (materials.value ?? []).filter((x) => x.id !== m.id);
  } catch (e) {
    fail(e);
  }
}

async function saveWorkshop() {
  if (!workshop.value) return;
  const { currency, edgeBandingPerMeter, cuttingPerMeter, minOffcutWidth, minOffcutHeight } = workshop.value;
  try {
    workshop.value = await api.patch<Workshop>('/workshop', { currency: currency.toUpperCase(), edgeBandingPerMeter, cuttingPerMeter, minOffcutWidth, minOffcutHeight });
    notify(t('saved'));
  } catch (e) {
    fail(e);
  }
}
</script>

<template>
  <header class="page-head">
    <div>
      <h1>{{ t('materialsTitle') }}</h1>
      <p>{{ t('materialsIntro') }}</p>
    </div>
    <button v-if="isOwner && editing === null" type="button" class="btn primary" @click="startEdit()">{{ t('addMaterial') }}</button>
  </header>

  <div class="stack">
    <form v-if="editing" class="panel" @submit.prevent="saveMaterial">
      <div class="panel-head"><h2>{{ editing === 'new' ? t('addMaterial') : t('editMaterial') }}</h2></div>
      <div class="inline-form">
        <label class="wide">{{ t('materialName') }}<input v-model.trim="draft.name" required minlength="2" maxlength="60" /></label>
        <label>{{ t('thickness') }}<input v-model.number="draft.thicknessMm" type="number" min="1" max="100" required /></label>
        <label>{{ t('width') }}<input v-model.number="draft.sheetWidth" type="number" min="100" max="6000" required /></label>
        <label>{{ t('height') }}<input v-model.number="draft.sheetHeight" type="number" min="100" max="6000" required /></label>
        <label>{{ t('kerf') }}<input v-model.number="draft.kerf" type="number" min="0" max="20" step="0.1" required /></label>
        <label>{{ t('trim') }}<input v-model.number="draft.trim" type="number" min="0" max="100" required /></label>
        <label>{{ t('pricePerSheet') }}<input v-model.number="draft.pricePerSheet" type="number" min="0" step="0.01" required /></label>
        <label class="check"><input v-model="draft.hasGrain" type="checkbox" />{{ t('grain') }}</label>
      </div>
      <div class="page-actions end">
        <button type="button" class="btn ghost" @click="editing = null">{{ t('cancel') }}</button>
        <button class="btn primary">{{ t('save') }}</button>
      </div>
    </form>

    <section class="panel">
      <p v-if="!materials" class="loading">…</p>
      <div v-else class="table-wrap">
        <table class="list">
          <thead>
            <tr>
              <th>{{ t('materialName') }}</th>
              <th class="num">{{ t('sheetSize') }}</th>
              <th class="num">{{ t('kerf') }}</th>
              <th class="num">{{ t('trim') }}</th>
              <th class="num">{{ t('pricePerSheet') }}</th>
              <th class="num">{{ t('navOffcuts') }}</th>
              <th v-if="isOwner"></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in materials" :key="m.id">
              <td>
                <strong>{{ m.name }}</strong> <span class="thick">{{ m.thicknessMm }} {{ t('mm') }}</span>
                <span v-if="m.hasGrain" class="sub">{{ t('grain') }}</span>
              </td>
              <td class="num">{{ num(m.sheetWidth) }} × {{ num(m.sheetHeight) }}</td>
              <td class="num">{{ m.kerf }}</td>
              <td class="num">{{ m.trim }}</td>
              <td class="num">{{ workshop ? money(m.pricePerSheet, workshop.currency) : m.pricePerSheet }}</td>
              <td class="num"><RouterLink :to="{ path: '/offcuts', query: { material: m.id } }" class="link">{{ m._count?.offcuts ?? 0 }}</RouterLink></td>
              <td v-if="isOwner" class="num actions">
                <button type="button" class="link" @click="startEdit(m)">{{ t('edit') }}</button>
                <button type="button" class="link muted" @click="archive(m)">{{ t('archive') }}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <form v-if="isOwner && workshop" class="panel" @submit.prevent="saveWorkshop">
      <div class="panel-head"><h2>{{ t('settingsTitle') }}</h2></div>
      <div class="inline-form">
        <label>{{ t('currency') }}<input v-model.trim="workshop.currency" maxlength="3" pattern="[A-Za-z]{3}" required /></label>
        <label>{{ t('bandingPerM') }}<input v-model.number="workshop.edgeBandingPerMeter" type="number" min="0" step="0.01" /></label>
        <label>{{ t('cuttingPerM') }}<input v-model.number="workshop.cuttingPerMeter" type="number" min="0" step="0.01" /></label>
        <label>{{ t('minOffcut') }} · {{ t('width') }}<input v-model.number="workshop.minOffcutWidth" type="number" min="50" max="3000" /></label>
        <label>{{ t('minOffcut') }} · {{ t('height') }}<input v-model.number="workshop.minOffcutHeight" type="number" min="50" max="3000" /></label>
        <button class="btn primary">{{ t('save') }}</button>
      </div>
      <p class="hint">{{ t('minOffcutHint') }}</p>
    </form>
  </div>
</template>

<style scoped>
.table-wrap { overflow-x: auto; }
.list { min-width: 720px; }
.thick { color: var(--muted); font-size: 13px; }
.actions { white-space: nowrap; }
.actions .link + .link { margin-left: 14px; }
.wide { grid-column: span 2; }
.end { justify-content: flex-end; margin-top: 16px; }
.hint { margin: 10px 0 0; font-size: 13px; color: var(--muted); }
@media (max-width: 560px) { .wide { grid-column: auto; } }
</style>
