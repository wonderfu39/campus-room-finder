<script setup lang="ts">
import { time } from './model'
defineProps<{ start: number; end: number; min?: number; max?: number; step?: number }>()
defineEmits<{ move: [number] }>()
</script>
<template>
  <div class="start-rail">
    <label
      ><span
        >拖动查看其他时刻 <b>{{ time(start) }}</b></span
      >
      <input
        aria-label="查看起点"
        data-testid="time-slider"
        type="range"
        :min="min ?? 480"
        :max="max ?? 1315"
        :step="step ?? 5"
        :value="start"
        :aria-valuetext="time(start)"
        @input="$emit('move', Number(($event.target as HTMLInputElement).value))"
      />
    </label>
    <small
      ><span>{{ time(min ?? 480) }}</span
      ><span>自习到 {{ time(end) }}</span
      ><span>{{ time(max ?? 1315) }}</span></small
    >
  </div>
</template>
<style scoped>
.start-rail {
  min-width: 0;
  color: #505148;
}
.start-rail label {
  display: grid;
  gap: 8px;
  margin: 0;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.5;
}
.start-rail label > span {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
}
.start-rail b {
  font-size: 14px;
  color: #81432e;
  font-variant-numeric: tabular-nums;
}
.start-rail input {
  width: 100%;
  box-sizing: border-box;
  height: 24px;
  min-width: 0;
  margin: 0;
  padding: 0;
  accent-color: #a14d32;
  cursor: pointer;
  display: block;
}
.start-rail small {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #6e6e63;
}
</style>
