import { useCallback, useEffect, useState } from 'react';
import { ApiError, api, errorMessage } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import type { AdminSystemConfigResponse } from '../../types';
import { AlertCircle, CheckCircle2, RefreshIcon, ShieldIcon } from '../../components/Icons';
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

function saveErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'password_required') return '首次开启前必须先设置访问密码';
    if (err.code === 'username_required') return '首次开启前必须先设置访问账号';
    if (err.code === 'invalid_request') {
      const issue = err.issues?.[0];
      if (issue?.message === 'invalid_username') return '访问账号需为 3–32 位字母、数字或 . _ -';
      if (issue?.message === 'invalid_password') return '访问密码需为 3–64 位';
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

export function AdminSystemPage() {
  const toast = useToast();
  const [data, setData] = useState<AdminSystemConfigResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get<AdminSystemConfigResponse>('/api/admin/system-config');
      setData(res);
      setEnabled(res.basic_auth.enabled);
      setUsername('');
      setPassword('');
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
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-label="开启 Basic Auth"
                data-testid="basic-auth-switch"
                disabled={saving}
                onClick={() => setEnabled((prev) => !prev)}
                className="relative inline-flex h-8 w-14 shrink-0 items-center justify-center rounded-full transition disabled:opacity-40"
              >
                <span
                  className={`relative block h-6 w-11 rounded-full transition ${
                    enabled ? 'bg-red-600' : 'bg-zinc-300'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      enabled ? 'left-[22px]' : 'left-0.5'
                    }`}
                  />
                </span>
              </button>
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
      ) : null}
    </>
  );
}
