import type {
  InvoiceStatus,
  LeadStatus,
  MediaType,
  Role,
  StaffStatus,
  TenantRouteStatus,
  TenantStatus,
} from './constants';

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  plan: string;
  status: TenantStatus;
  trial_ends_at: string | null;
  period_ends_at: string | null;
  custom_domain: string | null;
  custom_hostname_id: string | null;
  custom_hostname_status: string | null;
  route_status: TenantRouteStatus;
  route_error: string | null;
  created_at: string;
}

export interface User {
  id: string;
  tenant_id: string | null;
  email: string;
  password_hash: string;
  name: string | null;
  role: Role;
  staff_id: string | null;
  active: number;
  created_at: string;
}

export type PublicUser = Omit<User, 'password_hash'>;

export interface Zone {
  id: string;
  tenant_id: string;
  name: string;
  sort: number;
}

export interface Staff {
  id: string;
  tenant_id: string;
  code: string;
  name: string | null;
  zone_id: string | null;
  bio: string | null;
  status: StaffStatus;
  end_time: string | null;
  outcall: number;
  sort: number;
  active: number;
  created_at: string;
}

export interface Media {
  id: string;
  tenant_id: string;
  staff_id: string;
  r2_key: string;
  type: MediaType;
  sort: number;
  created_at: string;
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

// 总控侧店铺信息：不下发相册访问密码（gate_password）明文
export type AdminShopSettings = Omit<ShopSettings, 'gate_password'> & {
  gate_password_set: boolean;
};

export interface Channel {
  id: string;
  tenant_id: string;
  code: string;
  label: string;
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

export interface AuditLog {
  id: string;
  tenant_id: string | null;
  user_id: string | null;
  action: string;
  target: string | null;
  detail: string | null;
  created_at: string;
}

export interface MediaItem {
  id: string;
  type: MediaType;
  url: string;
  sort: number;
}

export interface PublicShop {
  name: string;
  slug: string;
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
  lang: string;
  area: string | null;
  listed: number;
}

export interface PublicZone {
  id: string;
  name: string;
  sort: number;
  staff_count: number;
}

export interface PublicPlan {
  id: string;
  languages: string;
  photo_max: number;
  video_max: number;
}

export interface PublicShopResponse {
  shop: PublicShop;
  zones: PublicZone[];
  has_outcall: boolean;
  plan: PublicPlan;
  status: TenantStatus;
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

export interface PublicStaffItem {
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
  media: MediaItem[];
}

export interface PublicStaffListResponse {
  items: PublicStaffItem[];
  page: number;
  page_size: number;
  total: number;
  has_more: boolean;
}

export interface PublicStatusItem {
  id: string;
  status: StaffStatus;
  end_time: string | null;
}

export interface PublicStatusResponse {
  items: PublicStatusItem[];
  ts: number;
}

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

export interface AuthResponse {
  user: SessionUser;
  tenant: LoginTenant | null;
  plan: Plan | null;
  impersonated: boolean;
  impersonated_by?: string | null;
}

export interface SlugCheckResponse {
  available: boolean;
  reason?: 'invalid' | 'reserved' | 'taken';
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

export interface AdminTenantDetailResponse {
  tenant: Tenant;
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

export interface TelegramChat {
  chat_id: string;
  username: string | null;
  first_name: string | null;
  created_at: string;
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

export interface TelegramWebhookInfo {
  url: string;
  pending_update_count: number;
  last_error_message?: string;
}

export interface AdminTelegramResponse {
  configured: boolean;
  webhook: TelegramWebhookInfo | null;
  chats: TelegramBinding[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  subscribe_code: string;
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
  tenant: Tenant;
}

export interface AdminInvoiceVoidResponse {
  invoice: Invoice;
}

export interface AdminDomainBindResponse {
  ok: boolean;
  manual_required?: boolean;
  error?: string;
  guidance?: string;
  tenant?: Tenant;
  custom_domain?: string | null;
  custom_hostname_id?: string | null;
  custom_hostname_status?: string | null;
  verification?: unknown;
}

export interface AdminDomainStatusResponse {
  custom_domain: string | null;
  custom_hostname_status: string | null;
  ssl_status?: string | null;
  verification?: unknown;
}

export interface AdminDomainRemoveResponse {
  ok: true;
  tenant: Tenant;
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

export interface PublicResolveResponse {
  slug: string;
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

export interface LeadCreateResponse {
  ok: true;
}

export interface AccountUpdateResponse {
  user: SessionUser;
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

export interface Quota {
  staff_max: number;
  staff_count: number;
  photo_max: number;
  video_max: number;
  zone_max: number;
  zone_count: number;
}

export interface AppStaffItem extends PublicStaffItem {
  active: number;
  created_at: string;
}

export interface AppStaffListResponse {
  items: AppStaffItem[];
  total: number;
  quota: Quota;
}

export interface AppZoneItem extends PublicZone {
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

export interface AppBillingResponse {
  plan: Plan;
  tenant: Pick<Tenant, 'plan' | 'status' | 'trial_ends_at' | 'period_ends_at'>;
  invoices: Invoice[];
  plans: Plan[];
}

export type VisitEvent = 'home_view' | 'detail_view';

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

export interface ApiError {
  error: string;
  resource?: string;
}
