<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Person } from '../lib/api'
defineOptions({ options: { virtualHost: true } })
const props = defineProps<{ person?: Person | null }>()
const failed = ref(false)
const ready = ref(false)
watch(() => props.person?.avatarUrl, () => { failed.value = false; ready.value = false })
</script>

<template>
  <view class="portrait">
    <text class="portrait-initial" :class="{ hidden: ready }">{{ person?.name.slice(0, 1) || '·' }}</text>
    <image v-if="person?.avatarUrl && !failed" :key="person.avatarUrl" :src="person.avatarUrl" class="portrait-image" :class="{ ready }" mode="aspectFill" @load="ready=true" @error="failed=true; ready=false"/>
  </view>
</template>

<style scoped>
.portrait{display:block;position:relative;width:100%;height:100%;border-radius:inherit;overflow:hidden}
.portrait-initial{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;transition:opacity .2s ease,transform .2s ease}
.portrait-initial.hidden{opacity:0;transform:scale(.94)}
.portrait-image{display:block;position:absolute;inset:0;width:100%;height:100%;opacity:0;transform:scale(1.04);transition:opacity .25s ease,transform .3s ease}
.portrait-image.ready{opacity:1;transform:scale(1)}
@media(prefers-reduced-motion:reduce){.portrait-initial,.portrait-image{transition:none;transform:none}}
</style>
