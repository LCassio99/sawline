<script setup lang="ts">
import { computed, ref } from 'vue';
import { parseCsv, type CsvRow } from '@sawline/optimizer';
import { t } from '../i18n';

const emit = defineEmits<{ import: [rows: CsvRow[], mode: 'replace' | 'append'] }>();
const dialog = ref<HTMLDialogElement | null>(null);
const text = ref('');
const parsed = computed(() => parseCsv(text.value));

function open() {
  text.value = '';
  dialog.value?.showModal();
}
function submit(mode: 'replace' | 'append') {
  if (!parsed.value.rows.length) return;
  emit('import', parsed.value.rows, mode);
  dialog.value?.close();
}
async function fromFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (file) text.value = await file.text();
}

defineExpose({ open });
</script>

<template>
  <dialog ref="dialog" class="dlg" aria-labelledby="imp-title">
    <form method="dialog" class="dlg-body" @submit.prevent>
      <h2 id="imp-title">{{ t('importTitle') }}</h2>
      <p class="help">{{ t('importHelp') }}</p>
      <textarea v-model="text" rows="9" spellcheck="false" placeholder="Side, 720, 560, 2, yes&#10;Door, 718, 397, 2, yes&#10;Back, 790, 715, 1, no"></textarea>
      <input type="file" accept=".csv,.tsv,.txt,text/csv" class="file" @change="fromFile" />
      <p v-if="text.trim()" class="result" :class="{ bad: !parsed.rows.length }">
        <template v-if="parsed.rows.length">✓ {{ parsed.rows.length }} {{ t('parts').toLowerCase() }}</template>
        <template v-else>{{ t('importNone') }}</template>
        <span v-if="parsed.errors.length" class="errs"> · {{ t('importErrors', { n: parsed.errors.length, lines: parsed.errors.map((e) => e.line).join(', ') }) }}</span>
      </p>
      <div class="actions">
        <button type="button" class="btn ghost" @click="dialog?.close()">{{ t('cancel') }}</button>
        <button type="button" class="btn ghost" :disabled="!parsed.rows.length" @click="submit('append')">{{ t('importAppend') }}</button>
        <button type="button" class="btn primary" :disabled="!parsed.rows.length" @click="submit('replace')">{{ t('importReplace') }}</button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.dlg { border: 1px solid var(--line); border-radius: 16px; padding: 0; background: var(--surface); color: var(--text); width: min(560px, calc(100vw - 32px)); box-shadow: 0 40px 80px -20px rgba(0, 0, 0, 0.7); }
.dlg::backdrop { background: rgba(5, 10, 20, 0.7); backdrop-filter: blur(3px); }
.dlg-body { padding: 24px; }
h2 { margin: 0 0 6px; font-size: 19px; font-weight: 650; }
.help { margin: 0 0 14px; color: var(--text-2); font-size: 14px; }
textarea { width: 100%; font: 14px var(--mono); color: var(--text); background: var(--field); border: 1px solid var(--line); border-radius: 10px; padding: 12px; resize: vertical; }
textarea:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px rgba(108, 151, 255, 0.2); }
.file { margin-top: 10px; font-size: 13px; color: var(--muted); }
.result { margin: 12px 0 0; font-size: 14px; color: var(--ok); }
.result.bad, .errs { color: #FF8A8A; }
.actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; margin-top: 20px; }
</style>
