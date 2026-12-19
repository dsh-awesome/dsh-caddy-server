# Caddy 管理项目规则

遵循 [AGENTS.md](./AGENTS.md)。管理本机和远程服务器上的 Caddy 站点，适用于 DSH 桌面端和浏览器。

## 基本信息

- 包名：`@dsh-awesome/dsh-caddy-server`。
- 入口：`sidebar.panellist` 与 `main`（侧边栏“Caddy 管理”入口及主区页面）。
- 依赖：远程站点复用 `dsh-multi-server` 的 `dshMultiServer` 服务与已保存 SSH 连接，不另存凭据。
- 远端脚本：`src/server/{probe,manage,caddyfile,install}.py`，以 `python3 -I -B -` 从标准输入运行（本机直接执行，远程经 SSH 执行），仅用 Python 3.9+ 标准库（提高最低版本前同步 README 和界面提示）。

## 接口与协议

- HTTP 路由：`/api/dsh-caddy-server/*`；写操作须带 `X-DSH-Caddy: 1`。
- 智能体工具：`caddy` 的 `status`、`logs`、`certificates` 仅返回诊断摘要；`read` 与 `edit` 须经用户确认，`edit` 须基于本次对话在目标设备读取的版本按唯一原文替换并走完整校验与重载流程。
- 依赖 `dsh-oneclick`：
  - 主 Caddyfile 顶层的 `import /etc/caddy/dsh-oneclick.conf` 与操作锁 `/run/dsh-oneclick.lock` 属一键部署脚本；写入前取同一把锁，不编辑其站点片段，不删改或复制该导入行。
  - `install.py` 仅在远程运行，直接从 GitHub API 下载固定 blob（`ONECLICK_BLOB`），校验 `ONECLICK_SHA256` 后执行 `--silent --caddy-only`。更新脚本版本时，在 `dsh-oneclick` 仓库运行 `git hash-object dsh.sh` 与 `shasum -a 256 dsh.sh` 更新两项常量，发布前确认该版本已推送到 GitHub。

## 实现约束

- 修改 Caddyfile 必须按顺序执行：`caddy validate` → 展示差异并确认 → 备份到 `/etc/caddy/.dsh-caddy-history/`（保留最近 20 份）→ 保留原属主和权限原子替换 → 重载并核对运行配置 → 失败时自动恢复。禁止绕过流程直接写文件或自动提权。
- 预览绑定目标设备、文件和运行配置，有效期 2 分钟且仅可确认一次；目标或配置变化须重新读取。启动已停止的服务须单独授权并保持原开机启用状态。
- 主文件大小上限 64 KiB，远程传输同时受多机管理 64 KiB（压缩后）上限约束。
- 主文件可能含密钥：仅在打开编辑器或用户允许智能体读取时传输正文，不入日志与错误信息。

## 测试与发布

- `test/caddy.test.mjs` 拼接 `src/server/*.py` 并通过 `python3 -I -B -` 运行 `test/{install,start,sites,caddyfile}.py`（因构建产物内嵌脚本字符串，此处读源文件为 `dist/` 规则的例外）。
- `test/integration.py` 需本机已装 Caddy，仅在 `DSH_TEST_CADDY=1` 时运行，使用临时目录与随机回环端口。
