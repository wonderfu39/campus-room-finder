<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import BookingCard from './BookingCard.vue'
import BookingForm from './BookingForm.vue'
import { api, time, type Board, type Booking } from './model'

const props = defineProps<{ board: Board; items: Booking[]; busy?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const editing = ref<Booking | null>(null),
  sending = ref(false),
  formKey = ref(0)
const error = ref(''),
  receipt = ref(''),
  showAll = ref(false)
const form = ref<InstanceType<typeof BookingForm> | null>(null)
const records = computed(() => (showAll.value ? props.items : props.items.slice(0, 4)))
async function edit(item: Booking) {
  editing.value = item
  error.value = ''
  receipt.value = ''
  await nextTick()
  form.value?.focus()
}
function cancel() {
  editing.value = null
  error.value = ''
}
async function submit(body: { room_id: string; title: string; start: number; end: number }) {
  if (sending.value || props.busy) return
  sending.value = true
  error.value = ''
  receipt.value = ''
  const original = editing.value
  try {
    await api(
      original ? '/requests/' + original.id : '/requests',
      original ? 'PATCH' : 'POST',
      body,
    )
    receipt.value =
      (original ? '原申请已更新' : '申请已提交') +
      '，' +
      body.room_id +
      ' 教室 ' +
      time(body.start) +
      '–' +
      time(body.end) +
      '，等待管理员审批。'
    editing.value = null
    formKey.value++
  } catch (e) {
    error.value = e instanceof Error ? e.message : '未能提交，请稍后重试。'
  } finally {
    sending.value = false
    emit('changed')
  }
}
</script>

<template>
  <div class="staff-grid borrower-grid">
    <section class="desk-card">
      <div class="section-title">
        <span class="section-icon"><AppIcon :name="editing ? 'calendar' : 'book'" /></span>
        <h2>{{ editing ? '修改原申请' : '填写借用信息' }}</h2>
      </div>
      <p v-if="editing" class="desk-subtitle">
        正在修改「{{ editing.title }}」，保存后仍使用申请 #{{ editing.id }}。
      </p>
      <BookingForm
        ref="form"
        :key="formKey"
        :board="board"
        :busy="sending || !!busy"
        :initial="editing"
        @submit="submit"
        @cancel="cancel"
      />
      <p v-if="error" role="alert" class="desk-message problem">{{ error }}</p>
      <p v-if="receipt" role="status" class="desk-message good" data-testid="req-feedback">
        <AppIcon name="check" />{{ receipt }}
      </p>
    </section>
    <section class="desk-card records" aria-label="我的申请">
      <div class="section-title">
        <span class="section-icon quiet"><AppIcon name="inbox" /></span>
        <h2>我的申请</h2>
        <span class="section-count">{{ items.length }}</span>
      </div>
      <div v-if="!items.length" class="desk-empty">
        <AppIcon name="inbox" /><strong>还没有借用申请</strong>
        <p>提交后可以在这里查看审批结果，待审批时也可以改期。</p>
      </div>
      <BookingCard
        v-for="item in records"
        :key="item.id"
        :item="item"
        :board="board"
        :busy="sending || !!busy"
        @action="edit(item)"
      />
      <button v-if="items.length > 4" class="desk-link expand" @click="showAll = !showAll">
        {{ showAll ? '收起记录' : '查看全部 ' + items.length + ' 条申请'
        }}<AppIcon name="chevron" />
      </button>
    </section>
  </div>
</template>

<style scoped>
.expand {
  margin-top: 16px;
}
</style>
