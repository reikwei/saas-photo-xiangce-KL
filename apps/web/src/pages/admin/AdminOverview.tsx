import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../../lib/api';
import { formatDateTime, formatMoney } from '../../lib/format';
import type { AdminStatsResponse } from '../../types';
import {
  AlertCircle,
  AlertTriangleIcon,
  BuildingIcon,
  CardIcon,
  CheckCircle2,
  ClockIcon,
  InboxIcon,
  RefreshIcon,
  TelegramIcon,
} from '../../components/Icons';
import {
  btnSecondary,
  Card,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Spinner,
} from '../../components/UI';

export function AdminOverviewPage() {
  const [data, setData] = useState<AdminStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get<AdminStatsResponse>('/api/admin/stats');
      setData(res);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <>
        <PageHeader title="平台概览" description="租户、收入与线索一览" />
        <LoadingBlock label="正在加载平台数据…" />
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        <PageHeader title="平台概览" description="租户、收入与线索一览" />
        <ErrorBlock message={error} onRetry={() => void load()} />
      </>
    );
  }

  if (!data) return null;

  const statCards = [
    {
      key: 'tenants_total',
      label: '租户总数',
      value: data.tenants_total,
      hint: `已取消 ${data.cancelled} 家`,
      icon: <BuildingIcon className="h-5 w-5" />,
      iconClass: 'bg-indigo-50 text-indigo-600',
    },
    {
      key: 'trial',
      label: '试用中',
      value: data.trial,
      hint: '14 天免费试用',
      icon: <ClockIcon className="h-5 w-5" />,
      iconClass: 'bg-sky-50 text-sky-600',
    },
    {
      key: 'active',
      label: '生效中',
      value: data.active,
      hint: '已付费租户',
      icon: <CheckCircle2 className="h-5 w-5" />,
      iconClass: 'bg-emerald-50 text-emerald-600',
    },
    {
      key: 'suspended',
      label: '已停用',
      value: data.suspended,
      hint: '相册暂停服务',
      icon: <AlertTriangleIcon className="h-5 w-5" />,
      iconClass: 'bg-red-50 text-red-600',
    },
    {
      key: 'expiring_30d',
      label: '30 天内到期',
      value: data.expiring_30d,
      hint: '含已过期未处理',
      icon: <AlertCircle className="h-5 w-5" />,
      iconClass: 'bg-amber-50 text-amber-600',
    },
    {
      key: 'mrr',
      label: '月收入 MRR',
      value: formatMoney(data.mrr),
      hint: '生效中租户月费合计',
      icon: <CardIcon className="h-5 w-5" />,
      iconClass: 'bg-emerald-50 text-emerald-600',
    },
    {
      key: 'leads_new',
      label: '新线索',
      value: data.leads_new,
      hint: '官网待跟进线索',
      icon: <InboxIcon className="h-5 w-5" />,
      iconClass: 'bg-sky-50 text-sky-600',
    },
  ];

  return (
    <>
      <PageHeader
        title="平台概览"
        description="租户、收入与线索一览"
        actions={
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading}
            className={btnSecondary}
          >
            {loading ? <Spinner className="h-4 w-4" /> : <RefreshIcon className="h-4 w-4" />}
            刷新
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {statCards.map((card) => (
          <Card key={card.key} className="p-4" data-testid={`admin-stat-${card.key}`}>
            <div className="flex items-center justify-between">
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.iconClass}`}>
                {card.icon}
              </span>
            </div>
            <p className="mt-3 text-2xl font-bold tabular-nums text-zinc-900">{card.value}</p>
            <p className="mt-0.5 text-sm font-medium text-zinc-700">{card.label}</p>
            <p className="mt-0.5 text-xs text-zinc-400">{card.hint}</p>
          </Card>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">最近注册</h2>
              <p className="mt-0.5 text-xs text-zinc-500">最近 5 家新入驻店铺</p>
            </div>
            <Link
              to="/tenants"
              className="text-xs font-medium text-indigo-600 transition hover:underline"
            >
              查看全部租户 →
            </Link>
          </div>
          {data.recent_signups.length === 0 ? (
            <div className="p-4 sm:p-5">
              <EmptyState
                icon={<BuildingIcon className="h-10 w-10" />}
                title="还没有租户"
                description="新店铺通过 /signup 注册后会显示在这里。"
              />
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {data.recent_signups.map((item) => (
                <li key={item.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-xs font-semibold text-indigo-600">
                    {(item.name || item.slug).slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/tenants/${item.id}`}
                      className="truncate text-sm font-medium text-zinc-900 hover:text-indigo-700"
                    >
                      {item.name}
                    </Link>
                    <p className="truncate font-mono text-xs text-zinc-500">{item.slug}</p>
                  </div>
                  <span className="shrink-0 text-xs text-zinc-400">
                    {formatDateTime(item.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="h-fit">
          <div className="border-b border-zinc-100 px-4 py-3.5 sm:px-5">
            <h2 className="text-sm font-semibold text-zinc-900">快捷入口</h2>
            <p className="mt-0.5 text-xs text-zinc-500">常用管理操作</p>
          </div>
          <div className="space-y-1.5 p-3">
            <Link
              to="/tenants"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              <BuildingIcon className="h-4.5 w-4.5 text-indigo-500" />
              租户管理
            </Link>
            <Link
              to="/plans"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              <CardIcon className="h-4.5 w-4.5 text-indigo-500" />
              套餐配置
            </Link>
            <Link
              to="/leads"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              <InboxIcon className="h-4.5 w-4.5 text-indigo-500" />
              官网线索
            </Link>
            <Link
              to="/audit"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              <ClockIcon className="h-4.5 w-4.5 text-indigo-500" />
              审计日志
            </Link>
            <Link
              to="/telegram"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              <TelegramIcon className="h-4.5 w-4.5 text-indigo-500" />
              Telegram 通知
            </Link>
          </div>
        </Card>
      </div>
    </>
  );
}
