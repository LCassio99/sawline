<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { Cut, SheetLayout } from '@sawline/optimizer';
import { locale, t } from '../i18n';

const props = defineProps<{ layout: SheetLayout }>();
/** Number of cuts shown on the sheet; null = finished layout. */
const step = defineModel<number | null>({ required: true });

const total = computed(() => props.layout.cuts.length);
const playing = ref(false);
let timer: ReturnType<typeof setInterval> | undefined;

const fmt = (n: number) => new Intl.NumberFormat(locale()).format(Math.round(n));

/** A rip runs along the sheet's long side; a cross-cut goes across it. */
function kindOf(c: Cut) {
  if (c.kind === 'trim') return t('trimCut');
  const alongLong = (c.orientation === 'H') === props.layout.width >= props.layout.height;
  return alongLong ? t('ripCut') : t('crossCut');
}
const position = (c: Cut) => (c.orientation === 'V' ? `x = ${fmt(c.x1)}` : `y = ${fmt(c.y1)}`);

function go(n: number) {
  step.value = Math.min(total.value, Math.max(1, n));
}
function stop() {
  playing.value = false;
  clearInterval(timer);
}
function toggle() {
  if (playing.value) return stop();
  if (step.value === null || step.value >= total.value) step.value = 0;
  playing.value = true;
  timer = setInterval(() => {
    if ((step.value ?? 0) >= total.value) return stop();
    step.value = (step.value ?? 0) + 1;
  }, 650);
}
function reset() {
  stop();
  step.value = null;
}

watch(() => props.layout, reset);
onBeforeUnmount(stop);

const list = ref<HTMLOListElement | null>(null);
watch(step, (s) => {
  if (s) list.value?.children[s - 1]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
});
</script>

<template>
  <div class="seq">
    <div class="controls">
      <button type="button" class="ctl" :aria-label="t('prev')" :disabled="!step || step <= 1" @click="stop(); go((step ?? 1) - 1)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>
      </button>
      <button type="button" class="ctl play" :aria-label="playing ? t('pause') : t('play')" @click="toggle">
        <svg v-if="!playing" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3l8 5-8 5z" class="fill" /></svg>
        <svg v-else viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3v10M11 3v10" /></svg>
      </button>
      <button type="button" class="ctl" :aria-label="t('next')" :disabled="step !== null && step >= total" @click="stop(); go((step ?? 0) + 1)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" /></svg>
      </button>
      <span class="status" aria-live="polite">{{ step ? t('step', { i: step, n: total }) : `${total} ${t('cuts').toLowerCase()}` }}</span>
      <button v-if="step !== null" type="button" class="link" @click="reset">{{ t('reset') }}</button>
    </div>
    <div class="progress" aria-hidden="true"><span :style="{ width: `${((step ?? 0) / Math.max(total, 1)) * 100}%` }"></span></div>

    <ol ref="list" class="cut-list">
      <li v-for="(c, i) in layout.cuts" :key="i" :class="{ done: step !== null && i < step - 1, current: step === i + 1 }">
        <button type="button" @click="stop(); go(i + 1)">
          <span class="n">{{ i + 1 }}</span>
          <span class="kind" :class="c.kind">{{ kindOf(c) }}</span>
          <span class="pos">{{ position(c) }}</span>
          <span class="len">{{ fmt(c.length) }} {{ t('mm') }}</span>
        </button>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.controls { display: flex; align-items: center; gap: 6px; }
.ctl { width: 34px; height: 34px; display: grid; place-items: center; border-radius: 9px; border: 1px solid var(--line); background: var(--surface-2); color: var(--text); cursor: pointer; }
.ctl:hover:not(:disabled) { border-color: var(--line-strong); }
.ctl:disabled { opacity: 0.4; cursor: default; }
.ctl svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.ctl svg .fill { fill: currentColor; stroke: none; }
.ctl.play { background: var(--accent); border-color: var(--accent); color: #0B1324; }
.status { margin-left: 8px; font-size: 13.5px; color: var(--text-2); font-variant-numeric: tabular-nums; }
.controls .link { margin-left: auto; }
.progress { height: 3px; background: var(--line); border-radius: 2px; margin: 12px 0 10px; overflow: hidden; }
.progress span { display: block; height: 100%; background: linear-gradient(90deg, #FF8A5B, #FFD166); transition: width 0.3s; }
.cut-list { list-style: none; margin: 0; padding: 0; max-height: 220px; overflow-y: auto; font-variant-numeric: tabular-nums; }
.cut-list button { width: 100%; display: grid; grid-template-columns: 34px 1fr 1fr auto; gap: 8px; align-items: center; text-align: left; font: 13.5px var(--sans); color: var(--text-2); background: none; border: 0; border-radius: 8px; padding: 6px 8px; cursor: pointer; }
.cut-list button:hover { background: rgba(255, 255, 255, 0.04); }
.cut-list .n { color: var(--muted); }
.cut-list .kind { font-weight: 600; color: var(--text); }
.cut-list .kind.trim { color: #9DB9FF; }
.cut-list .len { color: var(--muted); }
.cut-list li.done button { opacity: 0.55; }
.cut-list li.current button { background: rgba(255, 209, 102, 0.12); color: var(--text); }
.cut-list li.current .n { color: #FFD166; font-weight: 700; }
@media (prefers-reduced-motion: reduce) { .progress span { transition: none; } }
</style>
