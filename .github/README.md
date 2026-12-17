# Caddy 管理

管理本机和远程服务器上的 Caddy 站点。

## 安装

在 DSH Desktop 或 DSH Web 的“插件 → 添加插件”中输入 `@dsh-awesome/dsh-caddy-server`。

所选设备需要 Python 3.9 或更高版本。管理远程站点时，本机无需安装 Caddy，但需要安装“多机管理”。本机管理需要预先安装 Caddy 2。

## 使用

点击侧边栏的“Caddy 管理”查看本机站点。需要管理远程站点时，先在“多机管理”添加 SSH 连接，再从右上角选择服务器。

## 远程安装 Caddy

如果所选服务器没有安装 Caddy，点击“安装 Caddy”，核对 SSH 地址后确认。安装期间可以切换页面，返回后可查看进度。安装完成后，插件会检查服务和管理接口，自动刷新站点列表。

安装需要 root SSH 连接和使用 systemd 的 Debian 12+ 或 Ubuntu 22.04+（amd64 或 arm64）。服务器直接从 GitHub 获取指定版本的 [DSH 一键部署脚本](https://github.com/dsh-awesome/dsh-oneclick)，校验 SHA-256 后通过标准输入执行 `--silent --caddy-only`，只安装 Caddy。

首次安装和卸载后重装都显示“安装 Caddy”。已有 `/etc/caddy/Caddyfile` 时，安装脚本会先备份并沿用该文件，校验通过后启动服务，原站点可能重新对外开放。没有配置时使用默认站点，监听 TCP 80。服务设为开机自启。

安装按钮变灰时，悬停可查看原因。

## 启动 Caddy

已安装 Caddy 但服务停止时，仍可查看从 Caddyfile 读取的站点。点击版本号旁的播放图标，确认目标设备后，插件会使用 `caddy` 账号校验配置，校验通过后启动 `caddy.service` 并刷新站点列表。启动不会更改配置或开机自启设置。

启动需要 root 权限、由 systemd 管理的标准 Caddy 服务和可用的 `/etc/caddy/Caddyfile`。按钮变灰时，悬停可查看原因。服务正在运行但管理接口不可用时，页面保留只读提示。

## 系统 Caddy

插件采用当前 dsh-oneclick 的部署方式。Linux 使用以 `caddy` 用户运行的系统服务 `caddy.service`、主文件 `/etc/caddy/Caddyfile` 和本地管理接口 `127.0.0.1:2019`。日志来自 `journalctl -u caddy`。证书页使用 OpenSSL 获取签发机构和到期时间。

oneclick 开启域名访问后会在主文件顶层插入 `import /etc/caddy/dsh-oneclick.conf`，将站点代理到 `127.0.0.1:3080`。插件保留该导入和站点，与 `dshctl` 共用操作锁。修改域名或开关域名访问请使用 `dshctl`。

## 编辑 Caddyfile

1. 选择目标设备，点击工具栏的“编辑 Caddyfile”图标查看完整主文件。只有打开编辑器才会传输主文件正文。配置可能包含密钥，请仅向可信的管理员开放该功能。
2. 点击“校验”，插件在目标设备上执行 `caddy validate`。有改动时显示差异，未改动时保留编辑器，可点击“重载”重新加载当前配置。语法错误可定位到 Caddy 报告的行。
3. 确认“保存并重载”后，插件再次校验、备份主文件，保留原属主和权限并原子替换文件。Linux 执行 `systemctl reload caddy`，macOS 调用 `caddy reload`。插件会核对实际运行配置，失败时尝试自动恢复。
4. 手动回滚时，点击编辑器右上角的备份图标选择一份备份，核对差异后点击“回滚并重载”。目标设备的 `/etc/caddy/.dsh-caddy-history/` 保留最近 20 份主文件备份。导入的其他文件单独维护，不在回滚范围内。

主文件须为 UTF-8 普通文件，最大 64 KiB。SSH 请求还受多机管理的 64 KiB 压缩后传输上限限制。预览有效期为两分钟，只能在原设备确认一次。文件或运行配置变化后需要重新打开并预览。

DSH 进程账号或 SSH 账号须能读写主文件、在父目录创建并替换文件、保留属主与组，并有权限重载服务。插件不会自动提权。权限不足、管理接口不可用或主文件与运行配置不一致时，标题旁显示只读图标，悬停可查看原因。

## 添加站点

主文件可写且运行配置与文件一致时，点击工具栏的“添加站点”图标（还没有站点时点击页面中间的“添加站点”），填写域名和本机后端端口。HTTPS 默认使用 443 端口，可在高级设置中修改。预览并确认后，插件将反向代理写入主 Caddyfile，沿用文件编辑器的校验、备份和重载流程。

插件只通过表单编辑或移除带有 `# Managed by dsh-caddy-server` 标记、内容与运行配置匹配的标准代理块。手写站点和导入文件保留原样。

“变更记录”显示主文件备份中保留的表单操作。只有主文件与运行配置仍匹配最近一次变更时，才能回滚该操作。

## 开发

```sh
npm ci
npm run check
npm pack --pack-destination artifacts
```

本机安装 Caddy 后，可运行 `DSH_TEST_CADDY=1 npm run check`。集成测试使用临时目录和随机回环端口，验证保存、重载、手动回滚与失败自动恢复。

更新远程安装脚本时，在 dsh-oneclick 仓库运行 `git hash-object dsh.sh` 和 `shasum -a 256 dsh.sh`，将结果分别填入 `src/server/install.py` 的 `ONECLICK_BLOB` 和 `ONECLICK_SHA256`。发布插件前先确认该版本的脚本已推送到 GitHub。
