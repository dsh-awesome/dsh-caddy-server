import * as React from 'react';

import { meta as enMeta } from '../../locale/en.json';
import { meta as zhMeta } from '../../locale/zh.json';
import type { ClientContext } from './context';
import type {
  ErrorCode,
  InstallBlocker,
  LogEntry,
  ReadOnlyReason,
  Section,
  Site,
  SiteIntent,
  Snapshot,
} from '../shared';

const zh = {
  title: zhMeta.title,
  pluginPage: `站点、证书和日志在侧边栏的“${zhMeta.title}”中查看`,

  common: {
    open: '打开',
    loading: '加载中…',
    retry: '重试',
    cancel: '取消',
    close: '关闭',
    back: '返回',
    unavailable: '暂不可用',
    none: '无',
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
    domain: '域名',
    invalidDomain: '请输入完整域名',
    port: '后端端口',
    invalidPort: '请输入 1 到 65535 之间的端口',
    samePort: '后端端口和 HTTPS 端口不能相同',
    advanced: '高级设置',
    https: '公网 HTTPS 端口',
    preview: '预览配置',
    previewUndo: '预览回滚',
    previewing: '预览中…',
    apply: '应用配置',
    applying: '应用中…',
    removeTitle: '移除站点？',
    undoTitle: '回滚变更？',
    unpublish: '移除后将无法通过此域名访问站点。',
  },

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
    discardDescription: '未保存的修改将会丢失。',
    discardAction: '放弃修改',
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
  pluginPage: `Sites, certificates and logs are in ${enMeta.title} in the sidebar`,

  common: {
    open: 'Open',
    loading: 'Loading…',
    retry: 'Retry',
    cancel: 'Cancel',
    close: 'Close',
    back: 'Back',
    unavailable: 'Unavailable',
    none: 'None',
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
    domain: 'Domain',
    invalidDomain: 'Enter a full domain name',
    port: 'Upstream port',
    invalidPort: 'Enter a port from 1 to 65535',
    samePort: 'Use different upstream and HTTPS ports',
    advanced: 'Advanced',
    https: 'Public HTTPS port',
    preview: 'Preview',
    previewUndo: 'Preview undo',
    previewing: 'Previewing…',
    apply: 'Apply',
    applying: 'Applying…',
    removeTitle: 'Remove site?',
    undoTitle: 'Undo change?',
    unpublish: 'This domain will stop serving the site.',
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
    discardDescription: 'Unsaved changes will be lost.',
    discardAction: 'Discard changes',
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
