import { useState, type FormEvent } from 'react';
import { ApiError, api, errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AccountUpdateResponse } from '../types';
import { AlertCircle, ShieldIcon } from './Icons';
import { btnPrimary, Card, inputClass, Spinner } from './UI';
import { mInput } from './MobileUI';

type FieldKey = 'name' | 'email' | 'current_password' | 'new_password' | 'confirm_password';

function issueText(path: string | undefined, message: string | undefined): string {
  switch (message) {
    case 'too_short':
      return '至少 8 位';
    case 'too_long':
      return '内容过长';
    case 'weak_password':
      return '需同时包含字母和数字';
    case 'invalid_email':
    case 'invalid email':
      return '邮箱格式不正确';
    case 'required':
      return '必填';
    default:
      return message || '格式不正确';
  }
}

export function AccountSettingsCard({
  accent = 'emerald',
  allowEmailChange = true,
  mobile = false,
}: {
  accent?: 'emerald' | 'indigo';
  allowEmailChange?: boolean;
  mobile?: boolean;
}) {
  const { auth, updateUser } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(auth?.user.name ?? '');
  const [email, setEmail] = useState(auth?.user.email ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!auth) return null;

  const accentBtn = mobile
    ? accent === 'indigo'
      ? 'inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-base font-semibold text-white shadow-sm transition active:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50'
      : 'inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-base font-semibold text-white shadow-sm transition active:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50'
    : accent === 'indigo'
      ? 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50'
      : btnPrimary;
  const accentIcon =
    accent === 'indigo' ? 'bg-indigo-50 text-indigo-600' : 'bg-emerald-50 text-emerald-600';
  const fieldClass = mobile ? mInput : inputClass;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const errors: Partial<Record<FieldKey, string>> = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const nameChanged = trimmedName !== (auth.user.name ?? '');
    const emailChanged = allowEmailChange && trimmedEmail !== auth.user.email;

    if (nameChanged) {
      if (!trimmedName) errors.name = '名称不能为空';
      else if (trimmedName.length > 40) errors.name = '名称最多 40 个字符';
    }
    if (emailChanged) {
      if (!trimmedEmail) errors.email = '邮箱不能为空';
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) errors.email = '邮箱格式不正确';
    }
    if (!currentPassword) errors.current_password = '请输入当前密码';
    if (newPassword) {
      if (newPassword.length < 8) errors.new_password = '新密码至少 8 位';
      else if (newPassword.length > 200) errors.new_password = '新密码过长';
      else if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
        errors.new_password = '新密码需同时包含字母和数字';
      }
      if (newPassword !== confirmPassword) errors.confirm_password = '两次输入的新密码不一致';
    } else if (confirmPassword) {
      errors.confirm_password = '请填写新密码，或清空确认密码';
    }

    setFieldErrors(errors);
    setGeneralError(null);
    if (Object.keys(errors).length > 0) return;

    const payload: {
      name?: string;
      email?: string;
      current_password: string;
      new_password?: string;
    } = { current_password: currentPassword };
    if (nameChanged) payload.name = trimmedName;
    if (emailChanged) payload.email = trimmedEmail;
    if (newPassword) payload.new_password = newPassword;

    if (!payload.name && !payload.email && !payload.new_password) {
      toast.info('没有修改内容');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.patch<AccountUpdateResponse>('/api/auth/account', payload);
      updateUser(res.user);
      setName(res.user.name ?? '');
      setEmail(res.user.email);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('账号资料已更新');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'wrong_password') {
          setFieldErrors({ current_password: '当前密码不正确' });
          setGeneralError('当前密码不正确，请重新输入');
          return;
        }
        if (err.code === 'email_taken') {
          setFieldErrors({ email: '该邮箱已被其他账号使用' });
          setGeneralError('该邮箱已被使用，请换一个邮箱');
          return;
        }
        if (err.code === 'email_locked') {
          setGeneralError('商家账号的登录邮箱注册后不可修改');
          return;
        }
        if (err.code === 'invalid_request' && err.issues && err.issues.length > 0) {
          const next: Partial<Record<FieldKey, string>> = {};
          for (const issue of err.issues) {
            const key = issue.path as FieldKey | undefined;
            if (key && ['name', 'email', 'current_password', 'new_password'].includes(key)) {
              next[key] = issueText(issue.path, issue.message);
            }
          }
          setFieldErrors(next);
          setGeneralError('提交内容有误，请检查后重试');
          return;
        }
      }
      setGeneralError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className={mobile ? 'p-4' : 'p-4 sm:p-5'} data-testid="account-settings">
      <div className="flex items-center gap-2">
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${accentIcon}`}>
          <ShieldIcon className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">账号设置</h2>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
        {generalError ? (
          <div
            role="alert"
            data-testid="account-error"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{generalError}</span>
          </div>
        ) : null}

        <div className={`grid gap-4 ${mobile ? '' : 'sm:grid-cols-2'}`}>
          <div>
            <label htmlFor="account-name" className="mb-1.5 block text-sm font-medium text-zinc-700">
              名称
            </label>
            <input
              id="account-name"
              data-testid="account-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              autoComplete="name"
              className={fieldClass}
            />
            {fieldErrors.name ? <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p> : null}
          </div>
          <div>
            <label htmlFor="account-email" className="mb-1.5 block text-sm font-medium text-zinc-700">
              邮箱
            </label>
            <input
              id="account-email"
              data-testid="account-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              readOnly={!allowEmailChange}
              disabled={!allowEmailChange}
              className={`${fieldClass} ${allowEmailChange ? '' : 'cursor-not-allowed bg-zinc-50 text-zinc-500'}`}
            />
            {!allowEmailChange ? (
              <p className="mt-1 text-xs text-zinc-400">登录邮箱注册后不可修改</p>
            ) : null}
            {fieldErrors.email ? <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p> : null}
          </div>
          <div>
            <label
              htmlFor="account-current-password"
              className="mb-1.5 block text-sm font-medium text-zinc-700"
            >
              当前密码 <span className="text-red-500">*</span>
            </label>
            <input
              id="account-current-password"
              data-testid="account-current-password"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="修改任何资料都需验证当前密码"
              className={fieldClass}
            />
            {fieldErrors.current_password ? (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.current_password}</p>
            ) : null}
          </div>
          <div>
            <label
              htmlFor="account-new-password"
              className="mb-1.5 block text-sm font-medium text-zinc-700"
            >
              新密码（可选）
            </label>
            <input
              id="account-new-password"
              data-testid="account-new-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="至少 8 位，含字母和数字"
              className={fieldClass}
            />
            {fieldErrors.new_password ? (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.new_password}</p>
            ) : null}
          </div>
          <div>
            <label
              htmlFor="account-confirm-password"
              className="mb-1.5 block text-sm font-medium text-zinc-700"
            >
              确认新密码
            </label>
            <input
              id="account-confirm-password"
              data-testid="account-confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="再次输入新密码"
              className={fieldClass}
            />
            {fieldErrors.confirm_password ? (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.confirm_password}</p>
            ) : null}
          </div>
        </div>

        <div className={`flex items-center ${mobile ? '' : 'justify-end'}`}>
          <button
            type="submit"
            data-testid="account-submit"
            disabled={submitting}
            className={accentBtn}
          >
            {submitting ? <Spinner className="h-4 w-4" /> : null}
            保存账号设置
          </button>
        </div>
      </form>
    </Card>
  );
}
