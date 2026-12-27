import { z } from 'zod';
import { STAFF_STATUSES } from './constants';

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
  map_url: z.string().trim().max(500).nullable().optional(),
  whatsapp: z
    .string()
    .trim()
    .regex(/^60\d{6,12}$/, 'invalid_whatsapp')
    .nullable()
    .optional(),
  hours: z.string().trim().max(100).nullable().optional(),
  theme: z.enum(['dark', 'light']).optional(),
  watermark: boolInt.optional(),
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
  password: z.string().min(8).max(200),
  role: z.enum(['owner', 'frontdesk', 'staff']),
  staff_id: z.string().trim().min(1).max(64).nullable().optional(),
});

export const teamUpdateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  password: z.string().min(8).max(200).optional(),
  active: boolInt.optional(),
  role: z.enum(['owner', 'frontdesk', 'staff']).optional(),
  staff_id: z.string().trim().min(1).max(64).nullable().optional(),
});

export const reportSchema = z.object({
  reason: z.string().trim().min(1).max(200),
  detail: z.string().trim().max(1000).optional(),
  staff_id: z.string().trim().max(64).optional(),
});

export const trackSchema = z.object({
  event: z.string().trim().min(1).max(50),
  chan: z.string().trim().max(20).optional(),
});

export const renewSchema = z.object({
  cycle: z.enum(['month', 'year']),
});
