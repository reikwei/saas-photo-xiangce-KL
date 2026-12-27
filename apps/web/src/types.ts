export type Role = 'platform' | 'owner' | 'frontdesk' | 'staff';
export type TenantStatus = 'trial' | 'active' | 'suspended' | 'cancelled';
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
}

export interface AuthResponse {
  user: SessionUser;
  tenant: LoginTenant | null;
  plan: Plan | null;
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

export interface ShopSettings {
  tenant_id: string;
  shop_name: string;
  address: string | null;
  map_url: string | null;
  whatsapp: string | null;
  hours: string | null;
  theme: string;
  watermark: number;
  lang: string;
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
