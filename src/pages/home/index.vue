<script setup lang="ts">
import { ref } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import UserAvatar from '../../components/UserAvatar.vue'
import { request, token, type Session, type Feed, type Post } from '../../lib/api'
import { openFeed } from '../../lib/feed-navigation'
import AppIcon from '../../components/AppIcon.vue'
import DemoShell from '../../components/demo/DemoShell.vue'
import DemoSheet from '../../components/demo/DemoSheet.vue'
import QuestionCard from '../../components/demo/QuestionCard.vue'
import { togetherDays, upcoming, dayDistance, currentMood, navigate, displayDate, type Panel } from '../../demo/store'
const panel = ref<Panel>(null)
const session = ref<Session | null>(null)
const recent = ref<Post[]>([])
const loading = ref(false)
const loadError = ref('')
let refreshId = 0
async function loadRecent() {
  const id = ++refreshId
  recent.value = []
  session.value = null
  loadError.value = ''
  loading.value = false
  if (!token()) return
  loading.value = true
  try {
    const current = await request<Session>('/me')
    if (id !== refreshId) return
    session.value = current
    if (current.room) {
      const feed = await request<Feed>('/posts')
      if (id === refreshId) recent.value = feed.posts.slice(0, 2)
    }
  } catch (error) {
    if (id === refreshId) loadError.value = error instanceof Error ? error.message : '动态加载失败 请重试'
  } finally {
    if (id === refreshId) loading.value = false
  }
}
onShow(loadRecent)
onHide(() => { panel.value = null; refreshId++ })
function compose() { openFeed('compose') }
</script>
<template>
  <DemoShell title="我们的小窝" preview-label="动态已接入 · 新模块为示例">
    <template #action><button role="button" class="demo-couple" aria-label="我们的空间" @click="openFeed('settings')"><view class="demo-avatar"><UserAvatar :person="session?.user"/></view><view class="demo-avatar partner"><UserAvatar :person="session?.room?.members.find(person => person.id !== session?.user.id)"/></view></button></template>
    <view class="demo-together-hero">
      <view class="demo-together-copy"><text class="demo-section-label">从相遇，到每一个今天</text><view class="demo-day-count"><text>{{ togetherDays }}</text><text class="unit">天</text></view><text class="demo-together-caption">普通的日子 因为你变得特别</text></view>
      <view class="demo-hero-mark"><view class="demo-orbit"/><view class="demo-orbit second"/><view class="demo-heart-disc"><AppIcon name="heart" :size="42" light/></view><view class="demo-orbit-point"/></view>
    </view>
    <button role="button" v-if="upcoming" class="demo-anniversary-strip" @click="panel='anniversary'"><view class="demo-inline"><AppIcon name="calendar-heart" :size="17"/><text>{{ upcoming.title }}</text></view><text>还有 <text class="demo-blue">{{ dayDistance(upcoming.date) }}</text> 天</text><AppIcon name="chevron-right" :size="15"/></button>
    <button role="button" v-else class="demo-anniversary-strip" @click="panel='anniversary'"><text>记一个重要的日子</text><AppIcon name="plus" :size="17"/></button>

    <view class="demo-quick-actions">
      <button role="button" class="demo-quick-action" @click="panel='mood'"><view class="demo-action-icon"><AppIcon name="smile" :size="25"/></view><view><text>{{ currentMood ? '今天 · '+currentMood.name : '记下心情' }}</text><text class="demo-help">{{ currentMood ? '看看此刻的自己' : '照顾每一种小情绪' }}</text></view></button>
      <button role="button" class="demo-quick-action" @click="compose"><view class="demo-action-icon"><AppIcon name="camera" :size="25"/></view><view><text>存下一刻</text><text class="demo-help">一句话 也值得留下</text></view></button>
    </view>
    <QuestionCard @open="panel='question'"/>

    <view class="demo-section-row"><text class="demo-section-title">最近时光</text><button role="button" class="demo-text-link" @click="navigate('memories')">查看全部<AppIcon name="arrow-right" :size="14"/></button></view>
    <button role="button" v-for="post in recent" :key="post.id" class="demo-recent" @click="openFeed()">
      <image v-if="post.images.length" :src="post.images[0].thumbnail" mode="aspectFill"/><view v-else class="demo-recent-text-icon"><AppIcon name="align-left" :size="23"/></view>
      <view class="demo-recent-copy"><text>{{ post.content.split('\n')[0] || post.location?.name || '一起留下的照片' }}</text><text class="demo-date">{{ displayDate(post.happenedOn) }} · {{ post.location?.name || post.author.name }}</text></view>
      <AppIcon name="chevron-right" :size="15"/>
    </button>
    <view v-if="loading" class="demo-empty"><text>正在读取我们的时光</text></view>
    <view v-else-if="loadError" class="demo-empty"><text>{{ loadError }}</text><button role="button" class="demo-text-link" @click="loadRecent">重新加载动态</button></view>
    <view v-else-if="!session" class="demo-empty"><text>登录后查看你们保存的动态</text><button role="button" class="demo-text-link" @click="openFeed()">进入我们的时光</button></view>
    <view v-else-if="!session.room" class="demo-empty"><text>加入双人空间 查看共同的时光</text><button role="button" class="demo-text-link" @click="openFeed()">打开我们的空间</button></view>
    <view v-else-if="!recent.length" class="demo-empty"><text>今天有什么想留下来的？</text><button role="button" class="demo-text-link" @click="compose">存下我们的第一刻</button></view>
    <template #overlay><DemoSheet v-model="panel"/></template>
  </DemoShell>
</template>
