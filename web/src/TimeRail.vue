<script setup lang="ts">
import { time } from './model'

withDefaults(
  defineProps<{ start: number; end: number; min?: number; max?: number; step?: number }>(),
  {
    min: 480,
    max: 1315,
    step: 5,
  },
)
defineEmits<{ move: [number] }>()
</script>

<template>
  <div class="start-rail">
    <label for="study-start-slider">拖动调整自习开始时间</label>
    <input
      id="study-start-slider"
      data-testid="time-slider"
      type="range"
      :min="min"
      :max="max"
      :step="step"
      :value="start"
      :aria-valuetext="time(start)"
      @input="$emit('move', Number(($event.target as HTMLInputElement).value))"
    />
    <div class="rail-scale" data-testid="start-time-scale" aria-hidden="true">
      <time>{{ time(min) }}</time>
      <time>{{ time(max) }}</time>
    </div>
    <p class="study-period">
      自习时段 <strong data-testid="study-period">{{ time(start) }}–{{ time(end) }}</strong>
    </p>
  </div>
</template>

<style scoped>
.start-rail {
  min-width: 0;
  display: grid;
  gap: 3px;
  color: #505148;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.start-rail label {
  font-weight: 500;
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
}
.rail-scale {
  display: flex;
  justify-content: space-between;
  color: #66675d;
  font-size: 12px;
}
.study-period {
  margin: 6px 0 0;
  white-space: nowrap;
  color: #66675d;
}
.study-period strong {
  color: #81432e;
}
</style>
