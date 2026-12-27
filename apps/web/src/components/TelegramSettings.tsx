import { useCallback, useEffect, useState } from 'react';
import { ApiError, api, errorMessage } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import type {
  AppTelegramBindLinkResponse,
  AppTelegramResponse,
  AppTelegramTestResponse,
  TelegramBinding,
} from '../types';
import {
  AlertCircle,
  CheckCircle2,
  CopyIcon,
  RefreshIcon,
  SendIcon,
  TelegramIcon,
  TrashIcon,
} from './Icons';
import { btnPrimary, btnSecondary, Card, inputClass, Spinner } from './UI';

function telegramErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'telegram_unavailable') {
      return '暂时无法获取机器人信息，请稍后重试或联系平台';
    }
    if (err.code === 'telegram_send_failed') {
      return `发送测试消息失败：${err.description || '未知错误'}`;
    }
    if (err.code === 'forbidden') return '仅店长可修改 Telegram 绑定';
    if (err.code === 'tenant_suspended') return '店铺已停用或到期，当前为只读模式';
  }
  return errorMessage(err);
}

export function TelegramSettingsCard() {
  const { isOwner, readOnly } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState<AppTelegramResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [bindLink, setBindLink] = useState<AppTelegramBindLinkResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [chatId, setChatId] = useState('');
  const [bindError, setBindError] = useState<string | null>(null);
  const [bindHint, setBindHint] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get<AppTelegramResponse>('/api/app/telegram');
      setData(res);
    } catch (err) {
      setError(telegramErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const canWrite = isOwner && !readOnly;
  const configured = data?.configured ?? false;
  const bindings = data?.bindings ?? [];
  const activeBindings = bindings.filter((b) => b.status === 'active');
  const bound = activeBindings.length > 0;

  const handleBindLink = async () => {
    if (busy) return;
    setBusy('link');
    setBindError(null);
    setBindHint(null);
    try {
      const res = await api.post<AppTelegramBindLinkResponse>('/api/app/telegram/bind-link');
      setBindLink(res);
      setCopied(false);
      toast.success('已生成绑定链接，请在 Telegram 中打开并点击 Start');
    } catch (err) {
      toast.error(telegramErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleCopy = async () => {
    if (!bindLink) return;
    try {
      await navigator.clipboard.writeText(bindLink.url);
      setCopied(true);
      toast.success('链接已复制');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.info('复制失败，请手动选中链接复制');
    }
  };

  const handleBind = async () => {
    if (busy) return;
    const id = chatId.trim();
    setBindError(null);
    setBindHint(null);
    if (!/^\d+$/.test(id)) {
      setBindError('chat id 需为纯数字，例如 123456789');
      return;
    }
    setBusy('bind');
    try {
      await api.post('/api/app/telegram/bind', { chat_id: id });
      setChatId('');
      toast.success('已绑定 Telegram，并已发送绑定确认消息');
      await load(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'telegram_send_failed') {
        setBindError(`绑定失败：${err.description || '发送测试消息失败'}`);
        setBindHint('请先在 Telegram 里给机器人发送 /start，然后再点「绑定」。');
      } else if (err instanceof ApiError && err.code === 'invalid_request') {
        setBindError('chat id 需为纯数字，例如 123456789');
      } else {
        setBindError(telegramErrorMessage(err));
      }
    } finally {
      setBusy(null);
    }
  };

  const handleTest = async () => {
    if (busy) return;
    setBusy('test');
    try {
      const res = await api.post<AppTelegramTestResponse>('/api/app/telegram/test');
      if (res.sent > 0) {
        toast.success(`测试消息已发送（${res.sent} 条），请在 Telegram 中查看`);
      } else {
        toast.error('测试消息未发送：请先绑定 Telegram，并确认机器人已配置');
      }
      await load(true);
    } catch (err) {
      toast.error(telegramErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleUnbind = async (binding: TelegramBinding) => {
    if (busy) return;
    const label = binding.username ? `@${binding.username}` : binding.chat_id;
    const ok = await confirm({
      title: `解绑 ${label}？`,
      message: '解绑后该 chat 将不再收到本店的到期提醒、自动停用通知与相册新举报。',
      confirmText: '确认解绑',
      danger: true,
    });
    if (!ok) return;
    setBusy(`unbind:${binding.chat_id}`);
    try {
      await api.delete(`/api/app/telegram/bindings/${encodeURIComponent(binding.chat_id)}`);
      toast.success(`已解绑 ${label}`);
      await load(true);
    } catch (err) {
      toast.error(telegramErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="p-4 sm:p-5" data-testid="telegram-settings">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
            <TelegramIcon className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">Telegram 通知</h2>
            <p className="text-xs text-zinc-500">
              绑定本店 Telegram，接收到期提醒、自动停用通知与相册新举报
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            data-testid="tg-status"
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
              bound
                ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                : 'bg-zinc-100 text-zinc-600 ring-zinc-500/20'
            }`}
          >
            {bound ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5" />
            )}
            {bound ? '已绑定' : '未绑定'}
          </span>
          <button
            type="button"
            data-testid="tg-refresh-btn"
            onClick={() => void load(true)}
            disabled={loading || busy !== null}
            className={`${btnSecondary} px-2.5 py-1.5 text-xs`}
          >
            {loading ? <Spinner className="h-3.5 w-3.5" /> : <RefreshIcon className="h-3.5 w-3.5" />}
            刷新状态
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="mt-4 flex items-center gap-2 text-sm text-zinc-500">
          <Spinner className="h-4 w-4" />
          正在加载 Telegram 配置…
        </div>
      ) : error && !data ? (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : data ? (
        <div className="mt-4 space-y-4">
          {!configured ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm leading-6 text-amber-900">
              机器人未配置：请联系平台在 Worker 机密中设置{' '}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
                TELEGRAM_TZ_BOT_KEY
              </code>
              ，配置后即可绑定 Telegram 通知。
            </div>
          ) : null}

          {!isOwner ? (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600">
              当前账号为前台只读：可查看绑定状态，仅店长可绑定、测试或解绑 Telegram。
            </div>
          ) : readOnly ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              只读模式：店铺已停用或到期，无法修改 Telegram 绑定。
            </div>
          ) : null}

          {bindings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/60 px-4 py-5 text-center">
              <p className="text-sm font-medium text-zinc-700">尚未绑定 Telegram</p>
              <p className="mt-1 text-xs leading-5 text-zinc-500">
                点击下方「连接 Telegram 机器人」生成绑定链接，在 Telegram 里点 Start 即可完成绑定。
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-zinc-200">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-100 bg-zinc-50/60 text-xs text-zinc-500">
                    <th className="px-3.5 py-2.5 font-medium">username</th>
                    <th className="px-3 py-2.5 font-medium">chat_id</th>
                    <th className="px-3 py-2.5 font-medium">状态</th>
                    <th className="px-3 py-2.5 font-medium">失败次数</th>
                    <th className="px-3 py-2.5 font-medium">最近错误</th>
                    <th className="px-3 py-2.5 font-medium">最近成功</th>
                    <th className="px-3.5 py-2.5 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {bindings.map((b) => {
                    const active = b.status === 'active';
                    return (
                      <tr key={b.chat_id} data-testid={`tg-binding-${b.chat_id}`}>
                        <td className="px-3.5 py-2.5 text-xs text-zinc-700">
                          {b.username ? `@${b.username}` : '—'}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs text-zinc-600">{b.chat_id}</td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                              active
                                ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                                : 'bg-red-50 text-red-700 ring-red-600/20'
                            }`}
                          >
                            {active ? '已绑定' : '已解绑'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-xs tabular-nums text-zinc-600">
                          {b.fail_count}
                        </td>
                        <td className="max-w-[200px] break-all px-3 py-2.5 text-xs text-red-600">
                          {b.last_error || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-zinc-500">
                          {b.last_ok_at ? formatDateTime(b.last_ok_at) : '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          {canWrite ? (
                            <button
                              type="button"
                              data-testid={`tg-unbind-${b.chat_id}`}
                              onClick={() => void handleUnbind(b)}
                              disabled={busy !== null}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {busy === `unbind:${b.chat_id}` ? (
                                <Spinner className="h-3.5 w-3.5" />
                              ) : (
                                <TrashIcon className="h-3.5 w-3.5" />
                              )}
                              解绑
                            </button>
                          ) : (
                            <span className="text-xs text-zinc-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {canWrite && configured ? (
            <>
              <div className="rounded-xl border border-zinc-200 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-zinc-800">连接 Telegram 机器人</p>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {data.bot_username
                        ? `机器人：@${data.bot_username}`
                        : '生成一次性绑定链接，在 Telegram 里点 Start 即绑定'}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="tg-bind-link-btn"
                    onClick={() => void handleBindLink()}
                    disabled={busy !== null}
                    className={btnPrimary}
                  >
                    {busy === 'link' ? (
                      <Spinner className="h-4 w-4" />
                    ) : (
                      <TelegramIcon className="h-4 w-4" />
                    )}
                    连接 Telegram 机器人
                  </button>
                </div>
                {bindLink ? (
                  <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50/70 p-3">
                    <p className="text-xs font-medium text-sky-900">绑定链接（{bindLink.expires_in} 秒内有效）</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <a
                        href={bindLink.url}
                        target="_blank"
                        rel="noreferrer"
                        data-testid="tg-bind-url"
                        className="min-w-0 flex-1 break-all font-mono text-xs text-sky-700 underline"
                      >
                        {bindLink.url}
                      </a>
                      <button
                        type="button"
                        data-testid="tg-copy-btn"
                        onClick={() => void handleCopy()}
                        className={`${btnSecondary} px-2.5 py-1.5 text-xs`}
                      >
                        <CopyIcon className="h-3.5 w-3.5" />
                        {copied ? '已复制' : '复制'}
                      </button>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-sky-800">
                      在 Telegram 里打开链接并点击 Start 即完成绑定；完成后点右上角「刷新状态」查看绑定结果。
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="rounded-xl border border-zinc-200 p-3.5">
                <p className="text-sm font-medium text-zinc-800">手动填写 chat id</p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  先给机器人发送 /start，再填写你的 chat id 完成绑定
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    data-testid="tg-chat-id"
                    value={chatId}
                    onChange={(e) => setChatId(e.target.value)}
                    placeholder="例如：123456789"
                    className={`${inputClass} min-w-[200px] flex-1`}
                  />
                  <button
                    type="button"
                    data-testid="tg-bind-btn"
                    onClick={() => void handleBind()}
                    disabled={busy !== null}
                    className={btnSecondary}
                  >
                    {busy === 'bind' ? <Spinner className="h-4 w-4" /> : null}
                    绑定
                  </button>
                </div>
                {bindError ? (
                  <p data-testid="tg-bind-error" className="mt-2 text-xs text-red-600">
                    {bindError}
                  </p>
                ) : null}
                {bindHint ? (
                  <p data-testid="tg-bind-hint" className="mt-1 text-xs text-amber-700">
                    {bindHint}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="tg-test-btn"
                  onClick={() => void handleTest()}
                  disabled={busy !== null}
                  className={btnSecondary}
                >
                  {busy === 'test' ? <Spinner className="h-4 w-4" /> : <SendIcon className="h-4 w-4" />}
                  发送测试消息
                </button>
                <span className="text-xs text-zinc-400">
                  连续发送失败 3 次会自动解绑，之后不再推送。
                </span>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
