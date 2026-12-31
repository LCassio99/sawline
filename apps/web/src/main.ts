import { createApp } from 'vue';
import App from './App.vue';
import { setLang, lang } from './i18n';
import { router } from './router';
import './style.css';

setLang(lang.value);
createApp(App).use(router).mount('#app');
