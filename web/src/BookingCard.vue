<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'
import { time, type Board, type Booking } from './model'

const props = defineProps<{ item: Booking; board: Board; admin?: boolean; busy: boolean }>()
defineEmits<{ action: [] }>()
const statuses = { pending: '待审批', approved: '已批准', cancelled: '已撤销' }
const clashes = computed(() => {
  if (props.item.status !== 'pending') return []
  const room = props.board.rooms.find((r) => r.id === props.item.room_id)
  return (room?.slots ?? [])
    .filter((s) => s.start < props.item.end && props.item.start < s.end)
    .map((s) => ({
      id: s.id,
      title: s.title,
      start: Math.max(s.start, props.item.start),
      end: Math.min(s.end, props.item.end),
    }))
})
</script>

<template>
  <article class="booking" :data-testid="'booking-' + item.id">
    <div class="booking-head">
      <strong>{{ item.title }}</strong>
      <span class="status" :class="item.status">{{ statuses[item.status] }}</span>
    </div>
    <div class="booking-meta">
      <span><AppIcon name="door" />{{ item.room_id }} 教室</span>
      <span><AppIcon name="clock" />{{ time(item.start) }}–{{ time(item.end) }}</span>
      <span v-if="admin"><AppIcon name="users" />借用人 {{ item.owner }}</span>
    </div>
    <div v-if="clashes.length" class="clashes">
      <span v-for="c in clashes" :key="c.id" class="conflict">
        <AppIcon name="calendar" />
        <span
          ><strong>{{ time(c.start) }}–{{ time(c.end) }} 冲突</strong> · {{ c.title }}</span
        >
      </span>
      <p>借用人可在原申请中调整教室或时间。</p>
    </div>
    <div v-if="item.status === 'pending'" class="booking-action">
      <span v-if="admin && !clashes.length" class="clear"
        ><AppIcon name="check" /> 与已排时段无冲突</span
      >
      <button
        type="button"
        :class="admin ? 'desk-button primary-action' : 'desk-button secondary-action'"
        :disabled="busy || (admin && clashes.length > 0)"
        :data-testid="(admin ? 'approve-' : 'edit-') + item.id"
        @click="$emit('action')"
      >
        <AppIcon :name="admin ? (clashes.length ? 'alert' : 'check') : 'calendar'" />{{
          admin ? (clashes.length ? '时段冲突，暂不能批准' : '批准用室') : '改期或换教室'
        }}
      </button>
    </div>
  </article>
</template>

<style scoped>
.booking {
  border-top: 1px solid var(--desk-line);
  padding: 20px 0;
}
.booking:last-child {
  padding-bottom: 0;
}
.booking-head,
.booking-meta,
.booking-action,
.booking-meta span,
.clear,
.conflict {
  display: flex;
  align-items: center;
}
.booking-head {
  justify-content: space-between;
  gap: 12px;
}
.booking-head > strong {
  font-size: 1.05rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.booking-meta {
  margin-top: 10px;
  gap: 6px 14px;
  flex-wrap: wrap;
  color: var(--desk-muted);
  font-size: 0.84rem;
}
.booking-meta span,
.clear,
.conflict {
  gap: 6px;
}
.booking-meta svg,
.clear svg,
.conflict svg {
  width: 15px;
  height: 15px;
  flex: none;
}
.status {
  white-space: nowrap;
  border-radius: 99px;
  font-size: 0.76rem;
  line-height: 1.2;
  padding: 5px 9px;
  background: #edece8;
  color: #5c5a54;
}
.status.pending {
  background: #f6ebdd;
  color: #795027;
}
.status.approved {
  background: #e8efe6;
  color: #466047;
}
.booking-action {
  gap: 12px;
  margin-top: 15px;
  justify-content: space-between;
  flex-wrap: wrap;
}
.clear {
  font-size: 0.81rem;
  color: #536c50;
}
.clashes {
  margin-top: 12px;
  padding: 11px 13px;
  border-radius: 10px;
  background: #fbefe9;
  color: #863e2c;
}
.conflict {
  font-size: 0.84rem;
  align-items: baseline;
}
.conflict svg {
  align-self: center;
}
.clashes p {
  font-size: 0.79rem;
  line-height: 1.5;
  margin: 5px 0 0;
}
</style>
