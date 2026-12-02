<script setup lang="ts">
import { ref } from 'vue'
import { minutes, time, type Board } from './model'
defineProps<{ board: Board; busy: boolean }>()
const emit = defineEmits<{ add: [body: {room_id:string;title:string;start:number;end:number}]; remove: [id:number] }>()
const roomId = ref('305'), title = ref('临时答辩'), start = ref('15:10'), end = ref('16:10'), error = ref('')
function submit() {
  error.value = ''
  if (!title.value.trim() || minutes(start.value) >= minutes(end.value)) { error.value = '请填写事项，并将结束时间设在开始时间之后。'; return }
  emit('add',{room_id: roomId.value,title:title.value.trim(),start:minutes(start.value),end:minutes(end.value)})
}
</script>
<template>
  <section class="panel"><span class="eyebrow">教学管理</span><h2>登记临时用室</h2>
    <form class="stack" @submit.prevent="submit">
      <label>教室<select v-model="roomId" data-testid="occ-room"><option v-for="r in board.rooms" :key="r.id">{{r.id}}</option></select></label>
      <label>用室事项<input v-model="title" required maxlength="80" data-testid="occ-title"></label>
      <div class="two"><label>开始<input v-model="start" type="time" required data-testid="occ-start"></label><label>结束<input v-model="end" type="time" required data-testid="occ-end"></label></div>
      <p v-if="error" class="error">{{error}}</p><button :disabled="busy" class="primary" data-testid="occ-submit">登记安排</button>
    </form>
  </section>
  <section v-if="board.rooms.some(r=>r.slots.some(s=>s.kind==='temporary'))" class="panel"><h2>已登记临时用室</h2>
    <template v-for="room in board.rooms" :key="room.id"><div v-for="slot in room.slots.filter(s=>s.kind==='temporary')" :key="slot.id" class="line-item"><div><strong>{{room.id}} · {{slot.title}}</strong><small>{{time(slot.start)}} – {{time(slot.end)}}</small></div><button :disabled="busy" @click="$emit('remove',slot.id)">撤销</button></div></template>
  </section>
</template>
