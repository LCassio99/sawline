<script setup lang="ts">
import { nextTick, ref } from 'vue';
import type { EditablePart, Material } from '../lib/types';
import { t } from '../i18n';
import { newKey } from '../lib/util';


const rows = defineModel<EditablePart[]>({ required: true });
const props = defineProps<{ materials: Material[]; hoveredId: string | null; readonly?: boolean }>();
const emit = defineEmits<{ hover: [id: string | null] }>();

const table = ref<HTMLTableElement | null>(null);

async function addRow() {
  const last = rows.value[rows.value.length - 1];
  rows.value.push({
    key: newKey(), materialId: last?.materialId ?? props.materials[0]?.id ?? '', label: `${t('partName')} ${rows.value.length + 1}`,
    width: 500, height: 300, quantity: 1, keepGrain: false, edgeLong: 0, edgeShort: 0,
  });
  await nextTick();
  table.value?.querySelector<HTMLInputElement>('tbody tr:last-child input')?.select();
}

const remove = (key: string) => (rows.value = rows.value.filter((r) => r.key !== key));
const onEnter = (i: number) => i === rows.value.length - 1 && addRow();
const grainAllowed = (materialId: string) => props.materials.find((m) => m.id === materialId)?.hasGrain ?? true;
</script>

<template>
  <div class="table-wrap">
    <table ref="table" class="parts">
      <thead>
        <tr>
          <th>{{ t('material') }}</th>
          <th>{{ t('partName') }}</th>
          <th class="num">{{ t('width') }}</th>
          <th class="num">{{ t('height') }}</th>
          <th class="num">{{ t('qty') }}</th>
          <th class="c">{{ t('grain') }}</th>
          <th class="c" :title="t('edges')">{{ t('edgeLong') }}</th>
          <th class="c" :title="t('edges')">{{ t('edgeShort') }}</th>
          <th><span class="sr">{{ t('removePart', { name: '' }) }}</span></th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(r, i) in rows" :key="r.key" :class="{ hot: r.id && hoveredId === r.id }"
          @mouseenter="emit('hover', r.id ?? null)" @mouseleave="emit('hover', null)"
        >
          <td class="mat">
            <select v-model="r.materialId" :aria-label="t('material')" :disabled="readonly">
              <option disabled value="">{{ t('chooseMaterial') }}</option>
              <option v-for="m in materials" :key="m.id" :value="m.id">{{ m.name }} {{ m.thicknessMm }}</option>
            </select>
          </td>
          <td class="name"><input v-model.trim="r.label" maxlength="60" :aria-label="t('partName')" :disabled="readonly" @keydown.enter="onEnter(i)" /></td>
          <td class="num"><input v-model.number="r.width" type="number" min="1" inputmode="numeric" :aria-label="t('width')" :disabled="readonly" @keydown.enter="onEnter(i)" /></td>
          <td class="num"><input v-model.number="r.height" type="number" min="1" inputmode="numeric" :aria-label="t('height')" :disabled="readonly" @keydown.enter="onEnter(i)" /></td>
          <td class="num qty"><input v-model.number="r.quantity" type="number" min="1" inputmode="numeric" :aria-label="t('qty')" :disabled="readonly" @keydown.enter="onEnter(i)" /></td>
          <td class="c"><input v-model="r.keepGrain" type="checkbox" :aria-label="t('grain')" :disabled="readonly || !grainAllowed(r.materialId)" /></td>
          <td class="c"><select v-model.number="r.edgeLong" :aria-label="`${t('edges')} ${t('edgeLong')}`" :disabled="readonly"><option :value="0">0</option><option :value="1">1</option><option :value="2">2</option></select></td>
          <td class="c"><select v-model.number="r.edgeShort" :aria-label="`${t('edges')} ${t('edgeShort')}`" :disabled="readonly"><option :value="0">0</option><option :value="1">1</option><option :value="2">2</option></select></td>
          <td>
            <button v-if="!readonly" type="button" class="icon-btn" :aria-label="t('removePart', { name: r.label })" @click="remove(r.key)">
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" fill="none" /></svg>
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <button v-if="!readonly" type="button" class="add-row" :disabled="!materials.length" @click="addRow">+ {{ t('addPart') }}</button>
</template>

<style scoped>
.table-wrap { overflow-x: auto; }
.parts { width: 100%; min-width: 760px; border-collapse: separate; border-spacing: 0; }
.parts th { font-size: 12px; font-weight: 500; color: var(--muted); text-align: left; padding: 0 5px 8px; white-space: nowrap; border-bottom: 1px solid var(--line); }
.parts td { padding: 4px 5px; border-bottom: 1px solid var(--line-soft); }
.parts tr.hot td { background: rgba(108, 151, 255, 0.08); }
.mat select { min-width: 140px; }
.name input { min-width: 140px; }
.num { width: 84px; }
.num input { text-align: right; }
.qty { width: 66px; }
.c { text-align: center !important; width: 58px; }
.c select { width: 54px; }
.icon-btn { width: 30px; height: 30px; display: grid; place-items: center; border: 0; background: none; border-radius: 8px; color: var(--muted); cursor: pointer; }
.icon-btn:hover { background: rgba(255, 107, 107, 0.12); color: #FF8A8A; }
.icon-btn svg { width: 13px; height: 13px; }
.add-row { margin-top: 12px; width: 100%; font: 600 14px var(--sans); color: var(--accent-2); background: rgba(108, 151, 255, 0.08); border: 1px dashed rgba(108, 151, 255, 0.4); border-radius: 10px; padding: 9px; cursor: pointer; }
.add-row:hover:not(:disabled) { background: rgba(108, 151, 255, 0.14); }
.add-row:disabled { opacity: 0.4; cursor: default; }
</style>
