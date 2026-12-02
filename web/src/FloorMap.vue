<script setup lang="ts">
import { computed, ref } from 'vue'
import { type Room } from './model'

const props = defineProps<{ rooms: Room[]; selected: string; start: number }>()
defineEmits<{ select: [id: string] }>()

const section = ref<HTMLElement>()
function focusSelected() {
  const chosen = section.value?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
  if (!chosen) return
  chosen.focus({ preventScroll: true })
  chosen.scrollIntoView({
    block: 'center',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}
defineExpose({ focusSelected })

const rows = computed(() => {
  const half = Math.ceil(props.rooms.length / 2)
  return [props.rooms.slice(0, half), props.rooms.slice(half)].filter((row) => row.length)
})
function availability(room: Room) {
  if (room.eligible) return { kind: 'free', label: '全程可用' }
  if (room.available_until !== null && room.available_until > props.start) {
    return { kind: 'partial', label: '中途有安排' }
  }
  return { kind: 'occupied', label: '此时不可用' }
}
</script>

<template>
  <section ref="section" class="floor-card" aria-label="楼层平面图">
    <header class="floor-title">
      <div>
        <span>教学楼 A · 三层</span>
        <h2>楼层平面图</h2>
      </div>
      <span class="north" aria-label="北向上">↑ <b>N</b></span>
    </header>
    <div class="floor-drawing" v-if="rows.length">
      <template v-for="(row, index) in rows" :key="index">
        <div class="walkway" v-if="index">
          <span>西楼梯</span><b>中央走廊</b><span>东楼梯</span>
        </div>
        <div
          class="room-strip"
          :style="{ gridTemplateColumns: 'repeat(' + row.length + ', minmax(0,1fr))' }"
        >
          <button
            v-for="room in row"
            :key="room.id"
            type="button"
            class="map-door"
            :class="[availability(room).kind, { selected: room.id === selected }]"
            :data-testid="'room-' + room.id"
            :aria-pressed="room.id === selected"
            :aria-label="room.id + ' 教室，' + availability(room).label"
            @click="$emit('select', room.id)"
          >
            <strong>{{ room.id }}</strong
            ><small>{{ availability(room).label }}</small>
          </button>
        </div>
      </template>
    </div>
    <p v-else class="map-note">这层楼暂时没有教室资料。</p>
    <p v-if="rows.length" class="map-note">点教室看课表，实际余座以现场为准。</p>
  </section>
</template>

<style scoped>
.floor-card {
  min-width: 0;
  background: #fffefc;
  border: 1px solid #dedcd3;
  border-radius: 18px;
  padding: clamp(17px, 2.4vw, 26px);
  color: #282924;
}
.floor-title,
.walkway {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.floor-title {
  margin-bottom: 14px;
}
.floor-title > div > span,
.map-note {
  font-size: 13px;
  color: #67685e;
}
.floor-title h2 {
  font:
    600 clamp(21px, 2.5vw, 25px) / 1.4 'Songti SC',
    'STSong',
    'Noto Serif CJK SC',
    serif;
  margin: 4px 0 0;
  color: #282924;
}
.north {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 18px;
  color: #6b6c61;
}
.north b {
  font:
    600 12px/1.4 ui-monospace,
    monospace;
}
.floor-drawing {
  padding: clamp(12px, 2vw, 21px);
  border-radius: 12px;
  border: 1px solid #e0ddd1;
  background-color: #f5f3ec;
  background-image:
    linear-gradient(#e9e6db 1px, transparent 1px),
    linear-gradient(90deg, #e9e6db 1px, transparent 1px);
  background-size: 18px 18px;
}
.room-strip {
  display: grid;
  gap: 4px;
}
.map-door {
  box-sizing: border-box;
  position: relative;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 3px;
  min-width: 0;
  min-height: 74px;
  padding: 8px 2px;
  border: 1px solid #b8b8ab;
  border-radius: 4px;
  background: #eeede7;
  color: #5b5d54;
  cursor: pointer;
  transition:
    transform 0.16s,
    box-shadow 0.16s;
  text-align: center;
}
.map-door.free {
  background: #dce8d9;
  border-color: #8fa58a;
  color: #315435;
}
.map-door.partial {
  background: #f1e6d1;
  border-color: #c7b38b;
  color: #614d30;
}
.map-door.selected {
  box-shadow: inset 0 0 0 2px #a14d32;
}
.map-door strong {
  font:
    600 clamp(18px, 2vw, 25px) / 1.13 ui-monospace,
    'SFMono-Regular',
    monospace;
  color: inherit;
  letter-spacing: -0.03em;
}
.map-door small {
  font-size: clamp(9px, 1.55vw, 12px);
  color: inherit;
  line-height: 1.35;
  white-space: nowrap;
}
.map-door:focus-visible {
  outline: 3px solid #88442f;
  outline-offset: 2px;
  z-index: 1;
}
.walkway {
  padding: 11px 2px;
  color: #66685e;
  font-size: 11px;
}
.walkway b {
  font-weight: 500;
  letter-spacing: 0.2em;
}
.map-note {
  margin: 14px 0 0;
  line-height: 1.6;
}
@media (hover: hover) {
  .map-door:hover {
    transform: translateY(-2px);
  }
}
@media (max-width: 480px) {
  .floor-card {
    padding: 16px;
  }
  .floor-drawing {
    padding: 9px;
  }
  .map-door {
    min-height: 64px;
  }
  .walkway {
    font-size: 10px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .map-door {
    transition: none;
  }
  .map-door:hover {
    transform: none;
  }
}
</style>
