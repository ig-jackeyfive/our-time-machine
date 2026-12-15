<script setup lang="ts">
import { onLaunch } from '@dcloudio/uni-app'
onLaunch(() => {})
</script>
<style>
@import "./styles/demo.css";
page{background:#f7f8fa;color:#17222f;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;font-size:14px;line-height:1.6}
view,text,button,input,textarea,image{box-sizing:border-box}
button{margin:0;padding:0;background:transparent;color:inherit;font-size:inherit;line-height:inherit;border-radius:0;transition:transform .18s ease,background .2s ease,opacity .2s ease}
button::after{border:0}button:active{transform:scale(.96)}button[disabled]{opacity:.45;color:inherit;background:transparent}button.primary[disabled]{background:#3162ed;color:white}
.page button{margin:0;line-height:inherit}
.page button::after{border:0}
.page .icon-button,.page .profile-button,.page .action,.page .send-button,.page .remove-photo{padding:0}
text{white-space:pre-line}
input,textarea{font-family:inherit;font-size:15px}textarea{width:100%;line-height:1.8}
.primary{display:flex;align-items:center;justify-content:center;gap:9px;background:#3162ed;color:#fff;padding:13px 20px;border-radius:14px;font-weight:600;box-shadow:0 5px 14px #3162ed20}
.secondary{display:flex;align-items:center;justify-content:center;gap:8px;padding:12px 18px;border:1px solid #e2e7ef;border-radius:14px;background:#fff;font-weight:500}
.quiet{color:#7c8798;font-size:12px}.blue{color:#3162ed}.danger{color:#c34646}.field{background:#f4f6f9;border:1px solid #edf0f4;border-radius:12px;padding:12px 14px;height:49px;width:100%}
.icon-button{width:36px;height:36px;display:flex;align-items:center;justify-content:center;border-radius:10px}.icon-button:active{background:#edf1f9}
@keyframes arrive{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
@keyframes reveal{from{opacity:0;transform:scale(.97) translateY(12px)}to{opacity:1;transform:scale(1) translateY(0)}}
@keyframes depart{to{opacity:0;transform:translateY(12px) scale(.98)}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@media(prefers-reduced-motion:reduce){view,text,button,input,textarea,image,view::before,view::after,button::before,button::after{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
</style>
