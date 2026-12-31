<script setup lang="ts">
import { computed } from 'vue';
import type { SheetLayout } from '@sawline/optimizer';
import { t } from '../i18n';

const props = defineProps<{
  layout: SheetLayout;
  index: number;
  hoveredId: string | null;
  /** How many cuts to draw (cut-by-cut mode). null = finished layout, no cut lines. */
  step: number | null;
  /** Placement indexes already cut on the shop floor (shown with a check). */
  cut?: Set<number>;
}>();
const emit = defineEmits<{ hover: [pieceId: string | null] }>();

const TONES = [['#F3DDBA', '#E3C291'], ['#EED3A8', '#D9B07A'], ['#F6E4C6', '#E8CDA2']];
// Same part, same tone (stable across sheets and re-renders).
const toneFor = (id: string) => {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % TONES.length;
};

const u = computed(() => Math.max(props.layout.width, props.layout.height) / 100);
const uid = computed(() => `sh${props.index}`);
const labelW = (label: string) => label.length * u.value * 1.25 + u.value * 2.4;

const shownCuts = computed(() => (props.step === null ? [] : props.layout.cuts.slice(0, props.step)));
const current = computed(() => (props.step ? props.layout.cuts[props.step - 1] : null));
</script>

<template>
  <svg
    class="sheet-canvas"
    :viewBox="`${-u * 1.2} ${-u * 1.2} ${layout.width + u * 2.4} ${layout.height + u * 2.4}`"
    role="img"
    :aria-label="t('sheetN', { n: index + 1 })"
    @mouseleave="emit('hover', null)"
  >
    <defs>
      <linearGradient v-for="(tone, i) in TONES" :id="`${uid}-w${i}`" :key="i" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" :stop-color="tone[0]" /><stop offset="1" :stop-color="tone[1]" />
      </linearGradient>
      <pattern :id="`${uid}-grain`" :width="layout.width" :height="u * 4" patternUnits="userSpaceOnUse">
        <path :d="`M0 ${u} C${layout.width * 0.25} ${u * 0.3} ${layout.width * 0.5} ${u * 1.7} ${layout.width} ${u}`" stroke="#B98450" stroke-opacity=".25" fill="none" :stroke-width="u * 0.16" />
        <path :d="`M0 ${u * 2.9} C${layout.width * 0.3} ${u * 3.5} ${layout.width * 0.6} ${u * 2.4} ${layout.width} ${u * 3}`" stroke="#A9773F" stroke-opacity=".16" fill="none" :stroke-width="u * 0.12" />
      </pattern>
      <pattern :id="`${uid}-scrap`" :width="u * 1.4" :height="u * 1.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect :width="u * 1.4" :height="u * 1.4" fill="#5B4632" />
        <line x1="0" y1="0" x2="0" :y2="u * 1.4" stroke="#7A5E42" :stroke-width="u * 0.3" />
      </pattern>
      <filter :id="`${uid}-glow`" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur :stdDeviation="u * 0.35" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
    </defs>

    <!-- board + offcut area (what isn't covered by a part is waste or reusable offcut) -->
    <rect :x="-u * 0.4" :y="-u * 0.4" :width="layout.width + u * 0.8" :height="layout.height + u * 0.8" :rx="u * 0.5" fill="#3A2C1F" />
    <rect :x="layout.trim" :y="layout.trim" :width="layout.width - 2 * layout.trim" :height="layout.height - 2 * layout.trim" :fill="`url(#${uid}-scrap)`" />

    <g
      v-for="(p, i) in layout.placements"
      :key="i"
      class="part"
      :class="{ hot: hoveredId === p.pieceId, dim: hoveredId !== null && hoveredId !== p.pieceId }"
      @mouseenter="emit('hover', p.pieceId)"
    >
      <rect :x="p.x" :y="p.y" :width="p.width" :height="p.height" :fill="`url(#${uid}-w${toneFor(p.pieceId)})`" />
      <rect :x="p.x" :y="p.y" :width="p.width" :height="p.height" :fill="`url(#${uid}-grain)`" class="outline" />
      <template v-if="p.width > labelW(p.label) + u * 2 && p.height > u * 6">
        <rect :x="p.x + u" :y="p.y + u" :width="labelW(p.label)" :height="u * 3.6" :rx="u * 0.8" class="chip" />
        <text :x="p.x + u * 2" :y="p.y + u * 3.5" :font-size="u * 2.2" class="name">{{ p.label }}{{ p.rotated ? ' ↻' : '' }}</text>
      </template>
      <text v-if="p.width > u * 16 && p.height > u * 10" :x="p.x + p.width - u" :y="p.y + p.height - u * 1.1" :font-size="u * 1.75" text-anchor="end" class="dims">
        {{ p.width }} × {{ p.height }}
      </text>
      <g v-if="cut?.has(i)" class="done">
        <rect :x="p.x" :y="p.y" :width="p.width" :height="p.height" />
        <circle :cx="p.x + p.width / 2" :cy="p.y + p.height / 2" :r="Math.min(u * 3, p.width / 3, p.height / 3)" />
        <path
          :d="`M${p.x + p.width / 2 - Math.min(u * 1.3, p.width / 7)} ${p.y + p.height / 2} l${Math.min(u, p.width / 9)} ${Math.min(u, p.width / 9)} l${Math.min(u * 1.8, p.width / 5)} -${Math.min(u * 1.8, p.width / 5)}`"
          :stroke-width="Math.min(u * 0.6, p.width / 25)"
        />
      </g>
    </g>

    <!-- cut-by-cut overlay -->
    <g class="cuts">
      <line
        v-for="(c, i) in shownCuts"
        :key="i"
        :x1="c.x1" :y1="c.y1" :x2="c.x2" :y2="c.y2"
        :class="{ trim: c.kind === 'trim', current: c === current }"
        :stroke-width="c === current ? u * 0.7 : u * 0.35"
        :filter="c === current ? `url(#${uid}-glow)` : undefined"
      />
    </g>
  </svg>
</template>

<style scoped>
.sheet-canvas { width: 100%; height: auto; display: block; }
.part { cursor: default; transition: opacity 0.15s; }
.part.dim { opacity: 0.45; }
.outline { stroke: #8F6338; stroke-width: 1.2; vector-effect: non-scaling-stroke; }
.part.hot .outline { stroke: var(--accent); stroke-width: 3; }
.chip { fill: #FFFDF8; fill-opacity: 0.95; }
.name { font-weight: 650; fill: #0E1A2B; font-family: var(--sans); }
.dims { fill: #6E4A2A; font-family: var(--sans); }
.done rect { fill: #0B1324; fill-opacity: 0.55; }
.done circle { fill: var(--ok); }
.done path { fill: none; stroke: #0B1324; stroke-linecap: round; stroke-linejoin: round; }
.cuts line { stroke: #FF8A5B; stroke-linecap: round; opacity: 0.85; }
.cuts line.trim { stroke: #9DB9FF; opacity: 0.6; }
.cuts line.current { stroke: #FFD166; opacity: 1; }
@media (prefers-reduced-motion: reduce) { .part { transition: none; } }
</style>
