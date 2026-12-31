<template>
  <div class="brand">
    <svg class="logo" viewBox="0 0 28 20" aria-hidden="true">
      <rect width="28" height="20" rx="4" fill="#6C97FF" />
      <path d="M14 2.5V17.5M2.5 10H14M14 7H25.5" stroke="#0B1324" stroke-width="1.6" />
    </svg>
    <div>
      <strong>Sawline</strong>
      <span v-if="sub">{{ sub }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ sub?: string }>();
</script>
