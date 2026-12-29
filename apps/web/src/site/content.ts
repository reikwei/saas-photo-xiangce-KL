export type SiteLang = 'zh' | 'en';

export interface SitePlan {
  id: 'basic' | 'pro' | 'premium';
  name: string;
  tagline: string;
  month: string;
  year: string;
  features: string[];
  cta: string;
  highlight?: boolean;
}

export interface SiteFaq {
  q: string;
  a: string;
  link?: { text: string; href: string };
  aAfter?: string;
}

export interface SiteFaqGroup {
  title: string;
  items: SiteFaq[];
}

export interface SiteSection {
  heading: string;
  paragraphs: string[];
}

export interface SiteCase {
  id: string;
  name: string;
  category: string;
  quote: string;
  author: string;
  image: string;
  position?: string;
}

export interface SiteSeoMeta {
  title: string;
  description: string;
  keywords: string;
}

export interface SiteHomeStat {
  value: string;
  label: string;
}

export interface SiteStep {
  title: string;
  desc: string;
}

export interface SiteFeature {
  title: string;
  desc: string;
}

export interface SiteCompare {
  traditional: string[];
  sakura: string[];
}

export interface SiteDict {
  brand: string;
  brandSub: string;
  nav: { home: string; features: string; pricing: string; cases: string; faq: string };
  cta: {
    trial: string;
    login: string;
    contact: string;
    viewPricing: string;
    viewCases: string;
    viewFaq: string;
    backHome: string;
    submit: string;
    submitting: string;
    bookDemo: string;
  };
  common: {
    setupFeeTitle: string;
    setupFeeDesc: string;
    trialNote: string;
    yearlyNote: string;
    currencyNote: string;
    email: string;
    telegram: string;
    supportHours: string;
  };
  seo: {
    home: SiteSeoMeta;
    pricing: SiteSeoMeta;
    cases: SiteSeoMeta;
    faq: SiteSeoMeta;
    privacy: SiteSeoMeta;
    terms: SiteSeoMeta;
    notFound: SiteSeoMeta;
  };
  home: {
    heroTitle: string;
    heroTitleAccent: string;
    heroDesc: string;
    heroPoints: string[];
    heroStats: SiteHomeStat[];
    heroCardTitle: string;
    heroCardSubtitle: string;
    heroCardNote: string;
    stepsTitle: string;
    stepsSubtitle: string;
    steps: SiteStep[];
    featuresTitle: string;
    featuresSubtitle: string;
    features: SiteFeature[];
    audienceTitle: string;
    audienceDesc: string;
    audiences: string[];
    compareTitle: string;
    compareSubtitle: string;
    compare: SiteCompare;
    pricingTitle: string;
    pricingSubtitle: string;
    casesTitle: string;
    casesSubtitle: string;
    faqTitle: string;
    faqSubtitle: string;
    ctaTitle: string;
    ctaDesc: string;
    formTitle: string;
    formSubtitle: string;
    form: {
      shopName: string;
      shopNamePh: string;
      contact: string;
      contactPh: string;
      phone: string;
      phonePh: string;
      email: string;
      emailPh: string;
      message: string;
      messagePh: string;
    };
    formSuccessTitle: string;
    formSuccessBody: string;
    formAgain: string;
    formRateLimited: string;
    formInvalid: string;
    formError: string;
  };
  pricing: {
    title: string;
    subtitle: string;
    tableTitle: string;
    plans: SitePlan[];
    compareHead: [string, string, string, string];
    compareRows: Array<{ label: string; values: [string, string, string] }>;
    setupTitle: string;
    setupItems: string[];
    setupNote: string;
    yearlyTitle: string;
    yearlyDesc: string;
    paymentTitle: string;
    paymentDesc: string;
    faqTitle: string;
    faqs: SiteFaq[];
  };
  cases: {
    title: string;
    subtitle: string;
    items: SiteCase[];
  };
  faq: {
    title: string;
    subtitle: string;
    groups: SiteFaqGroup[];
    stillTitle: string;
    stillDesc: string;
  };
  privacy: {
    title: string;
    updated: string;
    intro: string;
    sections: SiteSection[];
  };
  terms: {
    title: string;
    updated: string;
    intro: string;
    sections: SiteSection[];
  };
  footer: {
    tagline: string;
    tagline2: string;
    privacy: string;
    terms: string;
    contact: string;
    rights: string;
    product: string;
    support: string;
    language: string;
  };
  notFound: {
    title: string;
    desc: string;
    cta: string;
  };
}

export function allFaqs(dict: SiteDict): SiteFaq[] {
  return dict.faq.groups.flatMap((group) => group.items);
}

const zh: SiteDict = {
  brand: '樱花相册',
  brandSub: '今日在岗相册',
  nav: { home: '首页', features: '功能', pricing: '价格', cases: '案例', faq: '常见问题' },
  cta: {
    trial: '免费试用 14 天',
    login: '登录',
    contact: '联系开通',
    viewPricing: '查看完整价格',
    viewCases: '查看全部案例',
    viewFaq: '查看全部常见问题',
    backHome: '返回首页',
    submit: '提交咨询',
    submitting: '提交中…',
    bookDemo: '预约演示',
  },
  common: {
    setupFeeTitle: '增值服务（可选）100 USDT',
    setupFeeDesc: '一次性开通服务费，含代录 10 名技师、Telegram 教程与客服支持',
    trialNote: '14 天免费试用，全功能，无需信用卡',
    yearlyNote: '年付送 2 个月',
    currencyNote: '价格单位：USDT',
    email: 'photoadmin@welotg.com',
    telegram: '@welo001',
    supportHours: '客服时间 13:00–17:00（北京时间）',
  },
  seo: {
    home: {
      title: '樱花相册 · 吉隆坡养生按摩店今日在岗相册 SaaS',
      description:
        '专为吉隆坡养生馆、按摩店、足浴与 SPA 门店打造的今日在岗相册：3 分钟录入技师，客人免装 App 实时查看在岗状态，中英双语，WhatsApp / Telegram 一键预约。14 天免费试用。',
      keywords:
        '吉隆坡养生相册,按摩店技师相册,今日在岗相册,足浴店相册,技师在岗状态,WhatsApp预约,吉隆坡SaaS,Kuala Lumpur massage staff album',
    },
    pricing: {
      title: '价格与套餐 · 樱花相册 | 20 USDT/月起，14 天免费试用',
      description:
        '樱花相册三档套餐：基础版 20 USDT/月、专业版 50 USDT/月、旗舰版 99 USDT/月；年付送 2 个月，所有套餐含 14 天免费试用，支持 USDT、支付宝、微信付款。',
      keywords: '樱花相册价格,技师相册套餐,吉隆坡相册SaaS价格,按摩店相册收费',
    },
    cases: {
      title: '合作案例 · 吉隆坡养生按摩门店的技师相册 | 樱花相册',
      description:
        '东海龙宫、一号汤泉、UR SPA 等吉隆坡养生按摩门店使用樱花相册的真实反馈：客人自助查看今日在岗技师，前台沟通更省时。',
      keywords: '吉隆坡养生馆案例,按摩店相册案例,SPA技师展示,东海龙宫,一号汤泉,UR SPA',
    },
    faq: {
      title: '常见问题 · 樱花相册今日在岗相册 | 上线、使用、付款与数据安全',
      description:
        '关于樱花相册的上线时间、客人浏览方式、技师状态更新、到期续费、自定义域名、数据安全与付款方式的常见问题解答。',
      keywords: '樱花相册常见问题,技师相册怎么用,相册SaaS续费,技师照片隐私',
    },
    privacy: {
      title: '隐私政策 · 樱花相册',
      description:
        '樱花相册隐私政策：依据马来西亚 PDPA 2010 说明我们如何收集、使用、存储与保护店铺联系人、技师资料与相册访问数据。',
      keywords: '樱花相册隐私政策,PDPA 2010,个人数据保护',
    },
    terms: {
      title: '服务条款 · 樱花相册',
      description: '樱花相册服务条款：服务说明、订阅与试用、到期与宽限期、付款方式、内容规范与责任终止。',
      keywords: '樱花相册服务条款,订阅协议,内容规范',
    },
    notFound: {
      title: '页面不存在 · 樱花相册',
      description: '你访问的页面不存在或已移动，请返回樱花相册首页。',
      keywords: '',
    },
  },
  home: {
    heroTitle: '3 分钟上线你的',
    heroTitleAccent: '今日在岗相册',
    heroDesc:
      '樱花相册是给养生按摩门店用的在线技师相册：后台 3 分钟录完技师，客人打开链接就能看到谁空闲、谁上钟，中英双语，WhatsApp / Telegram 一键预约。',
    heroPoints: ['3 分钟上线', '实时在岗状态', '客人免装 App', '中英双语', '14 天免费试用'],
    heroStats: [
      { value: '3 分钟', label: '录入技师并上线' },
      { value: '10 秒', label: '状态同步到相册' },
      { value: '0 安装', label: '客人点开链接即看' },
      { value: '14 天', label: '全功能免费试用' },
    ],
    heroCardTitle: '今日在岗',
    heroCardSubtitle: '康乐养生馆 · 吉隆坡',
    heroCardNote: '实时同步 · 中 / EN',
    stepsTitle: '三步上线，不用等开发',
    stepsSubtitle: '从注册到把链接发给客人，一部手机就能完成',
    steps: [
      {
        title: '注册并录入技师',
        desc: '填写店名与技师编号、姓名、照片，支持分类与排序；增值服务可代录 10 名技师。',
      },
      {
        title: '设置相册与状态',
        desc: '上传店铺信息、WhatsApp 号码与营业时间，前台点一下即可切换空闲 / 上钟 / 等待。',
      },
      {
        title: '分享链接给客人',
        desc: '把相册链接发到 WhatsApp、Telegram 或微信，客人打开即可查看今日在岗技师。',
      },
    ],
    featuresTitle: '为门店日常运营设计的功能',
    featuresSubtitle: '不是又一个网盘，而是前台和客人都在用的在岗展示工具',
    features: [
      {
        title: '实时在岗状态',
        desc: '空闲 / 上钟 / 等待 / 休息一目了然；上钟可设置时长，到点自动回到空闲，客人看到的就是最新状态。',
      },
      {
        title: '手机 H5 相册，免装 App',
        desc: '客人不用下载任何应用，在 Telegram、WhatsApp 或手机浏览器里点开链接即可浏览。',
      },
      {
        title: '3 分钟录完技师',
        desc: '注册后按引导录入编号、姓名、分类与照片即可上线；支持排序与封面展示。',
      },
      {
        title: '分类与筛选',
        desc: '按 A 区 / S 区 / T 区等分类展示，支持「可外出」筛选，客人找技师更快。',
      },
      {
        title: '中英双语界面',
        desc: '中文与英文一键切换，本地客人也看得懂；旗舰版支持中文 / 英文 / 马来语。',
      },
      {
        title: 'WhatsApp / Telegram 一键联系',
        desc: '客人看中技师后点一下即可通过 WhatsApp 或 Telegram 联系门店，减少前台重复沟通。',
      },
    ],
    audienceTitle: '适合这些门店',
    audienceDesc: '门店需要向客人展示今日在岗技师，樱花相册可 3 分钟内上线。',
    audiences: ['养生馆', '按摩店', '足浴店', '汤泉 / 水疗', '酒店 SPA', '美容院'],
    compareTitle: '和Telegram群发照片相比，有什么不同？',
    compareSubtitle: '把「今天谁在岗」变成客人自己就能查的在线相册',
    compare: {
      traditional: [
        '每天在 Telegram 群里重复发照片，消息很快被刷走',
        '客人要反复问前台今天谁在岗',
        '状态靠口头更新，信息不同步',
        '照片和介绍散落，难以统一管理',
      ],
      sakura: [
        '一个链接实时展示今日在岗技师',
        '客人自助查看空闲 / 上钟 / 等待状态',
        '前台点一下切换状态，10 秒同步',
        '照片、分类、简介统一管理，随时更新',
      ],
    },
    pricingTitle: '简单透明的价格',
    pricingSubtitle: '月付无压力，随时可停；年付送 2 个月，所有套餐含 14 天免费试用',
    casesTitle: '合作案例',
    casesSubtitle: '吉隆坡养生按摩门店的真实使用反馈',
    faqTitle: '常见问题',
    faqSubtitle: '关于上线、使用、付款与数据安全的常见问题',
    ctaTitle: '准备好 3 分钟上线你的今日在岗相册了吗？',
    ctaDesc: '免费试用 14 天，无需信用卡。也可以留下联系方式，我们会在 1 个工作日内联系你。',
    formTitle: '预约演示 / 咨询开通',
    formSubtitle: '留下店铺信息，我们会通过 Telegram 或电话联系你',
    form: {
      shopName: '店名',
      shopNamePh: '例如：康乐养生馆',
      contact: '联系人',
      contactPh: '例如：陈先生',
      phone: 'WhatsApp / 电话',
      phonePh: '例如：60123456789',
      email: '邮箱（可选）',
      emailPh: 'owner@example.com',
      message: '留言（可选）',
      messagePh: '想了解价格、开通或演示…',
    },
    formSuccessTitle: '提交成功',
    formSuccessBody: '我们已收到你的咨询，会尽快通过 Telegram 或电话联系你。',
    formAgain: '再提交一条',
    formRateLimited: '提交过于频繁，请稍后再试',
    formInvalid: '请检查填写内容后重试',
    formError: '提交失败，请稍后重试',
  },
  pricing: {
    title: '价格与套餐',
    subtitle: '三档套餐，按门店规模选择；所有套餐均含 14 天免费试用',
    tableTitle: '完整功能对比',
    plans: [
      {
        id: 'basic',
        name: '基础版 Basic',
        tagline: '单店起步，够用不贵',
        month: '20 USDT / 月',
        year: '200 USDT / 年',
        features: ['10 位技师', '照片 3 张 / 人', '分类 1 个', '英文', '1 家门店'],
        cta: '免费试用 14 天',
      },
      {
        id: 'pro',
        name: '专业版 Pro',
        tagline: '最受欢迎，适合成长中的门店',
        month: '50 USDT / 月',
        year: '500 USDT / 年',
        features: [
          '30 位技师',
          '照片 5 张 / 人',
          '视频 2 条 / 人',
          '分类 5 个',
          '中 / 英双语',
          '1 家门店',
        ],
        cta: '免费试用 14 天',
        highlight: true,
      },
      {
        id: 'premium',
        name: '旗舰版 Premium',
        tagline: '多店连锁，统一管理',
        month: '99 USDT / 月',
        year: '990 USDT / 年',
        features: [
          '100 位技师',
          '照片 10 张 / 人',
          '视频 5 条 / 人',
          '分类 10 个',
          '自定义域名',
          '中 / 英 / 马来语',
          '3 家门店',
        ],
        cta: '免费试用 14 天',
      },
    ],
    compareHead: ['功能', '基础版 Basic', '专业版 Pro', '旗舰版 Premium'],
    compareRows: [
      { label: '月付', values: ['20 USDT', '50 USDT', '99 USDT'] },
      { label: '年付（送 2 个月）', values: ['200 USDT', '500 USDT', '990 USDT'] },
      { label: '技师数', values: ['10', '30', '100'] },
      { label: '照片 / 人', values: ['3', '5', '10'] },
      { label: '视频 / 人', values: ['—', '2', '5'] },
      { label: '分类数', values: ['1', '5', '10'] },
      { label: '自定义域名', values: ['—', '—', '✓'] },
      { label: '语言', values: ['英文', '中 / 英', '中 / 英 / 马来'] },
      { label: '门店数', values: ['1', '1', '3'] },
    ],
    setupTitle: '增值服务（可选）100 USDT',
    setupItems: ['代录 10 名技师', 'Telegram 频道教程', 'Telegram 客服支持（13:00–17:00 北京时间）'],
    setupNote: '可选增值服务，一次性开通服务费；14 天免费试用期间无需支付，也无需信用卡。',
    yearlyTitle: '年付送 2 个月',
    yearlyDesc: '年付相当于 10 个月价格，比月付省 2 个月；适合确定长期使用的门店。',
    paymentTitle: '付款方式',
    paymentDesc:
      '联系 Telegram @welo001 支持 USDT、支付宝、微信付款。在后台生成账单后付款，联系平台确认。',
    faqTitle: '价格常见问题',
    faqs: [
      {
        q: '可以随时升级或降级套餐吗？',
        a: '可以。联系平台客服处理，套餐变更后配额立即生效，费用按新套餐计算。',
      },
      {
        q: '年付和月付有什么区别？',
        a: '年付送 2 个月（相当于 10 个月价格），比月付省 2 个月；功能完全一致。',
      },
      {
        q: '增值服务（可选）包含什么？',
        a: '增值服务（可选）100 USDT 为一次性开通服务费，含代录 10 名技师、Telegram 频道教程与 Telegram 客服支持（13:00–17:00 北京时间）。',
      },
      {
        q: '怎么付款？',
        a: '联系Telegram',
        link: { text: '@welo001', href: 'https://t.me/welo001' },
        aAfter: '支持 USDT、支付宝、微信付款。在后台生成账单后付款，联系平台确认。',
      },
    ],
  },
  cases: {
    title: '合作案例',
    subtitle: '真实门店使用反馈',
    items: [
      {
        id: 'donghai',
        name: '东海龙宫',
        category: '汤泉 · 养生休闲',
        quote:
          '以前客人想了解今天有哪些技师在岗，都要通过前台咨询。现在有了樱花相册，客人自己打开链接就能查看，预约沟通方便多了。',
        author: '— 东海龙宫 · 客服经理',
        image: '/app/site/case-donghai.jpg',
        position: '50% 58%',
      },
      {
        id: 'yihao',
        name: '一号汤泉',
        category: '汤泉 · 休闲服务',
        quote:
          '技师照片、介绍和在岗状态都能统一展示，前台不用反复回答客人的询问，管理起来更加直观，也省去了不少沟通时间。',
        author: '— 一号汤泉 · 前台',
        image: '/app/site/case-yihao.jpg',
      },
      {
        id: 'ur',
        name: 'UR SPA',
        category: '高端酒店 SPA',
        quote:
          '我们很注重顾客体验和服务展示。樱花相册让技师信息更加清晰，顾客可以提前了解服务人员，预约流程也更加便捷。',
        author: '— UR SPA · 负责人',
        image: '/app/site/case-ur.jpg',
      },
    ],
  },
  faq: {
    title: '常见问题',
    subtitle: '关于上线、使用、到期、付款与数据安全',
    groups: [
      {
        title: '上线与使用',
        items: [
          {
            q: '3 分钟真的能上线吗？',
            a: '注册后按引导录入技师、上传照片，系统会自动生成相册链接，最快 3 分钟即可分享给客人；增值服务（可选）含代录 10 名技师，也可以帮你在 1 天内完成。',
          },
          {
            q: '客人需要安装 App 吗？',
            a: '不需要。相册是 H5 网页，在Telegram、WhatsApp、或手机浏览器里点开链接即可查看，支持中英双语。',
          },
          {
            q: '技师状态怎么更新？',
            a: '店长或前台在后台点一下即可切换空闲 / 上钟 / 等待 / 休息；上钟可设置时长，到点自动回到空闲，相册最快 10 秒同步。',
          },
          {
            q: '樱花相册适合哪些门店？',
            a: '适合养生馆、按摩店、足浴店、汤泉 / 水疗、酒店 SPA、美容院等需要向客人展示今日在岗技师的门店，尤其适合吉隆坡华人养生按摩店。',
          },
          {
            q: '和Telegram群发照片相比有什么优势？',
            a: 'Telegram群发照片容易被刷走，状态也无法实时更新。樱花相册用一个链接统一展示今日在岗技师、分类和实时状态，客人可以自己查看，前台不用反复回答。',
          },
          {
            q: '能绑自己的域名吗？',
            a: '旗舰版（Premium）支持绑定自己的域名，例如 album.yourshop.com；绑定后由平台协助完成解析与证书配置。',
          },
        ],
      },
      {
        title: '价格与付款',
        items: [
          {
            q: '到期会怎样？',
            a: '到期前 7 / 3 / 1 天会通过 Telegram 提醒；到期后有 3 天宽限期，相册仍可访问；宽限期后自动停用，相册显示暂停服务，续费后恢复。',
          },
          {
            q: '可以随时升级或降级套餐吗？',
            a: '可以。联系平台客服处理，套餐变更后配额立即生效，费用按新套餐计算。',
          },
          {
            q: '怎么付款？',
            a: '联系Telegram',
            link: { text: '@welo001', href: 'https://t.me/welo001' },
            aAfter: '支持 USDT、支付宝、微信付款。在后台生成账单后付款，联系平台确认。',
          },
          {
            q: '试用期结束后会自动扣费吗？',
            a: '不会。14 天免费试用无需信用卡，也不会自动扣费；试用结束后由你决定是否订阅。',
          },
        ],
      },
      {
        title: '数据与安全',
        items: [
          {
            q: '数据存在哪里？',
            a: '数据存储在安全云端，并通过 HTTPS 加密传输，每日自动备份；我们不会向第三方出售你的数据。',
          },
          {
            q: '技师照片和资料安全吗？',
            a: '技师照片与个人资料需取得技师本人同意后，方可由商家上传并在相册展示。数据通过 HTTPS 加密传输，仅授权人员可访问，我们不会向第三方出售。',
          },
          {
            q: '支持马来语吗？',
            a: '专业版支持中文 / 英文双语；旗舰版支持中文 / 英文 / 马来语，方便服务不同语言的本地客人。',
          },
        ],
      },
    ],
    stillTitle: '还有其他问题？',
    stillDesc: '通过 Telegram 或邮箱联系我们，或直接免费试用 14 天。',
  },
  privacy: {
    title: '隐私政策',
    updated: '最后更新：2026 年 12 月',
    intro:
      '樱花相册（「我们」）尊重并保护你的个人资料。本政策说明我们如何依据马来西亚《2010 年个人数据保护法》（PDPA 2010）收集、使用与保护你的信息。',
    sections: [
      {
        heading: '我们收集的信息',
        paragraphs: [
          '店铺联系人资料：店名、联系人姓名、WhatsApp / 电话、邮箱。',
          '技师资料与照片：技师姓名、编号、简介、照片与视频（由商家在后台录入）。',
          '相册访问统计：页面浏览与 WhatsApp 点击等匿名统计，不包含可识别个人身份的信息。',
        ],
      },
      {
        heading: '收集与使用依据（PDPA 2010）',
        paragraphs: [
          '技师照片与个人资料需取得技师本人同意后，方可由商家上传并在相册展示。',
          '店铺联系人资料用于开通账号、发送到期提醒与客服支持，不会用于未告知的用途。',
          '如你不同意提供必要资料，我们可能无法为你开通或继续提供服务。',
        ],
      },
      {
        heading: '数据存储与安全',
        paragraphs: [
          '数据存储在安全云端，并通过 HTTPS 加密传输。',
          '我们每日自动备份，保留最近 7 天；仅授权人员可访问相关数据。',
          '密码使用 PBKDF2 哈希存储，我们无法查看你的明文密码。',
        ],
      },
      {
        heading: '数据共享',
        paragraphs: [
          '我们不会向第三方出售你的数据。',
          '仅在为提供服务所必需或法律要求时，才会处理或披露相关数据。',
        ],
      },
      {
        heading: '你的权利',
        paragraphs: [
          '根据 PDPA 2010，你有权查阅、更正或要求删除你的个人资料，也可以撤回对资料使用的同意。',
          '如需行使上述权利，请通过本页底部的邮箱或 Telegram 联系我们，我们会在合理期限内处理。',
        ],
      },
      {
        heading: '联系我们',
        paragraphs: ['邮箱：photoadmin@welotg.com', 'Telegram：@welo001'],
      },
    ],
  },
  terms: {
    title: '服务条款',
    updated: '最后更新：2026 年 12 月',
    intro: '欢迎使用樱花相册今日在岗相册服务。使用我们的服务即表示你同意以下条款。',
    sections: [
      {
        heading: '服务说明',
        paragraphs: [
          '樱花相册为吉隆坡养生按摩店提供「今日在岗相册」SaaS 服务，包括商家后台、相册 H5、套餐与技术支持。',
          '相册用于展示今日在岗技师、技师介绍与预约联系方式，不提供在线支付或预约排钟功能。',
        ],
      },
      {
        heading: '订阅与试用',
        paragraphs: [
          '新店可免费试用 14 天（全功能，无需信用卡）。',
          '试用结束后按所选套餐订阅：基础版 20 USDT/月 或 200 USDT/年；专业版 50 USDT/月 或 500 USDT/年；旗舰版 99 USDT/月 或 990 USDT/年。',
          '增值服务（可选）100 USDT：一次性开通服务费（含代录 10 名技师、教程、客服支持）。年付送 2 个月。',
        ],
      },
      {
        heading: '到期与宽限期',
        paragraphs: [
          '到期前 7 / 3 / 1 天会通过 Telegram 提醒。',
          '到期后有 3 天宽限期，相册仍可访问；宽限期后自动停用，相册显示暂停服务、商家后台变为只读。',
          '续费并确认付款后，平台标记已付并自动延长有效期，服务恢复。',
        ],
      },
      {
        heading: '付款方式',
        paragraphs: [
          '支持 USDT、支付宝、微信付款。',
          '商家在后台生成续费账单后付款，并联系平台确认；平台在总控标记已付后延长有效期。',
        ],
      },
      {
        heading: '内容规范',
        paragraphs: [
          '本服务仅限正规养生按摩服务；文案请使用「今日在岗 / 技师介绍 / 预约」等规范表述。',
          '禁止成人内容、暗示性措辞与暴露图片；技师照片需取得本人同意。',
          '违规内容将被下架，情节严重的账号将被停用。',
        ],
      },
      {
        heading: '责任与终止',
        paragraphs: [
          '商家可随时停止续费；平台可在违规、欠费或违法情况下暂停或终止服务。',
          '因不可抗力或第三方基础设施故障导致的中断，平台将尽力恢复，但不承担由此产生的间接损失。',
        ],
      },
    ],
  },
  footer: {
    tagline: '给养生按摩店用的今日在岗相册',
    tagline2: '让技师展示更简单，让门店经营更轻松。',
    privacy: '隐私政策',
    terms: '服务条款',
    contact: '联系我们',
    rights: '© 2026 樱花相册 Sakura Album.',
    product: '产品',
    support: '支持',
    language: '语言',
  },
  notFound: {
    title: '页面不存在',
    desc: '你访问的页面不存在或已移动。',
    cta: '返回首页',
  },
};

const en: SiteDict = {
  brand: 'Sakura Album',
  brandSub: "Today's Staff Album",
  nav: { home: 'Home', features: 'Features', pricing: 'Pricing', cases: 'Cases', faq: 'FAQ' },
  cta: {
    trial: 'Start 14-day free trial',
    login: 'Log in',
    contact: 'Contact us',
    viewPricing: 'View full pricing',
    viewCases: 'View all cases',
    viewFaq: 'View all FAQ',
    backHome: 'Back to home',
    submit: 'Send enquiry',
    submitting: 'Sending…',
    bookDemo: 'Book a demo',
  },
  common: {
    setupFeeTitle: 'Optional add-on service 100 USDT',
    setupFeeDesc: 'One-time onboarding fee including data entry for 10 staff, Telegram tutorials and support',
    trialNote: '14-day free trial, all features, no credit card required',
    yearlyNote: 'Yearly plan includes 2 months free',
    currencyNote: 'Prices in USDT',
    email: 'photoadmin@welotg.com',
    telegram: '@welo001',
    supportHours: 'Support hours 13:00–17:00 (Beijing time, UTC+8)',
  },
  seo: {
    home: {
      title: "Sakura Album · Today's Staff Album for KL Wellness & Massage Shops",
      description:
        "A today's-staff album SaaS for wellness, massage, foot spa and SPA shops in Kuala Lumpur. Add staff in 3 minutes, let customers see live availability without an app, bilingual Chinese/English, one-tap WhatsApp / Telegram booking. 14-day free trial.",
      keywords:
        "Kuala Lumpur massage staff album, wellness shop album, today's staff album, WhatsApp booking, KL spa SaaS, 吉隆坡养生相册",
    },
    pricing: {
      title: 'Pricing & Plans · Sakura Album | From 20 USDT/month',
      description:
        'Three plans for KL wellness shops: Basic 20 USDT/month, Pro 50 USDT/month, Premium 99 USDT/month. Yearly includes 2 months free. 14-day free trial, pay by USDT, Alipay or WeChat Pay.',
      keywords: 'Sakura Album pricing, staff album plans, massage shop SaaS pricing',
    },
    cases: {
      title: 'Customer Cases · Sakura Album',
      description:
        "Real feedback from wellness and massage shops in Kuala Lumpur using Sakura Album to show today's on-duty staff and save front-desk time.",
      keywords: 'Kuala Lumpur wellness shop cases, massage shop album, spa staff display',
    },
    faq: {
      title: 'FAQ · Sakura Album | Setup, usage, payment and data security',
      description:
        'Answers about setup time, customer browsing, staff status updates, renewal, custom domains, data security and payment methods.',
      keywords: 'Sakura Album FAQ, staff album how to, massage shop SaaS',
    },
    privacy: {
      title: 'Privacy Policy · Sakura Album',
      description:
        'Sakura Album privacy policy: how we collect, use, store and protect shop contact details, staff profiles and album analytics under Malaysia PDPA 2010.',
      keywords: 'Sakura Album privacy policy, PDPA 2010',
    },
    terms: {
      title: 'Terms of Service · Sakura Album',
      description:
        'Sakura Album terms of service: service description, subscription and trial, expiry and grace period, payment, content rules and termination.',
      keywords: 'Sakura Album terms of service',
    },
    notFound: {
      title: 'Page not found · Sakura Album',
      description: 'The page you are looking for does not exist or has moved. Return to the Sakura Album homepage.',
      keywords: '',
    },
  },
  home: {
    heroTitle: 'Launch your staff album in',
    heroTitleAccent: '3 minutes',
    heroDesc:
      'Sakura Album is an online staff album for wellness and massage shops. Add your staff in 3 minutes, share one link, and let customers see who is free or busy in real time — bilingual, with one-tap WhatsApp / Telegram booking.',
    heroPoints: ['Live in 3 minutes', 'Real-time availability', 'No app for customers', 'Chinese & English', '14-day free trial'],
    heroStats: [
      { value: '3 min', label: 'to add staff and go live' },
      { value: '10 sec', label: 'status sync to album' },
      { value: '0 install', label: 'customers just open the link' },
      { value: '14 days', label: 'full-feature free trial' },
    ],
    heroCardTitle: "Today's Staff",
    heroCardSubtitle: 'Kangle Wellness · KL',
    heroCardNote: 'Live sync · 中 / EN',
    stepsTitle: 'Three steps to go live',
    stepsSubtitle: 'From sign-up to sharing the link — all from one phone',
    steps: [
      {
        title: 'Sign up and add staff',
        desc: "Enter your shop name and each staff member's code, name, category and photos. The optional add-on can enter 10 staff for you.",
      },
      {
        title: 'Set up your album and statuses',
        desc: 'Add shop details, WhatsApp number and opening hours. Front desk taps once to switch free / busy / waiting.',
      },
      {
        title: 'Share the link with customers',
        desc: "Send the album link via WhatsApp, Telegram or WeChat. Customers open it and see today's on-duty staff instantly.",
      },
    ],
    featuresTitle: 'Built for everyday shop operations',
    featuresSubtitle: 'Not another cloud drive — a live availability page your front desk and customers actually use',
    features: [
      {
        title: 'Real-time availability',
        desc: 'Free / busy / waiting / off at a glance. Busy sessions can be timed and return to free automatically, so customers always see the latest status.',
      },
      {
        title: 'Mobile H5 album, no app',
        desc: 'Customers install nothing. Open the link in Telegram, WhatsApp or any mobile browser and browse instantly.',
      },
      {
        title: 'Set up in 3 minutes',
        desc: 'Follow the guide to add codes, names, categories and photos. Supports sorting and cover images.',
      },
      {
        title: 'Categories and filters',
        desc: 'Show staff by category and filter by "available to go out" so customers find the right person faster.',
      },
      {
        title: 'Chinese & English',
        desc: 'Switch between Chinese and English in one tap. Premium adds Malay for local customers.',
      },
      {
        title: 'One-tap WhatsApp / Telegram',
        desc: 'Customers tap once to contact your shop via WhatsApp or Telegram, cutting repetitive front-desk questions.',
      },
    ],
    audienceTitle: 'Made for these shops',
    audienceDesc: 'Shops that need to show customers who is on duty today can go live with Sakura Album in 3 minutes.',
    audiences: ['Wellness centres', 'Massage shops', 'Foot spa', 'Hot spring / spa', 'Hotel SPA', 'Beauty salons'],
    compareTitle: 'How is it different from sending photos in a Telegram group?',
    compareSubtitle: 'Turn "who is on duty today" into a link customers can check themselves',
    compare: {
      traditional: [
        'Photos get re-posted in Telegram groups and quickly buried',
        'Customers keep asking the front desk who is available',
        'Status updates rely on word of mouth and get out of sync',
        'Photos and profiles are scattered and hard to manage',
      ],
      sakura: [
        "One link shows today's on-duty staff in real time",
        'Customers check free / busy / waiting status themselves',
        'Front desk taps once; album syncs in about 10 seconds',
        'Photos, categories and profiles managed in one place',
      ],
    },
    pricingTitle: 'Simple, transparent pricing',
    pricingSubtitle: 'Monthly with no pressure, cancel anytime; yearly includes 2 months free; every plan starts with a 14-day free trial',
    casesTitle: 'Customer cases',
    casesSubtitle: 'Real feedback from wellness and massage shops in Kuala Lumpur',
    faqTitle: 'Frequently asked questions',
    faqSubtitle: 'About setup, usage, payment and data security',
    ctaTitle: 'Ready to launch your staff album in 3 minutes?',
    ctaDesc: 'Start a 14-day free trial with no credit card. Or leave your contact details and we will get back to you within 1 business day.',
    formTitle: 'Book a demo / enquire',
    formSubtitle: 'Leave your shop details and we will contact you via Telegram or phone',
    form: {
      shopName: 'Shop name',
      shopNamePh: 'e.g. Kangle Wellness',
      contact: 'Contact person',
      contactPh: 'e.g. Mr. Tan',
      phone: 'WhatsApp / Phone',
      phonePh: 'e.g. 60123456789',
      email: 'Email (optional)',
      emailPh: 'owner@example.com',
      message: 'Message (optional)',
      messagePh: 'Tell us what you would like to know…',
    },
    formSuccessTitle: 'Enquiry sent',
    formSuccessBody: 'We have received your enquiry and will contact you via Telegram or phone soon.',
    formAgain: 'Send another',
    formRateLimited: 'Too many submissions. Please try again later.',
    formInvalid: 'Please check the form and try again.',
    formError: 'Submission failed. Please try again later.',
  },
  pricing: {
    title: 'Pricing & plans',
    subtitle: 'Three plans for different shop sizes; every plan starts with a 14-day free trial',
    tableTitle: 'Full feature comparison',
    plans: [
      {
        id: 'basic',
        name: 'Basic',
        tagline: 'For single shops getting started',
        month: '20 USDT / month',
        year: '200 USDT / year',
        features: ['10 staff', '3 photos / staff', '1 category', 'English', '1 shop'],
        cta: 'Start 14-day free trial',
      },
      {
        id: 'pro',
        name: 'Pro',
        tagline: 'Most popular for growing shops',
        month: '50 USDT / month',
        year: '500 USDT / year',
        features: [
          '30 staff',
          '5 photos / staff',
          '2 videos / staff',
          '5 categories',
          'Chinese / English',
          '1 shop',
        ],
        cta: 'Start 14-day free trial',
        highlight: true,
      },
      {
        id: 'premium',
        name: 'Premium',
        tagline: 'For multi-shop groups',
        month: '99 USDT / month',
        year: '990 USDT / year',
        features: [
          '100 staff',
          '10 photos / staff',
          '5 videos / staff',
          '10 categories',
          'Custom domain',
          'Chinese / English / Malay',
          '3 shops',
        ],
        cta: 'Start 14-day free trial',
      },
    ],
    compareHead: ['Feature', 'Basic', 'Pro', 'Premium'],
    compareRows: [
      { label: 'Monthly', values: ['20 USDT', '50 USDT', '99 USDT'] },
      { label: 'Yearly (2 months free)', values: ['200 USDT', '500 USDT', '990 USDT'] },
      { label: 'Staff', values: ['10', '30', '100'] },
      { label: 'Photos / staff', values: ['3', '5', '10'] },
      { label: 'Videos / staff', values: ['—', '2', '5'] },
      { label: 'Categories', values: ['1', '5', '10'] },
      { label: 'Custom domain', values: ['—', '—', '✓'] },
      { label: 'Languages', values: ['EN', 'ZH / EN', 'ZH / EN / MS'] },
      { label: 'Shops', values: ['1', '1', '3'] },
    ],
    setupTitle: 'Optional add-on service 100 USDT',
    setupItems: ['Data entry for 10 staff', 'Telegram channel tutorials', 'Telegram support (13:00–17:00 Beijing time)'],
    setupNote: 'Optional add-on, one-time onboarding service fee. Nothing to pay during the 14-day free trial, and no credit card required.',
    yearlyTitle: 'Yearly includes 2 months free',
    yearlyDesc: 'Yearly costs 10 months and saves 2 months compared with monthly billing. Ideal for shops planning long term.',
    paymentTitle: 'Payment methods',
    paymentDesc:
      'Contact us on Telegram @welo001. We accept USDT, Alipay and WeChat Pay. Generate an invoice in the dashboard, pay, then contact us to confirm.',
    faqTitle: 'Pricing FAQ',
    faqs: [
      {
        q: 'Can I upgrade or downgrade anytime?',
        a: 'Yes. Contact support and we will handle it. The new quota takes effect immediately and billing follows the new plan.',
      },
      {
        q: 'What is the difference between monthly and yearly?',
        a: 'Yearly includes 2 months free (you pay for 10 months). All features are identical.',
      },
      {
        q: 'What does the optional add-on include?',
        a: 'The optional 100 USDT add-on is a one-time onboarding service fee that includes data entry for 10 staff, Telegram channel tutorials and Telegram support (13:00–17:00 Beijing time).',
      },
      {
        q: 'How do I pay?',
        a: 'Contact us on Telegram',
        link: { text: '@welo001', href: 'https://t.me/welo001' },
        aAfter: 'We accept USDT, Alipay and WeChat Pay. Generate an invoice in the dashboard, pay, then contact us to confirm.',
      },
    ],
  },
  cases: {
    title: 'Customer cases',
    subtitle: 'Real feedback from partner shops',
    items: [
      {
        id: 'donghai',
        name: 'Donghai Longgong',
        category: 'Hot spring · Wellness',
        quote:
          'Previously, guests who wanted to know which therapists were on duty had to ask the front desk. Now with Sakura Album, guests can open the link and check for themselves, which makes booking and communication much easier.',
        author: '— Donghai Longgong · Customer Service Manager',
        image: '/app/site/case-donghai.jpg',
        position: '50% 58%',
      },
      {
        id: 'yihao',
        name: 'Yihao Hot Spring',
        category: 'Hot spring · Leisure',
        quote:
          'Therapist photos, profiles and on-duty status are all shown in one place. The front desk no longer has to answer the same questions repeatedly, management is more straightforward, and we save a lot of time on communication.',
        author: '— Yihao Hot Spring · Front Desk',
        image: '/app/site/case-yihao.jpg',
      },
      {
        id: 'ur',
        name: 'UR SPA',
        category: 'Luxury hotel spa',
        quote:
          'We care a lot about customer experience and how our services are presented. Sakura Album makes therapist information clearer, lets guests learn about our staff in advance, and makes booking more convenient.',
        author: '— UR SPA · Manager',
        image: '/app/site/case-ur.jpg',
      },
    ],
  },
  faq: {
    title: 'Frequently asked questions',
    subtitle: 'About setup, usage, expiry, payment and data security',
    groups: [
      {
        title: 'Setup & usage',
        items: [
          {
            q: 'Can I really go live in 3 minutes?',
            a: 'After signing up, follow the guide to add staff and upload photos. The system generates your album link automatically, so you can share it in as little as 3 minutes. The optional add-on service also includes data entry for 10 staff if you prefer us to help.',
          },
          {
            q: 'Do customers need to install an app?',
            a: 'No. The album is an H5 web page. Customers can open the link in Telegram, WhatsApp or any mobile browser, with Chinese and English support.',
          },
          {
            q: 'How do staff statuses update?',
            a: 'Owners or front desk can tap to switch between free / busy / waiting / off. Busy sessions can be timed and return to free automatically; the album syncs in as little as 10 seconds.',
          },
          {
            q: 'Which shops is Sakura Album for?',
            a: 'It is built for wellness centres, massage shops, foot spa, hot spring / spa, hotel SPA and beauty salons that need to show customers who is on duty today — especially Chinese wellness and massage shops in Kuala Lumpur.',
          },
          {
            q: 'How is it better than sending photos in a Telegram group?',
            a: 'Photos in Telegram groups get buried and statuses cannot update in real time. Sakura Album uses one link to show on-duty staff, categories and live status, so customers can check for themselves and the front desk answers fewer questions.',
          },
          {
            q: 'Can I use my own domain?',
            a: 'The Premium plan supports custom domains such as album.yourshop.com. Once bound, we help you complete DNS and certificate setup.',
          },
        ],
      },
      {
        title: 'Pricing & payment',
        items: [
          {
            q: 'What happens when my plan expires?',
            a: 'We send Telegram reminders 7 / 3 / 1 days before expiry. There is a 3-day grace period after expiry during which the album stays available. After the grace period the album is suspended and the dashboard becomes read-only until you renew.',
          },
          {
            q: 'Can I upgrade or downgrade anytime?',
            a: 'Yes. Contact support and we will handle it. The new quota takes effect immediately and billing follows the new plan.',
          },
          {
            q: 'How do I pay?',
            a: 'Contact us on Telegram',
            link: { text: '@welo001', href: 'https://t.me/welo001' },
            aAfter: 'We accept USDT, Alipay and WeChat Pay. Generate an invoice in the dashboard, pay, then contact us to confirm.',
          },
          {
            q: 'Will I be charged automatically after the trial?',
            a: 'No. The 14-day free trial requires no credit card and never auto-charges. After the trial, you decide whether to subscribe.',
          },
        ],
      },
      {
        title: 'Data & security',
        items: [
          {
            q: 'Where is my data stored?',
            a: 'Data is stored in a secure cloud, encrypted in transit via HTTPS, with daily automatic backups. We never sell your data to third parties.',
          },
          {
            q: 'Are staff photos and profiles safe?',
            a: "Staff photos and personal details require the staff member's consent before the shop uploads and displays them. Data is encrypted in transit via HTTPS, accessible only to authorised personnel, and never sold to third parties.",
          },
          {
            q: 'Do you support Malay?',
            a: 'Pro supports Chinese / English. Premium supports Chinese / English / Malay so you can serve local customers in different languages.',
          },
        ],
      },
    ],
    stillTitle: 'Still have questions?',
    stillDesc: 'Contact us via Telegram or email, or start a 14-day free trial.',
  },
  privacy: {
    title: 'Privacy Policy',
    updated: 'Last updated: December 2026',
    intro:
      'Sakura Album ("we", "us") respects and protects your personal data. This policy explains how we collect, use and protect your information under Malaysia\'s Personal Data Protection Act 2010 (PDPA 2010).',
    sections: [
      {
        heading: 'Information we collect',
        paragraphs: [
          'Shop contact details: shop name, contact name, WhatsApp / phone number and email address.',
          'Staff details and photos: staff names, codes, bios, photos and videos entered by the shop in the dashboard.',
          'Album analytics: anonymous page views and WhatsApp click counts that do not identify individuals.',
        ],
      },
      {
        heading: 'Consent and use (PDPA 2010)',
        paragraphs: [
          "Staff photos and personal details must be provided with the staff member's consent before the shop uploads and displays them in the album.",
          'Shop contact details are used to activate accounts, send expiry reminders and provide support, and are not used for undisclosed purposes.',
          'If you do not provide necessary information, we may not be able to activate or continue providing the service.',
        ],
      },
      {
        heading: 'Storage and security',
        paragraphs: [
          'Data is stored in a secure cloud and encrypted in transit via HTTPS.',
          'We run daily automatic backups retained for 7 days; only authorised personnel can access the data.',
          'Passwords are stored as PBKDF2 hashes; we cannot view your plaintext password.',
        ],
      },
      {
        heading: 'Data sharing',
        paragraphs: [
          'We do not sell your data to third parties.',
          'We process or disclose data only as necessary to provide the service or when required by law.',
        ],
      },
      {
        heading: 'Your rights',
        paragraphs: [
          'Under PDPA 2010, you have the right to access, correct or request deletion of your personal data, and to withdraw consent to its use.',
          'To exercise these rights, contact us via the email or Telegram below and we will respond within a reasonable period.',
        ],
      },
      {
        heading: 'Contact us',
        paragraphs: ['Email: photoadmin@welotg.com', 'Telegram: @welo001'],
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    updated: 'Last updated: December 2026',
    intro: "Welcome to Sakura Album Today's Staff Album. By using our service you agree to the following terms.",
    sections: [
      {
        heading: 'Service description',
        paragraphs: [
          'Sakura Album provides a "Today\'s Staff Album" SaaS service for wellness and massage shops in Kuala Lumpur, including the merchant dashboard, H5 album, plans and technical support.',
          'The album displays staff on duty, staff introductions and booking contact details. It does not provide online payment or appointment scheduling.',
        ],
      },
      {
        heading: 'Subscription and trial',
        paragraphs: [
          'New shops receive a 14-day free trial with all features and no credit card required.',
          'After the trial, subscriptions are billed per plan: Basic 20 USDT/month or 200 USDT/year; Pro 50 USDT/month or 500 USDT/year; Premium 99 USDT/month or 990 USDT/year.',
          'Optional add-on service 100 USDT: one-time onboarding service fee (includes data entry for 10 staff, tutorials and customer support). Yearly plans include 2 months free.',
        ],
      },
      {
        heading: 'Expiry and grace period',
        paragraphs: [
          'We send Telegram reminders 7 / 3 / 1 days before expiry.',
          'There is a 3-day grace period after expiry during which the album remains accessible. After the grace period the service is suspended automatically: the album shows a paused page and the dashboard becomes read-only.',
          'After renewal and payment confirmation, we mark the invoice paid, extend the period automatically and restore the service.',
        ],
      },
      {
        heading: 'Payment',
        paragraphs: [
          'We accept USDT, Alipay and WeChat Pay.',
          'Generate a renewal invoice in the dashboard, pay, then contact us to confirm. Once marked paid in the admin console, your subscription period is extended.',
        ],
      },
      {
        heading: 'Content rules',
        paragraphs: [
          'This service is for legitimate wellness and massage services only. Use wording such as "today\'s staff / staff introduction / booking".',
          'Adult content, suggestive wording and explicit images are prohibited. Staff photos require the staff member\'s consent.',
          'Violating content will be removed, and accounts with serious violations will be suspended.',
        ],
      },
      {
        heading: 'Liability and termination',
        paragraphs: [
          'Shops may stop renewing at any time. We may suspend or terminate service for violations, non-payment or unlawful use.',
          'For interruptions caused by force majeure or third-party infrastructure failures, we will make reasonable efforts to restore service but are not liable for indirect losses.',
        ],
      },
    ],
  },
  footer: {
    tagline: "Today's Staff Album for wellness and massage shops",
    tagline2: 'Making staff presentation simpler and making shop operations easier.',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    contact: 'Contact us',
    rights: '© 2026 Sakura Album.',
    product: 'Product',
    support: 'Support',
    language: 'Language',
  },
  notFound: {
    title: 'Page not found',
    desc: 'The page you are looking for does not exist or has moved.',
    cta: 'Back to home',
  },
};

export const siteDicts: Record<SiteLang, SiteDict> = { zh, en };

export const SITE_LANG_KEY = 'kl_site_lang';
