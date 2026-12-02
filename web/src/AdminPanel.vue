<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import BookingCard from './BookingCard.vue'
import BookingForm from './BookingForm.vue'
import { api, time, type Board, type Booking } from './model'

const props = defineProps<{
  board: Board
  items: Booking[]
  busy: boolean
  view: 'queue' | 'schedule' | 'register'
}>()
const emit = defineEmits<{
  view: [target: 'queue' | 'schedule' | 'register']
  changed: []
  mutate: [path: string, method: string, data: unknown, message: string]
}>()
const pending = computed(() => props.items.filter((r) => r.status === 'pending'))
const processed = computed(() => props.items.filter((r) => r.status !== 'pending'))
const slots = computed(() =>
  props.board.rooms
    .flatMap((room) => room.slots.map((s) => ({ ...s, room_id: room.id })))
    .sort((a, b) => a.start - b.start || a.room_id.localeCompare(b.room_id) || a.id - b.id),
)
const temporaryCount = computed(() => slots.value.filter((s) => s.kind === 'temporary').length)
const roomsFilter = ref('all'),
  temporaryOnly = ref(false),
  historyOpen = ref(false)
const visibleSlots = computed(() =>
  slots.value.filter(
    (s) =>
      (roomsFilter.value === 'all' || roomsFilter.value === s.room_id) &&
      (!temporaryOnly.value || s.kind === 'temporary'),
  ),
)
const scheduleReceipt = ref(''),
  scheduleError = ref('')
const sending = ref(false),
  error = ref(''),
  receipt = ref(''),
  removing = ref<number | null>(null)
async function approve(item: Booking) {
  if (sending.value || props.busy) return
  sending.value = true
  error.value = ''
  receipt.value = ''
  try {
    await api('/requests/' + item.id + '/approve', 'POST')
    receipt.value =
      '已批准「' +
      item.title +
      '」，' +
      item.room_id +
      ' 教室 ' +
      time(item.start) +
      '–' +
      time(item.end) +
      ' 已写入当日安排。'
  } catch (e) {
    error.value =
      '未能批准「' + item.title + '」。' + (e instanceof Error ? e.message : '请刷新后重试。')
  } finally {
    sending.value = false
    emit('changed')
  }
}
async function add(body: { room_id: string; title: string; start: number; end: number }) {
  if (sending.value || props.busy) return
  sending.value = true
  scheduleError.value = ''
  scheduleReceipt.value = ''
  try {
    await api('/occupancies', 'POST', body)
    roomsFilter.value = body.room_id
    temporaryOnly.value = true
    scheduleReceipt.value =
      '已登记「' +
      body.title +
      '」，' +
      body.room_id +
      ' 教室 ' +
      time(body.start) +
      '–' +
      time(body.end) +
      '。'
    emit('view', 'schedule')
  } catch (e) {
    scheduleError.value = e instanceof Error ? e.message : '未能登记，请稍后重试。'
  } finally {
    sending.value = false
    emit('changed')
  }
}
function remove(id: number, title: string) {
  removing.value = null
  scheduleReceipt.value = ''
  emit(
    'mutate',
    '/occupancies/' + id,
    'DELETE',
    undefined,
    '已撤销「' + title + '」，教室安排已更新。',
  )
}
function openSchedule() {
  roomsFilter.value = 'all'
  temporaryOnly.value = false
  emit('view', 'schedule')
}
</script>

<template>
  <div v-if="view === 'queue'" class="staff-grid">
    <section class="desk-card queue-card">
      <div class="section-title">
        <span class="section-icon"><AppIcon name="inbox" /></span>
        <h2>待审批申请</h2>
        <span class="section-count">{{ pending.length }}</span>
      </div>
      <p v-if="receipt" class="desk-message good" role="status" data-testid="approve-feedback">
        <AppIcon name="check" />{{ receipt }}
      </p>
      <p v-if="error" class="desk-message problem" role="alert" data-testid="approve-error">
        {{ error }}
      </p>
      <div v-if="!pending.length" class="desk-empty queue-empty">
        <span class="empty-seal"><AppIcon name="check" /></span>
        <strong>当前没有待审批申请</strong>
        <p>新的借用申请会出现在这里。你也可以先核对今天的课程和临时用室。</p>
        <button type="button" class="desk-button secondary-action" @click="openSchedule">
          查看当日安排<AppIcon name="arrow" />
        </button>
      </div>
      <BookingCard
        v-for="item in pending"
        :key="item.id"
        :item="item"
        :board="board"
        :busy="sending || busy"
        admin
        @action="approve(item)"
      />
    </section>
    <aside class="desk-card summary">
      <div class="section-title">
        <span class="section-icon quiet"><AppIcon name="building" /></span>
        <h2>当日概览</h2>
      </div>
      <dl class="numbers">
        <div>
          <dt>开放教室</dt>
          <dd>{{ board.rooms.length }} <small>间</small></dd>
        </div>
        <div>
          <dt>已排课程</dt>
          <dd>{{ slots.length - temporaryCount }} <small>项</small></dd>
        </div>
        <div>
          <dt>临时用室</dt>
          <dd>{{ temporaryCount }} <small>项</small></dd>
        </div>
      </dl>
      <button type="button" class="desk-link" @click="openSchedule">
        浏览全部安排<AppIcon name="arrow" />
      </button>
      <div class="history">
        <button
          type="button"
          class="history-toggle"
          :aria-expanded="historyOpen"
          data-testid="admin-history"
          @click="historyOpen = !historyOpen"
        >
          <span
            >已处理申请 <small>{{ processed.length }}</small></span
          ><AppIcon :class="{ turned: historyOpen }" name="chevron" />
        </button>
        <template v-if="historyOpen"
          ><p v-if="!processed.length" class="history-empty">暂无已处理申请。</p>
          <BookingCard
            v-for="item in processed"
            :key="item.id"
            :item="item"
            :board="board"
            :busy="busy"
            admin
        /></template>
      </div>
    </aside>
  </div>
  <div v-else class="staff-grid schedule-grid">
    <section v-if="view === 'register'" class="desk-card register-card">
      <div class="section-title">
        <span class="section-icon"><AppIcon name="plus" /></span>
        <h2>登记临时用室</h2>
      </div>
      <p class="desk-subtitle">登记后该时段立即生效，受影响的学生会收到换室提醒。</p>
      <p v-if="scheduleError" class="desk-message problem" role="alert">{{ scheduleError }}</p>
      <BookingForm
        :board="board"
        :busy="busy || sending"
        temporary
        @submit="add"
        @cancel="openSchedule"
      />
    </section>
    <section class="desk-card schedule-card" :class="{ 'full-width': view !== 'register' }">
      <div class="section-title">
        <span class="section-icon quiet"><AppIcon name="calendar" /></span>
        <h2>当日用室安排</h2>
        <span class="section-count">{{ visibleSlots.length }}</span>
      </div>
      <p
        v-if="view === 'schedule' && scheduleReceipt"
        class="desk-message good"
        role="status"
        data-testid="occ-feedback"
      >
        <AppIcon name="check" />{{ scheduleReceipt }}
      </p>
      <div class="schedule-filters">
        <label class="desk-field"
          ><span>教室</span
          ><select v-model="roomsFilter" data-testid="schedule-room">
            <option value="all">全部教室</option>
            <option v-for="r in board.rooms" :key="r.id" :value="r.id">{{ r.id }} 教室</option>
          </select></label
        >
        <label class="temporary-check"
          ><input
            v-model="temporaryOnly"
            type="checkbox"
            data-testid="schedule-temporary"
          />仅临时用室</label
        >
      </div>
      <div v-if="!visibleSlots.length" class="desk-empty">
        <AppIcon name="calendar" /><strong>所选范围暂无安排</strong>
      </div>
      <div v-for="slot in visibleSlots" :key="slot.id" class="slot-row">
        <div class="slot-time">{{ time(slot.start) }}–{{ time(slot.end) }}</div>
        <div class="slot-name">
          <strong>{{ slot.title }}</strong
          ><small
            >{{ slot.room_id }} 教室 · {{ slot.kind === 'temporary' ? '临时用室' : '课程' }}</small
          >
        </div>
        <button
          v-if="slot.kind === 'temporary' && removing !== slot.id"
          type="button"
          class="desk-link cancel-slot"
          :disabled="busy"
          :data-testid="'occ-remove-' + slot.id"
          @click="removing = slot.id"
        >
          撤销
        </button>
        <div v-if="removing === slot.id" class="confirm-remove">
          <span>撤销这项临时用室？</span
          ><button
            type="button"
            class="desk-link"
            :disabled="busy"
            :data-testid="'occ-confirm-' + slot.id"
            @click="remove(slot.id, slot.title)"
          >
            确认撤销</button
          ><button type="button" class="desk-link" @click="removing = null">保留</button>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.numbers {
  margin: 0 0 12px;
}
.numbers div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0;
  gap: 16px;
  border-top: 1px solid var(--desk-line);
}
.numbers dt,
.history-empty {
  color: var(--desk-muted);
  font-size: 0.88rem;
}
.numbers dd {
  font:
    1.55rem Georgia,
    serif;
  margin: 0;
}
.numbers dd small,
.history-toggle small {
  font:
    0.8rem system-ui,
    sans-serif;
  color: var(--desk-muted);
}
.history {
  margin-top: 21px;
  border-top: 1px solid var(--desk-line);
  padding-top: 4px;
}
.history-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0;
  background: transparent;
  border: 0;
  font-weight: 650;
  text-align: left;
}
.history-toggle small {
  margin-left: 5px;
}
.history-toggle svg {
  width: 16px;
  height: 16px;
  transform: rotate(0);
}
.history-toggle svg.turned {
  transform: rotate(180deg);
}
.empty-seal {
  display: grid;
  place-items: center;
  width: 50px;
  height: 50px;
  background: #e5eddf;
  border-radius: 50%;
  color: #526747;
}
.schedule-filters {
  display: flex;
  align-items: end;
  gap: 12px 24px;
  flex-wrap: wrap;
  padding-bottom: 17px;
}
.schedule-filters .desk-field {
  min-width: 145px;
}
.temporary-check {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 43px;
  color: var(--desk-muted);
  font-size: 0.84rem;
}
.temporary-check input {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--desk-accent);
}
.slot-row {
  border-top: 1px solid var(--desk-line);
  padding: 13px 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
}
.slot-time {
  font-size: 0.87rem;
  font-variant-numeric: tabular-nums;
  color: #524e44;
}
.slot-name {
  min-width: 0;
  flex: 1;
}
.slot-name strong,
.slot-name small {
  display: block;
}
.slot-name strong {
  overflow-wrap: anywhere;
  font-size: 0.94rem;
}
.slot-name small {
  margin-top: 3px;
  font-size: 0.79rem;
  color: var(--desk-muted);
}
.confirm-remove {
  border-radius: 8px;
  padding: 8px 10px;
  background: #faf0e9;
  width: 100%;
  font-size: 0.83rem;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.full-width {
  grid-column: 1 / -1;
}
</style>
