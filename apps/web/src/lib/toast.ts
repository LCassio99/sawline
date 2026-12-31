import { ref } from 'vue';

export const toast = ref<{ text: string; bad: boolean } | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;

export function notify(text: string, bad = false) {
  toast.value = { text, bad };
  clearTimeout(timer);
  timer = setTimeout(() => (toast.value = null), 3200);
}

/** Show the API's message for failures instead of failing silently. */
export const fail = (e: unknown) => notify(e instanceof Error ? e.message : String(e), true);
