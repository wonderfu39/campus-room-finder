<script setup lang="ts">
const props = withDefaults(defineProps<{ name: string; size?: number }>(), {
  size: 20,
})
const paths: Record<string, string> = {
  door: 'M4 20h16M6 20V4h12v16M9 20V7l6 1v12M12.5 13h.1',
  book: 'M3 5c4-1 6 0 9 2 3-2 5-3 9-2v14c-4-1-7 0-9 2-2-2-5-3-9-2zM12 7v14',
  clock: 'M12 3a9 9 0 1 0 .01 0zM12 7v5l3 2',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  'arrow-left': 'M20 12H5m6-6-6 6 6 6',
  check: 'm5 12 4 4L19 6',
  chevron: 'm7 10 5 5 5-5',
  pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0zM12 8a2 2 0 1 0 .01 0z',
  map: 'm3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
  bell: 'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 20a2.5 2.5 0 0 0 4 0',
  swap: 'M3 8h16m-4-4 4 4-4 4M21 16H5m4-4-4 4 4 4',
  plus: 'M12 5v14M5 12h14',
  calendar: 'M4 6h16v14H4zM8 3v5m8-5v5M4 11h16',
  help: 'M12 3a9 9 0 1 0 .01 0zM9.7 9a2.5 2.5 0 0 1 4.8 1c0 1.5-2.5 2-2.5 4m0 3h.01',
  building: 'M3 21h18M5 21V4h10v17m0-12h4v12M8 8h1m2 0h1m-4 4h1m2 0h1m-3 9v-5h3',
  search: 'M10 3a7 7 0 1 0 .01 0zM15 15l6 6',
  close: 'm6 6 12 12m0-12L6 18',
  users: 'M9 4a3 3 0 1 0 .01 0zM2 19v-1a6 6 0 0 1 12 0v1m1-15a3 3 0 0 1 0 6m1 3a5 5 0 0 1 5 5v1',
  inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l2 3h4l2-3h5',
  leaf: 'M4 18C3 8 9 3 21 4c0 11-6 16-15 14m-2 3L16 9',
  layers: 'm3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5',
  reset: 'M4 10a8 8 0 1 1 1 8M4 4v6h6',
  alert: 'm12 3 10 17H2zM12 9v4m0 3h.01',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
}
</script>
<template>
  <svg
    :width="props.size"
    :height="props.size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.65"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path :d="paths[name] || paths.door" />
  </svg>
</template>
