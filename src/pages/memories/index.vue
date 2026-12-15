<script setup lang="ts">
import { onLoad } from '@dcloudio/uni-app'
// Keep links to the original prototype entry on the same real-data timeline.
onLoad(() => { uni.switchTab({ url: '/pages/feed/index' }) })
</script>
<template><view class="demo"><view class="demo-empty"><text>正在打开我们的时光</text></view></view></template>
