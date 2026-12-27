import { fmt, type Dict } from './i18n';
import type { StaffStatus } from './types';

export interface DisplayStatus {
  status: 'free' | 'busy' | 'wait';
  minutes: number | null;
}

function parseTime(value: string): number {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(trimmed)) {
    return Date.parse(`${trimmed.replace(' ', 'T')}Z`);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(trimmed)) {
    return Date.parse(`${trimmed}Z`);
  }
  return Date.parse(trimmed);
}

export function getDisplayStatus(
  item: { status: StaffStatus; end_time: string | null },
  now: number,
): DisplayStatus {
  if (item.status === 'busy') {
    if (item.end_time) {
      const end = parseTime(item.end_time);
      if (Number.isFinite(end)) {
        const diff = end - now;
        if (diff <= 0) return { status: 'free', minutes: null };
        return { status: 'busy', minutes: Math.max(1, Math.ceil(diff / 60000)) };
      }
    }
    return { status: 'busy', minutes: null };
  }
  if (item.status === 'wait') return { status: 'wait', minutes: null };
  return { status: 'free', minutes: null };
}

export function statusText(dict: Dict, ds: DisplayStatus): string {
  if (ds.status === 'busy') {
    return ds.minutes != null
      ? `${dict.busy} · ${fmt(dict.minutesShort, { n: ds.minutes })}`
      : dict.busy;
  }
  if (ds.status === 'wait') return dict.wait;
  return dict.free;
}

export function gradientFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const hue = hash % 360;
  const hue2 = (hue + 48) % 360;
  return `linear-gradient(155deg, hsl(${hue} 44% 34%), hsl(${hue2} 52% 17%))`;
}
