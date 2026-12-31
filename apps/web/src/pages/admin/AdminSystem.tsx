import { useCallback, useEffect, useState } from 'react';
import { ApiError, api, errorMessage } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import type { AdminSystemConfigResponse, TelegramActionResponse } from '../../types';
import {
  AlertCircle,
  CheckCircle2,
  GlobeIcon,
  RefreshIcon,
  SendIcon,
  ShieldIcon,
  TelegramIcon,
} from '../../components/Icons';
import {
  btnDanger,
  btnSecondary,
  Card,
  ErrorBlock,
  inputClass,
  LoadingBlock,
  PageHeader,
  Spinner,
} from '../../components/UI';

const TG_CHANNEL_ID_RE = /^(?:@[A-Za-z0-9_]{5,32}|-?\d{5,20})$/;

function saveErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'password_required') return '首次开启前必须先设置访问密码';
    if (err.code === 'username_required') return '首次开启前必须先设置访问账号';
    if (err.code === 'invalid_request') {
      const issue = err.issues?.[0];
      if (issue?.message === 'invalid_username') return '访问账号需为 3–32 位字母、数字或 . _ -';
      if (issue?.message === 'invalid_password') return '访问密码需为 3–64 位';
      if (issue?.message === 'invalid_tgall_password') return '聚合页访问密码需为 4 位数字';
      if (issue?.message === 'invalid_tg_channel_id') {
        return '频道 ID 格式不正确：@username（5–32 位）或 -100... 数字 ID';
      }
    }
  }
  return errorMessage(err);
}

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
        ok
          ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
          : 'bg-amber-50 text-amber-800 ring-amber-600/25'
      }`}
    >
      {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
      {label}
    </span>
  );
}

function SwitchButton({
  checked,
  onChange,
  disabled,
  label,
  testId,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
  testId: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative inline-flex h-8 w-14 shrink-0 items-center justify-center rounded-full transition disabled:opacity-40"
    >
      <span
        className={`relative block h-6 w-11 rounded-full transition ${
          checked ? 'bg-red-600' : 'bg-zinc-300'
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
            checked ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </span>
    </button>
  );
}

export function AdminSystemPage() {
  const toast = useToast();
  const [data, setData] = useState<AdminSystemConfigResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const [tgallEnabled, setTgallEnabled] = useState(true);
  // 接口不再回传明文密码：留空表示不修改
  const [tgallPassword, setTgallPassword] = useState('');
  const [savingTgall, setSavingTgall] = useState(false);

  const [channelId, setChannelId] = useState('');
  const [savingChannel, setSavingChannel] = useState(false);
  const [testingChannel, setTestingChannel] = useState(false);
  const [settingMenu, setSettingMenu] = useState(false);
  const [channelResult, setChannelResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [menuResult, setMenuResult] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get<AdminSystemConfigResponse>('/api/admin/system-config');
      setData(res);
      setEnabled(res.basic_auth.enabled);
      setUsername('');
      setPassword('');
      setTgallEnabled(res.tgall.enabled);
      setTgallPassword('');
      setChannelId(res.telegram_channel.channel_id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const body: { enabled: boolean; username?: string; password?: string } = { enabled };
      const trimmedUsername = username.trim();
      if (trimmedUsername) body.username = trimmedUsername;
      if (password) body.password = password;
      const res = await api.patch<AdminSystemConfigResponse>('/api/admin/system-config', body);
      setData(res);
      setEnabled(res.basic_auth.enabled);
      setUsername('');
      setPassword('');
      toast.success('系统配置已保存');
    } catch (err) {
      toast.error(saveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTgall = async () => {
    if (savingTgall) return;
    const pwd = tgallPassword.trim();
    // 留空 = 不修改密码，只保存开关状态
    if (pwd && !/^\d{4}$/.test(pwd)) {
      toast.error('聚合页访问密码需为 4 位数字');
      return;
    }
    setSavingTgall(true);
    try {
      const res = await api.patch<AdminSystemConfigResponse>('/api/admin/system-config', {
        tgall_enabled: tgallEnabled,
        ...(pwd ? { tgall_password: pwd } : {}),
      });
      setData(res);
      setTgallEnabled(res.tgall.enabled);
      setTgallPassword('');
      toast.success('聚合相册配置已保存');
    } catch (err) {
      toast.error(saveErrorMessage(err));
    } finally {
      setSavingTgall(false);
    }
  };

  const handleSaveChannel = async () => {
    if (savingChannel) return;
    const trimmed = channelId.trim();
    if (trimmed && !TG_CHANNEL_ID_RE.test(trimmed)) {
      toast.error('频道 ID 格式不正确：@username（5–32 位）或 -100... 数字 ID');
      return;
    }
    setSavingChannel(true);
    try {
      const res = await api.patch<AdminSystemConfigResponse>('/api/admin/system-config', {
        tg_channel_id: trimmed,
      });
      setData(res);
      setChannelId(res.telegram_channel.channel_id);
      toast.success('Telegram 频道已保存');
    } catch (err) {
      toast.error(saveErrorMessage(err));
    } finally {
      setSavingChannel(false);
    }
  };

  const handleTestChannel = async () => {
    if (testingChannel) return;
    setTestingChannel(true);
    setChannelResult(null);
    try {
      const res = await api.post<TelegramActionResponse>('/api/admin/telegram/channel/test');
      setChannelResult({
        ok: res.ok,
        text: res.ok
          ? `测试消息已发送${res.description ? `（${res.description}）` : ''}`
          : `发送失败：${res.description || '未知错误'}`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'channel_not_configured') {
        setChannelResult({ ok: false, text: '请先填写并保存频道 ID' });
      } else {
        setChannelResult({ ok: false, text: errorMessage(err) });
      }
    } finally {
      setTestingChannel(false);
    }
  };

  const handleSetMenu = async () => {
    if (settingMenu) return;
    setSettingMenu(true);
    setMenuResult(null);
    try {
      const res = await api.post<TelegramActionResponse>('/api/admin/telegram/menu');
      setMenuResult({
        ok: res.ok,
        text: res.ok
          ? `菜单按钮已设置${res.description ? `（${res.description}）` : ''}`
          : `设置失败：${res.description || '未知错误'}`,
      });
    } catch (err) {
      setMenuResult({ ok: false, text: errorMessage(err) });
    } finally {
      setSettingMenu(false);
    }
  };

  const basicAuth = data?.basic_auth;

  return (
    <>
      <PageHeader
        title="系统配置"
        actions={
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading || saving}
            className={btnSecondary}
          >
            {loading ? <Spinner className="h-4 w-4" /> : <RefreshIcon className="h-4 w-4" />}
            刷新
          </button>
        }
      />

      {loading && !data ? (
        <LoadingBlock label="正在加载系统配置…" />
      ) : error && !data ? (
        <ErrorBlock message={error} onRetry={() => void load()} />
      ) : basicAuth ? (
        <div className="space-y-5">
          <Card>
            <div className="flex items-center gap-2 border-b border-zinc-100 px-4 py-3.5 sm:px-5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <ShieldIcon className="h-4.5 w-4.5" />
              </span>
              <h2 className="text-sm font-semibold text-zinc-900">后台门禁 Basic Auth</h2>
            </div>

            <div className="space-y-5 p-4 sm:p-5">
              <div className="space-y-1.5 text-sm leading-6 text-zinc-600">
                <p>先配置好访问账号和密码并保存，再开启。不然开启后后台进不去。用于阻断蜘蛛等对 /admin/ 的访问。</p>
                <p>生产环境只要已存账号密码即强制开启（忽略本开关关闭）。</p>
              </div>

              <div className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3.5 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-zinc-500">访问账号</p>
                  <p className="mt-1 text-sm font-medium text-zinc-900" data-testid="basic-auth-status-username">
                    {basicAuth.username || '未配置'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">访问密码</p>
                  <div className="mt-1" data-testid="basic-auth-status-password">
                    <StatusBadge ok={basicAuth.has_password} label={basicAuth.has_password ? '已设置' : '未设置'} />
                  </div>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">生效状态</p>
                  <div className="mt-1" data-testid="basic-auth-status-enforced">
                    <StatusBadge ok={basicAuth.enforced} label={basicAuth.enforced ? '已生效' : '未生效'} />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 px-3.5 py-3">
                <div>
                  <p className="text-sm font-medium text-zinc-900">开启 Basic Auth</p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    开启后访问 /admin/ 与 /api/admin/* 需要输入下方配置的账号密码
                  </p>
                </div>
                <SwitchButton
                  checked={enabled}
                  onChange={setEnabled}
                  disabled={saving}
                  label="开启 Basic Auth"
                  testId="basic-auth-switch"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-zinc-700">访问账号</span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="留空表示不修改已保存的账号"
                    autoComplete="off"
                    data-testid="basic-auth-username"
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-zinc-700">访问密码</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="留空表示不修改已保存的密码。首次开启前必须先设密码。"
                    autoComplete="new-password"
                    data-testid="basic-auth-password"
                    className={inputClass}
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving}
                  data-testid="basic-auth-save-btn"
                  className={btnDanger}
                >
                  {saving ? <Spinner className="h-4 w-4" /> : null}
                  保存
                </button>
              </div>
            </div>
          </Card>

          <Card>
            <div className="flex items-center gap-2 border-b border-zinc-100 px-4 py-3.5 sm:px-5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <GlobeIcon className="h-4.5 w-4.5" />
              </span>
              <h2 className="text-sm font-semibold text-zinc-900">聚合相册 tgall</h2>
            </div>

            <div className="space-y-5 p-4 sm:p-5">
              <p className="text-sm leading-6 text-zinc-600">
                平台聚合页 photo.welotg.com/tgall：客人输入访问密码后，可查看已开启「加入聚合曝光」的店铺与今日在岗人数。
              </p>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 px-3.5 py-3">
                <div>
                  <p className="text-sm font-medium text-zinc-900">启用聚合页</p>
                  <p className="mt-0.5 text-xs text-zinc-500">关闭后 photo.welotg.com/tgall 显示「聚合页已关闭」</p>
                </div>
                <SwitchButton
                  checked={tgallEnabled}
                  onChange={setTgallEnabled}
                  disabled={savingTgall}
                  label="启用聚合页"
                  testId="tgall-enabled-switch"
                />
              </div>

              <label className="block max-w-xs">
                <span className="mb-1.5 flex items-center gap-2 text-sm font-medium text-zinc-700">
                  访问密码
                  <StatusBadge
                    ok={Boolean(data?.tgall.has_password)}
                    label={data?.tgall.has_password ? '已设置' : '未设置'}
                  />
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={tgallPassword}
                  onChange={(e) => setTgallPassword(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder={data?.tgall.has_password ? '已设置（不修改请留空）' : '未设置（默认 1234）'}
                  autoComplete="off"
                  data-testid="tgall-password"
                  className={inputClass}
                />
                <span className="mt-1.5 block text-xs text-zinc-500">
                  {data?.tgall.has_password
                    ? '已设置，出于安全不回显；留空保存不会修改密码'
                    : '尚未设置，当前使用默认密码 1234；填写 4 位数字可修改'}
                </span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveTgall()}
                  disabled={savingTgall}
                  data-testid="tgall-save-btn"
                  className={btnDanger}
                >
                  {savingTgall ? <Spinner className="h-4 w-4" /> : null}
                  保存
                </button>
              </div>
            </div>
          </Card>

          <Card>
            <div className="flex items-center gap-2 border-b border-zinc-100 px-4 py-3.5 sm:px-5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <TelegramIcon className="h-4.5 w-4.5" />
              </span>
              <h2 className="text-sm font-semibold text-zinc-900">Telegram 频道</h2>
            </div>

            <div className="space-y-5 p-4 sm:p-5">
              <p className="text-sm leading-6 text-zinc-600">
                先把机器人设为频道管理员，再填写频道 ID（@yourchannel 或 -100... 数字 ID），后续会在这里推送各店今日在岗。
              </p>

              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-zinc-700">频道 ID</span>
                <input
                  type="text"
                  value={channelId}
                  onChange={(e) => setChannelId(e.target.value)}
                  placeholder="@yourchannel 或 -100..."
                  autoComplete="off"
                  data-testid="tg-channel-id"
                  className={inputClass}
                />
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveChannel()}
                  disabled={savingChannel}
                  data-testid="tg-channel-save-btn"
                  className={btnDanger}
                >
                  {savingChannel ? <Spinner className="h-4 w-4" /> : null}
                  保存
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestChannel()}
                  disabled={testingChannel}
                  data-testid="tg-channel-test-btn"
                  className={btnSecondary}
                >
                  {testingChannel ? <Spinner className="h-4 w-4" /> : <SendIcon className="h-4 w-4" />}
                  发送测试消息
                </button>
                <button
                  type="button"
                  onClick={() => void handleSetMenu()}
                  disabled={settingMenu}
                  data-testid="tg-menu-btn"
                  className={btnSecondary}
                >
                  {settingMenu ? <Spinner className="h-4 w-4" /> : <TelegramIcon className="h-4 w-4" />}
                  设置机器人菜单按钮（今日在岗）
                </button>
              </div>

              {channelResult ? (
                <p
                  data-testid="tg-channel-result"
                  className={`text-sm font-medium ${channelResult.ok ? 'text-emerald-600' : 'text-red-600'}`}
                >
                  {channelResult.text}
                </p>
              ) : null}
              {menuResult ? (
                <p
                  data-testid="tg-menu-result"
                  className={`text-sm font-medium ${menuResult.ok ? 'text-emerald-600' : 'text-red-600'}`}
                >
                  {menuResult.text}
                </p>
              ) : null}
            </div>
          </Card>
        </div>
      ) : null}
    </>
  );
}
