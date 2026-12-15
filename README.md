# 我们的时光机 · Our Time Machine

[English](README.en.md) · [部署与备份](docs/deployment.md) · [参与开发](CONTRIBUTING.md)

一个可以自己部署的双人相册和日记。两个人用邀请码加入同一个空间，在时间线上分享照片、文字和地点。照片原件和 SQLite 数据库保存在你管理的服务器上。

<p>
  <img src="docs/images/home.png" width="30%" alt="小窝首页">
  <img src="docs/images/feed.png" width="30%" alt="带有照片、地点和评论的双人动态">
  <img src="docs/images/pet.png" width="30%" alt="宠物互动演示">
</p>

界面截图使用测试账号、程序绘制的插画和生成素材。

## 哪些内容会同步

| 功能 | 数据保存位置 |
| --- | --- |
| 双人空间、头像昵称、动态、照片、足迹、点赞和评论 | Fastify 服务端，成员共享 |
| 心情、问答、愿望、纪念日和宠物互动 | 当前设备的本地预览，宠物使用预设回复 |

前端基于 uni-app、Vue 3 和 TypeScript，支持浏览器本地预览和微信小程序构建。后端使用 Node.js、Fastify、SQLite 和 Sharp。生产登录依赖微信，浏览器中的测试身份仅供本地开发。

## 五分钟体验

使用 Node.js 22.20+ 或 24 LTS 和 npm。在仓库根目录安装前后端依赖并启动 API。

```sh
npm ci
npm --prefix server ci
npm --prefix server run dev
```

在第二个终端进入仓库根目录，启动前端。

```sh
npm run dev:web
```

1. 在浏览器打开 [时光页](http://127.0.0.1:5178/#/pages/feed/index)，选“小南”，创建空间并获取邀请码。
2. 在隐私窗口打开同一页面，以“阿北”加入空间。两个窗口各自保留登录状态。
3. 在第一个窗口发布一张测试图片，在第二个窗口刷新后评论，再切换到“照片”或“足迹”查看。

本地 API 默认使用 `127.0.0.1:8787`。需要自定义地址时，分别将 `.env.example` 和 `server/.env.example` 复制到 `.env.local` 和 `server/.env`。

## 存储与隐私

- 每条动态最多 9 张照片，单张上限 200 MiB。服务端保留接收到的原文件，可能包含 EXIF 定位信息。上传前请自行移除不希望分享的元数据。
- 持有签名链接的人在有效期内可以查看照片。链接有效期为一小时，服务器管理员也能读取原件。此版本没有端到端加密。
- 删除动态会撤销访问，磁盘仍可能保留照片。请监控容量，并定期备份数据库、照片和头像。
- 服务端面向单进程、低并发的自托管场景。正式使用前请完成微信真机验证、隐私配置和备份恢复演练。

## 构建与测试

[贡献指南](CONTRIBUTING.md) 包含类型检查、后端测试和浏览器测试命令。运行 `npm run build:weixin` 可以检查编译。准备发布时，请按[微信部署说明](docs/deployment.md) 配置自己的 AppID 和 HTTPS 域名，并执行 `npm run release:weixin`。请勿提交本地 AppID、AppSecret 或服务器配置。

## 许可

项目代码采用 [MIT 许可证](LICENSE)。[Lucide 图标](src/static/icons/LICENSE) 保留原许可，示例图片见[素材说明](src/static/demo/SOURCE.md)。
