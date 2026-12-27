import type { Plan } from './types';

export const PLAN_IDS = ['basic', 'pro', 'multi'] as const;

export const PLAN_DEFINITIONS: Record<string, Plan> = {
  basic: {
    id: 'basic',
    name: '基础版',
    price_month: 99,
    price_year: 990,
    staff_max: 15,
    photo_max: 5,
    video_max: 0,
    zone_max: 3,
    custom_domain: 0,
    staff_portal: 0,
    languages: 'zh,en',
  },
  pro: {
    id: 'pro',
    name: '专业版',
    price_month: 199,
    price_year: 1990,
    staff_max: 40,
    photo_max: 10,
    video_max: 3,
    zone_max: 8,
    custom_domain: 1,
    staff_portal: 1,
    languages: 'zh,en',
  },
  multi: {
    id: 'multi',
    name: '多门店',
    price_month: 399,
    price_year: 3990,
    staff_max: 100,
    photo_max: 10,
    video_max: 5,
    zone_max: 999,
    custom_domain: 1,
    staff_portal: 1,
    languages: 'zh,en,ms',
  },
};

export function getPlanDefinition(id: string | null | undefined): Plan {
  if (id && PLAN_DEFINITIONS[id]) return PLAN_DEFINITIONS[id];
  return PLAN_DEFINITIONS.basic;
}
