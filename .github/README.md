# Caddy 管理

管理本机和远程服务器上的 Caddy 站点。

## 安装

在 DSH Desktop 或 DSH Web 的「插件 → 添加插件」中输入 `@dsh-awesome/dsh-caddy-server`。

## 使用

在「设置 → Caddy 管理」中查看本机站点。在「多机管理」中添加 SSH 连接后，点击右上角的「本机」即可切换服务器。

- **站点** 查看转发目标，添加、编辑或移除反向代理。
- **证书** 通过 OpenSSL 查看签发机构和到期时间。
- **日志** 查看 systemd 记录的服务事件和 HTTP 状态码。
- **变更记录** 查看配置差异，回滚最近一次变更。

所选设备需安装 Caddy 2 和 Python 3.9 或更高版本。管理远程站点时，本机无需安装 Caddy。

## 启用站点编辑

默认只读。使用 Caddy 默认管理接口时，可按以下步骤启用编辑。

以 Linux 为例，创建 `/etc/caddy/dsh-caddy-server` 目录，授予 DSH 运行账号或 SSH 账号读写权限。在 `/etc/caddy/Caddyfile` 顶层添加一行。

```caddyfile
import /etc/caddy/dsh-caddy-server/*.caddy
```

在 `/etc/caddy/dsh-caddy-server/access.json` 中列出允许公开的域名、后端端口和 HTTPS 端口。

```json
{
  "domains": ["app.example.com"],
  "ports": [3000, 8080],
  "https": [443, 8443]
}
```

校验并重载 Caddy 后生效。所有域名共用端口列表，后端地址固定为 `127.0.0.1`。已有的手写站点、DSH 登录入口和独立 Caddy 仍为只读。

## 开发

```sh
npm ci
npm run check
npm pack
```
