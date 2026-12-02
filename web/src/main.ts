import { createApp } from 'vue'
import './style.css'
const entry =
  import.meta.env.VITE_DEMO === 'true' ? import('./PreviewDay.vue') : import('./App.vue')
entry.then(({ default: view }) => createApp(view).mount('#app'))
