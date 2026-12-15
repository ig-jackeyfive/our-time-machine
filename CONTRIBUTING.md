# 参与开发 · Contributing

请用模拟数据复现问题，并注明运行环境、操作步骤、预期结果和实际结果。请勿在公开 Issue 或截图中附上照片原件、邀请码、签名链接、密钥或真实配置。

Use synthetic data when reporting issues. Include your runtime, steps to reproduce, expected behavior and observed behavior. Remove personal information, invite codes, signed links and credentials from submissions.

## 验证改动 · Checks

在仓库根目录执行以下命令。Run from the repository root with Node.js 22.20+ or 24 LTS.

```sh
npm ci
npm --prefix server ci
npm run check
npm --prefix server run build
npm --prefix server test
npm run build:web
npm run build:weixin
npx playwright test
```

浏览器测试使用临时数据库，监听本机 5179 和 8790 端口。macOS 默认使用系统 Chrome。其他平台可先运行 `npx playwright install chromium`，或用 `CHROME_PATH` 指向已有浏览器。测试截图保存在 `artifacts/`。

Browser tests use temporary storage on loopback ports 5179 and 8790. On macOS the default is system Chrome. Elsewhere run `npx playwright install chromium` first or point `CHROME_PATH` to a local executable. Screenshots go to `artifacts/`.

Keep pull requests focused. Add a regression test when fixing a bug. Use a short Conventional Commit subject and describe any changes to photo storage or database migrations.
