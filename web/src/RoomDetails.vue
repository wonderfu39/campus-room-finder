<script setup lang="ts">
import { computed, ref } from 'vue'
import { time, type Room } from './model'

const props = defineProps<{ room: Room; start: number }>()
defineEmits<{ back: [] }>()
const section = ref<HTMLElement>()
function reveal() {
  if (!section.value) return
  section.value.focus({ preventScroll: true })
  section.value.scrollIntoView({
    block: 'center',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}
defineExpose({ reveal })
const slots = computed(() => [...props.room.slots].sort((a, b) => a.start - b.start))
const current = computed(() =>
  slots.value.find((s) => s.start <= props.start && props.start < s.end),
)
const next = computed(() => slots.value.find((s) => s.start > props.start))
const closed = computed(() => props.start < props.room.opens || props.start >= props.room.closes)
const currentLabel = computed(() => {
  if (current.value)
    return (
      '当前 ' +
      time(current.value.start) +
      '–' +
      time(current.value.end) +
      ' · ' +
      current.value.title
    )
  return closed.value ? '当前不在开放时间' : '当前空闲'
})
</script>

<template>
  <section ref="section" tabindex="-1" class="day-card" :aria-label="room.id + ' 教室当天课表'">
    <header>
      <div>
        <span>当天课表</span>
        <h2>{{ room.id }} 教室</h2>
      </div>
      <button type="button" class="back-map" @click="$emit('back')">↑ 返回楼层图</button>
    </header>
    <p class="day-note">开门 {{ time(room.opens) }} · 关门 {{ time(room.closes) }}</p>
    <div class="day-status">
      <p data-testid="current-slot">
        <i :class="{ taken: current || closed }"></i><b>{{ currentLabel }}</b>
      </p>
      <p data-testid="next-slot">
        {{ next ? '下一项 ' + time(next.start) + ' · ' + next.title : '今天没有下一项安排' }}
      </p>
    </div>
    <ul v-if="slots.length" class="room-schedule">
      <li v-for="slot in slots" :key="slot.id">
        <time>{{ time(slot.start) }}–{{ time(slot.end) }}</time
        ><span>{{ slot.title }}</span>
      </li>
    </ul>
    <p v-else class="day-note">今天没有课程或临时用室。</p>
    <slot />
  </section>
</template>

<style scoped>
.day-card {
  box-sizing: border-box;
  min-width: 0;
  background: #fffefc;
  color: #282924;
  border: 1px solid #dedcd3;
  border-radius: 18px;
  padding: clamp(17px, 2.4vw, 26px);
}
.day-card header > div > span,
.day-note,
.day-status p + p {
  font-size: 13px;
  color: #67685e;
}
.day-card header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.day-card:focus {
  outline: none;
}
.day-card:focus-visible {
  outline: 2px solid #a14d32;
  outline-offset: 3px;
}
.back-map {
  display: none;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: #85482f;
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  padding: 7px 5px;
}
@media (max-width: 660px) {
  .back-map {
    display: inline-flex;
  }
}
.day-card h2 {
  margin: 4px 0 0;
  font:
    600 clamp(21px, 2.5vw, 25px) / 1.4 'Songti SC',
    'STSong',
    'Noto Serif CJK SC',
    serif;
  color: #282924;
}
.day-note {
  margin: 5px 0 17px;
  line-height: 1.6;
}
.day-status {
  background: #f4f4ee;
  border-radius: 10px;
  padding: 11px 13px;
}
.day-status p {
  margin: 0;
  font-size: 14px;
  line-height: 1.55;
}
.day-status p + p {
  padding: 2px 0 0 15px;
}
.day-status i {
  vertical-align: middle;
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #668564;
  margin-right: 8px;
}
.day-status i.taken {
  background: #a16b48;
}
.day-status b {
  font-weight: 600;
}
.room-schedule {
  list-style: none;
  padding: 0;
  margin: 12px 0 0;
}
.room-schedule li {
  display: flex;
  gap: 12px;
  align-items: baseline;
  padding: 10px 0;
  border-bottom: 1px solid #ece9e0;
  font-size: 14px;
  color: #3f403a;
}
.room-schedule li:last-child {
  border: 0;
}
.room-schedule time {
  white-space: nowrap;
  font:
    500 12px/1.4 ui-monospace,
    'SFMono-Regular',
    monospace;
  color: #65665c;
}
.room-schedule span {
  overflow-wrap: anywhere;
}
</style>
