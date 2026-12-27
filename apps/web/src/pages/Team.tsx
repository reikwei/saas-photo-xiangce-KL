import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, api, errorMessage } from '../lib/api';
import { formatDateTime, ROLE_LABEL } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AppStaffItem, AppStaffListResponse, AppTeamUser, Role } from '../types';
import { Modal } from '../components/Modal';
import { EditIcon, PlusIcon, ShieldIcon } from '../components/Icons';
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
} from '../components/UI';

const ROLE_OPTIONS: { value: 'owner' | 'frontdesk' | 'staff'; label: string; desc: string }[] = [
  { value: 'owner', label: '店长', desc: '全部功能，含团队账号与账单' },
  { value: 'frontdesk', label: '前台', desc: '技师、状态、分区与店铺信息' },
  { value: 'staff', label: '技师', desc: 'M1 暂不支持登录商家后台' },
];

const roleBadge: Record<string, string> = {
  owner: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  frontdesk: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  staff: 'bg-zinc-100 text-zinc-600 ring-zinc-500/20',
  platform: 'bg-purple-50 text-purple-700 ring-purple-600/20',
};

interface TeamFormState {
  email: string;
  name: string;
  password: string;
  role: 'owner' | 'frontdesk' | 'staff';
  staff_id: string;
  active: boolean;
}

function TeamFormModal({
  mode,
  user,
  staffList,
  currentUserId,
  onClose,
  onSaved,
}: {
  mode: 'create' | 'edit';
  user: AppTeamUser | null;
  staffList: AppStaffItem[];
  currentUserId: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const toast = useToast();
  const isSelf = mode === 'edit' && user?.id === currentUserId;
  const [form, setForm] = useState<TeamFormState>(() => ({
    email: user?.email ?? '',
    name: user?.name ?? '',
    password: '',
    role: (user?.role === 'owner' || user?.role === 'frontdesk' || user?.role === 'staff'
      ? user.role
      : 'frontdesk') as 'owner' | 'frontdesk' | 'staff',
    staff_id: user?.staff_id ?? '',
    active: user ? user.active === 1 : true,
  }));
  const [errors, setErrors] = useState<{ email?: string; name?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const update = <K extends keyof TeamFormState>(key: K, value: TeamFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === 'email' || key === 'name' || key === 'password') {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const nextErrors: typeof errors = {};
    const email = form.email.trim().toLowerCase();
    const name = form.name.trim();
    if (mode === 'create') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = '请输入有效的邮箱地址';
      if (!name) nextErrors.name = '请填写姓名';
      if (form.password.length < 8) nextErrors.password = '密码至少 8 位';
      else if (form.password.length > 200) nextErrors.password = '密码最多 200 位';
    } else {
      if (!name) nextErrors.name = '请填写姓名';
      if (form.password && form.password.length < 8) nextErrors.password = '密码至少 8 位';
      else if (form.password.length > 200) nextErrors.password = '密码最多 200 位';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      if (mode === 'create') {
        await api.post('/api/app/team', {
          email,
          name,
          password: form.password,
          role: form.role,
          staff_id: form.role === 'staff' ? form.staff_id || null : null,
        });
        onSaved(`已新增成员 ${name}`);
      } else if (user) {
        const payload: Record<string, unknown> = {
          name,
          role: form.role,
          active: form.active ? 1 : 0,
          staff_id: form.role === 'staff' ? form.staff_id || null : null,
        };
        if (form.password) payload.password = form.password;
        await api.patch(`/api/app/team/${user.id}`, payload);
        onSaved('成员信息已保存');
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'email_exists') {
        setErrors({ email: '该邮箱已被使用' });
        toast.error('该邮箱已被使用');
      } else if (err instanceof ApiError && err.code === 'invalid_staff') {
        setFormError('关联的技师不存在，请重新选择');
      } else {
        const msg = errorMessage(err);
        setFormError(msg);
        toast.error(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={mode === 'create' ? '新增团队成员' : `编辑成员 · ${user?.email ?? ''}`}
      size="md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className={btnSecondary}
          >
            取消
          </button>
          <button
            type="submit"
            form="team-form"
            disabled={submitting}
            className={btnPrimary}
          >
            {submitting ? <Spinner className="h-4 w-4" /> : null}
            {submitting ? '保存中…' : mode === 'create' ? '创建账号' : '保存修改'}
          </button>
        </>
      }
    >
      <form id="team-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {formError}
          </div>
        ) : null}

        {mode === 'create' ? (
          <div>
            <label htmlFor="team-email" className="mb-1.5 block text-sm font-medium text-zinc-700">
              邮箱 <span className="text-red-500">*</span>
            </label>
            <input
              id="team-email"
              type="email"
              autoComplete="off"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
              placeholder="frontdesk@demo.kl"
              className={`${inputClass} ${errors.email ? 'border-red-400' : ''}`}
            />
            {errors.email ? <p className="mt-1.5 text-xs text-red-600">{errors.email}</p> : null}
          </div>
        ) : (
          <div>
            <p className="mb-1.5 text-sm font-medium text-zinc-700">登录邮箱</p>
            <p className="rounded-lg bg-zinc-50 px-3 py-2 font-mono text-sm text-zinc-600">
              {user?.email}
            </p>
          </div>
        )}

        <div>
          <label htmlFor="team-name" className="mb-1.5 block text-sm font-medium text-zinc-700">
            姓名 <span className="text-red-500">*</span>
          </label>
          <input
            id="team-name"
            type="text"
            maxLength={60}
            value={form.name}
            onChange={(e) => update('name', e.target.value)}
            placeholder="例如 前台小美"
            className={`${inputClass} ${errors.name ? 'border-red-400' : ''}`}
          />
          {errors.name ? <p className="mt-1.5 text-xs text-red-600">{errors.name}</p> : null}
        </div>

        <div>
          <label htmlFor="team-password" className="mb-1.5 block text-sm font-medium text-zinc-700">
            {mode === 'create' ? (
              <>
                密码 <span className="text-red-500">*</span>
              </>
            ) : (
              '重置密码（留空则不修改）'
            )}
          </label>
          <input
            id="team-password"
            type="password"
            autoComplete="new-password"
            maxLength={200}
            value={form.password}
            onChange={(e) => update('password', e.target.value)}
            placeholder={mode === 'create' ? '至少 8 位' : '输入新密码以重置'}
            className={`${inputClass} ${errors.password ? 'border-red-400' : ''}`}
          />
          {errors.password ? (
            <p className="mt-1.5 text-xs text-red-600">{errors.password}</p>
          ) : (
            <p className="mt-1.5 text-xs text-zinc-400">密码长度 8–200 位</p>
          )}
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-zinc-700">角色</p>
          <div className="space-y-2">
            {ROLE_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                  isSelf && opt.value !== form.role
                    ? 'cursor-not-allowed border-zinc-200 bg-zinc-50 opacity-60'
                    : form.role === opt.value
                      ? 'cursor-pointer border-emerald-500 bg-emerald-50/60'
                      : 'cursor-pointer border-zinc-200 bg-white hover:border-zinc-300'
                }`}
              >
                <input
                  type="radio"
                  name="team-role"
                  value={opt.value}
                  checked={form.role === opt.value}
                  disabled={isSelf}
                  onChange={() => update('role', opt.value)}
                  className="mt-0.5 h-4 w-4 border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  <span className="block text-sm font-medium text-zinc-800">{opt.label}</span>
                  <span className="block text-xs text-zinc-500">{opt.desc}</span>
                </span>
              </label>
            ))}
          </div>
          {isSelf ? (
            <p className="mt-1.5 text-xs text-amber-700">不能修改当前登录账号的角色或停用状态。</p>
          ) : null}
        </div>

        {form.role === 'staff' ? (
          <div>
            <label htmlFor="team-staff" className="mb-1.5 block text-sm font-medium text-zinc-700">
              关联技师（可选）
            </label>
            <select
              id="team-staff"
              value={form.staff_id}
              onChange={(e) => update('staff_id', e.target.value)}
              className={inputClass}
            >
              <option value="">不关联</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} · {s.name?.trim() || '未命名'}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {mode === 'edit' ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 px-3 py-2.5">
            <div>
              <p className="text-sm font-medium text-zinc-800">账号状态</p>
              <p className="mt-0.5 text-xs text-zinc-500">
                {form.active ? '启用中，可正常登录' : '已停用，无法登录'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.active}
              aria-label="账号启用状态"
              disabled={isSelf}
              onClick={() => update('active', !form.active)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-40 ${
                form.active ? 'bg-emerald-600' : 'bg-zinc-300'
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                  form.active ? 'left-[22px]' : 'left-0.5'
                }`}
              />
            </button>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}

export function TeamPage() {
  const { auth, readOnly } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<AppTeamUser[] | null>(null);
  const [staffList, setStaffList] = useState<AppStaffItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<{ mode: 'create' } | { mode: 'edit'; user: AppTeamUser } | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [teamRes, staffRes] = await Promise.all([
        api.get<{ items: AppTeamUser[] }>('/api/app/team'),
        api.get<AppStaffListResponse>('/api/app/staff'),
      ]);
      setItems(teamRes.items);
      setStaffList(staffRes.items.filter((s) => s.active === 1));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaved = async (message: string) => {
    setModal(null);
    toast.success(message);
    await load(true);
  };

  if (loading && !items) {
    return (
      <>
        <PageHeader title="团队账号" description="管理可登录商家后台的账号" />
        <LoadingBlock label="正在加载团队成员…" />
      </>
    );
  }

  if (error && !items) {
    return (
      <>
        <PageHeader title="团队账号" description="管理可登录商家后台的账号" />
        <ErrorBlock message={error} onRetry={() => void load()} />
      </>
    );
  }

  if (!items) return null;

  const staffNameById = new Map(staffList.map((s) => [s.id, `${s.code} · ${s.name?.trim() || '未命名'}`]));

  return (
    <>
      <PageHeader
        title="团队账号"
        description="管理可登录商家后台的账号（店长 / 前台 / 技师）"
        actions={
          <button
            type="button"
            onClick={() => setModal({ mode: 'create' })}
            disabled={readOnly}
            data-testid="team-add-btn"
            title={readOnly ? '只读模式：店铺已停用或到期' : undefined}
            className={btnPrimary}
          >
            <PlusIcon className="h-4 w-4" />
            新增成员
          </button>
        }
      />

      {readOnly ? (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          只读模式：店铺已停用或到期，无法修改团队账号。
        </div>
      ) : null}

      <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs leading-5 text-sky-900">
        店长可管理全部功能与账单；前台可管理技师、状态、分区与店铺信息，但不能修改团队与账单；技师账号在 M1 暂不支持登录商家后台。
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<ShieldIcon className="h-10 w-10" />}
          title="还没有团队成员"
          description="新增前台或店长账号，方便多人协作管理店铺。"
        />
      ) : (
        <Card>
          <ul className="divide-y divide-zinc-100">
            {items.map((user) => {
              const isSelf = user.id === auth?.user.id;
              const displayName = user.name?.trim() || user.email;
              return (
                <li
                  key={user.id}
                  className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-sm font-semibold text-zinc-600">
                      {displayName.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-zinc-900">{displayName}</span>
                        {isSelf ? (
                          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-500">
                            当前账号
                          </span>
                        ) : null}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                            roleBadge[user.role] ?? roleBadge.staff
                          }`}
                        >
                          {ROLE_LABEL[user.role as Role] ?? user.role}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            user.active === 1
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-600'
                          }`}
                        >
                          {user.active === 1 ? '启用中' : '已停用'}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-zinc-500">{user.email}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">
                        创建于 {formatDateTime(user.created_at)}
                        {user.staff_id
                          ? ` · 关联技师：${staffNameById.get(user.staff_id) ?? user.staff_id}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setModal({ mode: 'edit', user })}
                      disabled={readOnly}
                      data-testid="team-edit-btn"
                      title={readOnly ? '只读模式：店铺已停用或到期' : undefined}
                      className={`${btnSecondary} px-2.5 py-1.5 text-xs`}
                    >
                      <EditIcon className="h-3.5 w-3.5" />
                      编辑
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {modal ? (
        <TeamFormModal
          key={modal.mode === 'edit' ? modal.user.id : 'create'}
          mode={modal.mode}
          user={modal.mode === 'edit' ? modal.user : null}
          staffList={staffList}
          currentUserId={auth?.user.id ?? ''}
          onClose={() => setModal(null)}
          onSaved={(msg) => void handleSaved(msg)}
        />
      ) : null}
    </>
  );
}
