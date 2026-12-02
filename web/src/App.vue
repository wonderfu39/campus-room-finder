<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import AdminPanel from './AdminPanel.vue'
import FloorMap from './FloorMap.vue'
import { api, ApiError, minutes, time, type Board, type Session } from './model'

const user = ref<Session|null>(null), board = ref<Board|null>(null)
const username = ref('student'), password = ref('roomdemo'), busy = ref(false), error = ref(''), info = ref('')
const start = ref('14:00'), end = ref('16:00'), chosen = ref('305')
const room = computed(() => board.value?.rooms.find(r => r.id === chosen.value))
const startNum = computed(() => minutes(start.value)), endNum = computed(() => minutes(end.value))
const names = { student:'学生',admin:'管理员',club:'借用人' }
let revision = 0
function report(e: unknown) {
  error.value = e instanceof Error ? e.message : '无法连接服务。'
  if (e instanceof ApiError && e.status === 401) { user.value = null; board.value = null }
}
async function refresh() {
  const rev = ++revision
  if (!user.value) return
  if (!(startNum.value >= 0 && endNum.value <= 1440 && startNum.value < endNum.value)) {
    board.value = null; error.value = '结束时间需要晚于开始时间。'; return
  }
  try {
    const data = await api<Board>('/board?start='+startNum.value+'&end='+endNum.value)
    if (rev !== revision) return
    board.value = data; error.value = ''
  } catch (e) { if (rev === revision) {board.value = null;report(e)} }
}
async function login() {
  busy.value = true; error.value = ''; info.value = ''
  try { user.value = await api<Session>('/session','POST',{username: username.value,password: password.value}); await refresh() }
  catch (e) { report(e) } finally { busy.value = false }
}
async function logout() {
  try { await api('/session','DELETE'); ++revision; user.value=null; board.value=null; info.value=''; error.value='' } catch(e) {report(e)}
}
async function mutate(path: string, method: string, data: unknown, message: string) {
  if (busy.value) return
  busy.value = true; info.value = ''; error.value = ''
  try { await api(path,method,data); await refresh(); info.value = message } catch(e) {report(e)} finally {busy.value=false}
}
onMounted(async()=>{try {user.value=await api<Session>('/session');await refresh()} catch(e) { if (!(e instanceof ApiError && e.status===401)) report(e) }})
watch([start,end],refresh)
</script>
<template>
  <header class="mast"><div class="mast-inner"><a class="brand" href="./" aria-label="哪间空首页"><i class="mark" aria-hidden="true"></i>哪间空</a><span class="mast-divider"></span><span class="mast-caption">校园教室导览</span><span class="mast-spacer"></span><template v-if="user"><span class="identity">{{names[user.role]}} · {{user.username}}</span><button class="plain" @click="logout">退出</button></template></div></header>
  <main v-if="!user" class="login-layout">
    <section class="login-story"><span class="eyebrow">教学楼 A / 三层</span><h1>找一间，<br>能坐到下课的教室。</h1><p>按预计结束时间查找可连续使用的教室，安排有变时及时换室。</p>
      <div class="entry-map" aria-hidden="true"><span v-for="n in 8" :key="n" :class="{lit:n===5}">{{300+n}}</span></div>
    </section>
    <section class="panel login-panel"><span class="eyebrow">教学楼工作台</span><h2>进入演示日</h2><form class="stack" @submit.prevent="login">
      <div class="quick"><button type="button" @click="username='student'" :class="{active:username==='student'}">学生</button><button type="button" @click="username='admin'" :class="{active:username==='admin'}">管理员</button></div>
      <label>演示账号<input data-testid="account" v-model="username" required autocomplete="username"></label>
      <label>密码<input data-testid="password" type="password" v-model="password" required autocomplete="current-password"></label>
      <button class="primary" data-testid="login" :disabled="busy">进入工作台 <span>→</span></button>
      <p v-if="error" class="error" role="alert">{{error}}</p>
    </form></section>
  </main>
  <main v-else class="workspace">
    <section class="topline"><div><span class="eyebrow">校园空间 / 演示日</span><h1>{{user.role==='student' ? '自习教室' : '用室工作台'}}</h1></div><button class="refresh" data-testid="refresh" @click="refresh">↻ 刷新安排</button></section>
    <div class="query"><div><span class="eyebrow">自习时段</span><strong>计划学到几点？</strong></div><div class="times"><label>从<input data-testid="query-start" type="time" v-model="start"></label><span>→</span><label>到<input data-testid="query-end" type="time" v-model="end"></label></div>
      <span v-if="board" class="result"><b>{{board.rooms.filter(r=>r.eligible).length}}</b> 间整段可用</span></div>
    <p v-if="error" class="error" role="alert">{{error}}</p><p v-if="info" class="success" role="status">{{info}}</p>
    <div v-if="board" class="layout"><div class="left">
      <FloorMap :rooms="board.rooms" :selected="chosen" :start="startNum" @select="chosen=$event" />
      <section class="panel" v-if="room"><div class="section-heading"><div><span class="eyebrow">教室详情</span><h2>{{room.id}} 教室</h2></div><span class="pill" :class="{positive:room.eligible}">{{room.eligible?'整段可用':'未覆盖全程'}}</span></div>
        <p class="muted">开放 {{time(room.opens)}}–{{time(room.closes)}}<template v-if="room.available_until"> · 当前可用至 {{time(room.available_until)}}</template>。余座以到场情况为准。</p>
        <div v-for="slot in room.slots" :key="slot.id" class="schedule"><span>{{time(slot.start)}}–{{time(slot.end)}}</span><b>{{slot.title}}</b></div>
        <button v-if="user.role==='student'" class="primary" data-testid="follow" :disabled="!room.eligible || busy || board.plans.some(p=>p.room_id===room?.id && p.start===startNum && p.end===endNum)" @click="mutate('/plans','POST',{room_id:room.id,start:startNum,end:endNum},'已关注本次自习。')">关注本次自习</button>
      </section></div>
      <aside><template v-if="user.role==='student'">
        <section class="panel"><span class="eyebrow">个人安排</span><h2>我的自习</h2><p v-if="!board.plans.length" class="muted">选择一间整段可用的教室，关注后即可收到换室提醒。</p>
          <article v-for="p in board.plans" :key="p.id" class="plan"><div class="section-heading"><strong>{{p.room_id}} 教室</strong><button class="plain" :disabled="busy" @click="mutate('/plans/'+p.id,'DELETE',undefined,'已取消关注。')">取消关注</button></div><small>{{time(p.start)}}–{{time(p.end)}}</small>
            <div v-if="p.status==='affected'" class="warning"><strong>安排变更</strong><p>从 {{time(p.switch_at ?? p.start)}} 起需要换室，原定结束时间为 {{time(p.end)}}。</p>
              <p v-if="!p.alternatives.length">暂无覆盖剩余时段的备选教室。</p>
              <button v-for="alt in p.alternatives" :key="alt" class="primary" :disabled="busy" :data-testid="'switch-'+alt" @click="mutate('/plans/'+p.id+'/switch','POST',{room_id:alt},'已改选 '+alt+' 教室。')">改去 {{alt}} →</button>
            </div>
          </article>
        </section>
        <section class="panel"><span class="eyebrow">站内收件箱</span><h2>换室提醒 <span class="count">{{board.notifications.length}}</span></h2>
          <p v-if="!board.notifications.length" class="muted">暂无安排变更。</p><p v-for="n in board.notifications" :key="n.id" class="notice">{{n.message}}</p>
        </section>
      </template>
      <AdminPanel v-else-if="user.role==='admin'" :board="board" :busy="busy" @add="mutate('/occupancies','POST',$event,'临时用室已登记。')" @remove="mutate('/occupancies/'+$event,'DELETE',undefined,'临时用室已撤销。')" />
      </aside></div>
  </main>
</template>
