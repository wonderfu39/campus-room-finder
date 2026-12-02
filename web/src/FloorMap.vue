<script setup lang="ts">
import { computed } from 'vue'
import { time, type Room } from './model'
const props = defineProps<{ rooms: Room[]; selected: string; start: number }>()
defineEmits<{ select: [id: string] }>()
const rows = computed(() => {
  const half = Math.ceil(props.rooms.length / 2)
  return [props.rooms.slice(0, half), props.rooms.slice(half)]
})
</script>
<template>
  <section class="map-pane">
    <header class="section-heading"><div><span class="eyebrow">教学楼 A · 三层</span><h2>楼层平面图</h2></div><span class="compass" aria-label="北向上">↑ N</span></header>
    <div class="drawing">
      <div class="drawing-edge">3F</div>
      <template v-for="(row,index) in rows" :key="index">
        <div class="corridor" v-if="index"><span>← 西楼梯</span><span>中央走廊</span><span>东楼梯 →</span></div>
        <div class="room-row" :style="{gridTemplateColumns:'repeat('+row.length+',minmax(0,1fr))'}">
          <button v-for="room in row" :key="room.id" class="map-room" :class="{ full:room.eligible, partial:!room.eligible && (room.available_until ?? 0) > start, selected:room.id === selected }" :data-testid="'room-'+room.id" :aria-pressed="selected === room.id" @click="$emit('select',room.id)">
            <strong>{{ room.id }}</strong><span>{{ room.eligible ? '整段可用' : (room.available_until ?? 0) > start ? '部分可用' : '时段占用' }}</span>
          </button>
        </div>
      </template>
    </div>
    <div class="legend"><span><i class="free"></i>整段可用</span><span><i class="part"></i>部分可用</span><span><i></i>时段占用</span></div>
  </section>
</template>
