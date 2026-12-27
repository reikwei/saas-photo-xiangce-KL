export const ROLES = ['platform', 'owner', 'frontdesk', 'staff'] as const;
export type Role = (typeof ROLES)[number];

export const TENANT_STATUSES = ['trial', 'active', 'suspended', 'cancelled'] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

export const STAFF_STATUSES = ['free', 'busy', 'wait', 'off'] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number];

export const MEDIA_TYPES = ['image', 'video'] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export const INVOICE_STATUSES = ['unpaid', 'paid', 'void'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const SESSION_COOKIE = 'kl_session';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
export const PBKDF2_ITERATIONS = 100000;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
export const PAGE_SIZE = 20;
export const GRACE_DAYS = 3;
export const LOGIN_RATE_LIMIT = 5;
export const LOGIN_RATE_WINDOW_SECONDS = 60;
export const STATUS_CACHE_SECONDS = 12;

export const IMAGE_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const VIDEO_MIME_EXT: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};
