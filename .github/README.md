# Caddy 管理

管理本机和远程服务器上的 Caddy 站点。

## 安装

在 DSH 的“插件 → 添加插件”中输入 `@dsh-awesome/dsh-caddy-server`。

前提条件：

- 目标设备需安装 Python 3.9 及以上版本。
- 管理本机站点需预先安装 Caddy 2。
- 管理远程站点需同时安装“多机管理”，本机无需安装 Caddy。

## 使用

点击侧边栏的“Caddy 管理”查看本机站点；管理远程站点时，先在“多机管理”添加 SSH 连接，再从右上角切换服务器。

### 站点与 Caddyfile

- **添加和编辑站点**：主文件可写且与运行配置一致时，可通过表单配置反向代理、静态网站、重定向或固定响应，预览差异后生效。手写站点被识别后也可编辑，未涉及的指令会保留原样。
- **直接编辑 Caddyfile**：可查看和修改完整主文件，保存前会先执行 `caddy validate` 并展示差异，重载失败时自动恢复。支持在备份记录中手动回滚（导入的其他文件不在回滚范围内）。
- **与一键部署共存**：使用 [dsh-oneclick](https://github.com/dsh-awesome/dsh-oneclick) 部署时，插件会保留其域名站点导入行；修改 DSH 域名请继续使用 `dshctl`。

配置可能包含密钥，请仅向可信管理员开放；插件不会自动提权，账号需具备读写主文件及重载 Caddy 服务的权限。

### 远程安装与启动

- **远程安装 Caddy**：在未安装 Caddy 的 Debian 12+ / Ubuntu 22.04+（systemd，amd64 / arm64）服务器上，可用 root SSH 连接一键安装并设为开机自启。若已有 `/etc/caddy/Caddyfile`，安装脚本会备份并沿用原配置。
- **启动服务**：Caddy 停止时可从界面校验配置并启动 `caddy.service`（需 root 权限与标准 systemd 服务）。

### 在会话中使用

在对话中可让 AI 使用 `caddy` 查询状态、日志摘要和证书。读取或修改 Caddyfile 均需经你确认，修改前会校验并展示差异。

## 开发

```sh
npm ci
npm run check
npm pack --pack-destination artifacts
```

本机安装 Caddy 后，可运行 `DSH_TEST_CADDY=1 npm run check` 执行集成测试。
