export type SiteLang = 'zh' | 'en';

export interface SitePlan {
  id: 'basic' | 'pro' | 'multi';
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
}

export interface SiteSection {
  heading: string;
  paragraphs: string[];
}

export interface SiteDict {
  brand: string;
  brandSub: string;
  nav: { home: string; pricing: string; cases: string; faq: string };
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
  };
  common: {
    setupFeeTitle: string;
    setupFeeDesc: string;
    trialNote: string;
    yearlyNote: string;
    currencyNote: string;
    email: string;
    whatsapp: string;
  };
  home: {
    badge: string;
    heroTitle: string;
    heroSubtitle: string;
    heroDesc: string;
    heroPoints: string[];
    pointsTitle: string;
    pointsSubtitle: string;
    points: Array<{ title: string; desc: string }>;
    featuresTitle: string;
    featuresSubtitle: string;
    features: Array<{ title: string; desc: string }>;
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
    placeholderTitle: string;
    placeholderDesc: string;
    offerTitle: string;
    offerDesc: string;
    offerItems: string[];
    quotePlaceholder: string;
    quoteAuthor: string;
    ctaTitle: string;
    ctaDesc: string;
  };
  faq: {
    title: string;
    subtitle: string;
    items: SiteFaq[];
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
    privacy: string;
    terms: string;
    contact: string;
    rights: string;
  };
  notFound: {
    title: string;
    desc: string;
    cta: string;
  };
}

const zh: SiteDict = {
  brand: 'KL Album',
  brandSub: '今日在岗相册',
  nav: { home: '首页', pricing: '价格', cases: '案例', faq: '常见问题' },
  cta: {
    trial: '免费试用 14 天',
    login: '登录',
    contact: '联系开通',
    viewPricing: '查看完整价格',
    viewCases: '查看案例',
    viewFaq: '查看全部常见问题',
    backHome: '返回首页',
    submit: '提交咨询',
    submitting: '提交中…',
  },
  common: {
    setupFeeTitle: '开通费 RM 300',
    setupFeeDesc: '含代录 10 名技师、30 分钟远程培训、WhatsApp 支持群',
    trialNote: '14 天免费试用，全功能，无需信用卡',
    yearlyNote: '年付送 1 个月',
    currencyNote: '价格单位：马来西亚林吉特（MYR）',
    email: 'hello@welotg.com',
    whatsapp: '+60 12-345 6789',
  },
  home: {
    badge: '吉隆坡养生按摩店专用',
    heroTitle: '3 分钟上线你的技师相册',
    heroSubtitle: '手机打开即用 · 中英双语 · WhatsApp 一键联系',
    heroDesc:
      '给吉隆坡养生按摩店用的「今日在岗相册」：后台 3 分钟录完技师，客人实时看到谁空闲，WhatsApp 一键预约。',
    heroPoints: ['3 分钟上线', '实时在岗状态', '客人免装 App', '中英双语', '月付无压力'],
    pointsTitle: '为什么选择 KL Album',
    pointsSubtitle: '专为吉隆坡华人养生按摩店设计，开箱即用',
    points: [
      { title: '3 分钟上线', desc: '注册 → 录技师 → 发链接，不用等开发。' },
      { title: '实时在岗', desc: '空闲 / 上钟 / 等待一目了然，到点自动回空闲。' },
      { title: '客人不用装 App', desc: '微信 / WhatsApp 里点开就能看。' },
      { title: '中英双语 + WhatsApp 一键联系', desc: '本地客人也看得懂，点一下直接预约。' },
      { title: '月付无压力，随时可停', desc: '基础版 RM 99/月起，年付更省 2 个月。' },
    ],
    featuresTitle: '三件事，一部手机就够',
    featuresSubtitle: '从后台录入到客人浏览，全流程手机完成',
    features: [
      {
        title: '实时在岗状态',
        desc: '空闲 / 上钟 / 等待一目了然，上钟到点自动回到空闲，客人看到的就是最新状态。',
      },
      {
        title: '相册 H5 免装 App',
        desc: '客人不用下载 App，在微信 / WhatsApp 里点开链接就能看今日在岗技师与介绍。',
      },
      {
        title: '后台 3 分钟录完',
        desc: '注册后录入技师、上传照片、发链接即可上线；支持分区、双语与 WhatsApp 一键预约。',
      },
    ],
    pricingTitle: '简单透明的价格',
    pricingSubtitle: '月付无压力，随时可停；年付送 1 个月',
    casesTitle: '标杆店案例',
    casesSubtitle: '标杆店案例征集中',
    faqTitle: '常见问题',
    faqSubtitle: '关于上线、使用与付款的常见问题',
    ctaTitle: '准备好 3 分钟上线你的技师相册了吗？',
    ctaDesc: '免费试用 14 天，无需信用卡。也可以留下联系方式，我们会在 1 个工作日内联系你。',
    formTitle: '预约演示 / 咨询开通',
    formSubtitle: '留下店铺信息，我们会通过 WhatsApp 或电话联系你',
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
    formSuccessBody: '我们已收到你的咨询，会尽快通过 WhatsApp 或电话联系你。',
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
        name: '基础 Basic',
        tagline: '单店起步，够用不贵',
        month: 'RM 99 / 月',
        year: 'RM 990 / 年',
        features: ['15 位技师', '照片 5 张 / 人', '分区 3 个', '中 / 英双语', '1 家门店'],
        cta: '免费试用 14 天',
      },
      {
        id: 'pro',
        name: '专业 Pro',
        tagline: '最受欢迎，适合成长中的门店',
        month: 'RM 199 / 月',
        year: 'RM 1,990 / 年',
        features: [
          '40 位技师',
          '照片 10 张 / 人',
          '视频 3 条 / 人',
          '分区 8 个',
          '自定义域名',
          '技师自助端',
          '中 / 英双语',
          '1 家门店',
        ],
        cta: '免费试用 14 天',
        highlight: true,
      },
      {
        id: 'multi',
        name: '多门店 Multi',
        tagline: '多店连锁，统一管理',
        month: 'RM 399 / 月',
        year: 'RM 3,990 / 年',
        features: [
          '100 位技师',
          '照片 10 张 / 人',
          '视频 5 条 / 人',
          '分区不限',
          '自定义域名',
          '技师自助端',
          '中 / 英 / 马来语',
          '3 家门店',
        ],
        cta: '免费试用 14 天',
      },
    ],
    compareHead: ['功能', '基础 Basic', '专业 Pro', '多门店 Multi'],
    compareRows: [
      { label: '月付', values: ['RM 99', 'RM 199', 'RM 399'] },
      { label: '年付（送 1 个月）', values: ['RM 990', 'RM 1,990', 'RM 3,990'] },
      { label: '技师数', values: ['15', '40', '100'] },
      { label: '照片 / 人', values: ['5', '10', '10'] },
      { label: '视频 / 人', values: ['—', '3', '5'] },
      { label: '分区数', values: ['3', '8', '不限'] },
      { label: '自定义域名', values: ['—', '✓', '✓'] },
      { label: '技师自助端', values: ['—', '✓', '✓'] },
      { label: '语言', values: ['中 / 英', '中 / 英', '中 / 英 / 马来'] },
      { label: '门店数', values: ['1', '1', '3'] },
    ],
    setupTitle: '开通费 RM 300',
    setupItems: ['代录 10 名技师', '30 分钟远程培训', 'WhatsApp 支持群'],
    setupNote: '开通费为一次性费用；14 天免费试用期间无需支付，也无需信用卡。',
    yearlyTitle: '年付送 1 个月',
    yearlyDesc: '年付相当于 10 个月价格，比月付省 2 个月；适合确定长期使用的门店。',
    paymentTitle: '付款方式',
    paymentDesc:
      '支持银行转账（Bank Transfer）与 DuitNow。在后台生成账单后付款，联系平台确认，平台标记已付后自动延长有效期。',
    faqTitle: '价格常见问题',
    faqs: [
      {
        q: '可以随时升级或降级套餐吗？',
        a: '可以。联系平台客服处理，套餐变更后配额立即生效，费用按新套餐计算。',
      },
      {
        q: '年付和月付有什么区别？',
        a: '年付送 1 个月（相当于 10 个月价格），比月付省 2 个月；功能完全一致。',
      },
      {
        q: '开通费包含什么？',
        a: '开通费 RM 300 含代录 10 名技师、30 分钟远程培训与 WhatsApp 支持群。',
      },
      { q: '怎么付款？', a: '支持银行转账 / DuitNow，联系开通。' },
    ],
  },
  cases: {
    title: '标杆店案例',
    subtitle: '真实门店使用反馈与截图',
    placeholderTitle: '标杆店案例征集中',
    placeholderDesc:
      '我们正在征集前 1–2 家标杆客户：免费或半价使用，换取案例授权 + 一句话评价 + 允许截图。',
    offerTitle: '标杆客户计划',
    offerDesc:
      '前 1–2 家标杆客户可享免费或半价，条件是：授权我们使用门店案例、提供一句话评价、允许在官网展示相册截图（可隐去敏感信息）。',
    offerItems: ['免费或半价使用', '案例授权', '一句话评价', '允许截图展示'],
    quotePlaceholder: '「后台 3 分钟录完技师，客人打开链接就能看到谁空闲，WhatsApp 预约也方便多了。」',
    quoteAuthor: '— 标杆店店长（征集中）',
    ctaTitle: '想成为第一家标杆店？',
    ctaDesc: '留下联系方式，我们会说明标杆客户计划的具体权益。',
  },
  faq: {
    title: '常见问题',
    subtitle: '关于上线、使用、到期与付款',
    items: [
      {
        q: '3 分钟真的能上线吗？',
        a: '注册后按引导录入技师、上传照片，系统会自动生成相册链接，最快 3 分钟即可分享给客人；开通费含代录 10 名技师，也可以帮你在 1 天内完成。',
      },
      {
        q: '客人需要安装 App 吗？',
        a: '不需要。相册是 H5 网页，在微信、WhatsApp 或手机浏览器里点开链接即可查看，支持中英双语。',
      },
      {
        q: '技师状态怎么更新？',
        a: '店长或前台在后台点一下即可切换空闲 / 上钟 / 等待 / 休息；上钟可设置时长，到点自动回到空闲，相册约 1 分钟内同步。',
      },
      {
        q: '到期会怎样？',
        a: '到期前 7 / 3 / 1 天会通过 Telegram 提醒；到期后有 3 天宽限期，相册仍可访问；宽限期后自动停用，相册显示暂停服务，续费后恢复。',
      },
      {
        q: '能绑自己的域名吗？',
        a: '专业版（Pro）与多门店版（Multi）支持绑定自己的域名，例如 album.yourshop.com；绑定后由平台协助完成解析与证书配置。',
      },
      {
        q: '数据存在哪里？',
        a: '数据存储于 Cloudflare 的 D1 / R2 / KV 基础设施，每日自动备份；我们不会向第三方出售你的数据。',
      },
      {
        q: '怎么付款？',
        a: '支持银行转账（Bank Transfer）与 DuitNow。在后台生成账单后付款，联系平台确认，平台标记已付后自动延长有效期。',
      },
    ],
    stillTitle: '还有其他问题？',
    stillDesc: '通过 WhatsApp 或邮箱联系我们，或直接免费试用 14 天。',
  },
  privacy: {
    title: '隐私政策',
    updated: '最后更新：2026 年 12 月',
    intro:
      'KL Album（「我们」）尊重并保护你的个人资料。本政策说明我们如何依据马来西亚《2010 年个人数据保护法》（PDPA 2010）收集、使用与保护你的信息。',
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
          '数据存储于 Cloudflare 的 Workers / D1 / KV / R2 基础设施，并通过 HTTPS 传输。',
          '我们每日自动备份，保留最近 7 天；仅授权人员可访问相关数据。',
          '密码使用 PBKDF2 哈希存储，我们无法查看你的明文密码。',
        ],
      },
      {
        heading: '数据共享',
        paragraphs: [
          '我们不会向第三方出售你的数据。',
          '仅在为提供服务所必需（如 Cloudflare 基础设施）或法律要求时，才会处理或披露相关数据。',
        ],
      },
      {
        heading: '你的权利',
        paragraphs: [
          '根据 PDPA 2010，你有权查阅、更正或要求删除你的个人资料，也可以撤回对资料使用的同意。',
          '如需行使上述权利，请通过本页底部的邮箱或 WhatsApp 联系我们，我们会在合理期限内处理。',
        ],
      },
      {
        heading: '联系我们',
        paragraphs: [
          '邮箱：hello@welotg.com',
          'WhatsApp：+60 12-345 6789',
        ],
      },
    ],
  },
  terms: {
    title: '服务条款',
    updated: '最后更新：2026 年 12 月',
    intro: '欢迎使用 KL Album 今日在岗相册服务。使用我们的服务即表示你同意以下条款。',
    sections: [
      {
        heading: '服务说明',
        paragraphs: [
          'KL Album 为吉隆坡养生按摩店提供「今日在岗相册」SaaS 服务，包括商家后台、相册 H5、套餐与技术支持。',
          '相册用于展示今日在岗技师、技师介绍与预约联系方式，不提供在线支付或预约排钟功能。',
        ],
      },
      {
        heading: '订阅与试用',
        paragraphs: [
          '新店可免费试用 14 天（全功能，无需信用卡）。',
          '试用结束后按所选套餐订阅：基础版 RM 99/月 或 RM 990/年；专业版 RM 199/月 或 RM 1,990/年；多门店版 RM 399/月 或 RM 3,990/年。',
          '开通费 RM 300（含代录 10 名技师、30 分钟远程培训、WhatsApp 支持群）。年付送 1 个月。',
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
          '支持银行转账（Bank Transfer）与 DuitNow。',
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
    tagline: '给吉隆坡养生按摩店用的今日在岗相册',
    privacy: '隐私政策',
    terms: '服务条款',
    contact: '联系我们',
    rights: '© 2026 KL Album. 保留所有权利。',
  },
  notFound: {
    title: '页面不存在',
    desc: '你访问的页面不存在或已移动。',
    cta: '返回首页',
  },
};

const en: SiteDict = {
  brand: 'KL Album',
  brandSub: "Today's Staff Album",
  nav: { home: 'Home', pricing: 'Pricing', cases: 'Cases', faq: 'FAQ' },
  cta: {
    trial: 'Start 14-day free trial',
    login: 'Log in',
    contact: 'Contact us',
    viewPricing: 'View full pricing',
    viewCases: 'View cases',
    viewFaq: 'View all FAQ',
    backHome: 'Back to home',
    submit: 'Send enquiry',
    submitting: 'Sending…',
  },
  common: {
    setupFeeTitle: 'Setup fee RM 300',
    setupFeeDesc: 'Includes data entry for 10 staff, 30-min remote training, WhatsApp support group',
    trialNote: '14-day free trial, all features, no credit card required',
    yearlyNote: 'Yearly plan includes 1 month free',
    currencyNote: 'Prices in Malaysian Ringgit (MYR)',
    email: 'hello@welotg.com',
    whatsapp: '+60 12-345 6789',
  },
  home: {
    badge: 'Built for KL wellness & massage shops',
    heroTitle: 'Launch your staff album in 3 minutes',
    heroSubtitle: 'Open on any phone · Chinese & English · One-tap WhatsApp contact',
    heroDesc:
      "Today's Staff Album for Kuala Lumpur wellness and massage shops: enter your staff in 3 minutes, let customers see who is available in real time, and book via WhatsApp in one tap.",
    heroPoints: ['Live in 3 minutes', 'Real-time availability', 'No app for customers', 'Bilingual', 'Cancel anytime'],
    pointsTitle: 'Why KL Album',
    pointsSubtitle: 'Designed for Chinese wellness and massage shops in Kuala Lumpur',
    points: [
      { title: 'Live in 3 minutes', desc: 'Sign up, add staff, share the link — no development wait.' },
      { title: 'Real-time availability', desc: 'Free / busy / waiting at a glance; auto-returns to free when time is up.' },
      { title: 'No app for customers', desc: 'Open the link in WeChat or WhatsApp and browse instantly.' },
      { title: 'Bilingual + one-tap WhatsApp', desc: 'Local customers understand it; tap once to book.' },
      { title: 'Affordable monthly plans', desc: 'From RM 99/month; yearly saves 2 months.' },
    ],
    featuresTitle: 'Three things, one phone is enough',
    featuresSubtitle: 'From back-office entry to customer browsing, all on mobile',
    features: [
      {
        title: 'Real-time availability',
        desc: 'Free / busy / waiting at a glance. Busy sessions auto-return to free when time is up, so customers always see the latest status.',
      },
      {
        title: 'H5 album, no app install',
        desc: 'Customers do not need to install an app. Open the link in WeChat, WhatsApp or any mobile browser to see staff on duty today.',
      },
      {
        title: 'Set up in 3 minutes',
        desc: 'Sign up, add staff, upload photos and share your link. Supports zones, bilingual display and one-tap WhatsApp booking.',
      },
    ],
    pricingTitle: 'Simple, transparent pricing',
    pricingSubtitle: 'Monthly with no pressure, cancel anytime; yearly includes 1 month free',
    casesTitle: 'Reference shops',
    casesSubtitle: 'Reference shop cases coming soon',
    faqTitle: 'Frequently asked questions',
    faqSubtitle: 'About setup, usage and payment',
    ctaTitle: 'Ready to launch your staff album in 3 minutes?',
    ctaDesc:
      'Start a 14-day free trial with no credit card. Or leave your contact details and we will get back to you within 1 business day.',
    formTitle: 'Book a demo / enquire',
    formSubtitle: 'Leave your shop details and we will contact you via WhatsApp or phone',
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
    formSuccessBody: 'We have received your enquiry and will contact you via WhatsApp or phone soon.',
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
        month: 'RM 99 / month',
        year: 'RM 990 / year',
        features: ['15 staff', '5 photos / staff', '3 zones', 'Chinese / English', '1 shop'],
        cta: 'Start 14-day free trial',
      },
      {
        id: 'pro',
        name: 'Pro',
        tagline: 'Most popular for growing shops',
        month: 'RM 199 / month',
        year: 'RM 1,990 / year',
        features: [
          '40 staff',
          '10 photos / staff',
          '3 videos / staff',
          '8 zones',
          'Custom domain',
          'Staff portal',
          'Chinese / English',
          '1 shop',
        ],
        cta: 'Start 14-day free trial',
        highlight: true,
      },
      {
        id: 'multi',
        name: 'Multi',
        tagline: 'For multi-shop groups',
        month: 'RM 399 / month',
        year: 'RM 3,990 / year',
        features: [
          '100 staff',
          '10 photos / staff',
          '5 videos / staff',
          'Unlimited zones',
          'Custom domain',
          'Staff portal',
          'Chinese / English / Malay',
          '3 shops',
        ],
        cta: 'Start 14-day free trial',
      },
    ],
    compareHead: ['Feature', 'Basic', 'Pro', 'Multi'],
    compareRows: [
      { label: 'Monthly', values: ['RM 99', 'RM 199', 'RM 399'] },
      { label: 'Yearly (1 month free)', values: ['RM 990', 'RM 1,990', 'RM 3,990'] },
      { label: 'Staff', values: ['15', '40', '100'] },
      { label: 'Photos / staff', values: ['5', '10', '10'] },
      { label: 'Videos / staff', values: ['—', '3', '5'] },
      { label: 'Zones', values: ['3', '8', 'Unlimited'] },
      { label: 'Custom domain', values: ['—', '✓', '✓'] },
      { label: 'Staff portal', values: ['—', '✓', '✓'] },
      { label: 'Languages', values: ['ZH / EN', 'ZH / EN', 'ZH / EN / MS'] },
      { label: 'Shops', values: ['1', '1', '3'] },
    ],
    setupTitle: 'Setup fee RM 300',
    setupItems: ['Data entry for 10 staff', '30-min remote training', 'WhatsApp support group'],
    setupNote: 'One-time setup fee. Nothing to pay during the 14-day free trial, and no credit card required.',
    yearlyTitle: 'Yearly includes 1 month free',
    yearlyDesc: 'Yearly costs 10 months and saves 2 months compared with monthly billing. Ideal for shops planning long term.',
    paymentTitle: 'Payment methods',
    paymentDesc:
      'We accept bank transfer and DuitNow. Generate an invoice in the dashboard, pay, then contact us to confirm; once marked paid, your subscription is extended automatically.',
    faqTitle: 'Pricing FAQ',
    faqs: [
      {
        q: 'Can I upgrade or downgrade anytime?',
        a: 'Yes. Contact support and we will change your plan; quotas take effect immediately and billing follows the new plan.',
      },
      {
        q: 'What is the difference between monthly and yearly?',
        a: 'Yearly includes 1 month free (10 months price), saving 2 months compared with monthly. Features are identical.',
      },
      {
        q: 'What does the setup fee include?',
        a: 'The RM 300 setup fee includes data entry for 10 staff, 30 minutes of remote training and a WhatsApp support group.',
      },
      { q: 'How do I pay?', a: 'Bank transfer or DuitNow. Contact us to get started.' },
    ],
  },
  cases: {
    title: 'Reference shops',
    subtitle: 'Real feedback and screenshots from shops',
    placeholderTitle: 'Reference shop cases coming soon',
    placeholderDesc:
      'We are looking for our first 1–2 reference customers: free or half-price usage in exchange for case permission, a one-line review and screenshot approval.',
    offerTitle: 'Reference customer programme',
    offerDesc:
      'The first 1–2 reference customers enjoy free or half-price usage in exchange for permission to use their shop case, a one-line review and approval to show album screenshots on our website (sensitive details can be hidden).',
    offerItems: ['Free or half price', 'Case permission', 'One-line review', 'Screenshot approval'],
    quotePlaceholder:
      '"I entered all staff in 3 minutes, and customers can open the link to see who is free. WhatsApp booking is much easier now."',
    quoteAuthor: '— Reference shop owner (coming soon)',
    ctaTitle: 'Want to be our first reference shop?',
    ctaDesc: 'Leave your contact details and we will explain the reference customer programme.',
  },
  faq: {
    title: 'Frequently asked questions',
    subtitle: 'About setup, usage, expiry and payment',
    items: [
      {
        q: 'Can I really go live in 3 minutes?',
        a: 'After signing up, follow the guide to add staff and upload photos. The system generates your album link automatically, so you can share it in as little as 3 minutes. The setup fee also includes data entry for 10 staff if you prefer us to help.',
      },
      {
        q: 'Do customers need to install an app?',
        a: 'No. The album is an H5 web page. Customers can open the link in WeChat, WhatsApp or any mobile browser, with Chinese and English support.',
      },
      {
        q: 'How do staff statuses update?',
        a: 'Owners or front desk can tap to switch between free / busy / waiting / off. Busy sessions can be timed and return to free automatically; the album syncs within about 1 minute.',
      },
      {
        q: 'What happens when my plan expires?',
        a: 'We send Telegram reminders 7 / 3 / 1 days before expiry. There is a 3-day grace period after expiry during which the album stays available. After the grace period the album is suspended and the dashboard becomes read-only until you renew.',
      },
      {
        q: 'Can I use my own domain?',
        a: 'Pro and Multi plans support custom domains such as album.yourshop.com. Once bound, we help you complete DNS and certificate setup.',
      },
      {
        q: 'Where is my data stored?',
        a: 'Data is stored on Cloudflare D1 / R2 / KV infrastructure with daily automatic backups. We never sell your data to third parties.',
      },
      {
        q: 'How do I pay?',
        a: 'We accept bank transfer and DuitNow. Generate an invoice in the dashboard, pay, then contact us to confirm; once marked paid, your subscription is extended automatically.',
      },
    ],
    stillTitle: 'Still have questions?',
    stillDesc: 'Contact us via WhatsApp or email, or start a 14-day free trial.',
  },
  privacy: {
    title: 'Privacy Policy',
    updated: 'Last updated: December 2026',
    intro:
      'KL Album ("we", "us") respects and protects your personal data. This policy explains how we collect, use and protect your information under Malaysia\'s Personal Data Protection Act 2010 (PDPA 2010).',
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
          'Staff photos and personal details must be provided with the staff member\'s consent before the shop uploads and displays them in the album.',
          'Shop contact details are used to activate accounts, send expiry reminders and provide support, and are not used for undisclosed purposes.',
          'If you do not provide necessary information, we may not be able to activate or continue providing the service.',
        ],
      },
      {
        heading: 'Storage and security',
        paragraphs: [
          'Data is stored on Cloudflare Workers / D1 / KV / R2 infrastructure and transmitted over HTTPS.',
          'We run daily automatic backups retained for 7 days; only authorised personnel can access the data.',
          'Passwords are stored as PBKDF2 hashes; we cannot view your plaintext password.',
        ],
      },
      {
        heading: 'Data sharing',
        paragraphs: [
          'We do not sell your data to third parties.',
          'We process or disclose data only as necessary to provide the service (such as Cloudflare infrastructure) or when required by law.',
        ],
      },
      {
        heading: 'Your rights',
        paragraphs: [
          'Under PDPA 2010, you have the right to access, correct or request deletion of your personal data, and to withdraw consent to its use.',
          'To exercise these rights, contact us via the email or WhatsApp below and we will respond within a reasonable period.',
        ],
      },
      {
        heading: 'Contact us',
        paragraphs: ['Email: hello@welotg.com', 'WhatsApp: +60 12-345 6789'],
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    updated: 'Last updated: December 2026',
    intro: 'Welcome to KL Album Today\'s Staff Album. By using our service you agree to the following terms.',
    sections: [
      {
        heading: 'Service description',
        paragraphs: [
          'KL Album provides a "Today\'s Staff Album" SaaS service for wellness and massage shops in Kuala Lumpur, including the merchant dashboard, H5 album, plans and technical support.',
          'The album displays staff on duty, staff introductions and booking contact details. It does not provide online payment or appointment scheduling.',
        ],
      },
      {
        heading: 'Subscription and trial',
        paragraphs: [
          'New shops receive a 14-day free trial with all features and no credit card required.',
          'After the trial, subscriptions are billed per plan: Basic RM 99/month or RM 990/year; Pro RM 199/month or RM 1,990/year; Multi RM 399/month or RM 3,990/year.',
          'Setup fee RM 300 (includes data entry for 10 staff, 30-min remote training and a WhatsApp support group). Yearly plans include 1 month free.',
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
          'We accept bank transfer and DuitNow.',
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
    tagline: "Today's Staff Album for KL wellness and massage shops",
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    contact: 'Contact us',
    rights: '© 2026 KL Album. All rights reserved.',
  },
  notFound: {
    title: 'Page not found',
    desc: 'The page you are looking for does not exist or has moved.',
    cta: 'Back to home',
  },
};

export const siteDicts: Record<SiteLang, SiteDict> = { zh, en };

export const SITE_LANG_KEY = 'kl_site_lang';
