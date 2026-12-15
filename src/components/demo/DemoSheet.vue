<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { onHide } from '@dcloudio/uni-app'
import AppIcon from '../AppIcon.vue'
import { demo, today, moods, currentMood, dailyQuestion, myAnswer, answerQuestion, recordMood, newId, resetDemo, questionFor, displayDate, seaPhoto, type Panel, type DemoPost } from '../../demo/store'

const props = defineProps<{ modelValue: Panel; post?: DemoPost | null; game?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: Panel] }>()
const shown = ref<Panel>(null)
const entered = ref(false)
const text = ref('')
const date = ref(today.value)
const location = ref('')
const photo = ref(false)
const moodName = ref('开心')
const shared = ref(false)
const chatText = ref('')
const chatting = ref(false)
const guess = ref('')
const messages = ref<{ who: string; text: string }[]>([])
let closeTimer: ReturnType<typeof setTimeout> | undefined
let replyTimer: ReturnType<typeof setTimeout> | undefined
const titles: Record<Exclude<Panel, null>, string> = {
  space: '我们的空间', mood: '记下此刻的心情', compose: '存下一刻', question: '今日问答',
  history: '一起回答过的问题', post: '这一刻', wish: '我们的愿望', anniversary: '纪念日',
  chat: '和团团聊聊天', game: '玩一会', petSettings: '认识我们的小伙伴',
}
const title = computed(() => shown.value === 'chat' ? `和${demo.petName}聊聊天` : shown.value === 'compose' && props.post ? '编辑这一刻' : shown.value ? titles[shown.value] : '')
const canSavePost = computed(() => Boolean(text.value.trim() || photo.value || location.value.trim()))
const history = computed(() => Object.entries(demo.answers).sort(([a], [b]) => b.localeCompare(a)))

watch(() => props.modelValue, async panel => {
  clearTimeout(closeTimer)
  clearTimeout(replyTimer)
  chatting.value = false
  if (!panel) {
    entered.value = false
    closeTimer = setTimeout(() => { shown.value = null; uni.showTabBar({ animation: true }) }, 180)
    return
  }
  shown.value = panel
  text.value = ''
  date.value = today.value
  location.value = ''
  photo.value = false
  guess.value = ''
  if (panel === 'compose' && props.post) {
    text.value = props.post.content
    date.value = props.post.date
    location.value = props.post.location
    photo.value = props.post.photo
  }
  if (panel === 'mood') {
    moodName.value = currentMood.value?.name || '开心'
    text.value = currentMood.value?.note || ''
    shared.value = currentMood.value?.shared || false
  }
  if (panel === 'petSettings') text.value = demo.petName
  if (panel === 'chat') {
    messages.value = [{ who: demo.petName, text: '我在这里。今天有什么小事，想和我分享？' }]
    chatText.value = ''
  }
  uni.hideTabBar({ animation: true })
  await nextTick()
  entered.value = true
})
function close() { emit('update:modelValue', null) }
onHide(() => { close(); entered.value = false })
onBeforeUnmount(() => { clearTimeout(closeTimer); clearTimeout(replyTimer) })
function toast(message: string) { uni.showToast({ title: message, icon: 'none' }) }
function savePost() {
  if (!canSavePost.value) return
  const fields = { content: text.value.trim(), date: date.value, location: location.value.trim(), photo: photo.value }
  if (props.post) Object.assign(props.post, fields)
  else demo.posts.unshift({ id: newId(), author: '南南', ...fields, liked: false, comments: [] })
  close()
  toast('已保存在本机预览')
}
function saveMood() { recordMood(moodName.value, text.value, shared.value); close(); toast('这一刻的心情 已记下') }
function addWish() {
  if (!text.value.trim()) return
  demo.wishes.unshift({ id: newId(), title: text.value.trim(), done: false })
  text.value = ''
}
function addAnniversary() {
  if (!text.value.trim()) return
  demo.anniversaries.push({ id: newId(), title: text.value.trim(), date: date.value })
  text.value = ''
}
function addComment() {
  if (!text.value.trim() || !props.post) return
  props.post.comments.push({ author: '南南', text: text.value.trim() })
  text.value = ''
}
function sendChat() {
  if (!chatText.value.trim() || chatting.value) return
  messages.value.push({ who: '我', text: chatText.value.trim() })
  chatText.value = ''
  chatting.value = true
  replyTimer = setTimeout(() => {
    messages.value.push({ who: demo.petName, text: '收到啦，我会乖乖陪着你。也可以把今天的这一刻写进时光里，留给以后的你们。' })
    chatting.value = false
  }, 600)
}
async function reset() {
  const choice = await uni.showModal({ title: '重置本机预览？', content: '本机新增的示例记录会清除，恢复初始演示内容。', confirmText: '重置' })
  if (choice.confirm) { resetDemo(); close(); toast('示例内容已重置') }
}
</script>

<template>
  <view v-if="shown" class="demo-layer" :class="{ entered }">
    <view class="demo-scrim" @click="close" @touchmove.stop.prevent/>
    <view class="demo-sheet">
      <view class="demo-sheet-handle"/>
      <view class="demo-sheet-heading"><text>{{ title }}</text><button role="button" class="demo-icon-button" aria-label="关闭弹层" @click="close"><AppIcon name="x" :size="22"/></button></view>
      <scroll-view scroll-y class="demo-sheet-scroll">
        <view class="demo-sheet-content">
          <template v-if="shown==='space'">
            <view class="demo-space-people"><text class="demo-avatar large">南</text><AppIcon name="heart" :size="20"/><text class="demo-avatar large partner">北</text></view>
            <text class="demo-center-title">南南 和 阿北</text>
            <text class="demo-help centered">Q2 界面预览 · 所有记录仅保存在这台设备</text>
            <view class="demo-info-row"><text>四页导航</text><text>小窝 · 时光 · 宠物 · 一起</text></view>
            <view class="demo-info-row"><text>宠物对话</text><text>本机预设回复</text></view>
            <button role="button" class="demo-secondary wide" @click="reset">重置示例内容</button>
          </template>

          <template v-else-if="shown==='mood'">
            <text class="demo-help">今天的你，是什么心情？</text>
            <view class="demo-mood-options">
              <button role="button" v-for="mood in moods" :key="mood.name" :class="{ selected: moodName===mood.name }" @click="moodName=mood.name"><AppIcon :name="mood.icon" :size="25"/><text>{{ mood.name }}</text></button>
            </view>
            <textarea v-model="text" class="demo-textarea" placeholder="想记下什么 说一句也好" maxlength="500"/>
            <button role="button" class="demo-info-row wide" @click="shared=!shared"><view class="demo-inline"><AppIcon :name="shared ? 'users-round' : 'lock-keyhole'" :size="16"/><text>{{ shared ? '分享给阿北' : '仅自己可见' }}</text></view><text class="demo-switch" :class="{ on: shared }"/></button>
            <button role="button" class="demo-primary wide" @click="saveMood">保存心情</button>
          </template>

          <template v-else-if="shown==='compose'">
            <textarea v-model="text" class="demo-textarea" placeholder="今天发生了什么 想和你一起记住" maxlength="2000"/>
            <button role="button" class="demo-photo-choice" :class="{ filled: photo }" @click="photo=!photo">
              <image v-if="photo" :src="seaPhoto" mode="aspectFill"/><AppIcon v-else name="image" :size="26"/><text>{{ photo ? '移除示例照片' : '添加示例照片' }}</text>
            </button>
            <picker mode="date" :value="date" :end="today" @change="date=$event.detail.value"><view class="demo-info-row"><text>这一天</text><text>{{ date }} ›</text></view></picker>
            <view class="demo-form-field"><text>所在位置</text><input v-model="location" placeholder="选填地点名称" maxlength="100"/></view>
            <text class="demo-help">文字、照片和地点均可单独保存</text>
            <button role="button" class="demo-primary wide" :disabled="!canSavePost" @click="savePost">{{ post ? '保存修改' : '存入时光' }}</button>
          </template>

          <template v-else-if="shown==='question'">
            <text class="demo-sheet-question">{{ dailyQuestion.text }}</text>
            <template v-if="!myAnswer">
              <view class="demo-locked"><AppIcon name="lock-keyhole" :size="17"/><text>阿北已作答 写下答案后一起揭晓</text></view>
              <textarea v-model="text" class="demo-textarea" placeholder="把心里的答案写下来" maxlength="1000"/>
              <text class="demo-help">每天一道题 · 提交后可查看双方答案</text>
              <button role="button" class="demo-primary wide" :disabled="!text.trim()" @click="answerQuestion(text)">提交并揭晓</button>
            </template>
            <template v-else>
              <view class="demo-answer"><text class="demo-section-label">南南的回答</text><text>{{ myAnswer }}</text></view>
              <view class="demo-answer partner-answer"><text class="demo-section-label">阿北的回答</text><text>{{ dailyQuestion.answer }}</text></view>
              <text class="demo-help">阿北的答案为示例内容 · 明天会换一道题</text>
            </template>
          </template>

          <template v-else-if="shown==='history'">
            <text v-if="!history.length" class="demo-empty-copy">一起答完第一道题后，就可以在这里回看。</text>
            <view v-for="[day,answer] in history" :key="day" class="demo-history-item"><text class="demo-date">{{ day }}</text><text class="demo-section-title">{{ questionFor(day).text }}</text><text>南南 · {{ answer }}</text><text class="demo-help">阿北 · {{ questionFor(day).answer }}</text></view>
          </template>

          <template v-else-if="shown==='post' && post">
            <text class="demo-date">{{ post.author }} · {{ displayDate(post.date) }}</text>
            <text class="demo-memory-text">{{ post.content }}</text>
            <image v-if="post.photo" class="demo-memory-image" :src="seaPhoto" mode="aspectFill"/>
            <text v-if="post.location" class="demo-help">{{ post.location }}</text>
            <view class="demo-section-row"><text class="demo-section-title">说给你听</text><text class="demo-date">{{ post.comments.length }} 条评论</text></view>
            <text v-if="!post.comments.length" class="demo-help">留下一句属于你们的话</text>
            <view v-for="(comment,index) in post.comments" :key="index" class="demo-detail-comment"><text class="demo-author-name">{{ comment.author }}</text><text>{{ comment.text }}</text></view>
            <view class="demo-input-row"><input v-model="text" class="demo-input" placeholder="想对你说…" maxlength="500" @confirm="addComment"/><button role="button" class="demo-primary compact" :disabled="!text.trim()" @click="addComment">发送</button></view>
          </template>

          <template v-else-if="shown==='wish'">
            <button role="button" v-for="wish in demo.wishes" :key="wish.id" class="demo-wish-row" @click="wish.done=!wish.done"><view class="demo-checkbox" :class="{ checked: wish.done }"><AppIcon v-if="wish.done" name="check" :size="14" light/></view><text :class="{ 'demo-strike': wish.done }">{{ wish.title }}</text></button>
            <view class="demo-input-row"><input v-model="text" class="demo-input" placeholder="还想一起做什么" maxlength="80" @confirm="addWish"/><button role="button" class="demo-primary compact" :disabled="!text.trim()" @click="addWish">添加</button></view>
          </template>

          <template v-else-if="shown==='anniversary'">
            <view v-for="item in demo.anniversaries" :key="item.id" class="demo-info-row"><text>{{ item.title }}</text><text>{{ item.date }}</text></view>
            <view class="demo-section-row"><text class="demo-section-title">记一个重要的日子</text></view>
            <input v-model="text" class="demo-input" placeholder="纪念日名称" maxlength="40"/>
            <picker mode="date" :value="date" @change="date=$event.detail.value"><view class="demo-info-row"><text>日期</text><text>{{ date }} ›</text></view></picker>
            <button role="button" class="demo-primary wide" :disabled="!text.trim()" @click="addAnniversary">添加纪念日</button>
          </template>

          <template v-else-if="shown==='petSettings'">
            <text class="demo-help">给共同的小伙伴取个名字</text>
            <input v-model="text" class="demo-input" maxlength="12" placeholder="宠物名字"/>
            <button role="button" class="demo-primary wide" :disabled="!text.trim()" @click="demo.petName=text.trim(); close()">保存名字</button>
          </template>

          <template v-else-if="shown==='chat'">
            <text class="demo-help">示例对话 · 本机预设回复</text>
            <view v-for="(message,index) in messages" :key="index" class="demo-chat-bubble" :class="{ own: message.who==='我' }"><text class="demo-date">{{ message.who }}</text><text>{{ message.text }}</text></view>
            <text v-if="chatting" class="demo-help">{{ demo.petName }}正在回应…</text>
            <view class="demo-input-row"><input v-model="chatText" class="demo-input" placeholder="和它说点什么" maxlength="500" @confirm="sendChat"/><button role="button" class="demo-primary compact" :disabled="!chatText.trim() || chatting" @click="sendChat">发送</button></view>
          </template>

          <template v-else-if="shown==='game'">
            <text class="demo-help">{{ game || '你发我猜' }} · 单人试玩</text>
            <text class="demo-sheet-question">{{ game === '你问我答' ? '如果明天可以放一天假，你最想和我做什么？' : '没有脚却一直在走，我们总想把它留住。' }}</text>
            <text class="demo-help">{{ game === '你问我答' ? '选一个你喜欢的答案' : '猜一个和我们的小窝有关的词' }}</text>
            <view class="demo-game-options"><button role="button" v-for="option in game === '你问我答' ? ['去看海','一起做饭','在家看电影'] : ['时光','云朵','风筝']" :key="option" class="demo-secondary" :class="{ chosen: guess===option }" @click="guess=option">{{ option }}</button></view>
            <text v-if="guess" class="demo-game-result">{{ game === '你问我答' ? '你的选择是「'+guess+'」 双人默契揭晓将在后续接入' : guess==='时光' ? '猜对啦 是我们一起度过的时光' : '再想想 我们把它留在照片和文字里' }}</text>
          </template>
        </view>
      </scroll-view>
    </view>
  </view>
</template>
