<script setup lang="ts">
import { computed, ref } from 'vue'
import { api, minutes, time, type Board, type Booking, type Session } from './model'

const props = defineProps<{ board: Board; items: Booking[]; user: Session }>()
const emit = defineEmits<{ changed: [] }>()
const roomId = ref('305'),
  title = ref('社团活动'),
  start = ref('15:10'),
  end = ref('16:10')
const editing = ref<number | null>(null),
  pending = ref(false),
  error = ref(''),
  feedback = ref('')
const pendingCount = computed(() => props.items.filter((row) => row.status === 'pending').length)
const stateNames = { pending: '待审批', approved: '已批准', cancelled: '已撤销' }
function edit(item: Booking) {
  editing.value = item.id
  roomId.value = item.room_id
  title.value = item.title
  start.value = time(item.start)
  end.value = time(item.end)
  error.value = ''
  feedback.value = ''
}
function conflicts(item: Booking) {
  if (item.status !== 'pending') return []
  const r = props.board.rooms.find((r) => r.id === item.room_id)
  return (
    r?.slots
      .filter((s) => s.start < item.end && s.end > item.start)
      .map((s) => ({
        title: s.title,
        start: Math.max(s.start, item.start),
        end: Math.min(s.end, item.end),
      })) || []
  )
}
async function submit() {
  if (pending.value) return
  pending.value = true
  error.value = ''
  feedback.value = ''
  try {
    if (!title.value.trim() || minutes(start.value) >= minutes(end.value))
      throw new Error('请填写事项，并使用有效的起止时间。')
    const id = editing.value
    await api(id === null ? '/requests' : '/requests/' + id, id === null ? 'POST' : 'PATCH', {
      room_id: roomId.value,
      title: title.value.trim(),
      start: minutes(start.value),
      end: minutes(end.value),
    })
    editing.value = null
    feedback.value = id === null ? '申请已送达，等待管理员审批。' : '申请已更新，可重新审批。'
    emit('changed')
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    pending.value = false
  }
}
async function approve(item: Booking) {
  if (pending.value) return
  pending.value = true
  error.value = ''
  feedback.value = ''
  try {
    await api('/requests/' + item.id + '/approve', 'POST')
    feedback.value = '已批准 ' + item.room_id + ' 教室的借用。'
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    pending.value = false
    emit('changed')
  }
}
</script>
<template>
  <section v-if="user.role === 'club'" class="panel">
    <span class="eyebrow">借用人</span>
    <h2>{{ editing === null ? '申请用室' : '修改申请 #' + editing }}</h2>
    <form class="stack" @submit.prevent="submit">
      <label
        >教室<select v-model="roomId" data-testid="req-room">
          <option v-for="r in board.rooms" :key="r.id">{{ r.id }}</option>
        </select></label
      >
      <label
        >活动名称<input v-model="title" data-testid="req-title" maxlength="80" required
      /></label>
      <div class="two">
        <label>开始<input type="time" v-model="start" data-testid="req-start" required /></label
        ><label>结束<input type="time" v-model="end" data-testid="req-end" required /></label>
      </div>
      <button class="primary" data-testid="req-submit" :disabled="pending">
        {{ editing === null ? '提交申请' : '保存修改' }}
      </button>
      <button v-if="editing !== null" type="button" @click="editing = null">取消编辑</button>
    </form>
  </section>
  <section class="panel booking-panel">
    <span class="eyebrow">{{ user.role === 'admin' ? '管理审批' : '借用记录' }}</span>
    <h2>
      {{ user.role === 'admin' ? '用室申请' : '我的申请' }}
      <span class="count">{{ pendingCount }} 待审批</span>
    </h2>
    <p class="error" v-if="error" role="alert">{{ error }}</p>
    <p v-if="feedback" class="success" role="status">{{ feedback }}</p>
    <p v-if="!items.length" class="muted">暂时没有申请。</p>
    <article v-for="item in items" :key="item.id" class="booking">
      <div class="section-heading">
        <b>{{ item.room_id }} · {{ item.title }}</b
        ><span class="pill">{{ stateNames[item.status] }}</span>
      </div>
      <small>{{ time(item.start) }}–{{ time(item.end) }} · {{ item.owner }}</small>
      <div class="booking-track" aria-label="借用时段">
        <i
          v-for="c in conflicts(item)"
          :key="c.start + '-' + c.end"
          :style="{
            left: ((c.start - item.start) / (item.end - item.start)) * 100 + '%',
            width: ((c.end - c.start) / (item.end - item.start)) * 100 + '%',
          }"
        ></i>
      </div>
      <small v-for="c in conflicts(item)" :key="c.title" class="conflict"
        >冲突 {{ time(c.start) }}–{{ time(c.end) }} · {{ c.title }}</small
      >
      <button
        v-if="item.status === 'pending' && user.role === 'admin'"
        :data-testid="'approve-' + item.id"
        :disabled="pending"
        @click="approve(item)"
      >
        批准用室
      </button>
      <button
        v-if="item.status === 'pending' && user.role === 'club'"
        :data-testid="'edit-' + item.id"
        :disabled="pending"
        @click="edit(item)"
      >
        改期或换教室
      </button>
    </article>
  </section>
</template>
