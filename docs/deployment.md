# 功能与部署

以下路径均从仓库根目录开始。请先阅读[本地运行说明](../README.md)。

## 已实现

- 双人空间：创建、微信邀请卡和邀请码加入、微信登录、本地测试身份。
- 个人资料：微信头像选择、微信昵称快捷填写、自定义头像与昵称，成员、动态、评论同步展示。
- 可单独发布文字或地点，也可添加最多 9 张照片。支持补填日期，按发布时间浏览。
- 点赞、评论、删除自己的评论或动态。可修改自己动态的文字、日期、地点和照片，保留点赞与评论。
- 动态流与照片墙、全屏照片预览、分页、文字草稿。
- 数据在后端持久化。空间隔离。照片通过一小时有效的签名链接访问。
- 原文件流式保存、单独生成缩略图、删除动态后撤销照片访问。

单张原图上限 **200 MB（200 × 1024 × 1024 字节）**，每条最多 9 张，逐张上传。前端只检查大小，不压缩或转码。服务端按收到的文件字节原样保存，保留格式和 EXIF，仅另生成最长边 720 像素的 JPEG 缩略图。列表使用缩略图，点开预览读取原文件。支持 JPG、PNG、WebP。缩略图处理上限为 1 亿像素，其他格式暂不自动转换。系统相册或微信在选图环节提供的文件版本需以真机验证为准。

旧版记录自动迁移并保留原有 JPEG，不会标成原图。先前已经压缩的文件无法逆向恢复，需要重新上传原文件。数据库新增原图标识、MIME 类型、格式和字节大小。

大文件流式写入磁盘，上传超时设为 10 分钟，显示上传进度。Nginx 模板设置 205 MB 请求体限制以容纳 multipart 边界，API 严格限制文件为 200 MB。需同步更新实际部署的代理配置。200 MB 是上限，不是预分配容量。9 张都接近上限时一条动态约占 1.8 GB，另计缩略图与备份，需监测服务器磁盘和流量。

## 昵称与头像

登录后会提示还未完善资料的用户设置头像和昵称，也可稍后在右上角头像中修改。微信小程序通过 `button open-type="chooseAvatar"` 和 `input type="nickname"` 提供主动选择/填写入口，不从登录接口自动读取微信资料。昵称并非实名姓名。浏览器预览提供自定义头像上传和文字输入，微信入口仅出现在小程序。昵称保存时读取表单值，兼容快捷填写。选择头像后自动上传保存。

头像上传沿用 200 MB 文件上限，支持 JPG、PNG、WebP。服务端保留收到的源文件，并生成单独的 384 × 384 居中裁剪展示图。微信返回的头像本身可能已经裁剪，保留的是它实际提供的文件。更换头像后清理上一份头像文件并撤销旧链接，不建立历史头像相册。头像通过一小时签名链接展示，只为本人及同空间成员签发。有效链接的持有者也可访问。备份需包含新增的 `avatars/` 目录。旧用户自动迁移，未设置头像时显示名字首字。

实现依据：[uni-app button 文档](https://uniapp.dcloud.net.cn/component/button.html)、[input 文档](https://uniapp.dcloud.net.cn/component/input.html)。微信选择头像需基础库 2.21.2+。上线前用真机验证选择、取消、昵称快捷填写、头像上传与重启回显，并在微信后台完成实际所需的隐私配置。当前已验证自定义头像与昵称的浏览器全流程、后端权限与持久化字段迁移，以及微信产物编译，尚未完成微信真机联调。

## 邀请对方

创建空间后，点击「邀请对方」→「发微信邀请卡」。接收者打开卡片、登录并确认加入。分享路径携带有效期为 24 小时的一次性邀请凭据。邀请码可作为备用入口，重新生成会使旧邀请失效。小程序普通转发不会带入空间邀请。

## 微信开发者工具

1. 在 `src/manifest.json` 的 `mp-weixin.appid` 填写你的小程序 AppID。AppSecret 只放服务器环境文件，不进入前端。
2. 将 `.env.production.local` 中的 `VITE_API_BASE` 设置成真实 HTTPS 接口域名，例如 `https://memory.example.com`。
3. 在微信后台配置对应 request、uploadFile、downloadFile 合法域名，并完成实际使用接口所需的隐私声明和平台要求。
4. 执行 `npm run release:weixin`，检查真实 AppID、HTTPS 域名和域名校验开关后构建。用微信开发者工具导入 `dist/build/mp-weixin`。
5. 在微信后台的「开发管理 → 接口设置」开通 `wx.chooseLocation`，并在用户隐私保护指引中说明位置的用途。动态只保存用户确认的地点名称和地址，仅空间成员可见。
6. 先验证登录、两台手机加入空间、上传与预览、选址和评论，再考虑发布。

`npm run dev:weixin` 产生开发版。它也显示测试入口，但本机 API 的 loopback 地址不能被手机直接访问。真机使用配置好的 HTTPS 生产后端。不要把本地测试密钥当成正式认证。

真实微信登录、隐私授权和真机媒体组件尚未验证。编译通过不等于已经可以通过平台审核。

## 使用 Docker Compose 部署 API

仓库提供了 Docker Compose 方案，不要求你更换现有 HTTPS 域名或证书。

1. 将本项目上传到服务器独立目录，安装 Docker Engine 和 Compose 插件。
2. 建立 `server/.env`。

```dotenv
NODE_ENV=production
PUBLIC_BASE_URL=https://memory.example.com
WEB_ORIGIN=https://memory.example.com
WECHAT_APP_ID=你的AppID
WECHAT_APP_SECRET=你的AppSecret
MEDIA_SECRET=至少32字符的随机值
```

可以在服务器使用 `openssl rand -hex 32` 生成 `MEDIA_SECRET`，把结果仅写入环境文件。文件不要提交 Git，并设置只有管理员可读。生产配置缺少微信凭据、HTTPS 地址或合格媒体密钥时服务拒绝启动。

3. 项目根目录执行 `docker compose up -d --build`。
4. 把 `deploy/nginx-location.conf` 的 `/api/` location 合并进该域名**现有的 HTTPS server 块**，检查现有路径是否冲突，保留原证书配置。执行 `nginx -t` 成功后再重载。
5. 检查 `https://你的域名/api/health`，然后完成小程序真机流程。

Compose 只把后端映射到服务器的 `127.0.0.1:8787`，公网经 Nginx 访问。媒体目录没有公开静态映射。健康检查和失败重启已配置。Docker 镜像构建和服务器部署尚未在本次环境实际运行。

## 数据与备份

本地数据在 `server/data/`。Docker 数据在 `time_machine_data` 命名卷（Compose 会附带项目名前缀），包含 SQLite 数据库、WAL 、`media/` 及 `avatars/`。备份时短暂停止 API，完整备份数据卷后再启动，避免只复制主数据库而漏掉 WAL 或照片。备份应放到另一台设备或独立存储，并演练恢复。不要执行 `docker compose down -v`，该命令会删除数据卷。

首版暂没有自动备份、导出界面、回收站界面或未发布附件自动清理。删除动态只隐藏，管理端恢复和存储回收需要后续工具。失败或放弃发布的上传附件、编辑时移除的照片会保留在私有存储中，需监测容量。未承诺无限容量。

只有空间成员能通过 API取得照片链接。签名链接有效期内持有者也能访问，这是临时访问凭证，不是端到端加密。Nginx 示例关闭该路径访问日志，避免把完整链接写进日志。服务器管理员仍能读取文件。

服务设计为单进程、低并发使用。开放注册给多对情侣、引入多实例或大量上传前，需增加容量配额、内容处理、账号管理，并评估数据库迁移。

## 使用 systemd 部署 API

Docker 镜像仓库不可达时，可在 Ubuntu 上使用 Node.js 22 LTS 和 systemd。用官方校验文件核对 Node.js 安装包，安装到 `/opt/time-machine/runtime`，将 `node22` 指向已验证版本。使用非 root 服务用户 `time-machine` 安装依赖并编译服务器，将 `/opt/time-machine/current` 指向构建目录。正式运行时，代码目录归 root 管理，应用仅写入 `/var/lib/time-machine`。

将 `deploy/time-machine.service` 安装到 `/etc/systemd/system/`。按 `deploy/api.env.example` 在服务器创建 `/etc/time-machine/api.env`（root 所有、0600 权限），填入正式微信凭据、HTTPS 地址和随机媒体密钥后运行 `systemctl daemon-reload`、`systemctl enable --now time-machine`。验证 `http://127.0.0.1:8787/api/health` 后，再用 HTTPS 反向代理对接。照片上传代理需要保留 200 MB 文件上限所需的请求体余量和超时配置。
