<script setup lang="ts">
import { lang, setLang, type Lang } from '../i18n';
const LANGS: { id: Lang; label: string; name: string }[] = [
  { id: 'en', label: 'EN', name: 'English' },
  { id: 'es', label: 'ES', name: 'Español' },
  { id: 'pt', label: 'PT', name: 'Português' },
];
</script>

<template>
  <div class="langs" role="group" aria-label="Language">
    <button v-for="l in LANGS" :key="l.id" type="button" :aria-pressed="lang === l.id" :title="l.name" @click="setLang(l.id)">{{ l.label }}</button>
  </div>
</template>
