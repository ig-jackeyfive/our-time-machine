import { ref } from 'vue'

// Tab routes cannot carry query parameters. Keep one explicit pending intent in memory.
export const feedIntent = ref<'compose' | 'settings' | null>(null)
export function openFeed(intent: 'compose' | 'settings' | null = null) {
  feedIntent.value = intent
  uni.switchTab({ url: '/pages/feed/index' })
}
