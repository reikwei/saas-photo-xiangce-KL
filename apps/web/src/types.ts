export type Role = 'platform' | 'owner' | 'frontdesk' | 'staff';
export type TenantStatus = 'trial' | 'active' | 'suspended' | 'cancelled';
export type TenantRouteStatus = 'active' | 'pending' | 'failed';
export type LeadStatus = 'new' | 'contacted' | 'converted' | 'lost';
export type StaffStatus = 'free' | 'busy' | 'wait' | 'off';
export type MediaType = 'image' | 'video';
export type InvoiceStatus = 'unpaid' | 'paid' | 'void';

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  tenant_id: string | null;
  staff_id: string | null;
}

export interface LoginTenant {
  id: string;
  slug: string;
  name: string;
  plan: string;
  status: TenantStatus;
  trial_ends_at: string | null;
  period_ends_at: string | null;
}

export interface Plan {
  id: string;
  name: string;
  price_month: number;
  price_year: number;
  staff_max: number;
  photo_max: number;
  video_max: number;
  zone_max: number;
  custom_domain: number;
  staff_portal: number;
  languages: string;
  store_max: number;
}

export interface AuthResponse {
  user: SessionUser;
  tenant: LoginTenant | null;
  plan: Plan | null;
  impersonated?: boolean;
  impersonated_by?: string | null;
}

export interface MediaItem {
  id: string;
  type: MediaType;
  url: string;
  sort: number;
}

export interface AppStaffItem {
  id: string;
  code: string;
  name: string | null;
  zone_id: string | null;
  zone_name: string | null;
  bio: string | null;
  status: StaffStatus;
  end_time: string | null;
  outcall: number;
  sort: number;
  active: number;
  created_at: string;
  media: MediaItem[];
}

export interface Quota {
  staff_max: number;
  staff_count: number;
  photo_max: number;
  video_max: number;
  zone_max: number;
  zone_count: number;
}

export interface AppStaffListResponse {
  items: AppStaffItem[];
  total: number;
  quota: Quota;
}

export interface AppZoneItem {
  id: string;
  name: string;
  sort: number;
  staff_count: number;
}

export interface AppZoneListResponse {
  items: AppZoneItem[];
  quota: {
    zone_max: number;
    zone_count: number;
  };
}

export interface AppTeamUser {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  active: number;
  staff_id: string | null;
  created_at: string;
}

export interface Invoice {
  id: string;
  tenant_id: string;
  plan_id: string;
  cycle: string;
  amount: number;
  period_start: string;
  period_end: string;
  status: InvoiceStatus;
  method: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface AppBillingResponse {
  plan: Plan;
  tenant: Pick<LoginTenant, 'plan' | 'status' | 'trial_ends_at' | 'period_ends_at'>;
  invoices: Invoice[];
  plans: Plan[];
}

export interface AppVisitsDay {
  date: string;
  home_view: number;
  detail_view: number;
  uv: number;
}

export interface AppVisitsTopStaff {
  staff_id: string;
  code: string;
  name: string | null;
  views: number;
}

export interface AppVisitsResponse {
  today: AppVisitsDay;
  total: {
    home_view: number;
    detail_view: number;
    all: number;
  };
  trend: AppVisitsDay[];
  top_staff: AppVisitsTopStaff[];
  updated_at: string;
}

export interface ShopSettings {
  tenant_id: string;
  shop_name: string;
  address: string | null;
  map_url: string | null;
  whatsapp: string | null;
  telegram: string | null;
  wechat: string | null;
  qq: string | null;
  hours: string | null;
  theme: string;
  watermark: number;
  watermark_text: string | null;
  gate_password: string;
  lang: string;
  area: string | null;
  listed: number;
  cover_media_id: string | null;
  updated_at: string | null;
}

export interface ShopTenant {
  id: string;
  slug: string;
  name: string;
  plan: string;
  status: TenantStatus;
  trial_ends_at: string | null;
  period_ends_at: string | null;
  custom_domain: string | null;
  created_at: string;
}

export interface AppShopResponse {
  shop: ShopSettings;
  tenant: ShopTenant;
}

export interface PublicTgallGateResponse {
  locked: boolean;
  lock_seconds: number;
}

export interface PublicTgallShop {
  name: string;
  slug: string;
  area: string | null;
  on_duty: number;
  thumbnails: string[];
  album_url: string;
}

export interface PublicTgallResponse {
  shops: PublicTgallShop[];
  areas: string[];
}

export interface SlugCheckResponse {
  available: boolean;
  reason?: 'invalid' | 'reserved' | 'taken';
}

export interface CaptchaResponse {
  id: string;
  svg: string;
  code?: string;
}

export interface SignupResponse {
  tenant: {
    id: string;
    slug: string;
    name: string;
    plan: string;
    status: TenantStatus;
    trial_ends_at: string | null;
  };
  album_url: string;
  admin_url: string;
  route_status: TenantRouteStatus;
}

export interface AdminStatsResponse {
  tenants_total: number;
  trial: number;
  active: number;
  suspended: number;
  cancelled: number;
  expiring_30d: number;
  mrr: number;
  leads_new: number;
  recent_signups: Array<{ id: string; slug: string; name: string; created_at: string }>;
}

export interface AdminTenantListItem {
  id: string;
  slug: string;
  name: string;
  plan: string;
  status: TenantStatus;
  trial_ends_at: string | null;
  period_ends_at: string | null;
  created_at: string;
  staff_count: number;
  owner_email: string | null;
  route_status: TenantRouteStatus;
  route_error: string | null;
}

export interface AdminTenantListResponse {
  items: AdminTenantListItem[];
  page: number;
  page_size: number;
  total: number;
}

export interface AdminTenant extends ShopTenant {
  route_status: TenantRouteStatus;
  route_error: string | null;
  custom_hostname_id: string | null;
  custom_hostname_status: string | null;
}

export interface AdminAuditItem {
  id: string;
  tenant_id: string | null;
  tenant_name?: string | null;
  user_id: string | null;
  user_email?: string | null;
  action: string;
  target: string | null;
  detail: string | null;
  created_at: string;
}

export type AdminShopSettings = Omit<ShopSettings, 'gate_password'> & {
  gate_password_set: boolean;
};

export interface AdminTenantDetailResponse {
  tenant: AdminTenant;
  plan: Plan;
  shop: AdminShopSettings;
  owner: { id: string; email: string; name: string | null } | null;
  users: AppTeamUser[];
  counts: { staff: number; media: number; zones: number };
  invoices: Invoice[];
  audit: AdminAuditItem[];
}

export interface AdminAuditListResponse {
  items: AdminAuditItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface Lead {
  id: string;
  shop_name: string;
  contact: string;
  phone: string | null;
  email: string | null;
  message: string | null;
  status: string;
  created_at: string;
}

export interface AdminLeadListResponse {
  items: Lead[];
  total: number;
  page: number;
  page_size: number;
  new_count: number;
}

export interface AdminNewLeadsCountResponse {
  new_count: number;
}

export interface AdminPlanListResponse {
  items: Plan[];
}

export interface AdminBasicAuthConfig {
  enabled: boolean;
  username: string;
  has_password: boolean;
  enforced: boolean;
}

export interface AdminTgallConfig {
  enabled: boolean;
  has_password: boolean;
}

export interface AdminTelegramChannelConfig {
  channel_id: string;
}

export interface AdminSystemConfigResponse {
  basic_auth: AdminBasicAuthConfig;
  tgall: AdminTgallConfig;
  telegram_channel: AdminTelegramChannelConfig;
}

export interface ImpersonateResponse {
  ok: true;
  redirect: string;
}

export interface ProvisionRouteResponse {
  route_status: TenantRouteStatus;
  route_error?: string;
}

export interface TelegramBinding {
  chat_id: string;
  username: string | null;
  first_name: string | null;
  status: string;
  fail_count: number;
  last_error: string | null;
  created_at: string;
  last_ok_at: string | null;
  unbound_at: string | null;
}

export interface TelegramWebhook {
  url: string;
  pending_update_count: number;
  last_error_message?: string | null;
}

export interface AdminTelegramResponse {
  configured: boolean;
  webhook: TelegramWebhook | null;
  chats: TelegramBinding[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  subscribe_code: string;
}

export interface TelegramSetupResponse {
  ok: boolean;
  url: string;
  description: string;
}

export interface TelegramTestResponse {
  sent: number;
}

export interface TelegramActionResponse {
  ok: boolean;
  description: string;
}

export interface AdminInvoiceListItem {
  id: string;
  tenant_id: string;
  tenant_name: string | null;
  tenant_slug: string | null;
  plan_id: string;
  cycle: string;
  amount: number;
  period_start: string;
  period_end: string;
  status: InvoiceStatus;
  method: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface AdminInvoiceListResponse {
  items: AdminInvoiceListItem[];
  total: number;
  page: number;
  page_size: number;
  unpaid_count: number;
}

export interface AdminUnpaidCountResponse {
  unpaid_count: number;
}

export interface AdminInvoiceMarkPaidResponse {
  invoice: Invoice;
  tenant: AdminTenant;
}

export interface AdminInvoiceVoidResponse {
  invoice: Invoice;
}

export interface AdminDomainBindResponse {
  ok: boolean;
  manual_required?: boolean;
  error?: string;
  guidance?: string;
  tenant?: AdminTenant;
  custom_domain?: string | null;
  custom_hostname_id?: string | null;
  custom_hostname_status?: string | null;
}

export interface AdminDomainStatusResponse {
  custom_domain: string | null;
  custom_hostname_status: string | null;
  ssl_status?: string | null;
  verification?: unknown;
}

export interface AdminDomainRemoveResponse {
  ok: true;
  tenant: AdminTenant;
}

export interface AppDomainResponse {
  allowed: boolean;
  custom_domain: string | null;
  custom_hostname_status: string | null;
  ssl_status?: string | null;
  verification?: unknown;
  cname_target: string;
  guidance?: string;
}

export interface AppDomainBindResponse {
  ok: boolean;
  manual_required?: boolean;
  error?: string;
  guidance?: string;
  custom_domain?: string | null;
  custom_hostname_id?: string | null;
  custom_hostname_status?: string | null;
  cname_target?: string;
  verification?: unknown;
}

export interface AppDomainRemoveResponse {
  ok: true;
  custom_domain: null;
  custom_hostname_status: null;
}

export interface AppTelegramResponse {
  configured: boolean;
  bot_username: string | null;
  bindings: TelegramBinding[];
}

export interface AppTelegramBindLinkResponse {
  url: string;
  expires_in: number;
}

export interface AppTelegramBindResponse {
  ok: true;
  binding: TelegramBinding;
}

export interface AppTelegramTestResponse {
  sent: number;
}

export interface AccountUpdateResponse {
  user: SessionUser;
}

export interface LeadCreateResponse {
  ok: true;
}
