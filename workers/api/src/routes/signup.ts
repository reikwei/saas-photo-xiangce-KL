import { Hono } from 'hono';
import {
  CAPTCHA_RATE_LIMIT,
  CAPTCHA_RATE_WINDOW_SECONDS,
  CAPTCHA_TTL_SECONDS,
  CHECK_SLUG_RATE_LIMIT,
  CHECK_SLUG_RATE_WINDOW_SECONDS,
  SIGNUP_RATE_LIMIT,
  SIGNUP_RATE_WINDOW_SECONDS,
  TRIAL_DAYS,
  generateRandomSlug,
  ulid,
  validateSlug,
  type SignupResponse,
  type SlugCheckResponse,
} from '@kl-album/shared';
import type { AppEnv } from '../env';
import { writeAudit } from '../lib/audit';
import { generateCaptchaCode, generateCaptchaId, renderCaptchaSvg } from '../lib/captcha';
import { albumUrl, appBaseUrl, provisionTenantRoute } from '../lib/cf';
import { isProductionEnv } from '../lib/env';
import { sendWelcomeEmail } from '../lib/email';
import { runInBackground } from '../lib/http';
import { hashPassword } from '../lib/password';
import { notifyTelegram } from '../lib/telegram';
import { buildSessionCookie, buildStaffMarkerCookie, createSession, isSecureRequest } from '../lib/session';
import { clientIp, consumeRateLimit } from '../middleware/rateLimit';

export const signupRoutes = new Hono<AppEnv>();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WHATSAPP_RE = /^[1-9]\d{6,14}$/;
const CAPTCHA_ID_RE = /^[a-f0-9]{32}$/;

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const left = enc.encode(a);
  const right = enc.encode(b);
  let diff = left.length ^ right.length;
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i += 1) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

function normalizeWhatsapp(raw: string): string | null {
  const digits = raw.replace(/[\s\-+().]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  if (!WHATSAPP_RE.test(digits)) return null;
  return digits;
}

interface SignupInput {
  shop_name: string;
  contact_name: string;
  whatsapp: string;
  email: string;
  password: string;
  slug: string | null;
}

function validateSignupBody(raw: unknown): {
  fields: Record<string, string>;
  data?: SignupInput;
} {
  const fields: Record<string, string> = {};
  const body = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<
    string,
    unknown
  >;

  const shopNameRaw = body.shop_name;
  let shopName = '';
  if (typeof shopNameRaw !== 'string' || shopNameRaw.trim().length === 0) {
    fields.shop_name = 'required';
  } else {
    shopName = shopNameRaw.trim();
    if (shopName.length > 60) fields.shop_name = 'too_long';
  }

  const contactRaw = body.contact_name;
  let contactName = '';
  if (typeof contactRaw !== 'string' || contactRaw.trim().length === 0) {
    fields.contact_name = 'required';
  } else {
    contactName = contactRaw.trim();
    if (contactName.length > 40) fields.contact_name = 'too_long';
  }

  const whatsappRaw = body.whatsapp;
  let whatsapp = '';
  if (typeof whatsappRaw !== 'string' || whatsappRaw.trim().length === 0) {
    fields.whatsapp = 'required';
  } else {
    const normalized = normalizeWhatsapp(whatsappRaw.trim());
    if (!normalized) fields.whatsapp = 'invalid_whatsapp';
    else whatsapp = normalized;
  }

  const emailRaw = body.email;
  let email = '';
  if (typeof emailRaw !== 'string' || emailRaw.trim().length === 0) {
    fields.email = 'required';
  } else {
    email = emailRaw.trim().toLowerCase();
    if (email.length > 254 || !EMAIL_RE.test(email)) fields.email = 'invalid_email';
  }

  const passwordRaw = body.password;
  let password = '';
  if (typeof passwordRaw !== 'string' || passwordRaw.length === 0) {
    fields.password = 'required';
  } else {
    password = passwordRaw;
    if (password.length < 8) fields.password = 'too_short';
    else if (password.length > 20) fields.password = 'too_long';
    else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) fields.password = 'weak_password';
  }

  let slug: string | null = null;
  const slugRaw = body.slug;
  if (slugRaw !== undefined && slugRaw !== null && slugRaw !== '') {
    if (typeof slugRaw !== 'string') {
      fields.slug = 'invalid_slug';
    } else if (slugRaw.trim().length > 0) {
      const checked = validateSlug(slugRaw);
      if (!checked.ok) fields.slug = checked.reason === 'reserved' ? 'reserved_slug' : 'invalid_slug';
      else slug = checked.slug;
    }
  }

  if (Object.keys(fields).length > 0) return { fields };
  return {
    fields,
    data: { shop_name: shopName, contact_name: contactName, whatsapp, email, password, slug },
  };
}

async function pickAutoSlug(db: D1Database): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const candidate = generateRandomSlug(6);
    const existing = await db
      .prepare('SELECT id FROM tenants WHERE slug = ?')
      .bind(candidate)
      .first<{ id: string }>();
    if (!existing) return candidate;
  }
  for (let i = 0; i < 12; i++) {
    const candidate = generateRandomSlug(8);
    const existing = await db
      .prepare('SELECT id FROM tenants WHERE slug = ?')
      .bind(candidate)
      .first<{ id: string }>();
    if (!existing) return candidate;
  }
  return generateRandomSlug(10);
}

signupRoutes.get('/captcha', async (c) => {
  const rl = await consumeRateLimit(
    c.env.KV,
    `rl:captcha:${clientIp(c)}`,
    CAPTCHA_RATE_LIMIT,
    CAPTCHA_RATE_WINDOW_SECONDS,
  );
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);

  const code = generateCaptchaCode();
  const id = generateCaptchaId();
  await c.env.KV.put(`cap:${id}`, code.toLowerCase(), { expirationTtl: CAPTCHA_TTL_SECONDS });
  const svg = renderCaptchaSvg(code);
  const body: { id: string; svg: string; code?: string } = { id, svg };
  if (!isProductionEnv(c.env, new URL(c.req.url).hostname)) body.code = code;
  c.header('Cache-Control', 'no-store');
  return c.json(body);
});

signupRoutes.get('/check-slug', async (c) => {
  const rl = await consumeRateLimit(
    c.env.KV,
    `rl:check-slug:${clientIp(c)}`,
    CHECK_SLUG_RATE_LIMIT,
    CHECK_SLUG_RATE_WINDOW_SECONDS,
  );
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);

  const raw = c.req.query('slug') ?? '';
  const checked = validateSlug(raw);
  if (!checked.ok) {
    const body: SlugCheckResponse = { available: false, reason: checked.reason };
    return c.json(body);
  }
  const existing = await c.env.DB.prepare('SELECT id FROM tenants WHERE slug = ?')
    .bind(checked.slug)
    .first<{ id: string }>();
  if (existing) {
    const body: SlugCheckResponse = { available: false, reason: 'taken' };
    return c.json(body);
  }
  const body: SlugCheckResponse = { available: true };
  return c.json(body);
});

signupRoutes.post('/', async (c) => {
  const rl = await consumeRateLimit(
    c.env.KV,
    `rl:signup:${clientIp(c)}`,
    SIGNUP_RATE_LIMIT,
    SIGNUP_RATE_WINDOW_SECONDS,
  );
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);

  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return c.json({ error: 'invalid_request' }, 400);
  }

  const validated = validateSignupBody(raw);
  if (!validated.data) {
    return c.json({ error: 'validation_failed', fields: validated.fields }, 400);
  }
  const input = validated.data;

  const bodyObj = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<
    string,
    unknown
  >;
  const captchaId = typeof bodyObj.captcha_id === 'string' ? bodyObj.captcha_id.trim() : '';
  const captchaCode =
    typeof bodyObj.captcha_code === 'string' ? bodyObj.captcha_code.trim().toLowerCase() : '';
  if (!CAPTCHA_ID_RE.test(captchaId)) return c.json({ error: 'captcha_invalid' }, 400);
  const captchaKey = `cap:${captchaId}`;
  let storedCaptcha: string | null = null;
  try {
    storedCaptcha = await c.env.KV.get(captchaKey);
  } catch {
    storedCaptcha = null;
  }
  try {
    await c.env.KV.delete(captchaKey);
  } catch {
    // ignore KV delete failure
  }
  if (!captchaCode || !storedCaptcha || !timingSafeEqual(storedCaptcha, captchaCode)) {
    return c.json({ error: 'captcha_invalid' }, 400);
  }

  const emailTaken = await c.env.DB.prepare('SELECT id FROM users WHERE lower(email) = lower(?)')
    .bind(input.email)
    .first<{ id: string }>();
  if (emailTaken) return c.json({ error: 'email_taken' }, 409);

  let slug: string;
  if (input.slug) {
    const slugTaken = await c.env.DB.prepare('SELECT id FROM tenants WHERE slug = ?')
      .bind(input.slug)
      .first<{ id: string }>();
    if (slugTaken) return c.json({ error: 'slug_taken' }, 409);
    slug = input.slug;
  } else {
    slug = await pickAutoSlug(c.env.DB);
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const trialEndsAt = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const tenantId = `tn_${ulid()}`;
  const userId = `us_${ulid()}`;
  const zoneId = `zn_${ulid()}`;
  const channelSId = `ch_${ulid()}`;
  const channelXId = `ch_${ulid()}`;
  const auditId = `au_${ulid()}`;
  const passwordHash = await hashPassword(input.password);

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO tenants (id, slug, name, plan, status, trial_ends_at, period_ends_at, custom_domain, route_status, route_error)
         VALUES (?, ?, ?, 'pro', 'trial', ?, NULL, NULL, 'pending', NULL)`,
      ).bind(tenantId, slug, input.shop_name, trialEndsAt),
      c.env.DB.prepare(
        `INSERT INTO users (id, tenant_id, email, password_hash, name, role, staff_id, active)
         VALUES (?, ?, ?, ?, ?, 'owner', NULL, 1)`,
      ).bind(userId, tenantId, input.email, passwordHash, input.contact_name),
      c.env.DB.prepare('INSERT INTO zones (id, tenant_id, name, sort) VALUES (?, ?, ?, 0)').bind(
        zoneId,
        tenantId,
        'A区',
      ),
      c.env.DB.prepare(
        `INSERT INTO shop_settings (tenant_id, shop_name, whatsapp, theme, watermark, lang, updated_at)
         VALUES (?, ?, ?, 'dark', 0, 'zh,en', ?)`,
      ).bind(tenantId, input.shop_name, input.whatsapp, nowIso),
      c.env.DB.prepare('INSERT INTO channels (id, tenant_id, code, label) VALUES (?, ?, ?, ?)').bind(
        channelSId,
        tenantId,
        'S',
        'WhatsApp 群',
      ),
      c.env.DB.prepare('INSERT INTO channels (id, tenant_id, code, label) VALUES (?, ?, ?, ?)').bind(
        channelXId,
        tenantId,
        'X',
        '小红书',
      ),
      c.env.DB.prepare(
        'INSERT INTO audit_logs (id, tenant_id, user_id, action, target, detail) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(
        auditId,
        tenantId,
        userId,
        'tenant.signup',
        `tenant:${tenantId}`,
        JSON.stringify({ slug, email: input.email, shop_name: input.shop_name }),
      ),
    ]);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/users\.email/i.test(message)) return c.json({ error: 'email_taken' }, 409);
    if (/tenants\.slug/i.test(message)) return c.json({ error: 'slug_taken' }, 409);
    throw err;
  }

  const token = await createSession(c.env, {
    userId,
    tenantId,
    role: 'owner',
  });
  const secure = isSecureRequest(c.req.url, c.req.header('X-Forwarded-Proto'));
  c.header('Set-Cookie', buildSessionCookie(token, secure));
  c.header(
    'Set-Cookie',
    buildStaffMarkerCookie(c.req.url, secure, c.env.ALBUM_BASE_DOMAIN),
    { append: true },
  );

  const route = await provisionTenantRoute(c.env, { id: tenantId, slug, route_status: 'pending' });

  runInBackground(
    c,
    sendWelcomeEmail(c.env, {
      to: input.email,
      shopName: input.shop_name,
      contactName: input.contact_name,
      slug,
    }),
  );

  const signupNotice = [
    '🎉 新店注册',
    `店名：${input.shop_name}`,
    `相册：${albumUrl(c.env, slug)}`,
    `联系人：${input.contact_name} ${input.whatsapp} ${input.email}`,
    '套餐：pro（14 天试用）',
  ].join('\n');
  runInBackground(c, notifyTelegram(c.env, signupNotice));

  const body: SignupResponse = {
    tenant: {
      id: tenantId,
      slug,
      name: input.shop_name,
      plan: 'pro',
      status: 'trial',
      trial_ends_at: trialEndsAt,
    },
    album_url: albumUrl(c.env, slug),
    admin_url: `${appBaseUrl(c.env)}/app/`,
    route_status: route.route_status,
  };
  return c.json(body, 201);
});
