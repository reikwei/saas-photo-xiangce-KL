import type { LoginTenant, Role, StaffStatus, TenantRouteStatus, TenantStatus } from '../types';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const GRACE_DAYS = 3;

export function parseTime(value: string | null | undefined): number {
  if (!value) return NaN;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(trimmed)) {
    return Date.parse(`${trimmed.replace(' ', 'T')}Z`);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(trimmed)) {
    return Date.parse(`${trimmed}Z`);
  }
  return Date.parse(trimmed);
}

export function effectiveStatus(
  staff: { status: StaffStatus; end_time?: string | null },
  now: number = Date.now(),
): StaffStatus {
  if (staff.status === 'busy' && staff.end_time) {
    const end = parseTime(staff.end_time);
    if (Number.isFinite(end) && now >= end) return 'free';
  }
  return staff.status;
}

export function remainingMinutes(endTime: string | null | undefined, now: number = Date.now()): number | null {
  if (!endTime) return null;
  const end = parseTime(endTime);
  if (!Number.isFinite(end)) return null;
  const diff = end - now;
  if (diff <= 0) return 0;
  return Math.ceil(diff / 60000);
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateTime(value: string | null | undefined): string {
  const t = parseTime(value);
  if (!Number.isFinite(t)) return '—';
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDate(value: string | null | undefined): string {
  const t = parseTime(value);
  if (!Number.isFinite(t)) return '—';
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDateCn(value: string | null | undefined): string {
  const t = parseTime(value);
  if (!Number.isFinite(t)) return '—';
  const d = new Date(t);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

export function daysUntil(value: string | null | undefined, now: number = Date.now()): number | null {
  const t = parseTime(value);
  if (!Number.isFinite(t)) return null;
  return Math.ceil((t - now) / DAY_MS);
}

export function isTenantSuspended(
  tenant: Pick<LoginTenant, 'status' | 'trial_ends_at' | 'period_ends_at'> | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!tenant) return false;
  if (tenant.status === 'suspended' || tenant.status === 'cancelled') return true;
  const expiryRaw =
    tenant.status === 'trial' ? (tenant.trial_ends_at ?? tenant.period_ends_at) : tenant.period_ends_at;
  if (!expiryRaw) return false;
  const expiry = parseTime(expiryRaw);
  if (!Number.isFinite(expiry)) return false;
  return now > expiry + GRACE_DAYS * DAY_MS;
}

export function formatMoney(amount: number): string {
  return `${Number(amount).toLocaleString('en-US')} USDT`;
}

export const STAFF_STATUS_LABEL: Record<StaffStatus, string> = {
  free: '空闲',
  busy: '上钟',
  wait: '等待',
  off: '休息',
};

export const ROLE_LABEL: Record<Role, string> = {
  platform: '平台管理员',
  owner: '店长',
  frontdesk: '前台',
  staff: '技师',
};

export const PLAN_NAMES: Record<string, string> = {
  basic: '基础版',
  pro: '专业版',
  premium: '旗舰版',
};

export const TENANT_STATUS_LABEL: Record<TenantStatus, string> = {
  trial: '试用中',
  active: '生效中',
  suspended: '已停用',
  cancelled: '已取消',
};

export const INVOICE_STATUS_LABEL: Record<string, string> = {
  unpaid: '未付',
  paid: '已付',
  void: '作废',
};

export const CYCLE_LABEL: Record<string, string> = {
  month: '月付',
  year: '年付',
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  bank_transfer: '银行转账',
  duitnow: 'DuitNow',
  stripe: 'Stripe',
  cash: '现金',
};

export const ROUTE_STATUS_LABEL: Record<TenantRouteStatus, string> = {
  active: '已开通',
  pending: '待开通',
  failed: '开通失败',
};

export const LEAD_STATUS_LABEL: Record<string, string> = {
  new: '新线索',
  contacted: '已联系',
  converted: '已转化',
  lost: '已流失',
};

export const AUDIT_ACTION_LABEL: Record<string, string> = {
  'tenant.signup': '租户注册',
  'tenant.update': '更新租户',
  'tenant.suspend': '停用租户',
  'tenant.resume': '恢复租户',
  'tenant.extend_trial': '延长试用',
  'tenant.impersonate': '代登录',
  'tenant.exit_impersonate': '返回管理后台',
  'tenant.provision_route': '开通路由',
  'tenant.domain': '绑定自定义域名',
  'tenant.domain_remove': '移除自定义域名',
  'plan.update': '更新套餐',
  'lead.update': '更新线索',
  'invoice.mark_paid': '标记发票已付',
  'invoice.void': '作废发票',
  'user.account_update': '修改账号资料',
  'reminder.sent': '发送到期提醒',
  'tenant.auto_suspend': '自动停用租户',
  'system.backup': '每日备份',
  'telegram.setup': '设置 Webhook',
  'telegram.test': '发送测试消息',
  'telegram.chat_delete': '删除订阅 chat',
  'system_config.update': '更新系统配置',
};

export function toDateTimeInput(value: string | null | undefined): string {
  if (!value) return '';
  const t = parseTime(value);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDateTimeInput(value: string): string | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  if (!Number.isFinite(t)) return null;
  return new Date(t).toISOString();
}

export function todayLabel(now: number = Date.now()): string {
  const d = new Date(now);
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${weekdays[d.getDay()]}`;
}
