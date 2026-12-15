<script setup lang="ts">
import { computed, ref } from 'vue'
import DemoShell from './DemoShell.vue'
import AppIcon from '../AppIcon.vue'
import { demo, today, newId, questionFor, dayDistance } from '../../demo/store'

const props = defineProps<{ kind: 'wishes' | 'anniversaries' | 'answers' }>()
const title = computed(() => ({ wishes: '我们的愿望', anniversaries: '纪念日', answers: '问答历史' })[props.kind])
const text = ref('')
const date = ref(today.value)
const history = computed(() => Object.entries(demo.answers).sort(([a], [b]) => b.localeCompare(a)))
const anniversaries = computed(() => [...demo.anniversaries].sort((a, b) => a.date.localeCompare(b.date)))
function back() {
  if (getCurrentPages().length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/together/index' })
}
function add() {
  if (!text.value.trim()) return
  if (props.kind === 'wishes') demo.wishes.unshift({ id: newId(), title: text.value.trim(), done: false })
  else demo.anniversaries.push({ id: newId(), title: text.value.trim(), date: date.value })
  text.value = ''
}
</script>

<template>
  <DemoShell :title="title" back @back="back">
    <template v-if="kind==='wishes'">
      <view class="demo-section-row first"><text class="demo-section-title">全部愿望</text><text class="demo-count">{{ demo.wishes.filter(item => item.done).length }} / {{ demo.wishes.length }} 已实现</text></view>
      <view class="demo-wish-card">
        <button v-for="wish in demo.wishes" :key="wish.id" role="button" class="demo-wish-row" @click="wish.done=!wish.done"><view class="demo-checkbox" :class="{ checked: wish.done }"><AppIcon v-if="wish.done" name="check" :size="14" light/></view><text :class="{ 'demo-strike': wish.done }">{{ wish.title }}</text></button>
        <text v-if="!demo.wishes.length" class="demo-empty-copy">许下第一个共同愿望</text>
      </view>
      <view class="demo-section-row"><text class="demo-section-title">再许一个愿望</text></view>
      <view class="demo-input-row"><input v-model="text" class="demo-input" placeholder="还想一起做什么" maxlength="80" @confirm="add"/><button role="button" class="demo-primary compact" :disabled="!text.trim()" @click="add">添加愿望</button></view>
    </template>
    <template v-else-if="kind==='anniversaries'">
      <view class="demo-wish-card"><view v-for="item in anniversaries" :key="item.id" class="demo-info-row"><view><text>{{ item.title }}</text><text class="demo-date">{{ item.date }}</text></view><text>{{ dayDistance(item.date)===0 ? '就是今天' : dayDistance(item.date)>0 ? `还有 ${dayDistance(item.date)} 天` : `已经过去 ${-dayDistance(item.date)} 天` }}</text></view><text v-if="!anniversaries.length" class="demo-empty-copy">记下第一个重要的日子</text></view>
      <view class="demo-section-row"><text class="demo-section-title">记一个重要的日子</text></view>
      <input v-model="text" class="demo-input" placeholder="纪念日名称" maxlength="40"/>
      <picker mode="date" :value="date" @change="date=$event.detail.value"><view class="demo-info-row"><text>日期</text><text>{{ date }} ›</text></view></picker>
      <button role="button" class="demo-primary wide" :disabled="!text.trim()" @click="add">添加纪念日</button>
    </template>
    <template v-else>
      <text v-if="!history.length" class="demo-empty-copy">一起答完第一道题后，就可以在这里回看</text>
      <view v-for="[day,answer] in history" :key="day" class="demo-history-item"><text class="demo-date">{{ day }}</text><text class="demo-section-title">{{ questionFor(day).text }}</text><text>南南 · {{ answer }}</text><text class="demo-help">阿北（示例）· {{ questionFor(day).answer }}</text></view>
    </template>
  </DemoShell>
</template>
