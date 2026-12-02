<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import { time, minutes, type Board, type Booking } from './model'

const props = defineProps<{
  board: Board
  busy: boolean
  initial?: Booking | null
  temporary?: boolean
}>()
const emit = defineEmits<{
  submit: [payload: { room_id: string; title: string; start: number; end: number }]
  cancel: []
}>()
const roomId = ref('305'),
  title = ref(''),
  start = ref('15:10'),
  end = ref('16:10'),
  error = ref('')
const titleInput = ref<HTMLInputElement | null>(null)
const prefix = computed(() => (props.temporary ? 'occ-' : 'req-'))
const room = computed(() => props.board.rooms.find((r) => r.id === roomId.value))
const duration = computed(() => minutes(end.value) - minutes(start.value))
watch(
  () => props.initial,
  (item) => {
    title.value = item?.title ?? ''
    roomId.value =
      item?.room_id ??
      props.board.rooms.find((r) => r.id === '305')?.id ??
      props.board.rooms[0]?.id ??
      ''
    start.value = item ? time(item.start) : '15:10'
    end.value = item ? time(item.end) : '16:10'
    error.value = ''
  },
  { immediate: true },
)
function focus() {
  titleInput.value?.focus()
}
defineExpose({ focus })
function submit() {
  const begin = minutes(start.value),
    finish = minutes(end.value)
  if (!title.value.trim()) {
    error.value = '请填写用室用途。'
    focus()
    return
  }
  if (!Number.isFinite(duration.value) || duration.value <= 0) {
    error.value = '结束时间须晚于开始时间。'
    return
  }
  if (!room.value || begin < room.value.opens || finish > room.value.closes) {
    error.value = '所选时段超出教室开放时间。'
    return
  }
  error.value = ''
  emit('submit', { room_id: roomId.value, title: title.value.trim(), start: begin, end: finish })
}
</script>

<template>
  <form class="booking-form" @submit.prevent="submit" @input="error = ''">
    <label class="desk-field">
      <span>{{ temporary ? '用室事项' : '用室用途' }}</span>
      <input
        ref="titleInput"
        v-model="title"
        :data-testid="prefix + 'title'"
        :placeholder="temporary ? '例如：毕业答辩' : '例如：社团读书会'"
        maxlength="100"
        required
      />
    </label>
    <label class="desk-field">
      <span>借用教室</span>
      <select v-model="roomId" :data-testid="prefix + 'room'">
        <option v-for="r in board.rooms" :key="r.id" :value="r.id">{{ r.id }} 教室</option>
      </select>
    </label>
    <div class="times-row">
      <label class="desk-field"
        ><span>开始时间</span
        ><input v-model="start" type="time" :data-testid="prefix + 'start'" required
      /></label>
      <span aria-hidden="true">—</span>
      <label class="desk-field"
        ><span>结束时间</span
        ><input v-model="end" type="time" :data-testid="prefix + 'end'" required
      /></label>
    </div>
    <p v-if="room" class="opening">
      <AppIcon name="clock" /> 教室开放 {{ time(room.opens) }}–{{ time(room.closes) }}
      <span v-if="duration > 0"> · 共 {{ duration }} 分钟</span>
    </p>
    <p v-if="error" class="desk-message problem" role="alert">{{ error }}</p>
    <div class="form-actions">
      <button
        class="desk-button primary-action submit-action"
        :data-testid="prefix + 'submit'"
        :disabled="busy"
      >
        {{ temporary ? '登记安排' : initial ? '保存修改' : '提交申请' }}<AppIcon name="arrow" />
      </button>
      <button
        v-if="initial || temporary"
        type="button"
        class="desk-button secondary-action"
        :disabled="busy"
        @click="$emit('cancel')"
      >
        取消{{ temporary ? '登记' : '修改' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.booking-form {
  display: grid;
  gap: 19px;
}
.times-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: end;
  gap: 10px;
}
.times-row > span {
  color: #827c70;
  padding-bottom: 14px;
}
.opening {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  margin: -9px 0 0;
  font-size: 0.78rem;
  color: var(--desk-muted);
  line-height: 1.5;
}
.opening svg {
  width: 14px;
  height: 14px;
  margin-right: 2px;
}
.form-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}
.submit-action {
  justify-content: space-between;
  min-width: 142px;
}
@media (max-width: 540px) {
  .times-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .times-row > span {
    display: none;
  }
  .booking-form .times-row input {
    padding-inline: 6px;
    font-size: 15px;
  }
}
@media (max-width: 354px) {
  .times-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
}
</style>
