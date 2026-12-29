export type StaffStatus = 'free' | 'busy' | 'wait' | 'off';
export type MediaType = 'image' | 'video';
export type Lang = 'zh' | 'en' | 'ms';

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

export interface PublicGateResponse {
  name: string;
  locked: boolean;
  lock_seconds: number;
}

export interface PublicShopResponse {
  shop: PublicShop;
  zones: PublicZone[];
  outcall_count: number;
  plan: PublicPlan;
  status: string;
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
