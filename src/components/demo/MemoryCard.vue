<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from '../AppIcon.vue'
import { demo, displayDate, seaPhoto, type DemoPost } from '../../demo/store'
const props = defineProps<{ post: DemoPost }>()
const emit = defineEmits<{ edit: [post: DemoPost]; open: [post: DemoPost] }>()
const menu = ref(false)
function preview() { uni.previewImage({ urls: [seaPhoto] }) }
async function remove() {
  menu.value = false
  const choice = await uni.showModal({ title: '删除这条示例动态？', content: '可以在空间设置中重置示例内容', confirmText: '删除', confirmColor: '#bd5555' })
  if (choice.confirm) demo.posts.splice(demo.posts.findIndex(post => post.id === props.post.id), 1)
}
</script>
<template>
  <view class="demo-memory" @click="menu=false">
    <view class="demo-row">
      <view class="demo-author"><text class="demo-avatar" :class="{ partner: post.author==='阿北' }">{{ post.author.slice(0,1) }}</text><view><text class="demo-author-name">{{ post.author }}</text><text class="demo-date">{{ displayDate(post.date) }}</text></view></view>
      <view v-if="post.author==='南南'" class="demo-menu-anchor" @click.stop>
        <button role="button" class="demo-icon-button" aria-label="动态操作" :aria-expanded="menu" @click="menu=!menu"><AppIcon name="ellipsis" :size="20"/></button>
        <view class="demo-menu" :class="{ visible: menu }" :aria-hidden="!menu">
          <button role="button" :disabled="!menu" @click="menu=false; emit('edit',post)"><AppIcon name="pencil" :size="15"/>编辑</button>
          <button role="button" :disabled="!menu" class="demo-danger" @click="remove"><AppIcon name="trash-2" :size="15"/>删除</button>
        </view>
      </view>
    </view>
    <text class="demo-memory-text" @click="emit('open',post)">{{ post.content }}</text>
    <image v-if="post.photo" class="demo-memory-image" :src="seaPhoto" mode="aspectFill" @click="preview"/>
    <view class="demo-memory-bottom">
      <view class="demo-location"><AppIcon v-if="post.location" name="map-pin" :size="13"/><text>{{ post.location }}</text></view>
      <view class="demo-reactions">
        <button role="button" :class="{ 'is-liked': post.liked }" aria-label="喜欢这条动态" @click="post.liked=!post.liked"><AppIcon name="heart" :size="17"/><text>{{ post.liked ? 1 : '' }}</text></button>
        <button role="button" aria-label="打开评论" @click="emit('open',post)"><AppIcon name="message-circle" :size="17"/><text>{{ post.comments.length || '' }}</text></button>
      </view>
    </view>
    <view v-if="post.comments.length" class="demo-comment-preview" @click="emit('open',post)"><text>{{ post.comments[post.comments.length-1].author }}</text> {{ post.comments[post.comments.length-1].text }}</view>
  </view>
</template>
