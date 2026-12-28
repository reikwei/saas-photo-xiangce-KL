import { useCallback, useEffect, useState } from 'react';
import { ApiError, api, errorMessage } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import type {
  AppTelegramResponse,
  AppTelegramTestResponse,
  TelegramBinding,
} from '../types';
import {
  AlertCircle,
  CheckCircle2,
  RefreshIcon,
  SendIcon,
  TelegramIcon,
  TrashIcon,
} from './Icons';
import { mBtnSecondary, mCard, mInput } from './MobileUI';
import { Spinner } from './UI';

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
    <section className={`${mCard} p-4`} data-testid="telegram-settings">
      <div className="flex items-start gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
          <TelegramIcon className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-zinc-900">Telegram 通知</h2>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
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
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-600 transition active:bg-zinc-100 disabled:opacity-50"
        >
          {loading ? <Spinner className="h-3.5 w-3.5" /> : <RefreshIcon className="h-3.5 w-3.5" />}
          刷新状态
        </button>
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
        <div className="mt-4 space-y-3.5">
          {!configured ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900">
              机器人未配置：请联系平台在 Worker 机密中设置{' '}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px]">
                TELEGRAM_TZ_BOT_KEY
              </code>
              ，配置后即可绑定 Telegram 通知。
            </div>
          ) : null}

          {!isOwner ? (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs leading-5 text-zinc-600">
              当前账号为前台只读：可查看绑定状态，仅店长可绑定、测试或解绑 Telegram。
            </div>
          ) : readOnly ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-5 text-red-700">
              只读模式：店铺已停用或到期，无法修改 Telegram 绑定。
            </div>
          ) : null}

          {bound ? (
            <>
              <div className="space-y-2">
                {activeBindings.map((b) => (
                  <div
                    key={b.chat_id}
                    data-testid={`tg-binding-${b.chat_id}`}
                    className="rounded-xl border border-zinc-200 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-zinc-900">
                          {b.username ? `@${b.username}` : b.chat_id}
                        </p>
                        <p className="mt-0.5 break-all font-mono text-[11px] text-zinc-500">
                          chat_id: {b.chat_id}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                        已绑定
                      </span>
                    </div>
                    <div className="mt-2 space-y-1 text-[11px] leading-5 text-zinc-500">
                      <p>失败次数：{b.fail_count}</p>
                      {b.last_error ? (
                        <p className="break-all text-red-600">最近错误：{b.last_error}</p>
                      ) : null}
                      <p>最近成功：{b.last_ok_at ? formatDateTime(b.last_ok_at) : '—'}</p>
                    </div>
                    {canWrite ? (
                      <button
                        type="button"
                        data-testid={`tg-unbind-${b.chat_id}`}
                        onClick={() => void handleUnbind(b)}
                        disabled={busy !== null}
                        className="mt-2.5 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white text-xs font-medium text-red-600 transition active:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busy === `unbind:${b.chat_id}` ? (
                          <Spinner className="h-3.5 w-3.5" />
                        ) : (
                          <TrashIcon className="h-3.5 w-3.5" />
                        )}
                        解绑
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>

              {canWrite && configured ? (
                <div>
                  <button
                    type="button"
                    data-testid="tg-test-btn"
                    onClick={() => void handleTest()}
                    disabled={busy !== null}
                    className={mBtnSecondary}
                  >
                    {busy === 'test' ? (
                      <Spinner className="h-4 w-4" />
                    ) : (
                      <SendIcon className="h-4 w-4" />
                    )}
                    发送测试消息
                  </button>
                  <p className="mt-2 text-center text-[11px] text-zinc-400">
                    连续发送失败 3 次会自动解绑，之后不再推送。
                  </p>
                </div>
              ) : null}
            </>
          ) : canWrite && configured ? (
            <div className="rounded-xl border border-zinc-200 p-3.5">
              <p className="text-sm font-medium text-zinc-800">连接 Telegram 机器人</p>
              <p className="mt-0.5 text-xs text-zinc-500">
                {data.bot_username ? (
                  <>
                    机器人：
                    <a
                      href={`https://t.me/${encodeURIComponent(data.bot_username)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="tg-bot-link"
                      className="font-medium text-sky-700 hover:underline"
                    >
                      @{data.bot_username}
                    </a>
                  </>
                ) : (
                  '机器人：未获取到用户名'
                )}
              </p>
              <p className="mt-2 text-xs leading-5 text-zinc-500">
                给机器人发送 /start 获取 chat id，再在下方填写 chat id 完成绑定
              </p>
              <label
                htmlFor="tg-chat-id"
                className="mt-3 block text-xs font-medium text-zinc-600"
              >
                手动填写 chat id
              </label>
              <input
                id="tg-chat-id"
                type="text"
                inputMode="numeric"
                data-testid="tg-chat-id"
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="例如：123456789"
                className={`${mInput} mt-1.5`}
              />
              <button
                type="button"
                data-testid="tg-bind-btn"
                onClick={() => void handleBind()}
                disabled={busy !== null}
                className={`${mBtnSecondary} mt-2`}
              >
                {busy === 'bind' ? <Spinner className="h-4 w-4" /> : null}
                绑定
              </button>
              {bindError ? (
                <p data-testid="tg-bind-error" className="mt-2 text-xs leading-5 text-red-600">
                  {bindError}
                </p>
              ) : null}
              {bindHint ? (
                <p data-testid="tg-bind-hint" className="mt-1 text-xs leading-5 text-amber-700">
                  {bindHint}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/60 px-4 py-5 text-center">
              <p className="text-sm font-medium text-zinc-700">尚未绑定 Telegram</p>
              <p className="mt-1 text-xs leading-5 text-zinc-500">
                给机器人发送 /start 获取 chat id，再填写 chat id 完成绑定。
              </p>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
