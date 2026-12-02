<script setup lang="ts">
import { computed } from 'vue'
import { time, type Room } from './model'
const props = defineProps<{ room: Room; start: number }>()
const slots = computed(() => [...props.room.slots].sort((a, b) => a.start - b.start))
const current = computed(() =>
  slots.value.find((s) => s.start <= props.start && props.start < s.end)
)
const next = computed(() => slots.value.find((s) => s.start > props.start))
</script>
<template>
  <section class="panel">
    <div class="section-heading">
      <div>
        <span class="eyebrow">教室详情</span>
        <h2>{{ room.id }} 教室</h2>
      </div>
      <span class="pill" :class="{ positive: room.eligible }">{{
        room.eligible ? '整段可用' : '未覆盖全程'
      }}</span>
    </div>
    <p class="muted">
      开放 {{ time(room.opens) }}–{{ time(room.closes)
      }}<template v-if="room.available_until">
        · 当前可用至 {{ time(room.available_until) }}</template
      >。余座以到场情况为准。
    </p>
    <p data-testid="current-slot">
      <strong v-if="current"
        >当前 {{ time(current.start) }}–{{ time(current.end) }} · {{ current.title }}</strong
      ><strong v-else>{{
        start < room.opens || start >= room.closes ? '当前不在开放时段' : '当前空闲'
      }}</strong>
    </p>
    <p data-testid="next-slot" class="muted">
      {{ next ? '下一项 ' + time(next.start) + ' · ' + next.title : '当日后续没有安排' }}
    </p>
    <div v-for="slot in slots" :key="slot.id" class="schedule">
      <span>{{ time(slot.start) }}–{{ time(slot.end) }}</span
      ><b>{{ slot.title }}</b>
    </div>
    <slot></slot>
  </section>
</template>
