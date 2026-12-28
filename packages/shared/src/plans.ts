import type { Plan } from './types';

export const PLAN_IDS = ['basic', 'pro', 'premium'] as const;

export const PLAN_DEFINITIONS: Record<string, Plan> = {
  basic: {
    id: 'basic',
    name: '基础版',
    price_month: 20,
    price_year: 200,
    staff_max: 10,
    photo_max: 3,
    video_max: 0,
    zone_max: 1,
    custom_domain: 0,
    staff_portal: 0,
    languages: 'en',
    store_max: 1,
  },
  pro: {
    id: 'pro',
    name: '专业版',
    price_month: 50,
    price_year: 500,
    staff_max: 30,
    photo_max: 5,
    video_max: 2,
    zone_max: 5,
    custom_domain: 0,
    staff_portal: 0,
    languages: 'zh,en',
    store_max: 1,
  },
  premium: {
    id: 'premium',
    name: '旗舰版',
    price_month: 99,
    price_year: 990,
    staff_max: 100,
    photo_max: 10,
    video_max: 5,
    zone_max: 10,
    custom_domain: 1,
    staff_portal: 0,
    languages: 'zh,en,ms',
    store_max: 3,
  },
};

export function getPlanDefinition(id: string | null | undefined): Plan {
  if (id && PLAN_DEFINITIONS[id]) return PLAN_DEFINITIONS[id];
  return PLAN_DEFINITIONS.basic;
}
