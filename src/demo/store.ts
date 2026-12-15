import { computed, reactive, ref, watch } from 'vue'

export type Panel = 'space' | 'mood' | 'compose' | 'question' | 'history' | 'post' | 'wish' | 'anniversary' | 'chat' | 'game' | 'petSettings' | null
export interface DemoPost {
  id: string
  author: '南南' | '阿北'
  content: string
  date: string
  photo: boolean
  location: string
  liked: boolean
  comments: { author: string; text: string }[]
}
export interface Mood { date: string; name: string; note: string; shared: boolean }
interface DemoState {
  posts: DemoPost[]
  moods: Mood[]
  answers: Record<string, string>
  wishes: { id: string; title: string; done: boolean }[]
  anniversaries: { id: string; title: string; date: string }[]
  petName: string
  togetherSince: string
}

export function dateOffset(offset = 0) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}
export const today = ref(dateOffset())
export function syncToday() { today.value = dateOffset() }
export function displayDate(date: string) {
  if (date === today.value) return '今天'
  return `${Number(date.slice(5, 7))} 月 ${Number(date.slice(8))} 日`
}
export function dayDistance(date: string, from = today.value) {
  return Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000)
}
export const seaPhoto = '/static/demo/seaside.jpg'
export const petPhoto = '/static/demo/pet-room.jpg'
export const moods = [
  { name: '开心', icon: 'sun' }, { name: '平静', icon: 'coffee' },
  { name: '想你', icon: 'heart' }, { name: '疲惫', icon: 'cloud-moon' },
  { name: '低落', icon: 'cloud-rain' },
]
function initialState(): DemoState {
  return {
    togetherSince: dateOffset(-365),
    petName: '团团',
    posts: [
      { id: 'sample-sea', author: '南南', content: '慢慢走，吹吹风\n和你一起把日子过成喜欢的样子', date: dateOffset(-1), photo: true, location: '海边散步', liked: true, comments: [{ author: '阿北', text: '下次还想牵着你的手来这里' }] },
      { id: 'sample-walk', author: '阿北', content: '晚饭后绕了好远的路。\n好像也没聊什么，就是不想那么快回家。', date: dateOffset(-3), photo: false, location: '玄武湖', liked: false, comments: [] },
    ],
    moods: [
      { date: dateOffset(-1), name: '开心', note: '一起看海的日子，连风都是温柔的。', shared: true },
      { date: dateOffset(-3), name: '平静', note: '散步回来，心里安静了很多。', shared: false },
    ],
    answers: {},
    wishes: [
      { id: 'wish-sea', title: '一起去看一次海', done: true },
      { id: 'wish-camp', title: '找一个周末去露营', done: false },
      { id: 'wish-meal', title: '一起学做一道拿手菜', done: false },
    ],
    anniversaries: [
      { id: 'anniversary-meet', title: '第一次见面', date: dateOffset(12) },
      { id: 'anniversary-birthday', title: '阿北的生日', date: dateOffset(36) },
    ],
  }
}
const storageKey = 'time-machine-q2-demo-v1'
function restore(): DemoState {
  try {
    const saved = uni.getStorageSync(storageKey)
    if (saved?.version === 1 && Array.isArray(saved.state?.posts) && Array.isArray(saved.state?.moods) && Array.isArray(saved.state?.wishes) && Array.isArray(saved.state?.anniversaries) && saved.state?.answers && typeof saved.state.petName === 'string') return saved.state
  } catch { /* Use sample content when storage is unavailable. */ }
  return initialState()
}
export const demo = reactive(restore())
watch(demo, () => {
  try { uni.setStorageSync(storageKey, { version: 1, state: JSON.parse(JSON.stringify(demo)) }) }
  catch { uni.showToast({ title: '本机存储已满 本次预览暂未保存', icon: 'none' }) }
}, { deep: true })
export function resetDemo() { Object.assign(demo, initialState()) }
export const togetherDays = computed(() => Math.max(1, dayDistance(today.value, demo.togetherSince) + 1))
export const currentMood = computed(() => demo.moods.find(mood => mood.date === today.value))
export const upcoming = computed(() => [...demo.anniversaries].sort((a, b) => a.date.localeCompare(b.date)).find(item => item.date >= today.value))
export const completedWishes = computed(() => demo.wishes.filter(wish => wish.done).length)
export const questionBank = [
  { text: '接下来一年，你最想和我一起完成什么？', answer: '想和你去一个靠海的小城，住几天，什么都慢慢来。' },
  { text: '最近哪一个和我有关的小瞬间，让你觉得很幸福？', answer: '是那天散步回家，你忽然牵住我的手的时候。' },
  { text: '如果周末可以随心安排，你想和我怎么度过？', answer: '睡到自然醒，一起做饭，然后去公园晒太阳。' },
]
export function questionFor(date: string) {
  const index = Math.floor(Date.parse(date + 'T00:00:00Z') / 86400000)
  return questionBank[index % questionBank.length]
}
export const dailyQuestion = computed(() => questionFor(today.value))
export const myAnswer = computed(() => demo.answers[today.value] || '')
export function answerQuestion(text: string) {
  if (!myAnswer.value && text.trim()) demo.answers[today.value] = text.trim()
}
export function recordMood(name: string, note: string, shared: boolean) {
  const mood = { date: today.value, name, note: note.trim(), shared }
  const index = demo.moods.findIndex(item => item.date === today.value)
  if (index >= 0) demo.moods[index] = mood
  else demo.moods.unshift(mood)
}
export function newId() { return `demo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }
export const memoryView = ref('动态')
export function navigate(tab: 'home' | 'memories' | 'pet' | 'together') {
  uni.switchTab({ url: `/pages/${tab === 'memories' ? 'feed' : tab}/index` })
}
