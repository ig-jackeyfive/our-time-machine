<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  onLoad,
  onShow,
  onUnload,
  onPullDownRefresh,
  onReachBottom,
  onShareAppMessage,
} from "@dcloudio/uni-app";
import AppIcon from "../../components/AppIcon.vue";
import UserAvatar from "../../components/UserAvatar.vue";
import DemoShell from "../../components/demo/DemoShell.vue";
import TimelineCard from "../../components/TimelineCard.vue";
import MoodTimeline from "../../components/demo/MoodTimeline.vue";
import FootprintTimeline from "../../components/FootprintTimeline.vue";
import { syncToday, today, displayDate } from "../../demo/store";
import { feedIntent } from "../../lib/feed-navigation";
import {
  request,
  upload,
  uploadAvatar,
  token,
  saveToken,
  clientId,
  localDate,
  devLoginEnabled,
  ApiError,
  type Session,
  type Feed,
  type Post,
  type PostLocation,
  type Photo,
  type Room,
} from "../../lib/api";

const session = ref<Session | null>(null);
const posts = ref<Post[]>([]);
const stats = ref({ posts: 0, photos: 0 });
const next = ref<number | null>(null);
const loading = ref(false);
const busy = ref(false);
const booting = ref(true);
const error = ref("");
const viewMode = ref<"feed" | "album" | "mood" | "footprints">("feed");
const modal = ref<
  "" | "compose" | "comments" | "settings" | "profile" | "invite"
>("");
const closing = ref(false);
const postMenuId = ref("");
const selected = ref<Post | null>(null);
const comment = ref("");
const commentKey = ref(clientId());
const nickname = ref("");
const joinCode = ref("");
const incomingInvite = ref("");
type Invitation = { code: string; expires: number };
const activeInvite = ref<Invitation | null>(null);
const showInviteCode = ref(false);
let inviteExpiry: ReturnType<typeof setTimeout> | undefined;
let lastIncomingInvite = "";
type MomentDraft = {
  text: string;
  happenedOn: string;
  location: PostLocation | null;
  images: { path: string; size?: number; uploaded?: Photo }[];
};
function emptyDraft(): MomentDraft {
  return { text: "", happenedOn: localDate(), location: null, images: [] };
}
const newDraft = ref(emptyDraft());
const editing = ref<{ postId: string; draft: MomentDraft } | null>(null);
const draft = computed(() => editing.value?.draft ?? newDraft.value);
const pickingLocation = ref(false);
const editingLocation = ref(false);
const locationInput = ref("");
const draftKey = ref(clientId());
const progress = ref("");
const pendingPost = ref("");
const removing = ref("");
const statusBar = ref(0);
let lastRefresh = 0;
const searchOpen = ref(false);
const search = ref("");
const filteredPosts = computed(() => posts.value.filter(post =>
  [post.content, post.author.name, post.location?.name, post.location?.address].join(' ').includes(search.value.trim()),
));
const filteredPhotos = computed(() => filteredPosts.value.flatMap(post => post.images.map(photo => ({ post, photo }))));
function changeView(mode: 'feed' | 'album' | 'mood' | 'footprints') {
  viewMode.value = mode;
  postMenuId.value = '';
  if (mode === 'mood' || mode === 'footprints') { searchOpen.value = false; search.value = ''; }
}
const members = computed(() => session.value?.room?.members || []);
const myName = computed(() => session.value?.user.name || "");
const partner = computed(() =>
  members.value.find((m) => m.id !== session.value?.user.id),
);
const canPublish = computed(
  () =>
    !busy.value &&
    !closing.value &&
    !pickingLocation.value &&
    !editingLocation.value &&
    Boolean(
      draft.value.text.trim() || draft.value.images.length || draft.value.location,
    ),
);
const sheetTitles = {
  "": "",
  compose: "存下这一刻",
  comments: "说给你听",
  settings: "我们的空间",
  profile: "设置你的头像和昵称",
  invite: "邀请对方",
};
function consumeFeedIntent() {
  if (!session.value || modal.value || busy.value || booting.value) return;
  if (feedIntent.value === 'compose' && session.value.room) {
    feedIntent.value = null;
    viewMode.value = 'feed';
    openCompose();
  } else if (feedIntent.value === 'settings') {
    feedIntent.value = null;
    nickname.value = myName.value;
    modal.value = 'settings';
  }
}
watch([feedIntent, booting, busy, modal, () => session.value?.room], consumeFeedIntent);
watch(modal, value => {
  // Native tabs must stay below the existing editing and profile sheets.
  const options = { animation: true, success() {}, fail() {} };
  if (value) uni.hideTabBar(options);
  else uni.showTabBar(options);
});
const draftStorage = () => `time-machine-draft-${session.value?.user.id}`;
const profileSetupKey = (userId: string) =>
  `time-machine-profile-setup-${userId}`;
const inviteStorageKey = (roomId: string) => `time-machine-invite-${roomId}`;
const formatDate = (date: string) => {
  const parts = date.slice(0, 10).split("-");
  return `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`;
};
const liked = (post: Post) =>
  post.likes.some((p) => p.id === session.value?.user.id);
function showError(e: unknown) {
  const message = e instanceof Error ? e.message : "暂时没有完成，请再试一次";
  if (e instanceof ApiError && e.status === 401) {
    session.value = null;
    posts.value = [];
    editing.value = null;
    newDraft.value = emptyDraft();
    modal.value = "";
  }
  uni.showToast({ title: message, icon: "none", duration: 3000 });
}
function updatePost(post: Post) {
  const i = posts.value.findIndex((p) => p.id === post.id);
  if (i >= 0) posts.value[i] = post;
  if (selected.value?.id === post.id) selected.value = post;
}
async function refresh(append = false) {
  if (!session.value?.room || loading.value || (append && !next.value)) return;
  loading.value = true;
  error.value = "";
  try {
    const data = await request<Feed>(
      `/posts${append ? `?before=${next.value}` : ""}`,
    );
    posts.value = append
      ? [
          ...posts.value,
          ...data.posts.filter(
            (p) => !posts.value.some((old) => old.id === p.id),
          ),
        ]
      : data.posts;
    stats.value = data.stats;
    next.value = data.next;
    lastRefresh = Date.now();
    if (selected.value)
      selected.value =
        posts.value.find((p) => p.id === selected.value?.id) || selected.value;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败";
    showError(e);
  } finally {
    loading.value = false;
  }
}
function readInvitation(value: unknown) {
  if (typeof value !== "string" || !/^[a-f0-9]{16}$/i.test(value)) return;
  const code = value.toLowerCase();
  if (code === lastIncomingInvite) return;
  lastIncomingInvite = code;
  incomingInvite.value = code;
}
function promptForProfile() {
  const current = session.value;
  if (!current || modal.value || (incomingInvite.value && !current.room))
    return;
  if (uni.getStorageSync(profileSetupKey(current.user.id))) return;
  if (current.user.avatarUrl && current.user.name !== "时光旅人") return;
  nickname.value = current.user.name;
  modal.value = "profile";
}
async function restoreSession(promptProfile = false) {
  if (!token()) {
    booting.value = false;
    return;
  }
  try {
    session.value = await request<Session>("/me");
    if (promptProfile) promptForProfile();
    await refresh();
  } catch (e) {
    showError(e);
    error.value = "连接没有成功，可以重试";
  } finally {
    booting.value = false;
  }
}
onLoad((options) => {
  statusBar.value = uni.getSystemInfoSync().statusBarHeight || 0;
  readInvitation(options?.invite);
  restoreSession(true);
});
onShow(() => {
  syncToday();
  postMenuId.value = "";
  consumeFeedIntent();
  // #ifdef MP-WEIXIN
  readInvitation(uni.getEnterOptionsSync?.().query?.invite);
  // #endif
  if (
    !booting.value &&
    !busy.value &&
    !modal.value &&
    session.value &&
    Date.now() - lastRefresh > 30000
  )
    restoreSession();
});
onUnload(() => clearTimeout(inviteExpiry));
// #ifdef MP-WEIXIN
onShareAppMessage((options) => {
  const invitation = activeInvite.value;
  const isInvitation =
    options.from === "button" && options.target?.id === "share-space-invite";
  const validInvite =
    isInvitation && invitation && invitation.expires > Date.now()
      ? invitation
      : null;
  return {
    title: validInvite ? "邀请你加入我们的时光机" : "我们的时光机",
    path: validInvite
      ? `/pages/feed/index?invite=${encodeURIComponent(validInvite.code)}`
      : "/pages/feed/index",
    imageUrl: "/static/demo/seaside.jpg",
  };
});
// #endif
onPullDownRefresh(async () => {
  try {
    await restoreSession();
  } finally {
    uni.stopPullDownRefresh();
  }
});
onReachBottom(() => { if (viewMode.value !== 'mood') refresh(true); });
async function login(identity?: string) {
  busy.value = true;
  try {
    let data: Session;
    if (identity && devLoginEnabled)
      data = await request<Session>("/auth/dev", "POST", { identity });
    else {
      // #ifdef MP-WEIXIN
      const result = await uni.login({ provider: "weixin" });
      data = await request<Session>("/auth/wechat", "POST", {
        code: result.code,
      });
      // #endif
      // #ifndef MP-WEIXIN
      throw new Error("请在微信小程序中登录");
      // #endif
    }
    saveToken(data!.token!);
    session.value = data!;
    error.value = "";
    promptForProfile();
    await refresh();
  } catch (e) {
    showError(e);
  } finally {
    busy.value = false;
  }
}
async function createRoom() {
  busy.value = true;
  try {
    const room = await request<Room>("/rooms", "POST");
    session.value!.room = room;
    await refresh();
  } catch (e) {
    showError(e);
  } finally {
    busy.value = false;
  }
}
async function joinRoom() {
  const current = session.value;
  const code = incomingInvite.value || joinCode.value.trim();
  if (!current || current.room || !code || busy.value) return;
  busy.value = true;
  try {
    current.room = await request<Room>("/rooms/join", "POST", { code });
    incomingInvite.value = "";
    joinCode.value = "";
    promptForProfile();
    await refresh();
  } catch (e) {
    if (incomingInvite.value && e instanceof ApiError && e.status === 400) {
      showError(new Error("邀请已失效 请让对方重新发送"));
    } else showError(e);
  } finally {
    busy.value = false;
  }
}
function saveDraft() {
  if (session.value && !editing.value)
    uni.setStorageSync(draftStorage(), {
      text: newDraft.value.text,
      happenedOn: newDraft.value.happenedOn,
      clientId: draftKey.value,
      location: newDraft.value.location,
    });
}
function openCompose() {
  const stored = uni.getStorageSync(draftStorage());
  if (!newDraft.value.images.length) {
    newDraft.value = {
      text: stored?.text || "",
      happenedOn: stored?.happenedOn || localDate(),
      location: stored?.location || null,
      images: [],
    };
    draftKey.value = stored?.clientId || clientId();
  }
  editingLocation.value = false;
  modal.value = "compose";
}
function openEdit(post: Post) {
  postMenuId.value = "";
  if (post.author.id !== session.value?.user.id || busy.value || modal.value) return;
  editing.value = {
    postId: post.id,
    draft: {
      text: post.content,
      happenedOn: post.happenedOn,
      location: post.location ?? null,
      images: post.images.map((photo) => ({
        path: photo.thumbnail,
        uploaded: photo,
      })),
    },
  };
  editingLocation.value = false;
  modal.value = "compose";
}
function setLocation(value: PostLocation | null) {
  draft.value.location = value;
  editingLocation.value = false;
  saveDraft();
}
function editLocation() {
  locationInput.value = draft.value.location?.name || "";
  editingLocation.value = true;
}
function confirmLocation() {
  const name = locationInput.value.trim();
  if (name)
    setLocation(
      name === draft.value.location?.name
        ? draft.value.location
        : { name, address: "" },
    );
}
async function chooseLocation() {
  if (busy.value || pickingLocation.value) return;
  // #ifdef MP-WEIXIN
  pickingLocation.value = true;
  try {
    const result = await uni.chooseLocation({});
    const address = (result.address || "").trim();
    const name = (result.name || "").trim() || address;
    if (name)
      setLocation({
        name: name.slice(0, 100),
        address: address === name ? "" : address.slice(0, 240),
      });
    else editLocation();
  } catch (error) {
    if (String((error as { errMsg?: string })?.errMsg).includes("cancel"))
      return;
    editLocation();
    uni.showToast({ title: "暂时无法打开地图 可以手动填写地点", icon: "none" });
  } finally {
    pickingLocation.value = false;
  }
  // #endif
  // #ifndef MP-WEIXIN
  editLocation();
  // #endif
}
function openComments(post: Post) {
  selected.value = post;
  comment.value = "";
  commentKey.value = clientId();
  modal.value = "comments";
}
function closeModal() {
  if (busy.value || closing.value || pickingLocation.value) return;
  if (modal.value === "compose") saveDraft();
  if (modal.value === "profile" && session.value)
    uni.setStorageSync(profileSetupKey(session.value.user.id), true);
  closing.value = true;
  setTimeout(() => {
    modal.value = "";
    editing.value = null;
    closing.value = false;
  }, 180);
}
async function chooseImages() {
  const images = draft.value.images;
  try {
    const result = await uni.chooseImage({
      count: 9 - images.length,
      sizeType: ["original"],
      sourceType: ["album", "camera"],
    });
    images.push(
      ...(Array.isArray(result.tempFilePaths)
        ? result.tempFilePaths
        : [result.tempFilePaths]
      )
        .slice(0, 9 - images.length)
        .map((path, index) => ({
          path,
          size: (result.tempFiles as { size?: number }[] | undefined)?.[index]
            ?.size,
        })),
    );
  } catch (e) {
    if (!String((e as any)?.errMsg).includes("cancel"))
      showError(new Error("没有选到照片，请重试"));
  }
}
function preview(post: Post, index: number) {
  uni.previewImage({ urls: post.images.map((x) => x.url), current: index });
}
async function saveMoment() {
  if (!canPublish.value) return;
  busy.value = true;
  saveDraft();
  const { text, happenedOn, location, images } = draft.value;
  const editId = editing.value?.postId;
  try {
    for (const [index, image] of images.entries()) {
      if (image.uploaded) continue;
      progress.value = `正在上传原图 ${index + 1} / ${images.length}`;
      image.uploaded = await upload(image.path, image.size, (percent) => {
        progress.value = `原图 ${index + 1} / ${images.length} · ${percent}%`;
      });
    }
    progress.value = "正在保存这一刻";
    const payload = {
      content: text,
      happenedOn,
      location,
      mediaIds: images.map((image) => image.uploaded!.id),
    };
    if (editId) {
      const updated = await request<Post>(`/posts/${editId}`, "PUT", payload);
      const previous = posts.value.find((post) => post.id === editId);
      if (previous)
        stats.value.photos += updated.images.length - previous.images.length;
      updatePost(updated);
    } else {
      await request<Post>("/posts", "POST", { ...payload, clientId: draftKey.value });
      uni.removeStorageSync(draftStorage());
      newDraft.value = emptyDraft();
      draftKey.value = clientId();
    }
    busy.value = false;
    closeModal();
    if (!editId) await refresh();
    uni.showToast({
      title: editId ? "已保存修改" : "这一刻 已经存好",
      icon: "none",
    });
  } catch (e) {
    showError(e);
  } finally {
    busy.value = false;
    progress.value = "";
  }
}
async function toggleLike(post: Post) {
  if (pendingPost.value) return;
  pendingPost.value = post.id;
  try {
    updatePost(
      await request<Post>(`/posts/${post.id}/like`, "POST", {
        liked: !liked(post),
      }),
    );
  } catch (e) {
    showError(e);
  } finally {
    pendingPost.value = "";
  }
}
async function sendComment() {
  if (!comment.value.trim() || !selected.value || busy.value) return;
  busy.value = true;
  try {
    updatePost(
      await request<Post>(`/posts/${selected.value.id}/comments`, "POST", {
        content: comment.value,
        clientId: commentKey.value,
      }),
    );
    comment.value = "";
    commentKey.value = clientId();
  } catch (e) {
    showError(e);
  } finally {
    busy.value = false;
  }
}
async function deletePost(post: Post) {
  postMenuId.value = "";
  const confirm = await uni.showModal({
    title: "删除这条动态",
    content: "照片和评论会一起从时光里隐藏，仅能由服务器管理员恢复。",
    confirmText: "删除",
    confirmColor: "#c34646",
  });
  if (!confirm.confirm) return;
  try {
    await request(`/posts/${post.id}`, "DELETE");
    removing.value = post.id;
    setTimeout(async () => {
      posts.value = posts.value.filter((p) => p.id !== post.id);
      removing.value = "";
      await refresh();
    }, 180);
  } catch (e) {
    showError(e);
  }
}
async function deleteComment(id: string) {
  const confirm = await uni.showModal({
    title: "删除这条评论",
    content: "删除后无法在小程序内恢复",
    confirmText: "删除",
    confirmColor: "#c34646",
  });
  if (!confirm.confirm) return;
  try {
    await request(`/comments/${id}`, "DELETE");
    if (selected.value) {
      selected.value.comments = selected.value.comments.filter(
        (c) => c.id !== id,
      );
      updatePost(selected.value);
    }
  } catch (e) {
    showError(e);
  }
}
function setActiveInvite(invitation: Invitation | null) {
  clearTimeout(inviteExpiry);
  activeInvite.value = invitation;
  if (invitation) {
    inviteExpiry = setTimeout(
      () => {
        activeInvite.value = null;
      },
      Math.max(0, invitation.expires - Date.now()),
    );
  }
}
function openInvite() {
  const room = session.value?.room;
  if (!room || partner.value || busy.value || closing.value) return;
  modal.value = "invite";
  showInviteCode.value = false;
  // #ifndef MP-WEIXIN
  showInviteCode.value = true;
  // #endif
  const saved = uni.getStorageSync(inviteStorageKey(room.id)) as
    | Invitation
    | undefined;
  if (
    saved &&
    /^[a-f0-9]{16}$/.test(saved.code) &&
    saved.expires > Date.now()
  ) {
    setActiveInvite(saved);
  } else {
    setActiveInvite(null);
    createInvite();
  }
}
async function createInvite() {
  const room = session.value?.room;
  if (!room || busy.value) return;
  busy.value = true;
  try {
    const invitation = await request<Invitation>("/invites", "POST");
    uni.setStorageSync(inviteStorageKey(room.id), invitation);
    setActiveInvite(invitation);
  } catch (e) {
    showError(e);
  } finally {
    busy.value = false;
  }
}
async function saveName(event: unknown) {
  if (busy.value) return;
  nickname.value = (
    event as { detail: { value: { nickname: string } } }
  ).detail.value.nickname.trim();
  if (!nickname.value) {
    showError(new Error("请输入昵称"));
    return;
  }
  busy.value = true;
  let saved = false;
  try {
    if (nickname.value !== myName.value) {
      await request("/me", "PUT", { name: nickname.value });
      session.value = await request<Session>("/me");
      await refresh();
      uni.showToast({ title: "昵称已保存", icon: "none" });
    }
    saved = true;
  } catch (e) {
    showError(e);
  } finally {
    busy.value = false;
  }
  if (saved && modal.value === "profile") closeModal();
}
function readNickname(event: unknown) {
  nickname.value = (event as { detail: { value: string } }).detail.value;
}
async function saveAvatar(path: string, size?: number) {
  if (busy.value || !path) return;
  busy.value = true;
  try {
    const profile = await uploadAvatar(path, size);
    if (session.value) {
      session.value.user = profile;
      if (session.value.room)
        session.value.room.members = session.value.room.members.map((m) =>
          m.id === profile.id ? profile : m,
        );
    }
    await refresh();
    uni.showToast({ title: "头像已保存", icon: "none" });
  } catch (e) {
    showError(e);
  } finally {
    busy.value = false;
  }
}
function chooseWechatAvatar(event: { detail: { avatarUrl?: string } }) {
  if (event.detail.avatarUrl) saveAvatar(event.detail.avatarUrl);
}
async function chooseCustomAvatar() {
  if (busy.value) return;
  try {
    const result = await uni.chooseImage({
      count: 1,
      sizeType: ["original"],
      sourceType: ["album", "camera"],
    });
    const path = Array.isArray(result.tempFilePaths)
      ? result.tempFilePaths[0]
      : result.tempFilePaths;
    await saveAvatar(
      path,
      (result.tempFiles as { size?: number }[] | undefined)?.[0]?.size,
    );
  } catch (e) {
    if (!String((e as any)?.errMsg).includes("cancel"))
      showError(new Error("没有选到头像，请重试"));
  }
}
async function logout() {
  busy.value = true;
  try {
    await request("/logout", "POST");
    saveToken("");
    session.value = null;
    posts.value = [];
    newDraft.value = emptyDraft();
    setActiveInvite(null);
    modal.value = "";
  } catch (e) {
    showError(e);
  } finally {
    busy.value = false;
  }
}
function copyInvite() {
  if (activeInvite.value)
    uni.setClipboardData({ data: activeInvite.value.code });
}
function changeDate(event: any) {
  draft.value.happenedOn = event.detail.value;
  saveDraft();
}
</script>

<template>
  <view
    class="page"
    :style="{ paddingTop: session?.room ? '0px' : `${statusBar}px` }"
    @click="postMenuId = ''"
  >
    <view v-if="!session?.room" class="topbar">
      <view class="brand"
        ><view class="brand-symbol"
          ><AppIcon name="aperture" :size="23" light /></view
        ><text>我们的时光机</text></view
      >
      <button
        role="button"
        v-if="session"
        class="profile-button"
        aria-label="打开我们的空间设置"
        @click="
          nickname = myName;
          modal = 'settings';
        "
      >
        <UserAvatar :person="session.user" />
      </button>
      <view v-else class="top-note"
        ><AppIcon name="lock-keyhole" :size="13" /><text>只属于我们</text></view
      >
    </view>

    <view v-if="booting" class="welcome"
      ><view class="skeleton title-skeleton" /><view
        class="skeleton card-skeleton"
      /><text class="quiet">正在打开时光机</text></view
    >
    <view v-else-if="!session" class="welcome">
      <view class="welcome-art"
        ><view class="paper back" /><view class="paper front"
          ><AppIcon name="image" :size="46" /><view class="paper-line" /><view
            class="paper-line short" /></view
        ><view class="art-label">OUR LITTLE ARCHIVE</view></view
      >
      <text class="eyebrow">把平凡日子 好好收藏</text>
      <text class="welcome-title">这一刻{{ "\n" }}以后也想记得</text>
      <text class="welcome-copy"
        >一张照片 一句碎碎念{{ "\n" }}和你一起 把日子过成值得回看的故事</text
      >
      <text v-if="incomingInvite" class="invitation-notice"
        >收到一份空间邀请</text
      >
      <!-- #ifdef MP-WEIXIN -->
      <button
        role="button"
        class="primary welcome-action"
        :disabled="busy"
        @click="login()"
      >
        <AppIcon name="arrow-right" light :size="18" />微信登录 开始记录
      </button>
      <!-- #endif -->
      <!-- #ifndef MP-WEIXIN -->
      <text v-if="!devLoginEnabled" class="quiet">请使用微信小程序登录</text>
      <!-- #endif -->
      <view v-if="devLoginEnabled" class="dev-entry"
        ><text class="quiet">本地体验 · 两个测试身份</text
        ><view class="dev-buttons"
          ><button
            role="button"
            class="secondary"
            :disabled="busy"
            @click="login('alice')"
          >
            以小南进入</button
          ><button
            role="button"
            class="secondary"
            :disabled="busy"
            @click="login('bob')"
          >
            以阿北进入
          </button></view
        ></view
      >
      <button
        role="button"
        v-if="error"
        class="text-button"
        @click="restoreSession(true)"
      >
        重新连接
      </button>
      <view class="privacy-note"
        ><AppIcon name="shield-check" :size="14" /><text
          >照片与评论 仅空间内的两个人可见</text
        ></view
      >
    </view>

    <!-- 小程序编译器会提前计算分支条件 此处也需要检查登录态 -->
    <view v-else-if="session && !session.room" class="welcome setup">
      <view class="setup-icon"><AppIcon name="users-round" :size="34" /></view>
      <template v-if="incomingInvite">
        <text class="welcome-title small">收到一份空间邀请</text>
        <text class="welcome-copy">加入后就能一起记录日常</text>
        <button
          role="button"
          class="primary welcome-action"
          :disabled="busy"
          @click="joinRoom"
        >
          确认加入<AppIcon name="arrow-right" :size="18" light />
        </button>
        <button
          role="button"
          class="text-button invite-later"
          :disabled="busy"
          @click="incomingInvite = ''"
        >
          暂不加入
        </button>
      </template>
      <template v-else>
        <text class="eyebrow">你好 {{ myName }}</text
        ><text class="welcome-title small">给我们留一个位置</text>
        <text class="welcome-copy">创建空间后 把邀请卡发给对方</text>
        <button
          role="button"
          class="primary welcome-action"
          :disabled="busy"
          @click="createRoom"
        >
          创建我们的空间<AppIcon name="arrow-right" :size="18" light />
        </button>
        <view class="or"><view /><text>已有邀请码</text><view /></view>
        <input
          class="field join-field"
          v-model="joinCode"
          maxlength="32"
          placeholder="输入对方给你的邀请码"
        />
        <button
          role="button"
          class="secondary welcome-action"
          :disabled="busy || !joinCode.trim()"
          @click="joinRoom"
        >
          确认加入
        </button>
      </template>
    </view>

    <DemoShell v-else title="时光" subtitle="把小小的日常 慢慢收藏" preview-label="只属于我们的时光">
      <template #action><button v-if="viewMode==='feed' || viewMode==='album'" role="button" class="demo-icon-button soft" aria-label="搜索时光" @click="searchOpen=!searchOpen; search='' "><AppIcon name="search" :size="22"/></button></template>
      <view class="timeline-content">
        <view v-if="searchOpen" class="demo-search"><AppIcon name="search" :size="17"/><input v-model="search" placeholder="找一句话、一个地点" confirm-type="search"/><button v-if="search" role="button" class="demo-icon-button" aria-label="清空搜索" @click="search=''"><AppIcon name="x" :size="15"/></button></view>
        <text v-if="searchOpen" class="demo-help">搜索已加载的动态 可继续加载更早的时光</text>
        <view class="demo-segments">
          <button role="button" :class="{ active:viewMode==='feed' }" @click="changeView('feed')">动态</button>
          <button role="button" :class="{ active:viewMode==='album' }" @click="changeView('album')">照片</button>
          <button role="button" :class="{ active:viewMode==='mood' }" @click="changeView('mood')">心情</button>
          <button role="button" :class="{ active:viewMode==='footprints' }" @click="changeView('footprints')">足迹</button>
        </view>
        <button v-if="!partner" role="button" class="demo-text-link timeline-invite" @click="openInvite">邀请对方<AppIcon name="arrow-up-right" :size="14"/></button>
        <view v-if="error && viewMode!=='mood'" class="error-banner"><text>{{ error }}</text><button role="button" class="text-button" @click="refresh()">重试</button></view>
        <view :key="viewMode" class="demo-view-enter">
          <template v-if="viewMode==='feed'">
            <view class="demo-section-row first"><text class="demo-month">{{ Number(today.slice(5,7)) }} 月 <text>{{ today.slice(0,4) }}</text></text><button role="button" class="demo-small-primary" @click="openCompose"><AppIcon name="plus" :size="15" light/>存下一刻</button></view>
            <TimelineCard v-for="post in filteredPosts" :key="post.id" :post="post" :user-id="session?.user.id || ''" :menu-open="postMenuId===post.id" :pending="pendingPost===post.id" :removing="removing===post.id" @menu="postMenuId=postMenuId===post.id ? '' : post.id" @open="openComments" @edit="openEdit" @remove="deletePost" @like="toggleLike" @preview="preview"/>
            <view v-if="!posts.length && loading" class="loading-list"><view v-for="n in 2" :key="n" class="skeleton card-skeleton"/></view>
            <view v-else-if="!filteredPosts.length && !error" class="demo-empty"><AppIcon name="image" :size="30"/><text>{{ search ? '已加载的时光里还没有找到' : '第一段故事 从这里开始' }}</text><button v-if="!search" role="button" class="demo-text-link" @click="openCompose">存下我们的第一刻</button></view>
          </template>
          <template v-else-if="viewMode==='album'">
            <view class="demo-section-row first"><text class="demo-section-title">一起拍下的日子</text><text class="demo-date">{{ next ? '已加载 ' : '' }}{{ filteredPhotos.length }} 张照片</text></view>
            <view class="demo-photo-grid"><button v-for="item in filteredPhotos" :key="item.photo.id" role="button" @click="openComments(item.post)"><image :src="item.photo.thumbnail" mode="aspectFill" lazy-load/><text>{{ displayDate(item.post.happenedOn) }}</text></button></view>
            <view v-if="!filteredPhotos.length && !loading && !error" class="demo-empty"><AppIcon name="image" :size="30"/><text>{{ search ? '已加载的照片里还没有找到' : '这里等待下一张照片' }}</text></view>
          </template>
          <MoodTimeline v-else-if="viewMode==='mood'"/>
          <FootprintTimeline v-else :posts="posts" :has-more="Boolean(next)" @open="openComments">
            <template #records="{ posts: locationPosts }"><TimelineCard v-for="post in locationPosts" :key="post.id" :post="post" :user-id="session?.user.id || ''" :menu-open="postMenuId===post.id" :pending="pendingPost===post.id" :removing="removing===post.id" @menu="postMenuId=postMenuId===post.id ? '' : post.id" @open="openComments" @edit="openEdit" @remove="deletePost" @like="toggleLike" @preview="preview"/></template>
          </FootprintTimeline>
        </view>
        <view v-if="posts.length && viewMode!=='mood'" class="end-note"><button v-if="next" role="button" class="demo-text-link" :disabled="loading" @click="refresh(true)">{{ loading ? '正在翻到更早的时光' : '再往前翻一翻' }}<AppIcon name="arrow-down" :size="14"/></button><text v-else>故事还在继续 下一刻也一起</text></view>
      </view>
    </DemoShell>

    <view
      v-if="modal"
      class="modal-layer"
      :class="{ closing }"
      @touchmove.stop.prevent
    >
      <view class="scrim" @click="closeModal" />
      <view class="sheet" :class="{ 'comment-sheet': modal === 'comments' }">
        <view class="sheet-header">
          <text class="sheet-title">{{ editing ? "编辑动态" : sheetTitles[modal] }}</text>
          <button
            role="button"
            class="icon-button"
            :disabled="busy"
            aria-label="关闭"
            @click="closeModal"
          >
            <AppIcon name="x" :size="23" />
          </button>
        </view>
        <scroll-view scroll-y class="sheet-body">
          <view v-if="modal === 'compose'" class="compose-body">
            <textarea
              v-model="draft.text"
              class="compose-text"
              maxlength="2000"
              placeholder="今天发生了什么 想和你一起记住"
              :disabled="busy"
              @input="saveDraft"
            />
            <view class="compose-photos"
              ><view
                v-for="(photo, index) in draft.images"
                :key="photo.path"
                class="compose-photo"
                ><image :src="photo.path" mode="aspectFill" /><button
                  role="button"
                  class="remove-photo"
                  :disabled="busy"
                  aria-label="移除照片"
                  @click="draft.images.splice(index, 1)"
                >
                  <AppIcon name="x" :size="13" light /></button
                ><view v-if="photo.uploaded" class="uploaded-dot" /></view
              ><button
                role="button"
                v-if="draft.images.length < 9"
                class="choose-photo"
                :disabled="busy"
                @click="chooseImages"
              >
                <AppIcon name="plus" :size="26" /><text>{{
                  draft.images.length ? "再放一张" : "添加照片"
                }}</text>
              </button></view
            >
            <view class="compose-hint"
              ><text>{{ draft.images.length }} / 9 张照片</text
              ><text>{{ draft.text.length }} / 2000</text></view
            >
            <picker
              mode="date"
              :value="draft.happenedOn"
              :end="localDate()"
              :disabled="busy"
              @change="changeDate"
              ><view class="setting-row"
                ><view
                  ><AppIcon name="calendar-days" :size="18" /><text
                    >这一天</text
                  ></view
                ><text>{{ draft.happenedOn }}　›</text></view
              ></picker
            >
            <view class="setting-row location-row">
              <button
                role="button"
                class="location-picker"
                :disabled="busy || pickingLocation || editingLocation"
                @click="chooseLocation"
              >
                <AppIcon name="map-pin" :size="18" />
                <text class="location-label">所在位置</text>
                <text class="location-value">{{
                  draft.location?.name || "添加位置"
                }}</text>
                <text aria-hidden="true">›</text>
              </button>
              <button
                v-if="draft.location"
                role="button"
                class="location-clear"
                :disabled="busy || pickingLocation || editingLocation"
                aria-label="移除位置"
                @click="setLocation(null)"
              >
                移除
              </button>
            </view>
            <view
              class="location-editor"
              :class="{ 'location-editor-open': editingLocation }"
              :aria-hidden="!editingLocation"
            >
              <input
                v-model="locationInput"
                class="field location-input"
                maxlength="100"
                placeholder="填写地点名称或地址"
                :disabled="!editingLocation"
                confirm-type="done"
                @confirm="confirmLocation"
              />
              <button
                role="button"
                class="text-button"
                :disabled="!editingLocation || !locationInput.trim()"
                @click="confirmLocation"
              >
                确定
              </button>
              <button
                role="button"
                class="text-button location-cancel"
                :disabled="!editingLocation"
                @click="editingLocation = false"
              >
                取消
              </button>
            </view>
            <view class="setting-row"
              ><view
                ><AppIcon name="lock-keyhole" :size="18" /><text
                  >谁可以看</text
                ></view
              ><text>只有我们</text></view
            >
            <text class="draft-note">{{
              (editing ? "" : "文字和位置自动保留草稿 · 退出应用后照片需重新选择\n") +
              "原图完整保存 · 单张最多 200 MB · 列表展示缩略图"
            }}</text>
          </view>
          <view
            v-else-if="modal === 'comments' && selected"
            class="comments-body"
          >
            <view class="comment-context"
              ><image
                v-if="selected.images.length"
                :src="selected.images[0].thumbnail"
                mode="aspectFill"
                @click="preview(selected, 0)"
              /><view
                ><text>{{ selected.author.name }} 的这一刻</text
                ><text class="quiet">{{ formatDate(selected.happenedOn) }}</text
                ><text v-if="selected.content" class="context-copy">{{
                  selected.content
                }}</text></view
              ></view
            >
            <view v-if="selected.location" class="post-location">
              <AppIcon name="map-pin" :size="14" />
              <view class="post-location-copy">
                <text>{{ selected.location.name }}</text>
                <text
                  v-if="selected.location.address"
                  class="location-address"
                  >{{ selected.location.address }}</text
                >
              </view>
            </view>
            <text
              v-if="selected.images.some((photo) => !photo.originalPreserved)"
              class="quiet"
              >这条动态含旧版压缩照片 如需保留原图请重新上传</text
            >
            <view v-if="selected.images.length > 1" class="context-images"
              ><image
                v-for="(photo, index) in selected.images"
                :key="photo.id"
                :src="photo.thumbnail"
                mode="aspectFill"
                @click="preview(selected, index)"
            /></view>
            <view v-if="!selected.comments.length" class="comments-empty"
              ><AppIcon name="message-circle" :size="28" /><text
                >把想说的话 留在这一刻</text
              ></view
            >
            <view
              v-for="c in selected.comments"
              :key="c.id"
              class="comment-item"
              ><view
                class="mini-avatar"
                :class="{ other: c.author.id !== session?.user.id }"
                ><UserAvatar :person="c.author" /></view
              ><view class="comment-main"
                ><text class="comment-name">{{ c.author.name }}</text
                ><text class="comment-content" selectable>{{ c.content }}</text
                ><text class="quiet">{{ formatDate(c.createdAt) }}</text></view
              ><button
                role="button"
                v-if="c.author.id === session?.user.id"
                class="icon-button muted"
                aria-label="删除评论"
                @click="deleteComment(c.id)"
              >
                <AppIcon name="trash-2" :size="14" /></button
            ></view>
          </view>
          <view
            v-else-if="(modal === 'settings' || modal === 'profile') && session"
            class="settings-body"
          >
            <text class="field-label">我的头像</text>
            <view class="avatar-editor">
              <view class="profile-preview"
                ><UserAvatar :person="session.user"
              /></view>
              <view class="avatar-actions">
                <!-- #ifdef MP-WEIXIN -->
                <button
                  role="button"
                  class="secondary"
                  open-type="chooseAvatar"
                  :disabled="busy"
                  @chooseavatar="chooseWechatAvatar"
                >
                  选择微信头像
                </button>
                <!-- #endif -->
                <button
                  role="button"
                  class="secondary"
                  :disabled="busy"
                  @click="chooseCustomAvatar"
                >
                  <AppIcon name="camera" :size="16" />自定义头像
                </button>
              </view>
            </view>
            <text class="quiet profile-hint">选择后自动保存</text>
            <text class="field-label">在这里的名字</text>
            <form @submit="saveName">
              <view class="name-editor">
                <!-- #ifdef MP-WEIXIN -->
                <input
                  class="field"
                  name="nickname"
                  type="nickname"
                  v-model="nickname"
                  :disabled="busy"
                  maxlength="24"
                  placeholder="使用微信昵称 或自己填写"
                  @blur="readNickname"
                />
                <!-- #endif -->
                <!-- #ifndef MP-WEIXIN -->
                <input
                  class="field"
                  name="nickname"
                  type="text"
                  v-model="nickname"
                  :disabled="busy"
                  maxlength="24"
                  placeholder="输入昵称"
                />
                <!-- #endif -->
                <button
                  role="button"
                  class="secondary"
                  form-type="submit"
                  :disabled="busy"
                >
                  {{ modal === "profile" ? "完成" : "保存" }}
                </button>
              </view>
            </form>
            <!-- #ifdef MP-WEIXIN -->
            <text class="quiet nickname-hint"
              >点击输入框可选择微信昵称 也可以写下专属称呼</text
            >
            <!-- #endif -->
            <button
              v-if="modal === 'profile'"
              role="button"
              class="text-button profile-later"
              :disabled="busy"
              @click="closeModal"
            >
              稍后设置
            </button>
            <template v-else>
              <view class="members-panel">
                <text class="field-label"
                  >空间成员 {{ members.length }} / 2</text
                >
                <view v-for="m in members" :key="m.id" class="member-row">
                  <view class="mini-avatar"><UserAvatar :person="m" /></view>
                  <text>{{ m.name }}</text
                  ><text v-if="m.id === session.user.id" class="quiet">我</text>
                </view>
                <text v-if="members.length < 2" class="quiet"
                  >给另一个人 留着的位置</text
                >
              </view>
              <button
                v-if="session.room && !partner"
                role="button"
                class="secondary"
                :disabled="busy"
                @click="openInvite"
              >
                <AppIcon name="user-plus" :size="18" />邀请另一位主角
              </button>
              <view class="settings-note"
                ><AppIcon name="lock-keyhole" :size="18" /><text
                  >只有空间内的成员可以查看动态{{
                    "\n"
                  }}照片和评论保存在你们自己的服务器</text
                ></view
              >
              <button
                role="button"
                class="secondary logout"
                :disabled="busy"
                @click="logout"
              >
                退出登录
              </button>
            </template>
          </view>
          <view v-else-if="modal === 'invite'" class="invite-body">
            <text v-if="busy" class="quiet">正在准备邀请</text>
            <template v-else-if="activeInvite">
              <!-- #ifdef MP-WEIXIN -->
              <button
                id="share-space-invite"
                role="button"
                class="primary invite-action"
                open-type="share"
              >
                <AppIcon name="arrow-up-right" :size="16" light />发微信邀请卡
              </button>
              <text class="quiet">对方打开卡片并确认加入后即可一起记录</text>
              <button
                role="button"
                class="text-button"
                @click="showInviteCode = !showInviteCode"
              >
                {{ showInviteCode ? "收起邀请码" : "使用邀请码" }}
              </button>
              <!-- #endif -->
              <!-- #ifndef MP-WEIXIN -->
              <text class="quiet">把邀请码发给对方即可加入</text>
              <!-- #endif -->
              <view v-if="showInviteCode" class="invite-code">
                <text selectable>{{ activeInvite.code }}</text>
                <button role="button" class="text-button" @click="copyInvite">
                  复制邀请码
                </button>
                <button role="button" class="text-button" @click="createInvite">
                  重新生成邀请码
                </button>
              </view>
              <text class="quiet">邀请 24 小时有效 使用或重新生成后失效</text>
            </template>
            <button
              v-else
              role="button"
              class="secondary invite-action"
              @click="createInvite"
            >
              重新准备邀请
            </button>
          </view>
        </scroll-view>
        <view v-if="modal === 'compose'" class="sheet-footer"
          ><text class="quiet">{{ progress || "照片可选" }}</text
          ><button
            role="button"
            class="primary"
            :disabled="!canPublish"
            :aria-disabled="!canPublish"
            @click="saveMoment"
          >
            <AppIcon name="arrow-up" :size="18" light />{{
              busy ? "正在保存" : editing ? "保存修改" : "存入时光"
            }}
          </button></view
        >
        <view v-if="modal === 'comments'" class="comment-input">
          <textarea
            v-model="comment"
            auto-height
            maxlength="500"
            placeholder="想对你说…"
            :disabled="busy" /><button
            role="button"
            class="send-button"
            :disabled="busy || !comment.trim()"
            aria-label="发送评论"
            @click="sendComment"
          >
            <AppIcon name="arrow-up" :size="20" light /></button
        ></view>
      </view>
    </view>
  </view>
</template>

<style scoped>
.avatar-editor {
  display: flex;
  align-items: center;
  gap: 18px;
  animation: reveal 0.25s ease;
}
.profile-preview {
  width: 72px;
  height: 72px;
  flex-shrink: 0;
  border-radius: 22px;
  background: #e7edfb;
  color: #4e6a9c;
  font-size: 26px;
}
.avatar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.avatar-actions .secondary {
  font-size: 12px;
  padding: 10px 12px;
}
.profile-hint {
  display: block;
  margin: 12px 0 24px;
  line-height: 1.6;
}
.nickname-hint {
  display: block;
  margin-top: 10px;
  line-height: 1.7;
}
.profile-later {
  margin-top: 20px;
}
.invitation-notice {
  display: block;
  margin-bottom: 12px;
  color: #3162ed;
  font-size: 13px;
  animation: arrive 0.25s both;
}
.invite-later {
  margin-top: 14px;
}
.invite-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 23px 25px 28px;
  text-align: center;
  animation: arrive 0.25s both;
}
.invite-action {
  width: 100%;
}
.invite-body .invite-code {
  margin-top: 0;
  width: 100%;
}
.setting-row.location-row {
  gap: 10px;
  padding: 0;
}
.location-picker {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
  min-height: 49px;
  text-align: left;
}
.location-label {
  color: #627086;
  flex-shrink: 0;
}
.location-value {
  margin-left: auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.location-clear,
.location-editor .text-button {
  flex-shrink: 0;
  min-height: 40px;
  padding: 0 6px;
  color: #3162ed;
}
.location-clear {
  animation: fade 0.18s ease;
}
.location-editor {
  display: flex;
  align-items: center;
  gap: 8px;
  max-height: 0;
  opacity: 0;
  overflow: hidden;
  visibility: hidden;
  transform: translateY(-4px);
  transition:
    max-height 0.2s,
    opacity 0.2s,
    transform 0.2s,
    visibility 0.2s;
}
.location-editor-open {
  max-height: 64px;
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}
.location-editor .location-input {
  flex: 1;
  min-width: 0;
  height: 42px;
  margin: 0 0 10px;
  font-size: 13px;
}
.location-editor .text-button {
  margin-bottom: 10px;
}
.location-editor .location-cancel {
  color: #627086;
}
.post-location {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 12px;
  font-size: 12px;
  line-height: 1.5;
  color: #627086;
  animation: arrive 0.2s both;
}
.post-location-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow-wrap: anywhere;
}
.location-address {
  font-size: 11px;
  color: #7d8a9e;
}

.page {
  min-height: 100vh;
}
.topbar {
  max-width: 1000px;
  margin: auto;
  height: 86px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 32px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 17px;
  font-weight: 650;
  letter-spacing: 1px;
}
.brand-symbol {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 39px;
  height: 39px;
  background: #3162ed;
  border-radius: 13px;
  transform: rotate(-7deg);
}
.top-note {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #7c8798;
}
.profile-button {
  width: 36px;
  height: 36px;
  border: 3px solid white;
  border-radius: 50%;
  background: #e6edff;
  color: #3460c6;
  font-size: 14px;
}
.main {
  max-width: 760px;
  margin: 12px auto 0;
  padding: 0 24px;
  animation: arrive 0.4s both;
}
.hero {
  height: 244px;
  background: #eaf0ff;
  border: 1px solid #e0e8ff;
  border-radius: 24px;
  position: relative;
  overflow: hidden;
  padding: 32px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.eyebrow {
  font-size: 10px;
  letter-spacing: 2px;
  color: #5574ae;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 8px;
}
.blue-dash {
  height: 2px;
  width: 16px;
  background: #3162ed;
}
.hero-title {
  display: block;
  font-size: 33px;
  line-height: 1.45;
  font-weight: 650;
  letter-spacing: 2px;
  margin-top: 14px;
}
.hero-description {
  display: block;
  font-size: 12px;
  color: #7890b2;
  margin-top: 13px;
  letter-spacing: 1px;
}
.hero-decoration {
  width: 190px;
  height: 190px;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.orbit {
  position: absolute;
  border: 1px solid #cbd9f7;
  border-radius: 50%;
  width: 175px;
  height: 175px;
  transform: rotate(-28deg) scaleX(0.7);
}
.orbit-two {
  transform: rotate(33deg) scaleX(0.7);
  width: 190px;
  height: 190px;
}
.orbit-dot {
  position: absolute;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #3162ed;
  top: 24px;
  right: 30px;
  box-shadow: 0 0 0 6px #dce6ff;
}
.hero-number {
  font-size: 57px;
  font-weight: 300;
  line-height: 1.25;
  color: #4872cc;
  letter-spacing: -3px;
}
.hero-number-label {
  font-size: 10px;
  color: #7c94bc;
  letter-spacing: 2px;
  margin-top: 6px;
}
.space-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 19px 5px 25px;
  border-bottom: 1px solid #e7ebf1;
  gap: 8px;
}
.member-list {
  display: flex;
  align-items: center;
  font-size: 12px;
  color: #6e7c91;
}
.mini-avatar {
  height: 29px;
  width: 29px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #e7edfb;
  color: #4e6a9c;
  border: 2px solid #fff;
  border-radius: 50%;
  font-size: 11px;
  flex-shrink: 0;
}
.mini-avatar.other,
.avatar.other {
  background: #eeece8;
  color: #8c8071;
}
.member-list .other {
  margin-left: -8px;
  margin-right: 10px;
}
.private-label {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #8792a1;
  font-size: 11px;
}
.text-button {
  color: #3162ed;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 6px 0;
}
.feed-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 25px 0 22px;
}
.view-tabs {
  display: flex;
  gap: 19px;
}
.view-tabs button {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #8792a2;
  font-size: 13px;
  padding: 9px 0;
  position: relative;
}
.view-tabs button .app-icon {
  opacity: 0.5;
}
.view-tabs button.active {
  color: #1e2d42;
  font-weight: 600;
}
.view-tabs button.active::before {
  content: "";
  position: absolute;
  bottom: 0;
  left: 23px;
  width: 20px;
  height: 2px;
  background: #3162ed;
  animation: reveal 0.2s;
}
.publish-top {
  padding: 9px 14px;
  font-size: 12px;
  border-radius: 11px;
}
.post-list {
  display: flex;
  flex-direction: column;
  gap: 18px;
  animation: arrive 0.25s;
}
.post-card {
  position: relative;
  background: #fff;
  border: 1px solid #e8ecf2;
  border-radius: 20px;
  padding: 23px 24px;
  animation: arrive 0.3s both;
  transition:
    opacity 0.18s,
    transform 0.18s;
}
.post-card.departing {
  animation: depart 0.18s forwards;
}
.post-card.menu-open {
  z-index: 1;
}
.post-head {
  display: flex;
  align-items: center;
  gap: 11px;
}
.post-menu {
  position: relative;
  flex-shrink: 0;
}
.post-menu-options {
  position: absolute;
  z-index: 1;
  top: 100%;
  right: 0;
  width: 132px;
  margin-top: 4px;
  padding: 4px;
  border: 1px solid #e8ecf2;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 8px 24px #17222f1a;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translateY(-4px) scale(0.98);
  transform-origin: top right;
  transition: opacity 0.18s, transform 0.18s, visibility 0.18s;
}
.menu-open .post-menu-options {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: translateY(0) scale(1);
}
.menu-open .post-menu-toggle,
.post-menu-item:active {
  background: #edf1f9;
}
.post-menu-item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 44px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 13px;
  text-align: left;
}
.avatar {
  height: 40px;
  width: 40px;
  border-radius: 13px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #edf2ff;
  color: #5576b8;
  font-size: 16px;
}
.author-meta {
  flex: 1;
  display: flex;
  flex-direction: column;
}
.author-name {
  font-size: 14px;
  font-weight: 600;
}
.post-date {
  font-size: 10px;
  color: #9aa4b2;
  letter-spacing: 0.4px;
  margin-top: 1px;
}
.muted {
  opacity: 0.45;
}
.post-content {
  display: block;
  white-space: pre-wrap;
  word-break: break-word;
  margin: 17px 0;
  font-size: 14px;
  line-height: 1.85;
  color: #3b485b;
}
.photo-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
  border-radius: 12px;
  overflow: hidden;
  margin-top: 16px;
}
.photo-grid.double {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.post-photo {
  width: 100%;
  height: 180px;
  background: #f1f3f7;
  transition:
    transform 0.2s,
    opacity 0.2s;
}
.post-photo:active {
  transform: scale(0.98);
  opacity: 0.9;
}
.photo-grid.single {
  display: block;
  max-width: 100%;
}
.photo-grid.single .post-photo {
  display: block;
  width: 100%;
  height: 355px;
}
.post-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 17px;
  gap: 10px;
}
.post-actions > .quiet {
  font-size: 10px;
  letter-spacing: 0.5px;
}
.action-group {
  display: flex;
  gap: 22px;
}
.action {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #6f7d90;
}
.action.liked {
  color: #3162ed;
}
.action.liked .app-icon {
  filter: invert(37%) sepia(83%) saturate(1716%) hue-rotate(212deg);
}
.conversation {
  background: #f5f7fa;
  border-radius: 10px;
  padding: 10px 13px;
  margin-top: 15px;
  font-size: 12px;
  animation: arrive 0.2s;
}
.liked-by {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #6681ad;
  padding-bottom: 5px;
  font-size: 11px;
}
.comment-preview {
  padding: 2px 0;
  word-break: break-word;
  color: #5e6a7b;
}
.comment-name {
  font-weight: 600;
  color: #5574a6;
}
.all-comments {
  font-size: 11px;
  color: #8694a8;
  text-align: left;
  margin-top: 4px;
}
.album-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  animation: arrive 0.3s;
}
.album-tile {
  height: 200px;
  border-radius: 12px;
  overflow: hidden;
  position: relative;
  transition: transform 0.2s;
}
.album-tile:active {
  transform: scale(0.97);
}
.album-tile > image {
  width: 100%;
  height: 100%;
  background: #e7ebf1;
}
.album-label {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 22px 12px 10px;
  background: linear-gradient(transparent, #10223c90);
  color: #fff;
  display: flex;
  justify-content: space-between;
  font-size: 11px;
}
.empty-state {
  min-height: 330px;
  border: 1px dashed #dce3ef;
  background: #ffffff90;
  border-radius: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  padding: 35px;
  animation: arrive 0.3s;
}
.empty-icon {
  width: 68px;
  height: 68px;
  background: #f0f4fc;
  border-radius: 21px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 18px;
}
.empty-title {
  font-size: 18px;
  letter-spacing: 1px;
  font-weight: 550;
}
.empty-copy {
  font-size: 12px;
  text-align: center;
  color: #8b96a6;
  line-height: 2;
  margin: 11px 0 23px;
}
.empty-state .primary {
  font-size: 12px;
  padding: 11px 17px;
}
.empty-footnote {
  font-size: 10px;
  color: #acb4c0;
  margin-top: 17px;
  letter-spacing: 1px;
}
.end-note {
  text-align: center;
  color: #a4adba;
  font-size: 11px;
  margin: 27px 0;
  letter-spacing: 1px;
}
.footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 9px;
  color: #a3adba;
  letter-spacing: 1px;
  margin: 35px 0 28px;
}
.footer > view {
  width: 1px;
  height: 10px;
  background: #dce1e9;
  margin: 0 4px;
}
.footer .app-icon {
  opacity: 0.4;
}
.floating-add {
  display: none;
}
.welcome {
  max-width: 600px;
  margin: 25px auto 0;
  padding: 0 25px 40px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  animation: arrive 0.45s;
}
.welcome-art {
  height: 190px;
  width: 260px;
  position: relative;
  margin: 18px 0 28px;
}
.paper {
  position: absolute;
  width: 120px;
  height: 145px;
  left: 70px;
  top: 5px;
  border: 1px solid #e0e6f0;
  border-radius: 10px;
  box-shadow: 0 12px 30px #1d3e6b0a;
}
.paper.back {
  background: #dee8ff;
  transform: rotate(-14deg) translateX(-20px);
}
.paper.front {
  background: white;
  transform: rotate(9deg) translateX(12px);
  display: flex;
  align-items: center;
  flex-direction: column;
  padding-top: 24px;
}
.paper.front .app-icon {
  opacity: 0.4;
}
.paper-line {
  width: 55px;
  height: 4px;
  background: #e5ebf6;
  margin-top: 19px;
  border-radius: 2px;
}
.paper-line.short {
  width: 30px;
  margin-top: 6px;
}
.art-label {
  position: absolute;
  bottom: 0;
  width: 100%;
  font-size: 8px;
  letter-spacing: 3px;
  color: #9aa8be;
}
.welcome-title {
  font-size: 40px;
  font-weight: 600;
  line-height: 1.45;
  letter-spacing: 3px;
  margin-top: 18px;
}
.welcome-title.small {
  font-size: 29px;
}
.welcome-copy {
  font-size: 13px;
  color: #8794a6;
  line-height: 2.2;
  margin: 20px 0 28px;
}
.welcome-action {
  min-width: 260px;
  max-width: 100%;
  font-size: 14px;
}
.privacy-note {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 10px;
  color: #a0aabb;
  margin-top: 28px;
}
.dev-entry {
  padding: 16px;
  background: #eff3fb;
  border-radius: 16px;
  margin-top: 5px;
}
.dev-buttons {
  display: flex;
  gap: 10px;
  margin-top: 10px;
}
.dev-buttons .secondary {
  font-size: 12px;
  padding: 9px 16px;
}
.setup {
  padding-top: 45px;
}
.setup-icon {
  display: flex;
  justify-content: center;
  align-items: center;
  width: 80px;
  height: 80px;
  border-radius: 25px;
  background: #e9effc;
  margin-bottom: 26px;
}
.or {
  display: flex;
  align-items: center;
  gap: 14px;
  color: #a1aaba;
  font-size: 11px;
  margin: 30px 0 20px;
}
.or view {
  width: 45px;
  height: 1px;
  background: #dfe5ef;
}
.join-field {
  max-width: 300px;
  margin-bottom: 13px;
  font-size: 13px;
  text-align: center;
}
.skeleton {
  background: linear-gradient(90deg, #edf0f5, #f6f8fb, #edf0f5);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
  border-radius: 18px;
}
.title-skeleton {
  height: 60px;
  width: 240px;
  margin-bottom: 25px;
}
.card-skeleton {
  height: 260px;
  width: 100%;
  margin-bottom: 20px;
}
.loading-list {
  width: 100%;
}
.error-banner {
  background: #fff0ee;
  padding: 12px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: #ba6d62;
  margin-bottom: 15px;
}
.modal-layer {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.scrim {
  position: absolute;
  inset: 0;
  background: #15253c65;
  backdrop-filter: blur(5px);
  animation: fade 0.2s;
}
.sheet {
  position: relative;
  width: 530px;
  max-width: 100%;
  max-height: 85vh;
  background: white;
  border-radius: 24px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  animation: reveal 0.25s;
}
.closing .sheet {
  animation: depart 0.18s forwards;
}
.closing .scrim {
  opacity: 0;
  transition: opacity 0.18s;
}
.sheet-header {
  padding: 23px 25px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #f1f3f7;
  flex-shrink: 0;
}
.sheet-eyebrow {
  display: block;
  color: #98a6bd;
  font-size: 8px;
  letter-spacing: 2px;
  margin-bottom: 6px;
}
.sheet-title {
  font-size: 22px;
  font-weight: 600;
  letter-spacing: 1px;
}
.sheet-body {
  min-height: 0;
  max-height: 58vh;
  flex: 1;
}
.compose-body,
.comments-body,
.settings-body {
  padding: 22px 25px;
}
.compose-text {
  height: 120px;
  font-size: 15px;
}
.compose-photos {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 9px;
  margin-top: 15px;
}
.compose-photo {
  height: 135px;
  position: relative;
}
.compose-photo > image {
  width: 100%;
  height: 100%;
  border-radius: 12px;
  background: #f1f3f7;
}
.remove-photo {
  position: absolute;
  right: 5px;
  top: 5px;
  background: #223149a0;
  border-radius: 50%;
  width: 23px;
  height: 23px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.uploaded-dot {
  position: absolute;
  bottom: 8px;
  right: 8px;
  width: 8px;
  height: 8px;
  border: 2px solid white;
  border-radius: 50%;
  background: #3162ed;
}
.choose-photo {
  height: 135px;
  background: #f4f7fc;
  border: 1px dashed #d5deed;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 7px;
  color: #8695ad;
  font-size: 11px;
}
.choose-photo .app-icon {
  opacity: 0.45;
}
.compose-hint {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: #a1acbb;
  margin: 11px 0 22px;
}
.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 15px 0;
  border-top: 1px solid #f0f3f7;
  color: #7d8a9e;
  font-size: 12px;
}
.setting-row > view {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #627086;
}
.draft-note {
  display: block;
  color: #a3aebb;
  font-size: 10px;
  margin-top: 15px;
  line-height: 1.8;
}
.sheet-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-top: 1px solid #eef1f5;
  padding: 17px 25px;
  gap: 8px;
  flex-shrink: 0;
}
.sheet-footer .quiet {
  font-size: 10px;
}
.sheet-footer .primary {
  font-size: 12px;
  padding: 11px 17px;
  white-space: nowrap;
}
.comment-context {
  display: flex;
  gap: 13px;
  border-bottom: 1px solid #edf1f6;
  padding-bottom: 19px;
  margin-bottom: 20px;
}
.comment-context > image {
  width: 66px;
  height: 75px;
  flex-shrink: 0;
  border-radius: 9px;
}
.comment-context > view {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  font-size: 12px;
}
.context-copy {
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  color: #738198;
  font-size: 11px;
}
.context-images {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 20px;
}
.context-images image {
  width: 64px;
  height: 64px;
  border-radius: 7px;
}
.comments-empty {
  height: 150px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  color: #a1adbf;
  gap: 14px;
  font-size: 12px;
}
.comments-empty .app-icon {
  opacity: 0.4;
}
.comment-item {
  display: flex;
  gap: 10px;
  padding: 13px 0;
  animation: arrive 0.2s;
}
.comment-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
}
.comment-content {
  font-size: 13px;
  color: #4d5b6d;
  white-space: pre-wrap;
  word-break: break-word;
}
.comment-main .quiet {
  font-size: 9px;
}
.comment-input {
  display: flex;
  align-items: flex-end;
  gap: 12px;
  padding: 16px 22px;
  border-top: 1px solid #edf1f6;
  flex-shrink: 0;
}
.comment-input textarea {
  background: #f3f5f9;
  border-radius: 13px;
  padding: 11px 13px;
  min-height: 44px;
  max-height: 120px;
  font-size: 13px;
  flex: 1;
}
.send-button {
  background: #3162ed;
  border-radius: 12px;
  width: 43px;
  height: 43px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.send-button[disabled] {
  background: #3162ed;
}
.field-label {
  display: block;
  color: #718097;
  font-size: 11px;
  margin-bottom: 10px;
}
.name-editor {
  display: flex;
  gap: 8px;
}
.name-editor .field {
  flex: 1;
  min-width: 0;
}
.name-editor .secondary {
  font-size: 12px;
  padding: 10px 15px;
}
.members-panel {
  background: #f7f9fc;
  border-radius: 14px;
  padding: 17px;
  margin: 23px 0;
}
.member-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
  font-size: 13px;
}
.invite-code {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  background: #edf3ff;
  border-radius: 12px;
  padding: 15px;
  margin-top: 12px;
}
.invite-code > text:first-child {
  letter-spacing: 2px;
  font-size: 17px;
  color: #3162ed;
}
.settings-note {
  display: flex;
  gap: 10px;
  font-size: 10px;
  line-height: 1.9;
  color: #93a0b4;
  margin: 25px 0;
}
.logout {
  font-size: 12px;
}
.settings-body {
  padding-bottom: 28px;
}
@keyframes shimmer {
  to {
    background-position: -200% 0;
  }
}
@media (max-width: 600px) {
  .topbar {
    height: 68px;
    padding: 0 22px;
  }
  .brand {
    font-size: 15px;
    gap: 10px;
  }
  .brand-symbol {
    width: 33px;
    height: 33px;
    border-radius: 11px;
  }
  .top-note {
    font-size: 10px;
  }
  .main {
    margin-top: 9px;
    padding: 0 17px;
  }
  .hero {
    height: 218px;
    padding: 25px 22px;
    border-radius: 21px;
  }
  .hero-title {
    font-size: 26px;
    letter-spacing: 1px;
  }
  .hero .eyebrow {
    font-size: 8px;
    letter-spacing: 1px;
  }
  .hero-description {
    font-size: 10px;
    letter-spacing: 0;
  }
  .hero-decoration {
    width: 110px;
    height: 150px;
    margin-right: -7px;
  }
  .orbit {
    width: 125px;
    height: 125px;
  }
  .orbit-two {
    width: 140px;
    height: 140px;
  }
  .orbit-dot {
    right: 6px;
    top: 19px;
    width: 8px;
    height: 8px;
  }
  .hero-number {
    font-size: 43px;
  }
  .hero-number-label {
    font-size: 8px;
    letter-spacing: 0;
  }
  .space-strip {
    padding: 16px 1px 20px;
  }
  .member-list {
    font-size: 10px;
  }
  .mini-avatar {
    height: 26px;
    width: 26px;
    font-size: 10px;
  }
  .text-button {
    font-size: 11px;
  }
  .feed-toolbar {
    margin: 20px 0 17px;
  }
  .view-tabs {
    gap: 19px;
  }
  .view-tabs button {
    font-size: 12px;
    gap: 5px;
  }
  .publish-top {
    padding: 8px 10px;
    font-size: 10px;
    gap: 3px;
  }
  .post-card {
    padding: 18px 17px;
    border-radius: 17px;
  }
  .post-content {
    font-size: 13px;
    margin: 15px 0;
  }
  .photo-grid {
    gap: 4px;
    margin-top: 14px;
  }
  .post-photo {
    height: 106px;
  }
  .photo-grid.single .post-photo {
    height: 285px;
  }
  .post-actions {
    margin-top: 13px;
  }
  .post-actions > .quiet {
    font-size: 9px;
  }
  .action-group {
    gap: 18px;
  }
  .action {
    font-size: 11px;
  }
  .conversation {
    padding: 9px 10px;
    font-size: 11px;
  }
  .album-grid {
    gap: 5px;
  }
  .album-tile {
    height: 130px;
    border-radius: 9px;
  }
  .empty-state {
    padding: 30px 20px;
    min-height: 325px;
  }
  .empty-title {
    font-size: 16px;
  }
  .empty-copy {
    font-size: 11px;
  }
  .footer {
    font-size: 8px;
    gap: 5px;
    margin-bottom: 32px;
  }
  .welcome {
    margin-top: 5px;
  }
  .welcome-art {
    margin-top: 10px;
  }
  .welcome-title {
    font-size: 34px;
  }
  .welcome-copy {
    font-size: 12px;
  }
  .modal-layer {
    padding: 0;
    align-items: flex-end;
  }
  .sheet {
    width: 100%;
    border-radius: 24px 24px 0 0;
    max-height: 91vh;
    padding-bottom: env(safe-area-inset-bottom);
  }
  .sheet-header {
    padding: 21px 22px 16px;
  }
  .sheet-body {
    max-height: 62vh;
  }
  .sheet-title {
    font-size: 20px;
  }
  .compose-body,
  .comments-body,
  .settings-body {
    padding: 20px 22px;
  }
  .compose-photo,
  .choose-photo {
    height: 106px;
  }
  .compose-text {
    height: 105px;
  }
  .sheet-footer {
    padding: 16px 22px;
  }
  .sheet-footer .quiet {
    max-width: 55%;
    font-size: 9px;
  }
  .sheet-footer .primary {
    font-size: 12px;
    padding: 10px 14px;
  }
  .comment-input {
    padding: 14px 18px;
  }
  .setup {
    padding-top: 35px;
  }
  .hero-number-label {
    white-space: nowrap;
  }
}
/* #ifdef MP-WEIXIN */
.topbar {
  padding-right: 112px;
}
/* #endif */
@media (max-width: 350px) {
  .hero-decoration {
    display: none;
  }
  .top-note {
    display: none;
  }
  .post-photo {
    height: 85px;
  }
  .view-tabs {
    gap: 12px;
  }
  .publish-top text {
    display: none;
  }
}
@media (max-width: 650px) {
  .feed-toolbar {
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 14px;
  }
  .view-tabs {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    width: 100%;
    gap: 0;
  }
  .view-tabs button {
    justify-content: center;
    white-space: nowrap;
  }
  .view-tabs button.active::before {
    left: calc(50% - 10px);
  }
}
</style>
