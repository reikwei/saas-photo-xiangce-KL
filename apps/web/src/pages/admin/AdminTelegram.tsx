import { useCallback, useEffect, useState } from 'react';
import { ApiError, api, errorMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useConfirm } from '../../context/ConfirmContext';
import { useToast } from '../../context/ToastContext';
import type {
  AdminTelegramResponse,
  TelegramBinding,
  TelegramSetupResponse,
  TelegramTestResponse,
} from '../../types';
import {
  AlertCircle,
  CheckCircle2,
  RefreshIcon,
  SendIcon,
  TelegramIcon,
  TrashIcon,
} from '../../components/Icons';
import {
  btnPrimary,
  btnSecondary,
  Card,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Spinner,
} from '../../components/UI';
import { Pagination } from '../../components/AdminUI';

function telegramErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 404 || err.code === 'not_found') {
      return 'Telegram 接口暂不可用（后端可能尚未部署该接口），请稍后重试';
    }
    if (err.code === 'telegram_not_configured') {
      return '机器人未配置：请在 Worker 机密中设置 TELEGRAM_TZ_BOT_KEY';
    }
  }
  return errorMessage(err);
}

function UsageCard({ subscribeCode = '' }: { subscribeCode?: string }) {
  return (
    <Card>
      <div className="border-b border-zinc-100 px-4 py-3.5 sm:px-5">
        <h2 className="text-sm font-semibold text-zinc-900">使用说明</h2>
        <p className="mt-0.5 text-xs text-zinc-500">通过 Telegram 机器人接收平台通知</p>
      </div>
      <ol className="list-decimal space-y-2.5 px-4 py-4 pl-8 text-sm leading-6 text-zinc-600 sm:px-5 sm:pl-9">
        <li>
          在 Telegram 里给机器人发送{' '}
          <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs text-zinc-800">
            /subscribe &lt;口令&gt;
          </code>{' '}
          订阅平台通知（新店铺注册、官网新线索、投诉会推送到已订阅的 chat）。当前订阅口令：
          <code
            data-testid="telegram-subscribe-code"
            className="ml-1 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs text-zinc-800"
          >
            {subscribeCode || '—'}
          </code>
        </li>
        <li>
          发送 <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs text-zinc-800">/status</code>{' '}
          查看平台概况（租户数、试用/生效/停用、到期与线索等）。
        </li>
        <li>
          首次部署后点击「设置 Webhook」，把 Telegram 更新推送到{' '}
          <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs text-zinc-800">
            https://p.welotg.com/api/telegram/webhook
          </code>
          。
        </li>
        <li>点击「发送测试消息」可验证机器人是否正常工作；不再需要的 chat 可在下方列表中删除。</li>
      </ol>
    </Card>
  );
}

export function AdminTelegramPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState<AdminTelegramResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get<AdminTelegramResponse>(`/api/admin/telegram?page=${page}`);
      setData(res);
      if (res.page !== page) setPage(res.page);
    } catch (err) {
      setError(telegramErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSetup = async () => {
    if (busy) return;
    setBusy('setup');
    try {
      const res = await api.post<TelegramSetupResponse>('/api/admin/telegram/setup');
      if (res.ok) {
        toast.success(`Webhook 已设置：${res.url}`);
      } else {
        toast.error(`设置 Webhook 失败：${res.description || '未知错误'}`);
      }
      await load(true);
    } catch (err) {
      toast.error(telegramErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleTest = async () => {
    if (busy) return;
    setBusy('test');
    try {
      const res = await api.post<TelegramTestResponse>('/api/admin/telegram/test');
      if (res.sent > 0) {
        toast.success(`测试消息已发送（${res.sent} 条），请在 Telegram 中查看`);
      } else {
        toast.error('测试消息未发送：请确认机器人已配置且至少有一个 active 平台绑定');
      }
    } catch (err) {
      toast.error(telegramErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteChat = async (chat: TelegramBinding) => {
    if (busy) return;
    const label = chat.username ? `@${chat.username}` : chat.first_name || String(chat.chat_id);
    const ok = await confirm({
      title: `删除订阅 ${label}？`,
      message: '删除后该 chat 将不再收到平台通知；如需重新订阅，请发送 /subscribe <口令>。',
      confirmText: '确认删除',
      danger: true,
    });
    if (!ok) return;
    setBusy(`delete:${chat.chat_id}`);
    try {
      await api.delete(`/api/admin/telegram/chats/${encodeURIComponent(String(chat.chat_id))}`);
      toast.success(`已删除订阅 ${label}`);
      if (data && data.chats.length <= 1 && page > 1) {
        setPage(page - 1);
      } else {
        await load(true);
      }
    } catch (err) {
      toast.error(telegramErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Telegram 通知"
        description="机器人配置、Webhook 状态与订阅 chat 管理"
        actions={
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading || busy !== null}
            className={btnSecondary}
          >
            {loading ? <Spinner className="h-4 w-4" /> : <RefreshIcon className="h-4 w-4" />}
            刷新
          </button>
        }
      />

      {loading && !data ? (
        <LoadingBlock label="正在加载 Telegram 配置…" />
      ) : error && !data ? (
        <div className="space-y-5">
          <ErrorBlock message={error} onRetry={() => void load()} />
          <UsageCard />
        </div>
      ) : data ? (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3.5 sm:px-5">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                    <TelegramIcon className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900">机器人状态</h2>
                    <p className="mt-0.5 text-xs text-zinc-500">Worker 机密 TELEGRAM_TZ_BOT_KEY</p>
                  </div>
                </div>
                <span
                  data-testid="telegram-configured"
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                    data.configured
                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                      : 'bg-amber-50 text-amber-800 ring-amber-600/25'
                  }`}
                >
                  {data.configured ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5" />
                  )}
                  {data.configured ? '已配置' : '未配置'}
                </span>
              </div>
              <div className="p-4 sm:p-5">
                {data.configured ? (
                  <p className="text-sm leading-6 text-zinc-600">
                    机器人 Token 已配置，可设置 Webhook 并发送测试消息。
                  </p>
                ) : (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm leading-6 text-amber-900">
                    机器人尚未配置：请在 Worker 机密中设置{' '}
                    <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
                      TELEGRAM_TZ_BOT_KEY
                    </code>{' '}
                    后重新部署，再回到本页设置 Webhook。
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="telegram-setup-btn"
                    onClick={() => void handleSetup()}
                    disabled={busy !== null}
                    className={btnPrimary}
                  >
                    {busy === 'setup' ? <Spinner className="h-4 w-4" /> : <TelegramIcon className="h-4 w-4" />}
                    设置 Webhook
                  </button>
                  <button
                    type="button"
                    data-testid="telegram-test-btn"
                    onClick={() => void handleTest()}
                    disabled={busy !== null}
                    className={btnSecondary}
                  >
                    {busy === 'test' ? <Spinner className="h-4 w-4" /> : <SendIcon className="h-4 w-4" />}
                    发送测试消息
                  </button>
                </div>
              </div>
            </Card>

            <Card>
              <div className="border-b border-zinc-100 px-4 py-3.5 sm:px-5">
                <h2 className="text-sm font-semibold text-zinc-900">Webhook 状态</h2>
                <p className="mt-0.5 text-xs text-zinc-500">Telegram 更新推送地址与最近错误</p>
              </div>
              <div className="p-4 sm:p-5">
                {data.webhook ? (
                  <dl className="space-y-3 text-sm">
                    <div>
                      <dt className="text-xs font-medium text-zinc-500">Webhook 地址</dt>
                      <dd className="mt-1 break-all rounded-lg bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-700">
                        {data.webhook.url || '—'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-zinc-500">待处理更新数</dt>
                      <dd className="font-semibold tabular-nums text-zinc-900">
                        {data.webhook.pending_update_count}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-zinc-500">最近错误</dt>
                      <dd className="mt-1">
                        {data.webhook.last_error_message ? (
                          <span className="block break-all rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                            {data.webhook.last_error_message}
                          </span>
                        ) : (
                          <span className="text-xs text-zinc-400">无</span>
                        )}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/60 px-4 py-6 text-center">
                    <p className="text-sm font-medium text-zinc-700">尚未设置 Webhook</p>
                    <p className="mt-1 text-xs leading-5 text-zinc-500">
                      点击「设置 Webhook」将 Telegram 更新推送到{' '}
                      <span className="font-mono">https://p.welotg.com/api/telegram/webhook</span>
                    </p>
                  </div>
                )}
              </div>
            </Card>
          </div>

          <Card>
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3.5 sm:px-5">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">平台绑定 chat</h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  共 {data.total} 个平台绑定（含已解绑）；在 Telegram 给机器人发送 /subscribe &lt;口令&gt; 即可订阅（口令见下方使用说明），连续发送失败 3 次会自动解绑
                </p>
              </div>
            </div>
            {data.chats.length === 0 ? (
              <div className="p-4 sm:p-5">
                <EmptyState
                  icon={<TelegramIcon className="h-10 w-10" />}
                  title="还没有订阅的 chat"
                  description="在 Telegram 里给机器人发送 /subscribe <口令>，订阅后会显示在这里。"
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-100 text-xs text-zinc-500">
                      <th className="px-4 py-3 font-medium sm:px-5">chat_id</th>
                      <th className="px-3 py-3 font-medium">username</th>
                      <th className="px-3 py-3 font-medium">first_name</th>
                      <th className="px-3 py-3 font-medium">状态</th>
                      <th className="px-3 py-3 font-medium">失败次数</th>
                      <th className="px-3 py-3 font-medium">最近错误</th>
                      <th className="px-3 py-3 font-medium">最近成功</th>
                      <th className="px-3 py-3 font-medium">订阅时间</th>
                      <th className="px-4 py-3 text-right font-medium sm:px-5">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {data.chats.map((chat) => {
                      const active = chat.status === 'active';
                      return (
                        <tr
                          key={String(chat.chat_id)}
                          data-testid={`telegram-chat-${chat.chat_id}`}
                          className={active ? undefined : 'bg-red-50/40'}
                        >
                          <td className="px-4 py-3 font-mono text-xs text-zinc-700 sm:px-5">
                            {String(chat.chat_id)}
                          </td>
                          <td className="px-3 py-3 text-xs text-zinc-600">
                            {chat.username ? `@${chat.username}` : '—'}
                          </td>
                          <td className="px-3 py-3 text-xs text-zinc-600">{chat.first_name || '—'}</td>
                          <td className="px-3 py-3">
                            <span
                              data-testid={`telegram-status-${chat.chat_id}`}
                              title={chat.unbound_at ? `解绑时间：${formatDateTime(chat.unbound_at)}` : undefined}
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                                active
                                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                                  : 'bg-red-50 text-red-700 ring-red-600/20'
                              }`}
                            >
                              {active ? '正常' : '已解绑/发送失败'}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-xs tabular-nums text-zinc-600">
                            {chat.fail_count}
                          </td>
                          <td className="max-w-[200px] break-all px-3 py-3 text-xs text-red-600">
                            {chat.last_error || '—'}
                          </td>
                          <td className="px-3 py-3 text-xs text-zinc-500">
                            {chat.last_ok_at ? formatDateTime(chat.last_ok_at) : '—'}
                          </td>
                          <td className="px-3 py-3 text-xs text-zinc-500">
                            {formatDateTime(chat.created_at)}
                          </td>
                          <td className="px-4 py-3 text-right sm:px-5">
                            <button
                              type="button"
                              data-testid={`telegram-delete-${chat.chat_id}`}
                              onClick={() => void handleDeleteChat(chat)}
                              disabled={busy !== null}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {busy === `delete:${chat.chat_id}` ? (
                                <Spinner className="h-3.5 w-3.5" />
                              ) : (
                                <TrashIcon className="h-3.5 w-3.5" />
                              )}
                              删除
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {data.total > 0 ? (
              <Pagination page={data.page} pageSize={data.page_size} total={data.total} onChange={setPage} />
            ) : null}
          </Card>

          <UsageCard subscribeCode={data.subscribe_code} />
        </div>
      ) : null}
    </>
  );
}
