<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { ApiError, api } from '../lib/api';
import type { ScanResult } from '../lib/types';
import { t } from '../i18n';

const CODE = /^[2-9A-HJ-NP-Z]{8}$/i;

const code = ref('');
const input = ref<HTMLInputElement | null>(null);
const last = ref<ScanResult | null>(null);
const history = ref<ScanResult[]>([]);
const error = ref('');
const busy = ref(false);

// camera
const video = ref<HTMLVideoElement | null>(null);
const cameraOn = ref(false);
const cameraSupported = typeof window !== 'undefined' && 'BarcodeDetector' in window;
let stream: MediaStream | null = null;
let frame = 0;
let lastSeen = { code: '', at: 0 };

async function mark(raw: string, cut = true) {
  const value = raw.trim().toUpperCase();
  if (!CODE.test(value)) {
    error.value = t('notFound');
    return;
  }
  busy.value = true;
  error.value = '';
  try {
    const r = await api.post<ScanResult>(cut ? '/shopfloor/scan' : '/shopfloor/undo', { code: value });
    last.value = cut ? r : null;
    history.value = [r, ...history.value.filter((h) => h.code !== r.code)].slice(0, 12);
    if (!cut) history.value = history.value.filter((h) => h.code !== r.code);
    if (cut) navigator.vibrate?.(r.alreadyCut ? [60, 60, 60] : 40);
  } catch (e) {
    error.value = e instanceof ApiError && e.status === 404 ? t('notFound') : String(e instanceof Error ? e.message : e);
    navigator.vibrate?.([120, 60, 120]);
  } finally {
    busy.value = false;
    code.value = '';
    input.value?.focus();
  }
}

async function startCamera() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    cameraOn.value = true;
    await new Promise(requestAnimationFrame);
    if (!video.value) return;
    video.value.srcObject = stream;
    await video.value.play();
    const detector = new BarcodeDetector({ formats: ['qr_code'] });
    const loop = async () => {
      if (!cameraOn.value || !video.value) return;
      try {
        const [hit] = await detector.detect(video.value);
        const now = Date.now();
        // The same label stays in view for a while: only act once per label every few seconds.
        if (hit && CODE.test(hit.rawValue) && !(hit.rawValue === lastSeen.code && now - lastSeen.at < 3000)) {
          lastSeen = { code: hit.rawValue, at: now };
          mark(hit.rawValue);
        }
      } catch {
        /* a frame that can't be read is not an error */
      }
      frame = requestAnimationFrame(loop);
    };
    loop();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    stopCamera();
  }
}

function stopCamera() {
  cameraOn.value = false;
  cancelAnimationFrame(frame);
  stream?.getTracks().forEach((tr) => tr.stop());
  stream = null;
}

onMounted(() => input.value?.focus());
onBeforeUnmount(stopCamera);
</script>

<template>
  <header class="page-head">
    <div>
      <h1>{{ t('shopTitle') }}</h1>
      <p>{{ t('shopIntro') }}</p>
    </div>
  </header>

  <div class="shop">
    <section class="panel scan">
      <!-- USB/Bluetooth scanners type the code and press Enter, so the field doubles as the scanner input. -->
      <form class="code-form" @submit.prevent="mark(code)">
        <label>
          {{ t('typeCode') }}
          <input
            ref="input" v-model="code" class="code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false"
            placeholder="K7M2QX9P" :aria-invalid="!!error"
          />
        </label>
        <button class="btn primary big" :disabled="busy || code.length !== 8">{{ t('markCut') }}</button>
      </form>

      <div v-if="cameraSupported" class="camera">
        <video v-show="cameraOn" ref="video" muted playsinline></video>
        <button type="button" class="btn ghost" @click="cameraOn ? stopCamera() : startCamera()">{{ cameraOn ? t('stopCamera') : t('scanCamera') }}</button>
      </div>
      <p v-else class="hint">{{ t('cameraUnsupported') }}</p>

      <p v-if="error" class="alert" role="alert">{{ error }}</p>
    </section>

    <section v-if="last" class="panel result" :class="{ repeat: last.alreadyCut }" role="status" aria-live="polite">
      <div class="result-top">
        <span class="badge">{{ last.alreadyCut ? t('alreadyCut') : '✓' }}</span>
        <code>{{ last.code }}</code>
      </div>
      <h2>{{ last.label }}</h2>
      <p class="dims">{{ last.width }} × {{ last.height }} <small>{{ t('mm') }} · {{ t('sheetLabel', { n: last.sheetIndex + 1 }) }}</small></p>
      <p class="proj">{{ last.project }} · {{ last.customer }}</p>
      <div class="prog">
        <span class="progress" :class="{ ok: last.progress.done === last.progress.total }"><i :style="{ width: `${(last.progress.done / last.progress.total) * 100}%` }"></i></span>
        <span>{{ t('piecesCut', { c: last.progress.done, t: last.progress.total }) }}</span>
      </div>
      <div class="result-actions">
        <RouterLink :to="`/plans/${last.planId}`" class="link">{{ t('layout') }}</RouterLink>
        <button type="button" class="link muted" :disabled="busy" @click="mark(last.code, false)">{{ t('undo') }}</button>
      </div>
    </section>

    <section v-if="history.length" class="panel history">
      <div class="panel-head"><h2>{{ t('lastScans') }}</h2></div>
      <ul>
        <li v-for="h in history" :key="h.code">
          <code>{{ h.code }}</code>
          <span class="h-label">{{ h.label }} <small>{{ h.width }}×{{ h.height }} · {{ h.project }}</small></span>
          <button type="button" class="link muted" :disabled="busy" @click="mark(h.code, false)">{{ t('undo') }}</button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.shop { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; max-width: 1100px; }
.scan { display: grid; gap: 16px; }
.code-form { display: grid; gap: 12px; }
.code { height: 64px; font: 600 30px var(--mono); letter-spacing: 0.18em; text-transform: uppercase; text-align: center; }
.big { height: 54px; font-size: 16px; justify-content: center; }
.camera { display: grid; gap: 10px; }
.camera video { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 12px; background: #000; border: 1px solid var(--line); }
.camera .btn { justify-content: center; }
.hint { margin: 0; font-size: 13px; color: var(--muted); }
.result { border-color: rgba(61, 214, 140, 0.5); background: linear-gradient(180deg, rgba(61, 214, 140, 0.08), transparent 60%), var(--surface); }
.result.repeat { border-color: rgba(255, 209, 102, 0.5); background: linear-gradient(180deg, rgba(255, 209, 102, 0.08), transparent 60%), var(--surface); }
.result-top { display: flex; justify-content: space-between; align-items: center; }
.badge { font-size: 13px; font-weight: 650; color: #0B1324; background: var(--ok); border-radius: 999px; padding: 3px 12px; }
.repeat .badge { background: #FFD166; }
.result code, .history code { font: 15px var(--mono); color: var(--text-2); letter-spacing: 0.08em; }
.result h2 { margin: 16px 0 0; font-size: 30px; letter-spacing: -0.02em; }
.dims { margin: 2px 0 0; font-size: 22px; font-weight: 600; font-variant-numeric: tabular-nums; }
.dims small { font-size: 14px; font-weight: 400; color: var(--muted); }
.proj { margin: 10px 0 0; color: var(--text-2); }
.prog { display: grid; grid-template-columns: 1fr auto; gap: 12px; align-items: center; margin-top: 18px; font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
.result-actions { display: flex; justify-content: space-between; margin-top: 18px; }
.history { grid-column: 1 / -1; }
.history ul { list-style: none; margin: 0; padding: 0; }
.history li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 9px 0; border-bottom: 1px solid var(--line-soft); }
.history li:last-child { border-bottom: 0; }
.h-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.h-label small { color: var(--muted); }
@media (max-width: 860px) { .shop { grid-template-columns: 1fr; } }
</style>
