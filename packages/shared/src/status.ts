import { GRACE_DAYS, type StaffStatus } from './constants';

export function parseDbTime(value: string | null | undefined): number {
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
    const end = parseDbTime(staff.end_time);
    if (Number.isFinite(end) && now >= end) return 'free';
  }
  return staff.status;
}

export function effectiveEndTime(
  staff: { status: StaffStatus; end_time?: string | null },
  now: number = Date.now(),
): string | null {
  return effectiveStatus(staff, now) === 'busy' ? (staff.end_time ?? null) : null;
}

export function isTenantSuspended(
  tenant: { status: string; trial_ends_at?: string | null; period_ends_at?: string | null },
  now: number = Date.now(),
): boolean {
  if (tenant.status === 'suspended' || tenant.status === 'cancelled') return true;
  const expiryRaw =
    tenant.status === 'trial' ? (tenant.trial_ends_at ?? tenant.period_ends_at) : tenant.period_ends_at;
  if (!expiryRaw) return false;
  const expiry = parseDbTime(expiryRaw);
  if (!Number.isFinite(expiry)) return false;
  return now > expiry + GRACE_DAYS * 24 * 60 * 60 * 1000;
}
