import type { Lang } from './types';

const zh = {
  all: '全部',
  outcall: '可外出',
  free: '空闲',
  busy: '上钟',
  wait: '等待',
  off: '休息',
  minutesShort: '{n}分',
  loadMore: '加载更多',
  loadingMore: '加载中…',
  loadMoreError: '加载失败，点击重试',
  allLoaded: '已看完全部今日在岗技师',
  emptyTitle: '今日暂无在岗技师',
  emptyHint: '请稍后再来看看',
  address: '地址',
  hours: '营业时间',
  viewMap: '查看地图',
  chatTelegram: 'Telegram 私聊',
  report: '举报',
  reportTitle: '举报此相册',
  reportReason: '请选择原因',
  reasonInappropriate: '不当内容',
  reasonFalse: '虚假信息',
  reasonHarassment: '骚扰或不当行为',
  reasonOther: '其他',
  reportDetail: '补充说明（可选）',
  reportDetailPlaceholder: '请描述具体情况…',
  reportSubmit: '提交举报',
  reportSubmitting: '提交中…',
  reportCancel: '取消',
  reportThanksTitle: '感谢您的反馈',
  reportThanksBody: '我们会尽快核实处理。',
  reportDone: '完成',
  reportError: '提交失败，请稍后重试',
  rateLimited: '操作过于频繁，请稍后再试',
  close: '关闭',
  prev: '上一张',
  next: '下一张',
  bookWhatsApp: 'WhatsApp 预约',
  waMessage: '你好，我想预约 {code} {name}',
  suspendedTitle: '该相册暂停服务',
  suspendedBody: '商家暂时无法展示相册，请稍后再试。',
  notFoundTitle: '相册不存在',
  notFoundBody: '请确认链接是否正确。',
  errorTitle: '网络连接失败',
  errorBody: '请检查网络后重试。',
  retry: '重试',
  pageTitleFallback: '今日在岗相册',
  gateSub: '请输入访问密码',
  gateError: '密码错误',
  gateNetwork: '网络连接失败，请重试',
  gateRetry: '{time} 后再试',
  gateTitleSuffix: '相册',
};

export type Dict = typeof zh;

const en: Dict = {
  all: 'All',
  outcall: 'Outcall',
  free: 'Available',
  busy: 'Busy',
  wait: 'Waiting',
  off: 'Off',
  minutesShort: '{n}m',
  loadMore: 'Load more',
  loadingMore: 'Loading…',
  loadMoreError: 'Failed to load, tap to retry',
  allLoaded: "You've seen all staff on duty today",
  emptyTitle: 'No staff on duty today',
  emptyHint: 'Please check back later',
  address: 'Address',
  hours: 'Hours',
  viewMap: 'View map',
  chatTelegram: 'Chat on Telegram',
  report: 'Report',
  reportTitle: 'Report this album',
  reportReason: 'Select a reason',
  reasonInappropriate: 'Inappropriate content',
  reasonFalse: 'False information',
  reasonHarassment: 'Harassment or misconduct',
  reasonOther: 'Other',
  reportDetail: 'Details (optional)',
  reportDetailPlaceholder: 'Please describe what happened…',
  reportSubmit: 'Submit report',
  reportSubmitting: 'Submitting…',
  reportCancel: 'Cancel',
  reportThanksTitle: 'Thank you for your feedback',
  reportThanksBody: 'We will review it as soon as possible.',
  reportDone: 'Done',
  reportError: 'Failed to submit, please try again',
  rateLimited: 'Too many requests, please try again later',
  close: 'Close',
  prev: 'Previous',
  next: 'Next',
  bookWhatsApp: 'Book via WhatsApp',
  waMessage: "Hello, I'd like to book {code} {name}",
  suspendedTitle: 'This album is temporarily unavailable',
  suspendedBody: 'The shop is not displaying its album right now. Please check back later.',
  notFoundTitle: 'Album not found',
  notFoundBody: 'Please check that the link is correct.',
  errorTitle: 'Connection failed',
  errorBody: 'Please check your network and try again.',
  retry: 'Retry',
  pageTitleFallback: "Today's Staff",
  gateSub: 'Enter access password',
  gateError: 'Wrong password',
  gateNetwork: 'Connection failed, please try again',
  gateRetry: 'Try again in {time}',
  gateTitleSuffix: '',
};

const ms: Dict = {
  all: 'Semua',
  outcall: 'Boleh Keluar',
  free: 'Tersedia',
  busy: 'Sibuk',
  wait: 'Menunggu',
  off: 'Rehat',
  minutesShort: '{n} min',
  loadMore: 'Muat lagi',
  loadingMore: 'Memuatkan…',
  loadMoreError: 'Gagal dimuatkan, tekan untuk cuba lagi',
  allLoaded: 'Semua kakitangan hari ini telah dipaparkan',
  emptyTitle: 'Tiada kakitangan bertugas hari ini',
  emptyHint: 'Sila semak semula kemudian',
  address: 'Alamat',
  hours: 'Waktu Operasi',
  viewMap: 'Lihat peta',
  chatTelegram: 'Sembang Telegram',
  report: 'Lapor',
  reportTitle: 'Laporkan album ini',
  reportReason: 'Sila pilih sebab',
  reasonInappropriate: 'Kandungan tidak sesuai',
  reasonFalse: 'Maklumat palsu',
  reasonHarassment: 'Gangguan atau tingkah laku tidak wajar',
  reasonOther: 'Lain-lain',
  reportDetail: 'Butiran tambahan (pilihan)',
  reportDetailPlaceholder: 'Sila terangkan keadaan…',
  reportSubmit: 'Hantar laporan',
  reportSubmitting: 'Menghantar…',
  reportCancel: 'Batal',
  reportThanksTitle: 'Terima kasih atas maklum balas anda',
  reportThanksBody: 'Kami akan menyemak secepat mungkin.',
  reportDone: 'Selesai',
  reportError: 'Gagal dihantar, sila cuba lagi',
  rateLimited: 'Terlalu banyak percubaan, sila cuba lagi kemudian',
  close: 'Tutup',
  prev: 'Sebelumnya',
  next: 'Seterusnya',
  bookWhatsApp: 'Tempah melalui WhatsApp',
  waMessage: 'Hai, saya ingin menempah {code} {name}',
  suspendedTitle: 'Album ini tidak tersedia buat sementara waktu',
  suspendedBody: 'Kedai tidak memaparkan album sekarang. Sila semak semula kemudian.',
  notFoundTitle: 'Album tidak dijumpai',
  notFoundBody: 'Sila pastikan pautan adalah betul.',
  errorTitle: 'Sambungan gagal',
  errorBody: 'Sila semak rangkaian anda dan cuba lagi.',
  retry: 'Cuba lagi',
  pageTitleFallback: 'Album Bertugas Hari Ini',
  gateSub: 'Masukkan kata laluan akses',
  gateError: 'Kata laluan salah',
  gateNetwork: 'Sambungan gagal, sila cuba lagi',
  gateRetry: 'Cuba lagi dalam {time}',
  gateTitleSuffix: '',
};

export function dictFor(lang: Lang): Dict {
  if (lang === 'ms') return ms;
  return lang === 'en' ? en : zh;
}

export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`,
  );
}

export function parseLanguages(raw: string | null | undefined): Lang[] {
  const set = new Set(
    (raw ?? 'zh,en')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );
  const langs: Lang[] = [];
  if (set.has('zh')) langs.push('zh');
  if (set.has('en')) langs.push('en');
  if (set.has('ms')) langs.push('ms');
  if (langs.length === 0) langs.push('zh');
  return langs;
}

export const LANG_STORAGE_KEY = 'kl_album_lang';

export function pickInitialLang(available: Lang[]): Lang {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(LANG_STORAGE_KEY);
  } catch {
    saved = null;
  }
  if (saved === 'zh' || saved === 'en' || saved === 'ms') {
    if (available.includes(saved)) return saved;
  }
  return available.includes('zh') ? 'zh' : available[0];
}

export function applyDocumentLang(lang: Lang): void {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang === 'ms' ? 'ms' : 'en';
}

export function buildWaMessage(lang: Lang, code: string, name: string | null): string {
  const dict = dictFor(lang);
  return fmt(dict.waMessage, { code, name: name?.trim() ?? '' })
    .replace(/\s+/g, ' ')
    .trim();
}
