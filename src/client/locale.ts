import * as React from 'react';

import { meta as enMeta } from '../../locale/en.json';
import { meta as zhMeta } from '../../locale/zh.json';
import type { ClientContext } from './context';
import type { Problem } from './lib/site';
import type {
  ErrorCode,
  Handler,
  InstallBlocker,
  IpMode,
  LogEntry,
  Policy,
  ReadOnlyReason,
  RedirectCode,
  Section,
  Site,
  SiteIntent,
  Snapshot,
  TlsMode,
} from '../shared';

const zh = {
  title: zhMeta.title,

  common: {
    loading: '加载中…',
    retry: '重试',
    cancel: '取消',
    close: '关闭',
    back: '返回',
    unavailable: '暂不可用',
    none: '无',
    add: '添加',
    remove: '移除',
    discard: '放弃修改',
    unsaved: '未保存的修改将会丢失。',
  },

  // The host's code and diff card wording, which plugins cannot read from its locale.
  code: {
    copy: '复制',
    copied: '复制成功',
    wrap: '自动换行',
    unwrap: '取消自动换行',
    collapse: '收起',
    collapseDiff: '收起差异',
    expandDiff: (count: number) => `展开其余 ${count} 行差异`,
    more: (count: number) => `… 其余 ${count} 行`,
  },

  server: {
    local: '本机',
    useLocal: '切换到本机',
    label: '服务器',
    choose: '选择服务器',
    caddy: (status: string) => `Caddy：${status}`,
    status: {
      running: '运行中',
      file: '读取自配置文件',
      stopped: '未运行',
      absent: '未找到 Caddy',
    } satisfies Record<Snapshot['state'], string>,
  },

  install: {
    action: '安装 Caddy',
    title: '安装 Caddy？',
    description:
      '服务器将从 GitHub 下载并校验一键部署脚本，仅安装 Caddy 并设为开机自启。已有配置会备份并沿用，启动后原站点可能对外开放。没有配置时，默认站点使用 80 端口。',
    pending: '安装中…',
    running: '正在安装 Caddy…',
    blocked: {
      installPermission: '请使用 root 账号连接服务器',
      installUnsupported: '需要使用 systemd 的 Debian 或 Ubuntu 服务器（amd64 或 arm64）',
      installConflict: '请检查已有的 Caddy 程序、同名服务或异常的配置文件路径',
    } satisfies Record<InstallBlocker, string>,
  },

  start: {
    action: '启动 Caddy',
    title: '启动 Caddy？',
    description: '将先校验 Caddyfile，校验通过后启动服务。配置中的站点可能对外开放。',
    pending: '启动中…',
  },

  access: {
    label: '只读',
    reason: {
      permission: '缺少写入权限',
      stopped: 'Caddy 未运行',
      service: '服务账号不匹配',
      endpoint: '管理接口不可用',
      drift: '运行配置与文件不一致',
      limit: 'Caddyfile 超过 64 KiB',
      fileUnavailable: 'Caddyfile 不可用',
      unavailable: '无法获取 Caddy 状态',
    } satisfies Record<ReadOnlyReason, string>,
  },

  search: {
    label: '搜索',
    sites: '搜索站点…',
    noMatches: '未找到匹配项',
  },

  sections: { sites: '站点', certificates: '证书', logs: '日志', changes: '变更记录' } satisfies Record<
    Section,
    string
  >,

  sites: {
    removed: '站点已移除',
    empty: '暂无站点',
    viewConfig: '查看配置',
    https: 'HTTPS',
    kind: {
      proxy: '反向代理',
      dsh: 'DSH',
      file: '静态文件',
      redirect: '重定向',
      custom: '自定义',
    } satisfies Record<Site['kind'], string>,
  },

  certificates: {
    empty: '暂无证书',
    expired: '已到期',
    expires: (days: number) => `${days} 天后到期`,
  },

  logs: {
    recent: '最近日志',
    empty: '暂无日志',
    service: 'Caddy',
    code: {
      tls: 'TLS',
      error: '错误',
      warn: '警告',
      event: '事件',
    } satisfies Record<LogEntry['code'], string>,
  },

  changes: {
    empty: '暂无变更记录',
  },

  actions: {
    add: '添加站点',
    edit: '编辑站点',
    remove: '移除站点',
    undo: '回滚变更',
  } satisfies Record<SiteIntent['kind'], string>,

  editor: {
    preview: '预览配置',
    previewUndo: '预览回滚',
    previewing: '预览中…',
    apply: '应用配置',
    applying: '应用中…',
    removeTitle: '移除站点？',
    undoTitle: '回滚变更？',
    discard: '放弃对站点的修改？',
    unpublish: '移除后将无法通过这些域名访问站点。',
  },

  form: {
    domain: '域名',
    type: '类型',
    types: {
      proxy: '反向代理',
      static: '静态网站',
      redirect: '重定向',
      respond: '固定响应',
    } satisfies Record<Exclude<Handler['type'], 'raw'>, string>,
    upstreams: '后端地址',
    upstreamHint: '填写主机和端口，也可以只填端口表示本机，HTTPS 后端以 https:// 开头',
    addUpstream: '添加后端',
    policy: '负载均衡',
    policies: {
      round_robin: '轮询',
      least_conn: '最少连接',
      ip_hash: '按访客 IP',
      first: '优先第一个',
      random: '随机',
    } satisfies Record<Policy, string>,
    health: '健康检查路径',
    healthHint: '留空不检查',
    interval: '检查间隔（秒）',
    proxyOptions: '代理选项',
    upstreamHost: '发送后端主机名',
    upstreamHostHint: 'Host 请求头使用后端地址，适合 HTTPS 后端和虚拟主机',
    insecure: '跳过证书校验',
    insecureHint: '仅在后端使用自签证书时打开',
    requestHeaders: '请求头',
    responseHeaders: '响应头',
    customHeaders: '自定义响应头',
    addHeader: '添加请求头',
    addResponseHeader: '添加响应头',
    headerName: '名称',
    headerValue: '值',
    root: '网站目录',
    spa: '单页应用',
    spaHint: '找不到的路径返回 index.html',
    browse: '目录浏览',
    browseHint: '没有 index.html 的目录列出其中的文件',
    to: '目标地址',
    code: '状态码',
    codes: {
      301: '301 永久',
      302: '302 临时',
      307: '307 临时，保留请求方法',
      308: '308 永久，保留请求方法',
    } satisfies Record<RedirectCode, string>,
    keepPath: '保留路径',
    keepPathHint: '把访问的路径和参数附加到目标地址后',
    status: '状态码',
    body: '响应内容',
    routes: '路径规则',
    routesHint: '匹配的路径使用各自的设置，其余路径使用上面的设置',
    kept: (names: string[]) => `以下配置表单无法编辑，保存时保持原样：${names.join('、')}`,
    fixed: '站点包含表单无法识别的请求处理，路径规则和访问控制只能在 Caddyfile 中修改',
    rawHandler: '请求由保留的配置处理',
    routeCount: (n: number) => `${n} 条`,
    addRoute: '添加路径规则',
    path: '路径',
    strip: '去掉路径前缀',
    stripHint: '转发前去掉匹配的路径，例如 /api/users 变为 /users',
    address: '地址与 HTTPS',
    aliases: '其他域名',
    aliasesHint: '多个域名用空格或逗号分隔',
    www: '跳转 www 域名',
    wwwHint: (host: string) => `www.${host} 跳转到 ${host}`,
    http: '仅使用 HTTP',
    httpHint: '不申请证书，适合放在其他代理后面',
    port: '公网端口',
    tls: '证书',
    tlsModes: {
      auto: '自动申请',
      internal: '内部自签',
      email: '指定 ACME 邮箱',
      files: '证书文件',
    } satisfies Record<TlsMode, string>,
    internalHint: '由 Caddy 签发，浏览器默认不信任，适合内网',
    email: 'ACME 邮箱',
    cert: '证书路径',
    key: '私钥路径',
    access: '访问控制',
    users: '密码保护',
    usersHint: '访问时需要输入用户名和密码，密码在服务器上加密保存',
    user: '用户名',
    password: '密码',
    keepPassword: '留空则不修改',
    addUser: '添加用户',
    authPaths: '保护路径',
    authPathsHint: '留空保护整个站点，多个路径用空格分隔',
    ip: 'IP 限制',
    ipModes: {
      off: '不限制',
      allow: '仅允许以下 IP',
      deny: '拒绝以下 IP',
    } satisfies Record<IpMode, string>,
    ranges: 'IP 或网段',
    rangesHint: '例如 192.168.1.0/24，多个用空格分隔',
    hsts: 'HSTS',
    hstsHint: '让浏览器一年内只用 HTTPS 访问',
    subdomains: '包含子域名',
    hideServer: '隐藏 Server 响应头',
    security: '安全响应头',
    securityHint: '禁止猜测内容类型，只允许同源页面嵌入，跨站时只发送来源域名',
    other: '其他',
    encode: '压缩',
    encodeHint: '使用 zstd 或 gzip 压缩响应',
    maxBody: '请求体上限（MB）',
    maxBodyHint: '留空不限制',
  },

  problems: {
    domain: '请输入完整域名',
    port: '请输入 1 到 65535 之间的端口',
    upstream: '请输入主机和端口，或只输入端口',
    scheme: '所有后端需要使用相同的协议',
    path: '请输入以 / 开头的路径',
    root: '请输入绝对路径，不能是系统目录',
    url: '请输入以 http:// 或 https:// 开头的地址',
    origin: '保留路径时只填写协议和域名',
    status: '请输入 200 到 599 之间的状态码',
    text: '不能包含引号、反斜杠或花括号',
    header: '请输入有效的名称',
    email: '请输入有效的邮箱',
    file: '请输入绝对路径',
    user: '只能包含字母、数字和 . _ @ -',
    password: '请设置密码',
    range: '请输入 IP 或网段',
    size: '请输入 1 到 10240 之间的数字',
    interval: '请输入 1 到 3600 之间的秒数',
    duplicate: '不能重复',
    reserved: '这个端口留给 Caddy 或 DSH 使用',
  } satisfies Record<Problem, string>,

  file: {
    name: 'Caddyfile',
    edit: '编辑 Caddyfile',
    location: (server: string) => `${server} · /etc/caddy/Caddyfile`,
    check: '校验',
    validating: '校验中…',
    save: '保存并重载',
    reload: '重载',
    restore: '回滚并重载',
    reloading: '重载中…',
    saved: '已保存并重载 Caddy',
    restored: '已回滚并重载 Caddy',
    reloaded: '已重载 Caddy',
    valid: '校验通过',
    backups: '备份',
    discard: '放弃对 Caddyfile 的修改？',
    validationAt: (n: string) => `第 ${n} 行校验失败`,
  },

  errors: {
    invalid: '请求无效',
    permission: '无权访问 Caddy',
    missing: '连接已移除，请重新选择服务器',
    offline: '无法连接服务器',
    sshHostKey: '服务器指纹已更改，请在“多机管理”中核对',
    sshAuth: 'SSH 登录失败',
    sshDefaults: '默认 SSH 凭据不可用',
    python: '所选服务器需要 Python 3.9 或更高版本',
    unavailable: '无法读取 Caddy 状态',
    timeout: '请求超时，请刷新后查看状态',
    limit: '数据量过大',
    stopped: 'Caddy 服务未运行',
    service: 'Caddy 服务需要使用 caddy 账号运行',
    endpoint: '无法连接管理接口 127.0.0.1:2019',
    fileUnavailable: '请检查 /etc/caddy/Caddyfile 是否存在且可读',
    oneclick: '请保留一键部署的 DSH 站点和导入配置',
    oneclickDownload: '无法下载一键部署脚本，请检查服务器到 GitHub 的连接',
    oneclickIntegrity: '一键部署脚本校验失败，已停止安装',
    installFailed: 'Caddy 安装失败，请检查软件源、Caddyfile 和端口占用情况',
    installCheck: '无法确认安装结果，请检查服务器上的 Caddy 服务',
    startUnsupported: '需要由 systemd 管理的 Caddy 服务',
    startService: '请检查 caddy.service 是否存在且未被屏蔽',
    startPermission: '需要 root 权限才能启动 Caddy',
    startFailed: '未能确认 Caddy 已启动，请检查服务日志和端口占用情况',
    admin: '请保留默认的本机管理接口，以便确认重载结果',
    readonly: '配置只读',
    stale: '配置已更改或预览已过期，请重新预览',
    drift: '运行配置与 Caddyfile 不一致',
    duplicate: '域名已被使用',
    reserved: '端口已被占用或保留',
    root: '网站目录不存在',
    password: '请为新用户设置密码',
    validation: '配置校验失败',
    reload: '重载失败，已恢复原配置',
    reloadOnly: '重载失败，未改动主文件，请检查 Caddy 状态',
    recovery: '恢复失败，请检查所选服务器的 Caddy 配置',
    busy: '正在应用其他变更，请稍后重试',
    unknown: '无法确认结果，请检查所选服务器的 Caddy 配置',
  } satisfies Record<ErrorCode, string>,
};

const en: typeof zh = {
  title: enMeta.title,

  common: {
    loading: 'Loading…',
    retry: 'Retry',
    cancel: 'Cancel',
    close: 'Close',
    back: 'Back',
    unavailable: 'Unavailable',
    none: 'None',
    add: 'Add',
    remove: 'Remove',
    discard: 'Discard changes',
    unsaved: 'Unsaved changes will be lost.',
  },

  code: {
    copy: 'Copy',
    copied: 'Copied',
    wrap: 'Wrap lines',
    unwrap: 'Do not wrap lines',
    collapse: 'Collapse',
    collapseDiff: 'Collapse diff',
    expandDiff: (count) => `Expand ${count} more diff lines`,
    more: (count) => `… ${count} more lines`,
  },

  server: {
    local: 'This computer',
    useLocal: 'Switch to this computer',
    label: 'Server',
    choose: 'Choose server',
    caddy: (status) => `Caddy: ${status}`,
    status: {
      running: 'Running',
      file: 'Read from Caddyfile',
      stopped: 'Stopped',
      absent: 'Caddy not found',
    },
  },

  install: {
    action: 'Install Caddy',
    title: 'Install Caddy?',
    description:
      'The server will download and verify the one-click deployment script from GitHub, install only Caddy and enable it at startup. Existing settings will be backed up and reused. This may bring existing sites online. Without a Caddyfile, the default site uses port 80.',
    pending: 'Installing…',
    running: 'Installing Caddy…',
    blocked: {
      installPermission: 'Connect to the server as root.',
      installUnsupported: 'This requires Debian or Ubuntu with systemd on amd64 or arm64.',
      installConflict: 'Check for an existing Caddy binary or service, or an invalid Caddyfile path.',
    },
  },

  start: {
    action: 'Start Caddy',
    title: 'Start Caddy?',
    description: 'The Caddyfile will be validated before the service starts. This may bring configured sites online.',
    pending: 'Starting…',
  },

  access: {
    label: 'Read only',
    reason: {
      permission: 'Write access required',
      stopped: 'Caddy is not running',
      service: 'Unexpected service account',
      endpoint: 'Admin API unavailable',
      drift: 'Running config differs from the file',
      limit: 'Caddyfile exceeds 64 KiB',
      fileUnavailable: 'Caddyfile unavailable',
      unavailable: 'Caddy status unavailable',
    },
  },

  search: {
    label: 'Search',
    sites: 'Search sites…',
    noMatches: 'No results',
  },

  sections: { sites: 'Sites', certificates: 'Certificates', logs: 'Logs', changes: 'Changes' },

  sites: {
    removed: 'Site removed',
    empty: 'No sites',
    viewConfig: 'View configuration',
    https: 'HTTPS',
    kind: {
      proxy: 'Reverse proxy',
      dsh: 'DSH',
      file: 'Files',
      redirect: 'Redirect',
      custom: 'Custom',
    },
  },

  certificates: {
    empty: 'No certificates',
    expired: 'Expired',
    expires: (days) => (days === 1 ? '1 day left' : `${days} days left`),
  },

  logs: {
    recent: 'Recent logs',
    empty: 'No logs',
    service: 'Caddy',
    code: {
      tls: 'TLS',
      error: 'Error',
      warn: 'Warning',
      event: 'Event',
    },
  },

  changes: {
    empty: 'No changes',
  },

  actions: {
    add: 'Add site',
    edit: 'Edit site',
    remove: 'Remove site',
    undo: 'Undo change',
  },

  editor: {
    preview: 'Preview',
    previewUndo: 'Preview undo',
    previewing: 'Previewing…',
    apply: 'Apply',
    applying: 'Applying…',
    removeTitle: 'Remove site?',
    undoTitle: 'Undo change?',
    discard: 'Discard changes to this site?',
    unpublish: 'These domains will stop serving the site.',
  },

  form: {
    domain: 'Domain',
    type: 'Type',
    types: {
      proxy: 'Reverse proxy',
      static: 'Static site',
      redirect: 'Redirect',
      respond: 'Fixed response',
    },
    upstreams: 'Upstreams',
    upstreamHint: 'Enter host:port, or only a port on this server. Add https:// in front for an HTTPS upstream.',
    addUpstream: 'Add upstream',
    policy: 'Load balancing',
    policies: {
      round_robin: 'Round robin',
      least_conn: 'Fewest connections',
      ip_hash: 'By visitor IP',
      first: 'First available',
      random: 'Random',
    },
    health: 'Health check path',
    healthHint: 'Leave empty to skip checks.',
    interval: 'Check interval (seconds)',
    proxyOptions: 'Proxy options',
    upstreamHost: 'Send upstream host name',
    upstreamHostHint: 'Use the upstream address as the Host header, for HTTPS upstreams and virtual hosts.',
    insecure: 'Skip certificate check',
    insecureHint: 'Turn on only for upstreams with self-signed certificates.',
    requestHeaders: 'Request headers',
    responseHeaders: 'Response headers',
    customHeaders: 'Custom headers',
    addHeader: 'Add request header',
    addResponseHeader: 'Add response header',
    headerName: 'Name',
    headerValue: 'Value',
    root: 'Site folder',
    spa: 'Single-page app',
    spaHint: 'Serve index.html for paths that are not found.',
    browse: 'Directory listing',
    browseHint: 'List the files of folders without index.html.',
    to: 'Target address',
    code: 'Status code',
    codes: {
      301: '301 Permanent',
      302: '302 Temporary',
      307: '307 Temporary, keeps the method',
      308: '308 Permanent, keeps the method',
    },
    keepPath: 'Keep path',
    keepPathHint: 'Append the requested path and query to the target address.',
    status: 'Status code',
    body: 'Response body',
    routes: 'Path rules',
    routesHint: 'Matching paths use their own settings. Other paths use the settings above.',
    kept: (names) => `The form can't edit ${names.join(', ')}. Saving keeps them as written.`,
    fixed:
      "This site handles requests in ways the form can't read. Change path rules and access control in the Caddyfile.",
    rawHandler: 'Requests are handled by the kept directives.',
    routeCount: (n) => String(n),
    addRoute: 'Add path rule',
    path: 'Path',
    strip: 'Remove path prefix',
    stripHint: 'Remove the matched path before forwarding, so /api/users becomes /users.',
    address: 'Address and HTTPS',
    aliases: 'Other domains',
    aliasesHint: 'Separate domains with spaces or commas.',
    www: 'Redirect www',
    wwwHint: (host) => `www.${host} redirects to ${host}.`,
    http: 'HTTP only',
    httpHint: 'No certificate is requested. Use this behind another proxy.',
    port: 'Public port',
    tls: 'Certificate',
    tlsModes: {
      auto: 'Automatic',
      internal: 'Internal',
      email: 'ACME email',
      files: 'Certificate files',
    },
    internalHint: 'Issued by Caddy and not trusted by browsers by default, for private networks.',
    email: 'ACME email',
    cert: 'Certificate path',
    key: 'Private key path',
    access: 'Access control',
    users: 'Password protection',
    usersHint: 'Visitors enter a user name and password. Passwords are stored as hashes on the server.',
    user: 'User name',
    password: 'Password',
    keepPassword: 'Leave empty to keep',
    addUser: 'Add user',
    authPaths: 'Protected paths',
    authPathsHint: 'Leave empty to protect the whole site. Separate paths with spaces.',
    ip: 'IP restriction',
    ipModes: {
      off: 'None',
      allow: 'Allow only these IPs',
      deny: 'Block these IPs',
    },
    ranges: 'IPs or ranges',
    rangesHint: 'For example 192.168.1.0/24. Separate entries with spaces.',
    hsts: 'HSTS',
    hstsHint: 'Browsers use only HTTPS for a year.',
    subdomains: 'Include subdomains',
    hideServer: 'Hide Server header',
    security: 'Security headers',
    securityHint:
      'Block content type sniffing, allow framing only by the same site and send only the origin across sites.',
    other: 'Other',
    encode: 'Compression',
    encodeHint: 'Compress responses with zstd or gzip.',
    maxBody: 'Request body limit (MB)',
    maxBodyHint: 'Leave empty for no limit.',
  },

  problems: {
    domain: 'Enter a full domain name',
    port: 'Enter a port from 1 to 65535',
    upstream: 'Enter a host and port, or only a port',
    scheme: 'Use the same protocol for all upstreams',
    path: 'Enter a path that starts with /',
    root: 'Enter an absolute path outside system folders',
    url: 'Enter an address that starts with http:// or https://',
    origin: 'Enter only the protocol and domain when keeping the path',
    status: 'Enter a status code from 200 to 599',
    text: 'Remove quotes, backslashes and braces',
    header: 'Enter a valid name',
    email: 'Enter a valid email address',
    file: 'Enter an absolute path',
    user: 'Use letters, numbers and . _ @ - only',
    password: 'Set a password',
    range: 'Enter an IP address or range',
    size: 'Enter a number from 1 to 10240',
    interval: 'Enter seconds from 1 to 3600',
    duplicate: 'Remove the duplicate',
    reserved: 'Caddy or DSH uses this port',
  },

  file: {
    name: 'Caddyfile',
    edit: 'Edit Caddyfile',
    location: (server) => `${server} · /etc/caddy/Caddyfile`,
    check: 'Validate',
    validating: 'Validating…',
    save: 'Save & reload',
    reload: 'Reload',
    restore: 'Restore & reload',
    reloading: 'Reloading…',
    saved: 'Caddyfile saved and Caddy reloaded',
    restored: 'Backup restored and Caddy reloaded',
    reloaded: 'Reloaded Caddy',
    valid: 'Validation passed',
    backups: 'Backups',
    discard: 'Discard changes to the Caddyfile?',
    validationAt: (n: string) => `Line ${n} failed validation.`,
  },

  errors: {
    invalid: 'The request is not valid.',
    permission: 'Access to Caddy was denied.',
    missing: 'The connection was removed. Choose another server.',
    offline: 'Could not reach the server.',
    sshHostKey: 'The host key changed. Check it in Multi Server.',
    sshAuth: 'Could not sign in over SSH.',
    sshDefaults: 'The default SSH credentials are unavailable.',
    python: 'The selected server requires Python 3.9 or later.',
    unavailable: 'Could not read Caddy status.',
    timeout: 'Request timed out. Refresh to check the status.',
    limit: 'The data is too large.',
    stopped: 'Caddy is not running.',
    service: 'The service must run as the caddy user.',
    endpoint: 'Could not reach the admin API at 127.0.0.1:2019.',
    fileUnavailable: 'Check that /etc/caddy/Caddyfile exists and is readable.',
    oneclick: 'Keep the DSH site and import added by the one-click deployment script.',
    oneclickDownload: 'Could not download the one-click deployment script. Check the server’s connection to GitHub.',
    oneclickIntegrity: 'Could not verify the one-click deployment script. Installation stopped.',
    installFailed: 'Could not install Caddy. Check the package sources, the Caddyfile and port availability.',
    installCheck: 'Could not verify the installation. Check the Caddy service on the server.',
    startUnsupported: 'This requires a Caddy service managed by systemd.',
    startService: 'Check that caddy.service exists and is not masked.',
    startPermission: 'Root access is required to start Caddy.',
    startFailed: 'Could not confirm that Caddy started. Check the service logs and port availability.',
    admin: 'Keep the default local admin API so reloads can be verified.',
    readonly: 'The configuration is read-only.',
    stale: 'The configuration changed or the preview expired. Preview again.',
    drift: 'The running config differs from the Caddyfile.',
    duplicate: 'This domain is already in use.',
    reserved: 'This port is in use or reserved.',
    root: 'The site folder does not exist.',
    password: 'Set a password for the new user.',
    validation: 'The configuration is not valid.',
    reload: 'Could not reload Caddy. The original configuration was restored.',
    reloadOnly: 'Could not reload Caddy. The Caddyfile was not changed. Check the service status.',
    recovery: 'Could not restore the original configuration. Check Caddy on the selected server.',
    busy: 'Another change is in progress. Try again later.',
    unknown: 'The result is unknown. Check Caddy on the selected server.',
  },
};

type Locale = ClientContext['locale'];

const select = (language: string) => (language.startsWith('zh') ? zh : en);
let source: Locale | undefined;

// Reassigned when the host language changes; modules read it at render time.
export let text = select(document.documentElement.lang);

export function bindLocale(locale: Locale) {
  source = locale;
  current();
  // Slot labels read `text` outside React, so keep it current even when no view re-renders.
  locale.subscribe(current);
}

function current() {
  if (source) text = select(source.getSnapshot().active);
  return text;
}

function subscribe(notify: () => void) {
  return source ? source.subscribe(notify) : () => {};
}

/** Re-renders a slot view when the host language changes. */
export function localized<P extends object>(View: React.ComponentType<P>) {
  return function Localized(props: P) {
    React.useSyncExternalStore(subscribe, current);
    return React.createElement(View, props);
  };
}

export function errorText(code: unknown) {
  const { errors } = text;
  if (typeof code === 'string' && Object.hasOwn(text.install.blocked, code))
    return text.install.blocked[code as InstallBlocker];
  const line = typeof code === 'string' && /^validation:(\d+)$/.exec(code);
  if (line) return text.file.validationAt(line[1]);
  return typeof code === 'string' && Object.hasOwn(errors, code) ? errors[code as ErrorCode] : errors.unavailable;
}
