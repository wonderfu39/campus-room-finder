<script setup lang="ts">
import { time } from './model'
defineProps<{ start: number; end: number; min?: number; max?: number; step?: number }>()
defineEmits<{ move: [number] }>()
</script>
<template>
  <div class="time-rail">
    <label
      >查看起点 <b>{{ time(start) }}</b
      ><input
        data-testid="time-slider"
        aria-label="查看起点"
        type="range"
        :min="min ?? 480"
        :max="max ?? 1315"
        :step="step ?? 5"
        :value="start"
        @input="$emit('move', Number(($event.target as HTMLInputElement).value))" /></label
    ><small
      >{{ time(min ?? 480) }}<span>结束 {{ time(end) }}</span
      >{{ time(max ?? 1315) }}</small
    >
  </div>
</template>
