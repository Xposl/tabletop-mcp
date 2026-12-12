# 发布 @tabletopmcp/server

## 首次授权

1. 将自动化提交推送或合并到 `Xposl/tabletop-mcp` 的 `main` 分支，先保留现有 npm 版本号。
   使用 GitHub CLI 的 HTTPS 凭证时，若缺少工作流写权限，执行 `gh auth refresh -h github.com -s workflow`。
2. 由 npm 包维护者打开 [包设置](https://www.npmjs.com/package/@tabletopmcp/server/access)，
   在 Trusted Publisher 中选择 GitHub Actions。组织填 `Xposl`，仓库填 `tabletop-mcp`，
   Workflow filename 填 `publish.yml`，Environment 留空。允许直接执行 `npm publish`。
   无需管理 dist-tags 的权限，也无需在 GitHub 保存 npm 令牌。
3. 在 Actions 的 **Publish MCP to npm** 页面选择 main 手动运行一次，先让 publish 保持关闭。
   该模式仅验证构建与安装。首次实际发布时才能验证 npm 的 OIDC 授权。

## 日常发布

更新 `packages/mcp-server/package.json` 中的稳定版本号。若版本号已经更新，直接使用该版本。
在仓库根目录执行 `pnpm install --frozen-lockfile` 和 `pnpm release:check` 可在本地预检。
将版本变更随代码合入 main 后，工作流会自动发布。网站增加游戏且工具契约不变时可以沿用现有客户端。

发布任务使用检查任务产出的同一个压缩包。仅发布任务拥有 OIDC 权限。
构建产物在 Actions 保留七天。发布完毕会核对 npm 的 latest 版本和 SHA-512 完整性。

## 失败恢复

- 发布前失败时，修复后在 Actions 页面选择 main，勾选 publish 再运行。
- 若 npm 已接收包但校验失败，在原工作流下载 npm-server 产物，解压到对应提交的 `output/server.tgz`，
  运行 `node scripts/npm-release.mjs verify`。重复发布会跳过已存在的版本。
- 若已发布内容有问题，修复并递增版本号后发布。

参考 [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)。
