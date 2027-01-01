// Bilingual legal pages. All content is static HTML and readable without JavaScript.
export const CONTACT = 'finotc19@gmail.com'
const mail = '<a href="mailto:' + CONTACT + '">' + CONTACT + '</a>'
const del = '<a href="mailto:' + CONTACT + '?subject=Malaysia%20Property%20Intelligence%20-%20Personal%20data%20request">' + CONTACT + '</a>'

export const legalPages = [
  {
    slug: 'privacy',
    title: '隐私政策 · Privacy Policy | Malaysia Property Intelligence',
    desc: '马来西亚房地产智能平台如何收集、使用、保存和删除个人数据。How Malaysia Property Intelligence collects, uses, stores and deletes personal data.',
    zh: {
      h1: '隐私政策',
      intro: '本政策说明马来西亚房地产智能平台（Malaysia Property Intelligence，my-property-intel.vercel.app，下称“本站”）如何处理个人数据。你可以不登录浏览楼盘信息。本站收集的个人数据仅用于提供和改进网站功能。',
      sections: [
        ['Google 登录', ['使用 Google 登录时，本站会从 Google 获取你的姓名、电子邮箱、Google 账号 ID 和头像。这些资料仅用于识别你、显示你的账号，并把你保存的数据关联到你的账号。本站不会获取你的 Google 密码，也不会访问你的 Gmail 邮件或其他 Google 内容。不登录也可以浏览大部分内容。', '登录后，本站设置一个必要的会话 Cookie（mpi_session），其中包含上述账号资料，用于保持登录状态，最长 30 天有效；退出登录会清除该 Cookie。Google 登录组件由 Google 提供，Google 可能按其自己的隐私政策收集信息。']],
        ['你保存的房产和提醒', ['你在“我的房产”中保存的楼盘、买入价、面积、买入月份、贷款比例和租金，以及提醒设置（地区、最高价格、最低回报率和通知选项），会按你的 Google 账号分别保存，其他用户无法看到。']],
        ['公开讨论', ['你在讨论区发布的评论和附加的数字卡片是公开的，会同时显示你的姓名和头像（如有）。如果你在本站保存了该楼盘的房产记录，你的评论可能显示业主标记。你的电子邮箱不会公开显示。请不要发布你不想公开的个人信息。', '本站还会记录评论的回应和投票，以及用于防止刷屏的发帖时间记录。']],
        ['每周简报订阅', ['订阅每周区域房价简报时，本站保存你的电子邮箱、语言、订阅来源页面、自住或投资偏好，以及订阅时间和同意记录，仅用于发送这份简报。发邮件至 ' + mail + ' 即可退订。']],
        ['REN 中介注册', ['中介使用 Google 登录后注册，本站将其中介资料关联到该 Google 账号，并保存该账号的邮箱供管理员审核。本站收集姓名、REN 号码、公司名称及公司注册号、电话、WhatsApp、电子邮箱，以及 REN 卡和名片照片。REN 卡和名片用于核实中介身份，仅管理员可查看。', '审核通过后，中介评论会公开显示其姓名、REN 号码、公司和积分等级。中介达到相应等级，或开启为业主提供出租服务后，其 WhatsApp 或电话号码可能公开显示。']],
        ['业主出租信息', ['登录后，业主发布的出租房源会关联到其 Google 账号；房源信息（楼盘、房间数、租金和所授权的中介）会公开展示 60 天，续期后会延长。公开房源不会显示业主的 Google 账号。旧管理密钥可用于将以前的房源关联到 Google 账号。']],
        ['访问统计和安全', ['本站使用 Vercel Web Analytics，这是不使用 Cookie 的访问统计服务。本站记录浏览的页面、查看的楼盘、来源网站、推广链接参数、贷款比例调整，以及订阅、分享等功能的使用情况，用于了解和改进网站。', '为防止滥用，本站会使用 IP 地址（通常转为哈希值）等技术信息来限制重复投票和频繁发布；管理员登录失败时会记录 IP 地址。托管服务也可能产生常规的服务器日志。']],
        ['浏览器本地存储', ['本站会在你的浏览器中保存语言、显示模式、贷款和购房偏好等设置；旧版中介和出租业主的管理凭证可能仍保存在浏览器中，仅用于将旧资料关联到 Google 账号。标签页的临时存储还会记录本次访问的来源。你可以在浏览器设置中清除这些数据。']],
        ['存储和第三方', ['本站托管在 Vercel 上，用户保存的数据存储在 Vercel Blob 中。Vercel 以及其他服务提供商的服务器可能位于马来西亚境外。', '加载地图和楼盘图片时，你的浏览器会连接 OpenFreeMap、Esri 等地图服务，以及存放图片的服务器；加载 Google 头像时会连接 Google。这些服务会收到提供内容所需的信息，例如你的 IP 地址。点击 WhatsApp 或其他外部链接后，适用该服务自己的隐私政策。']],
        ['我们不出售数据', ['我们不出售你的个人数据，也不将其用于第三方广告。除上述为运行本站而使用的服务提供商、你自己公开的内容，或法律要求的情况外，我们不会披露你的个人数据。']],
        ['查看、更正和删除', ['在本站中，你可以删除自己保存的房产；Google 用户可以删除自己在讨论区发布的评论，业主可以移除自己的出租房源。', '如需查看、更正或删除你的个人数据，或撤回同意、取消订阅，请尽可能使用你在本站登记或订阅时所用的电子邮箱，发邮件至 ' + del + '，并说明你的要求。发布出租房源的匿名业主，请提供楼盘名称和大致发布时间。我们可能先核实你的身份，再处理请求。', '我们会在提供上述功能、处理你的请求或履行法律义务所需的期间内保留数据，直到你删除数据或我们根据你的请求删除数据。']],
        ['个人数据保护法和变更', ['本站按照马来西亚《2010年个人数据保护法》（Personal Data Protection Act 2010，PDPA 2010）处理适用的个人数据。', '本政策如有更新，我们会在此页面发布新版本并更新日期。有任何隐私问题，请联系 ' + mail + '。']],
      ],
    },
    en: {
      h1: 'Privacy Policy',
      intro: 'This policy explains how Malaysia Property Intelligence (马来西亚房地产智能平台, my-property-intel.vercel.app) handles personal data. You can browse property information without signing in. We collect personal data only to provide and improve the site.',
      sections: [
        ['Google sign-in', ['When you sign in with Google, we receive your name, email address, Google account ID and profile picture. We use these only to identify you, show your account and link your saved data to your account. We do not receive your Google password and cannot access your Gmail messages or other Google content.', 'After you sign in, we set a necessary session cookie (mpi_session) containing these account details to keep you signed in for up to 30 days. Signing out removes it. The Google sign-in component is provided by Google, which may collect information under its own privacy policy.']],
        ['Your properties and alert preferences', ['Properties you save in My properties — the project, purchase price, size, purchase month, loan percentage and rent — and your alert preferences (area, maximum price, minimum yield and notification options) are stored separately for your Google account. Other users cannot see them.']],
        ['Public discussions', ['Comments and number cards you post in discussions are public and appear with your name and profile picture, if any. If you have saved a property record for that project on this site, your comment may show an owner label. Your email address is not shown publicly. Do not post personal information you want to keep private.', 'We also record reactions and votes on comments, and posting times used to prevent spam.']],
        ['Weekly brief subscription', ['If you subscribe to the weekly area price brief, we store your email address, language, the page where you subscribed, your home-buying or investment preference, and the time and record of your consent. We use these only to send this brief. To unsubscribe, email ' + mail + '.']],
        ['REN agent registration', ['After signing in with Google, an agent registers and we link their agent details to that Google account, storing its email address for administrator review. We collect their name, REN number, agency name and agency registration number, phone number, WhatsApp number, email address, and photos of their REN card and business card. The REN card and business card are used to verify the agent and are accessible only to the administrator.', 'After approval, an agent’s comments publicly show their name, REN number, agency and tier. Their WhatsApp or phone number may be shown publicly when they reach the relevant tier or enable rental services for owners.']],
        ['Owner rental listings', ['When a signed-in owner posts a rental listing, it is linked to their Google account. The listing (project, number of rooms, rent and authorised agent) is shown publicly for 60 days unless renewed, without showing the owner’s Google account. A previous management key can be used to link earlier listings to a Google account.']],
        ['Analytics and security', ['We use Vercel Web Analytics, a cookie-less analytics service. We record pages viewed, projects opened, referring websites, campaign link parameters, loan percentage changes, and use of features such as subscribing and sharing, to understand and improve the site.', 'To prevent abuse, we use technical information such as IP addresses (usually converted to a hash) to limit repeated votes and frequent posting. We record the IP address of failed administrator sign-in attempts. Our hosting service may also generate standard server logs.']],
        ['Browser storage', ['Your browser stores settings such as language, display mode, and loan and home-buying preferences. Previous management credentials for agents and rental owners may remain in the browser only to link earlier content to a Google account. Temporary tab storage records where your visit came from. You can clear this data in your browser settings.']],
        ['Storage and third parties', ['The site is hosted on Vercel, and saved user data is stored in Vercel Blob. Vercel and other service providers may have servers outside Malaysia.', 'When maps and project photos load, your browser connects to map services such as OpenFreeMap and Esri and to the servers hosting the images. Google profile pictures are loaded from Google. These services receive information needed to deliver the content, such as your IP address. WhatsApp and other external links are governed by those services’ own privacy policies.']],
        ['We do not sell data', ['We do not sell your personal data or use it for third-party advertising. We do not disclose your personal data except to the service providers used to run the site as described above, when you make content public, or when required by law.']],
        ['Access, correction and deletion', ['On the site, you can delete saved properties. Google users can delete their own discussion comments, and owners can remove their rental listings.', 'To access, correct or delete your personal data, withdraw consent, or unsubscribe, email ' + del + ', preferably from the email address you used to sign in, register or subscribe, and tell us what you need. If you posted a rental listing anonymously, include the project name and approximate posting date. We may verify your identity before acting on a request. Deletion requests are handled by the site administrator.', 'We keep data for as long as needed to provide these features, handle your requests or meet legal obligations, until you delete it or we delete it at your request.']],
        ['Personal data protection and changes', ['We handle personal data in accordance with Malaysia’s Personal Data Protection Act 2010 (PDPA 2010), where it applies.', 'If this policy changes, we will publish the updated version on this page with a new date. For privacy questions, contact ' + mail + '.']],
      ],
    },
  },
  {
    slug: 'terms',
    title: '使用条款 · Terms of Use | Malaysia Property Intelligence',
    desc: '马来西亚房地产智能平台使用条款。Terms of Use for Malaysia Property Intelligence.',
    zh: {
      h1: '使用条款',
      intro: '使用马来西亚房地产智能平台（Malaysia Property Intelligence，my-property-intel.vercel.app，下称“本站”），即表示你同意以下条款。如果你不同意，请停止使用本站。',
      sections: [
        ['仅供参考，不构成财务建议', ['本站的成交价、叫价、租金、回报率、月供和投资收益均为公开资料的整理或根据假设所作的估算，仅供参考，不构成财务、投资、税务或法律建议。数据可能有误、不完整或未及时更新。买卖或租赁房产前，请自行核实，并咨询合格的专业人士。你需自行承担投资决定的风险。']],
        ['账号', ['所有用户使用同一个 Google 登录来管理「我的账户」页面中的房产、出租信息和中介身份。中介需注册 REN 资料并通过审核才能获得中介标记。请妥善保管你的账号，你对通过账号进行的活动负责。']],
        ['评论和发布内容', ['你对自己发布的内容负责。你可以保留内容的所有权；发布公开内容即表示你允许本站展示、保存该内容，以运营讨论区和出租信息功能。删除内容后，该内容将不再显示。', '请勿发布违法、虚假、骚扰、仇恨或侵犯他人隐私及知识产权的内容，也请勿发布垃圾广告。中介须提供真实资料，并声明自己代理或有利益关系的楼盘。其他用户和中介的评论仅代表其本人。本站可以隐藏或删除违规内容，并限制或停止相关账号的使用。']],
        ['合理使用', ['请勿干扰本站运行、未经授权访问他人数据、绕过安全措施，或通过自动化方式大量抓取本站内容而影响本站服务。本站内容仅供个人参考使用。']],
        ['内容和第三方', ['本站的文字、数据整理和界面受相关法律保护。楼盘照片、地图和来源数据的权利属于其各自的权利人。如果你认为某些内容侵犯了你的权利，请联系 ' + mail + '。本站不是中介、银行或发展商，也不参与用户之间的交易。外部网站和第三方服务由其各自的条款约束。']],
        ['隐私', ['我们如何处理个人数据，请参阅<a href="/privacy/">隐私政策</a>，相关处理遵循马来西亚《2010年个人数据保护法》（PDPA 2010）。']],
        ['责任限制', ['本站按现状提供。我们可能更改、暂停或停止部分功能。在马来西亚法律允许的范围内，对于因使用或无法使用本站、或依赖本站信息而产生的损失，本站不承担责任。法律不能排除的责任不受此限制。']],
        ['适用法律', ['本条款受马来西亚法律管辖。因本站引起的争议，提交马来西亚法院处理。']],
        ['条款变更和联系方式', ['我们可能更新本条款，并在此页面发布新版本。有任何问题，请联系 ' + mail + '。']],
      ],
    },
    en: {
      h1: 'Terms of Use',
      intro: 'By using Malaysia Property Intelligence (马来西亚房地产智能平台, my-property-intel.vercel.app), you agree to these terms. If you do not agree, please stop using the site.',
      sections: [
        ['For reference only, not financial advice', ['Prices, asking prices, rents, yields, loan payments and investment returns on this site are collected from public sources or estimated using assumptions. They are for reference only and are not financial, investment, tax or legal advice. Data may be incorrect, incomplete or out of date. Verify the information and consult a qualified professional before buying, selling or renting property. You are responsible for your own investment decisions.']],
        ['Accounts', ['Everyone uses the same Google sign-in to manage properties, rental listings and agent identity under My account. Agents must register their REN details and be approved to receive an agent badge. Keep your account secure; you are responsible for activity through it.']],
        ['Comments and listings', ['You are responsible for what you post. You keep ownership of your content, and by posting public content you allow us to display and store it to operate the discussions and rental listings. Deleted content is no longer shown.', 'Do not post content that is unlawful, false, harassing or hateful, or that infringes anyone’s privacy or intellectual property, and do not post spam. Agents must provide true information and disclose projects they represent or have an interest in. Comments from users and agents are their own views. We may hide or remove content that breaks these terms and restrict or suspend the accounts involved.']],
        ['Acceptable use', ['Do not disrupt the site, access other people’s data without permission, bypass security measures, or automatically collect large amounts of content in a way that affects the service. Use the site’s content for your own reference.']],
        ['Content and third parties', ['The site’s text, data compilations and interface are protected by applicable law. Project photos, maps and source data belong to their respective owners. If you believe any content infringes your rights, contact ' + mail + '. This site is not an agent, bank or developer and is not a party to transactions between users. External websites and third-party services are governed by their own terms.']],
        ['Privacy', ['Our <a href="/privacy/#en">Privacy Policy</a> explains how we handle personal data in accordance with Malaysia’s Personal Data Protection Act 2010 (PDPA 2010).']],
        ['Limitation of liability', ['The site is provided as is. We may change, suspend or discontinue features. To the extent permitted by Malaysian law, we are not liable for losses arising from using or being unable to use the site, or from relying on its information. This does not limit liability that cannot be excluded by law.']],
        ['Governing law', ['These terms are governed by the laws of Malaysia. Disputes arising from this site are subject to the courts of Malaysia.']],
        ['Changes and contact', ['We may update these terms and will publish the new version on this page. For any questions, contact ' + mail + '.']],
      ],
    },
  },
]

export function legalBody(page, esc) {
  const other = page.slug === 'privacy'
    ? '<a href="/terms/">使用条款 · Terms of Use</a>'
    : '<a href="/privacy/">隐私政策 · Privacy Policy</a>'
  const section = (id, lang, d) => '<article id="' + id + '" lang="' + lang + '" class="card legal"><h1>' + esc(d.h1) + '</h1><p class="sub">' +
    (id === 'zh' ? '更新日期：2026-12-31' : 'Last updated: 31 December 2026') + '</p><p>' + d.intro + '</p>' +
    d.sections.map(([h, ps]) => '<h2>' + esc(h) + '</h2>' + ps.map(p => '<p>' + p + '</p>').join('')).join('') + '</article>'
  return '<style>main{max-width:760px}.legal{overflow-wrap:anywhere;scroll-margin-top:110px;padding:20px}.legal p{font-size:15px;margin:8px 0;line-height:1.7}.legal h2{margin-top:24px}.legal a{text-decoration:underline}.legal-nav{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;margin:4px 0 12px;font-size:14px;font-weight:600}</style>' +
    '<nav class="legal-nav" aria-label="语言 Language"><a href="#zh">中文</a><a href="#en">English</a><span style="flex:1"></span>' + other + '</nav>' +
    section('zh', 'zh-Hans', page.zh) + section('en', 'en', page.en)
}
