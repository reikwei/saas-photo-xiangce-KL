import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, api, errorMessage } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import type { AdminPlanListResponse, Plan } from '../../types';
import { PackageIcon, RefreshIcon } from '../../components/Icons';
import {
  btnPrimary,
  btnSecondary,
  Card,
  EmptyState,
  ErrorBlock,
  inputClass,
  LoadingBlock,
  PageHeader,
  Spinner,
} from '../../components/UI';

const LANG_OPTIONS: Array<{ code: string; label: string }> = [
  { code: 'zh', label: '中文' },
  { code: 'en', label: '英文' },
  { code: 'ms', label: '马来语' },
];

interface PlanDraft {
  name: string;
  price_month: string;
  price_year: string;
  staff_max: string;
  photo_max: string;
  video_max: string;
  zone_max: string;
  store_max: string;
  custom_domain: boolean;
  staff_portal: boolean;
  languages: string[];
}

function toDraft(plan: Plan): PlanDraft {
  return {
    name: plan.name,
    price_month: String(plan.price_month),
    price_year: String(plan.price_year),
    staff_max: String(plan.staff_max),
    photo_max: String(plan.photo_max),
    video_max: String(plan.video_max),
    zone_max: String(plan.zone_max),
    store_max: String(plan.store_max),
    custom_domain: Boolean(plan.custom_domain),
    staff_portal: Boolean(plan.staff_portal),
    languages: plan.languages
      .split(',')
      .map((l) => l.trim())
      .filter(Boolean),
  };
}

function parseNonNegInt(raw: string, label: string): { ok: true; value: number } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return { ok: false, message: `${label}需为非负整数` };
  const value = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(value) || value < 0) return { ok: false, message: `${label}需为非负整数` };
  return { ok: true, value };
}

function PlanCard({ plan, onSaved }: { plan: Plan; onSaved: (plan: Plan) => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState<PlanDraft>(() => toDraft(plan));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(toDraft(plan));
  }, [plan]);

  const setField = <K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
  };

  const toggleLang = (code: string) => {
    setDraft((d) => ({
      ...d,
      languages: d.languages.includes(code)
        ? d.languages.filter((l) => l !== code)
        : [...d.languages, code],
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const name = draft.name.trim();
    if (!name) {
      setError('套餐名称不能为空');
      return;
    }
    const fields: Array<[keyof PlanDraft, string]> = [
      ['price_month', '月费'],
      ['price_year', '年费'],
      ['staff_max', '技师上限'],
      ['photo_max', '照片上限'],
      ['video_max', '视频上限'],
      ['zone_max', '分类上限'],
      ['store_max', '门店上限'],
    ];
    const numbers: Record<string, number> = {};
    for (const [key, label] of fields) {
      const parsed = parseNonNegInt(String(draft[key]), label);
      if (!parsed.ok) {
        setError(parsed.message);
        return;
      }
      numbers[key] = parsed.value;
    }
    if (numbers.store_max < 1 || numbers.store_max > 99) {
      setError('门店上限需为 1–99 的整数');
      return;
    }
    const orderedLangs = LANG_OPTIONS.map((l) => l.code).filter((c) => draft.languages.includes(c));
    if (orderedLangs.length === 0) {
      setError('至少选择一种语言');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const res = await api.patch<{ plan: Plan }>(`/api/admin/plans/${plan.id}`, {
        name,
        price_month: numbers.price_month,
        price_year: numbers.price_year,
        staff_max: numbers.staff_max,
        photo_max: numbers.photo_max,
        video_max: numbers.video_max,
        zone_max: numbers.zone_max,
        store_max: numbers.store_max,
        custom_domain: draft.custom_domain ? 1 : 0,
        staff_portal: draft.staff_portal ? 1 : 0,
        languages: orderedLangs.join(','),
      });
      onSaved(res.plan);
      toast.success(`套餐「${res.plan.name}」已保存`);
    } catch (err) {
      const msg =
        err instanceof ApiError && err.code === 'invalid_request' && err.issues?.length
          ? err.issues.map((i) => `${i.path ?? '字段'}: ${i.message ?? 'invalid'}`).join('；')
          : errorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card data-testid={`plan-card-${plan.id}`}>
      <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3.5 sm:px-5">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">{plan.name}</h2>
          <p className="mt-0.5 font-mono text-xs text-zinc-500">
            {plan.id} · {formatMoney(plan.price_month)}/月
          </p>
        </div>
        <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600">
          {plan.id}
        </span>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:p-5" noValidate>
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <div>
          <label htmlFor={`plan-name-${plan.id}`} className="mb-1.5 block text-sm font-medium text-zinc-700">
            套餐名称
          </label>
          <input
            id={`plan-name-${plan.id}`}
            type="text"
            value={draft.name}
            onChange={(e) => setField('name', e.target.value)}
            maxLength={60}
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`plan-month-${plan.id}`} className="mb-1.5 block text-xs font-medium text-zinc-600">
              月费（USDT）
            </label>
            <input
              id={`plan-month-${plan.id}`}
              type="number"
              min={0}
              value={draft.price_month}
              onChange={(e) => setField('price_month', e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={`plan-year-${plan.id}`} className="mb-1.5 block text-xs font-medium text-zinc-600">
              年费（USDT）
            </label>
            <input
              id={`plan-year-${plan.id}`}
              type="number"
              min={0}
              value={draft.price_year}
              onChange={(e) => setField('price_year', e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={`plan-staff-${plan.id}`} className="mb-1.5 block text-xs font-medium text-zinc-600">
              技师上限
            </label>
            <input
              id={`plan-staff-${plan.id}`}
              type="number"
              min={0}
              value={draft.staff_max}
              onChange={(e) => setField('staff_max', e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={`plan-zone-${plan.id}`} className="mb-1.5 block text-xs font-medium text-zinc-600">
              分类上限
            </label>
            <input
              id={`plan-zone-${plan.id}`}
              type="number"
              min={0}
              value={draft.zone_max}
              onChange={(e) => setField('zone_max', e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={`plan-store-${plan.id}`} className="mb-1.5 block text-xs font-medium text-zinc-600">
              门店上限
            </label>
            <input
              id={`plan-store-${plan.id}`}
              type="number"
              min={1}
              max={99}
              value={draft.store_max}
              onChange={(e) => setField('store_max', e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={`plan-photo-${plan.id}`} className="mb-1.5 block text-xs font-medium text-zinc-600">
              照片 / 人上限
            </label>
            <input
              id={`plan-photo-${plan.id}`}
              type="number"
              min={0}
              value={draft.photo_max}
              onChange={(e) => setField('photo_max', e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={`plan-video-${plan.id}`} className="mb-1.5 block text-xs font-medium text-zinc-600">
              视频 / 人上限
            </label>
            <input
              id={`plan-video-${plan.id}`}
              type="number"
              min={0}
              value={draft.video_max}
              onChange={(e) => setField('video_max', e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-zinc-600">支持语言</span>
          <div className="flex flex-wrap gap-2">
            {LANG_OPTIONS.map((l) => (
              <label
                key={l.code}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-700 transition hover:bg-zinc-50"
              >
                <input
                  type="checkbox"
                  checked={draft.languages.includes(l.code)}
                  onChange={() => toggleLang(l.code)}
                  className="h-3.5 w-3.5 accent-emerald-600"
                />
                {l.label}
              </label>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={draft.custom_domain}
              onChange={(e) => setField('custom_domain', e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            支持自定义域名
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={draft.staff_portal}
              onChange={(e) => setField('staff_portal', e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            支持技师自助端
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-100 pt-4">
          <button
            type="button"
            onClick={() => {
              setDraft(toDraft(plan));
              setError(null);
            }}
            disabled={saving}
            className={btnSecondary}
          >
            重置
          </button>
          <button
            type="submit"
            data-testid={`plan-save-${plan.id}`}
            disabled={saving}
            className={btnPrimary}
          >
            {saving ? <Spinner className="h-4 w-4" /> : null}
            保存套餐
          </button>
        </div>
      </form>
    </Card>
  );
}

export function AdminPlansPage() {
  const [items, setItems] = useState<Plan[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get<AdminPlanListResponse>('/api/admin/plans');
      setItems(res.items);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaved = useCallback((updated: Plan) => {
    setItems((prev) => (prev ? prev.map((p) => (p.id === updated.id ? updated : p)) : prev));
  }, []);

  return (
    <>
      <PageHeader
        title="套餐配置"
        description="调整各套餐的价格、配额与功能开关"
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

      {loading && !items ? (
        <LoadingBlock label="正在加载套餐…" />
      ) : error && !items ? (
        <ErrorBlock message={error} onRetry={() => void load()} />
      ) : items && items.length === 0 ? (
        <EmptyState
          icon={<PackageIcon className="h-10 w-10" />}
          title="还没有套餐"
          description="请先执行数据库 seed 初始化套餐数据。"
        />
      ) : items ? (
        <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
          {items.map((plan) => (
            <PlanCard key={plan.id} plan={plan} onSaved={handleSaved} />
          ))}
        </div>
      ) : null}
    </>
  );
}
