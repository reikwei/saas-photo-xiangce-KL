import { z } from 'zod';
import { INVOICE_METHODS, LEAD_STATUSES, STAFF_STATUSES, TENANT_STATUSES } from './constants';

const boolInt = z
  .union([z.boolean(), z.number().int().min(0).max(1)])
  .transform((v) => (v ? 1 : 0));

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'invalid_email');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
});

export const staffCreateSchema = z.object({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().max(60).nullable().optional(),
  zone_id: z.string().trim().min(1).max(64).nullable().optional(),
  bio: z.string().trim().max(1000).nullable().optional(),
  outcall: boolInt.optional(),
  sort: z.number().int().min(0).max(100000).optional(),
  active: boolInt.optional(),
});

export const staffUpdateSchema = staffCreateSchema.partial();

export const staffStatusSchema = z.object({
  status: z.enum(STAFF_STATUSES),
  minutes: z.number().int().min(1).max(600).optional(),
  add_minutes: z.number().int().min(1).max(600).optional(),
});

export const shopUpdateSchema = z.object({
  shop_name: z.string().trim().min(1).max(100).optional(),
  address: z.string().trim().max(300).nullable().optional(),
  map_url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === '' || /^https?:\/\/[^\s]+$/i.test(v), 'invalid_map_url')
    .nullable()
    .optional(),
  whatsapp: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s\-+().]/g, ''))
    .refine((v) => /^[1-9]\d{6,14}$/.test(v), 'invalid_whatsapp')
    .nullable()
    .optional(),
  telegram: z
    .string()
    .trim()
    .regex(/^(@?[A-Za-z][A-Za-z0-9_]{4,31})?$/, 'invalid_telegram')
    .nullable()
    .optional(),
  wechat: z
    .string()
    .trim()
    .max(64, 'invalid_wechat')
    .nullable()
    .optional(),
  qq: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[1-9][0-9]{4,10}$/.test(v), 'invalid_qq')
    .nullable()
    .optional(),
  hours: z.string().trim().max(100).nullable().optional(),
  theme: z.enum(['dark', 'light']).optional(),
  watermark: boolInt.optional(),
  watermark_text: z.string().trim().max(16, 'invalid_watermark_text').nullable().optional(),
  gate_password: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'invalid_gate_password')
    .optional(),
  area: z.string().trim().max(30, 'invalid_area').nullable().optional(),
  listed: boolInt.optional(),
  cover_media_id: z.string().trim().max(64, 'invalid_cover_media').nullable().optional(),
  lang: z
    .string()
    .trim()
    .regex(/^(zh|en|ms)(,(zh|en|ms))*$/, 'invalid_lang')
    .optional(),
});

export const zoneCreateSchema = z.object({
  name: z.string().trim().min(1).max(30),
  sort: z.number().int().min(0).max(100000).optional(),
});

export const zoneUpdateSchema = zoneCreateSchema.partial();

export const teamCreateSchema = z.object({
  email: emailSchema,
  name: z.string().trim().min(1).max(60),
  password: z.string().min(8).max(20),
  role: z.enum(['owner', 'frontdesk', 'staff']),
  staff_id: z.string().trim().min(1).max(64).nullable().optional(),
});

export const teamUpdateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  password: z.string().min(8).max(20).optional(),
  active: boolInt.optional(),
  role: z.enum(['owner', 'frontdesk', 'staff']).optional(),
  staff_id: z.string().trim().min(1).max(64).nullable().optional(),
});

export const reportSchema = z.object({
  reason: z.string().trim().min(1).max(200),
  detail: z.string().trim().min(1).max(1000),
  contact: z.string().trim().min(1).max(100),
  staff_id: z.string().trim().max(64).optional(),
});

export const trackSchema = z.object({
  event: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[A-Za-z0-9_.-]+$/, 'invalid_event'),
  chan: z
    .string()
    .trim()
    .max(64)
    .regex(/^[A-Za-z0-9_.-]*$/, 'invalid_chan')
    .optional(),
});

const visitParamSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_.-]{1,64}$/, 'invalid_param');

export const visitSchema = z.object({
  event: z.enum(['home_view', 'detail_view']),
  staff_id: z.string().trim().max(64).optional(),
  chan: visitParamSchema.optional(),
  sid: visitParamSchema.optional(),
});

export const renewSchema = z.object({
  cycle: z.enum(['month', 'year']),
});

export const adminTenantUpdateSchema = z.object({
  plan: z.string().trim().min(1).max(40).optional(),
  status: z.enum(TENANT_STATUSES).optional(),
  trial_ends_at: z.string().trim().nullable().optional(),
  period_ends_at: z.string().trim().nullable().optional(),
  name: z.string().trim().min(1).max(60).optional(),
  custom_domain: z.string().trim().toLowerCase().nullable().optional(),
});

export const extendTrialSchema = z.object({
  days: z.number().int().min(1).max(90),
});

export const adminPlanUpdateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  price_month: z.number().int().min(0).max(1000000).optional(),
  price_year: z.number().int().min(0).max(10000000).optional(),
  staff_max: z.number().int().min(0).max(100000).optional(),
  photo_max: z.number().int().min(0).max(1000).optional(),
  video_max: z.number().int().min(0).max(1000).optional(),
  zone_max: z.number().int().min(0).max(100000).optional(),
  custom_domain: boolInt.optional(),
  staff_portal: boolInt.optional(),
  store_max: z.number().int().min(1).max(99).optional(),
  languages: z
    .string()
    .trim()
    .regex(/^(zh|en|ms)(,(zh|en|ms))*$/, 'invalid_lang')
    .optional(),
});

export const leadUpdateSchema = z.object({
  status: z.enum(LEAD_STATUSES),
});

export const domainSchema = z.object({
  custom_domain: z.string().trim().toLowerCase().min(4).max(253),
});

export const invoiceMarkPaidSchema = z.object({
  method: z.enum(INVOICE_METHODS).optional(),
});

const optionalTrimmed = (max: number) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(max).optional(),
  );

export const leadCreateSchema = z.object({
  shop_name: z.string().trim().min(1).max(100),
  contact: z.string().trim().min(1).max(100),
  phone: optionalTrimmed(40),
  email: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'invalid_email')
      .optional(),
  ),
  message: optionalTrimmed(1000),
});

export const appTelegramBindSchema = z.object({
  chat_id: z
    .union([z.string(), z.number()])
    .transform((value) => String(value).trim())
    .refine((value) => /^\d{1,20}$/.test(value), 'invalid_chat_id'),
});

export const adminSystemConfigUpdateSchema = z.object({
  enabled: z.boolean().optional(),
  username: z.string().trim().max(64).optional(),
  password: z.string().max(200).optional(),
  tgall_enabled: z.boolean().optional(),
  tgall_password: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'invalid_tgall_password')
    .optional(),
  tg_channel_id: z.string().trim().max(64).optional(),
});

export const accountUpdateSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  email: emailSchema.optional(),
  current_password: z.string().min(1).max(200),
  new_password: z
    .string()
    .min(8, 'too_short')
    .max(200, 'too_long')
    .regex(/^(?=.*[A-Za-z])(?=.*\d)/, 'weak_password')
    .optional(),
});
