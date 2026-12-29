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

export const TENANT_ROUTE_STATUSES = ['active', 'pending', 'failed'] as const;
export type TenantRouteStatus = (typeof TENANT_ROUTE_STATUSES)[number];

export const LEAD_STATUSES = ['new', 'contacted', 'converted', 'lost'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const INVOICE_METHODS = ['bank_transfer', 'duitnow', 'stripe', 'cash'] as const;
export type InvoiceMethod = (typeof INVOICE_METHODS)[number];
export const REMINDER_DAYS = [7, 3, 1] as const;
export const BACKUP_RETENTION_DAYS = 7;
export const VISIT_RETENTION_DAYS = 30;
export const VISIT_TREND_DAYS = 15;
export const VISIT_TOP_STAFF_LIMIT = 10;
export const VISIT_SUMMARY_CACHE_TTL_SECONDS = 60 * 60;
export const LEADS_RATE_LIMIT = 5;
export const LEADS_RATE_WINDOW_SECONDS = 60 * 60;
export const TELEGRAM_BIND_TTL_SECONDS = 600;
export const TELEGRAM_UNBIND_FAILURES = 3;
export const TELEGRAM_BOT_USERNAME_CACHE_TTL_SECONDS = 24 * 60 * 60;

export const SLUG_MIN_LENGTH = 5;
export const SLUG_MAX_LENGTH = 20;
export const TRIAL_DAYS = 14;
export const SIGNUP_RATE_LIMIT = 5;
export const SIGNUP_RATE_WINDOW_SECONDS = 60 * 60;
export const CHECK_SLUG_RATE_LIMIT = 20;
export const CHECK_SLUG_RATE_WINDOW_SECONDS = 60;
export const CAPTCHA_RATE_LIMIT = 20;
export const CAPTCHA_RATE_WINDOW_SECONDS = 60;
export const CAPTCHA_TTL_SECONDS = 300;
export const ADMIN_PAGE_SIZE = 20;
export const ADMIN_AUDIT_PAGE_SIZE = 50;

export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'www',
  'www1',
  'www2',
  'www3',
  'p',
  'photo',
  'pimg',
  'api',
  'admin',
  'app',
  'mail',
  'so',
  'tgdoc',
  'tgall',
  'shop',
  'xinxi',
  'adkill',
  'a',
  'qunguan',
  'sxbot',
  'tzbark',
  'tzntfy',
  'ftp',
  'smtp',
  'imap',
  'pop',
  'ns',
  'ns1',
  'ns2',
  'ns3',
  'mx',
  'cdn',
  'static',
  'assets',
  'media',
  'status',
  'blog',
  'help',
  'support',
  'docs',
  'billing',
  'pay',
  'login',
  'signup',
  'register',
  'dashboard',
  'test',
  'demo',
  'm',
  'wap',
  'web',
  'site',
  'portal',
  'my',
  'account',
  'accounts',
  'auth',
  'oauth',
  'sso',
  'webmail',
  'dns',
  'vpn',
  'ssh',
  'git',
  'ci',
  'cd',
  'build',
  'deploy',
  'staging',
  'stage',
  'prod',
  'production',
  'dev',
  'beta',
  'alpha',
  'preview',
  'sandbox',
  'qa',
  'uat',
  'localhost',
  'internal',
  'system',
  'root',
  'security',
  'abuse',
  'postmaster',
  'noreply',
  'no-reply',
  'email',
  'track',
  'analytics',
  'stats',
  'monitor',
  'metrics',
  'img',
  'image',
  'images',
  'video',
  'videos',
  'file',
  'files',
  'upload',
  'uploads',
  'download',
  'downloads',
  'js',
  'css',
  'fonts',
  'font',
  'favicon',
  'robots',
  'sitemap',
  'manifest',
  'worker',
  'workers',
  'edge',
  'proxy',
  'gateway',
  'router',
  'album',
  'albums',
  'photos',
  'gallery',
  'kl-album',
  'klalbum',
  'welotg',
  'welotelegram',
]);

export const SESSION_COOKIE = 'kl_session';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
export const PBKDF2_ITERATIONS = 100000;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
export const PAGE_SIZE = 20;
export const GRACE_DAYS = 3;
export const LOGIN_RATE_LIMIT = 5;
export const LOGIN_IP_RATE_LIMIT = 30;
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
