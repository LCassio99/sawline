<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { optimize } from '@sawline/optimizer';
import BrandMark from '../components/BrandMark.vue';
import LangSwitch from '../components/LangSwitch.vue';
import SheetCanvas from '../components/SheetCanvas.vue';
import { ApiError, auth, session } from '../lib/api';
import { t } from '../i18n';

const route = useRoute();
const router = useRouter();

const mode = ref<'login' | 'register'>('login');
const form = ref({ workshopName: '', name: '', email: '', password: '' });
const busy = ref(false);
const error = ref('');

async function submit() {
  busy.value = true;
  error.value = '';
  try {
    if (mode.value === 'login') await session.login(form.value.email, form.value.password);
    else await session.register(form.value);
    const next = typeof route.query.next === 'string' && route.query.next.startsWith('/') ? route.query.next : null;
    router.replace(next ?? (auth.user?.role === 'OWNER' ? '/' : '/shop'));
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

function demo() {
  mode.value = 'login';
  form.value.email = 'demo@sawline.dev';
  form.value.password = 'Demo@12345';
  submit();
}

// The hero is the real optimizer running in the browser, replaying the saw cut by cut.
const plan = optimize(
  [
    { id: 'side', label: 'Side', width: 720, height: 560, quantity: 4, keepGrain: true },
    { id: 'base', label: 'Base', width: 764, height: 560, quantity: 2, keepGrain: false },
    { id: 'shelf', label: 'Shelf', width: 760, height: 520, quantity: 2, keepGrain: false },
    { id: 'door', label: 'Door', width: 716, height: 396, quantity: 4, keepGrain: true },
    { id: 'drawer', label: 'Drawer', width: 396, height: 150, quantity: 6, keepGrain: false },
    { id: 'rail', label: 'Rail', width: 764, height: 100, quantity: 4, keepGrain: false },
  ],
  { width: 2750, height: 1850, kerf: 3, trim: 10 },
);
const sheet = plan.sheets[0];
const step = ref<number | null>(0);
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return (step.value = null);
  timer = setInterval(() => {
    const s = step.value ?? 0;
    step.value = s >= sheet.cuts.length + 6 ? 0 : s + 1; // hold the finished sheet for a moment
  }, 420);
});
onBeforeUnmount(() => clearInterval(timer));
</script>

<template>
  <div class="auth">
    <section class="hero" aria-hidden="true">
      <BrandMark :sub="t('tagline')" />
      <div class="hero-sheet">
        <SheetCanvas :layout="sheet" :index="0" :hovered-id="null" :step="step === null ? null : Math.min(step, sheet.cuts.length)" />
        <p class="hero-meta">
          <span>{{ sheet.placements.length }} {{ t('parts').toLowerCase() }}</span>
          <span>{{ Math.min(step ?? sheet.cuts.length, sheet.cuts.length) }}/{{ sheet.cuts.length }} {{ t('cuts').toLowerCase() }}</span>
          <span>{{ Math.round(plan.utilization * 1000) / 10 }}%</span>
        </p>
      </div>
      <div class="hero-copy">
        <h1>{{ t('heroTitle') }}</h1>
        <p>{{ t('heroText') }}</p>
      </div>
    </section>

    <section class="panel-side">
      <div class="top"><LangSwitch /></div>
      <form class="card" @submit.prevent="submit">
        <h2>{{ mode === 'login' ? t('signIn') : t('createAccount') }}</h2>

        <button type="button" class="demo" :disabled="busy" @click="demo">
          <strong>{{ t('tryDemo') }}</strong>
          <span>{{ t('demoHint') }}</span>
        </button>

        <div class="fields">
          <template v-if="mode === 'register'">
            <label class="full">{{ t('workshopName') }}<input v-model.trim="form.workshopName" required minlength="2" autocomplete="organization" /></label>
            <label class="full">{{ t('name') }}<input v-model.trim="form.name" required minlength="2" autocomplete="name" /></label>
          </template>
          <label class="full">{{ t('email') }}<input v-model.trim="form.email" type="email" required autocomplete="email" /></label>
          <label class="full">
            {{ t('password') }}
            <input v-model="form.password" type="password" required :minlength="mode === 'register' ? 10 : 1" :autocomplete="mode === 'login' ? 'current-password' : 'new-password'" />
            <small v-if="mode === 'register'" class="hint">{{ t('passwordHint') }}</small>
          </label>
        </div>

        <p v-if="error" class="alert" role="alert">{{ error }}</p>
        <button class="btn primary wide" :disabled="busy">{{ mode === 'login' ? t('signIn') : t('createAccount') }}</button>

        <p class="switch">
          {{ mode === 'login' ? t('noAccount') : t('haveAccount') }}
          <button type="button" class="link" @click="(mode = mode === 'login' ? 'register' : 'login'), (error = '')">
            {{ mode === 'login' ? t('createAccount') : t('signIn') }}
          </button>
        </p>
      </form>
    </section>
  </div>
</template>

<style scoped>
.auth { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(380px, 1fr); min-height: 100vh; }
.hero { display: flex; flex-direction: column; gap: 32px; padding: 32px 48px 48px; background: #0A1121; border-right: 1px solid var(--line); }
.hero-sheet { margin-top: auto; background: #08101F; border: 1px solid var(--line); border-radius: 16px; padding: 18px; }
.hero-meta { display: flex; gap: 18px; margin: 12px 0 0; font: 13px var(--mono); color: var(--muted); font-variant-numeric: tabular-nums; }
.hero-meta span:last-child { margin-left: auto; color: var(--ok); }
.hero-copy h1 { margin: 0; font-size: clamp(28px, 3.2vw, 40px); line-height: 1.1; letter-spacing: -0.03em; font-weight: 650; max-width: 18ch; }
.hero-copy p { margin: 12px 0 0; color: var(--text-2); font-size: 16px; max-width: 54ch; }
.panel-side { display: flex; flex-direction: column; padding: 24px 32px 40px; }
.top { display: flex; justify-content: flex-end; }
.card { margin: auto 0; width: 100%; max-width: 400px; align-self: center; display: grid; gap: 18px; }
.card h2 { margin: 0; font-size: 24px; letter-spacing: -0.02em; }
.demo { text-align: left; background: rgba(108, 151, 255, 0.08); border: 1px solid rgba(108, 151, 255, 0.35); border-radius: 12px; padding: 13px 15px; color: var(--text); cursor: pointer; }
.demo:hover:not(:disabled) { background: rgba(108, 151, 255, 0.14); }
.demo strong { display: block; color: var(--accent-2); font-size: 14.5px; }
.demo span { display: block; font-size: 13px; color: var(--text-2); margin-top: 2px; }
.fields { grid-template-columns: 1fr; }
.hint { font-weight: 400; color: var(--muted); font-size: 12px; }
.wide { width: 100%; justify-content: center; height: 42px; }
.switch { margin: 0; font-size: 13.5px; color: var(--muted); text-align: center; }
@media (max-width: 900px) {
  .auth { grid-template-columns: 1fr; }
  .hero { border-right: 0; border-bottom: 1px solid var(--line); padding: 20px 16px 24px; gap: 18px; }
  .hero-copy { display: none; }
  .panel-side { padding: 20px 16px 40px; }
  .top { display: none; }
}
</style>
