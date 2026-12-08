/** Display copy for the official Sage Store workflows, mirrored word for word from the website's
 *  catalog and detail pages (Sage-2.0 `pages/store.html`, `pages/store-<slug>.html` and their `-en`
 *  twins). The live list, status, trial and signup state come from `/.sage/store`; this table only
 *  carries the words the Store API does not send. A slug the table does not know still renders,
 *  under the API's own name, so a newly listed workflow is never hidden. */
import type { DesktopLocale as StoreLang } from '../ui/i18n.js'

export interface StoreWorkflowSection {
  readonly title: string
  readonly rows: readonly (readonly [string, string])[]
  readonly items: readonly string[]
  readonly paras: readonly string[]
}

export interface StoreWorkflowCopy {
  readonly name: string
  /** The catalog card's one line. */
  readonly intro: string
  /** The detail page's lead sentence. */
  readonly lead: string
  /** Placeholder price as the website prints it, without the 占位价 marker. */
  readonly price: string
  /** The first-free-trial row (label, size) for workflows that can run. */
  readonly trial: readonly [string, string] | null
  readonly sections: readonly StoreWorkflowSection[]
}

export const STORE_CONNECT_PROMPT: Readonly<Record<StoreLang, string>> = {
  zh: '请阅读 https://store.sagegogo.com/install/market.md ，按里面的步骤把 Sage Store 接入你自己。',
  en: 'Read https://store.sagegogo.com/install/market.md and follow its steps to connect Sage Store to yourself.',
}

export const STORE_WORKFLOW_COPY: Readonly<Record<string, Readonly<Record<StoreLang, StoreWorkflowCopy>>>> = {
  'content-review': {
    zh: {
      name: '工业级内容审核',
      intro: '按设计规范和合规规则审核商品图：测安全距离，逐项判断法务合规、措辞、平台规则、设计常识是否符合',
      lead: '按设计规范和合规规则审核商品或场景图片：测量物体之间的安全距离，并对法务合规、措辞、平台规则、设计常识逐项给出是否符合。',
      price: '10 credits / 图',
      trial: ['首次免费试用', '5 张图'],
      sections: [
        { title: '结果单位与价格', rows: [['结果单位', '每张图一份审核报告'], ['每次消耗', '10 credits / 图（占位价）'], ['计价类型', '按交付物']], items: [], paras: [] },
        { title: '需要你提供', rows: [], items: ['一组图片，最多 20 张；png、jpg、webp，单张小于 20 MB', '品类（选一个）：吸奶器、婴幼儿、家纺、家居、喂养、服纺、护肤、孕产、快消', '审核规范：平台通用规范（暂不支持上传自己的规范）'], paras: ['缺少品类时，运行前会先问你。'] },
        { title: '交付物', rows: [], items: [], paras: ['每张图一份审核报告：只列出不符合和无法判断的条目，写明类别、依据说明和问题位置（文字问题引用原文，画面问题在图上标出），底部写明本次覆盖范围；一批图另附一份汇总表（CSV）。样例在上架时提供。'] },
        { title: '结果定义', rows: [['算一次', '一张图的审核报告'], ['不收费', '图片无法读取、格式不支持或超过 20 MB；图里没有可审核的内容；这张图没能完整审核'], ['审核规范', '按平台通用规范审核；暂不支持上传自己的规范'], ['怎么申诉', '交付后 3 天内在结果页申诉，2 个工作日内答复']], items: [], paras: [] },
        { title: '不做什么', rows: [], items: [], paras: ['不修改图片；本期不识别材质；合规结论只依据平台规则库，不构成法律意见。'] },
      ],
    },
    en: {
      name: 'Industrial-grade content review',
      intro: 'Review product images against design specs and compliance rules: measure safety distances and check legal, wording, platform and design rules item by item',
      lead: 'Reviews product and scene images against design specs and compliance rules: measures safety distances between objects and gives a pass or fail for each legal, wording, platform and design rule.',
      price: '10 credits / image',
      trial: ['First free trial', '5 images'],
      sections: [
        { title: 'Outcome unit and price', rows: [['Outcome unit', 'One review report per image'], ['Cost per run', '10 credits / image (placeholder price)'], ['Pricing type', 'Per deliverable']], items: [], paras: [] },
        { title: 'What you provide', rows: [], items: ['A set of images, up to 20; png, jpg or webp, each under 20 MB', 'Category (pick one): breast pumps, baby products, home textiles, home goods, feeding, apparel, skincare, maternity or FMCG', 'Review standard: the platform\'s general standard (uploading your own isn\'t supported yet)'], paras: ['If the category is missing, you\'ll be asked before the run starts.'] },
        { title: 'Deliverables', rows: [], items: [], paras: ['One review report per image: it lists only the Fail and Undetermined items, each with its category, basis and location (text issues quote the original wording; image issues are marked on the picture), and ends with what this review covered. Each batch also gets a summary sheet (CSV). A sample is provided at launch.'] },
        { title: 'Outcome definition', rows: [['One run', 'The review report for one image'], ['Not charged', 'The image can\'t be read, its format isn\'t supported or it\'s over 20 MB; the image has nothing to review; or the image couldn\'t be fully reviewed'], ['Review standard', 'Reviewed against the platform\'s general standard; uploading your own isn\'t supported yet'], ['How to appeal', 'Appeal on the result page within 3 days of delivery; we reply within 2 business days']], items: [], paras: [] },
        { title: 'What it doesn\'t do', rows: [], items: [], paras: ['It doesn\'t edit images and doesn\'t recognize materials yet. Compliance results rely only on the platform rule base and are not legal advice.'] },
      ],
    },
  },
  'storyboard': {
    zh: {
      name: '商品分镜',
      intro: '只给商品资料和卖点，交付一整套商品视频素材：故事板与参考画面、产品六视图、15 秒视频',
      lead: '只给商品资料和卖点，交付一整套商品视频素材：故事板与参考画面、产品六视图、15 秒视频。',
      price: '300 credits / 套',
      trial: null,
      sections: [
        { title: '结果单位与价格', rows: [['结果单位', '每套'], ['每次消耗', '300 credits / 套（占位价）'], ['计价类型', '按交付物']], items: [], paras: [] },
        { title: '需要你提供', rows: [], items: ['商品图片和资料、主卖点', '投放平台、语言', '可选：品牌调性指南、禁用宣称词表（没有品牌指南时，按目标投放平台的通用风格生成）'], paras: [] },
        { title: '交付物', rows: [], items: [], paras: ['一整套，三类：故事板 PDF（附每帧画面）与参考画面、产品六视图、15 秒视频（MP4，默认 9:16）。样例在上架时提供。'] },
        { title: '结果定义', rows: [['算一次', '一整套素材：故事板与参考画面、产品六视图、15 秒视频'], ['不收费', '商品资料不足被退回；关键帧少于该场景最少数；视频无法播放或时长不符；整套缺任一类交付物'], ['只卖整套', '只卖整套一档，不拆“仅分镜”档'], ['怎么申诉', '交付后 3 天内在结果页申诉，2 个工作日内答复']], items: [], paras: [] },
        { title: '不做什么', rows: [], items: [], paras: ['不做实拍；不做超过 15 秒的视频。'] },
      ],
    },
    en: {
      name: 'Product storyboard',
      intro: 'From product details and selling points only, deliver a full video kit: storyboard with reference frames, six product views and a 15s video',
      lead: 'From product details and selling points only, deliver a full video kit: storyboard with reference frames, six product views and a 15s video.',
      price: '300 credits / set',
      trial: null,
      sections: [
        { title: 'Outcome unit and price', rows: [['Outcome unit', 'One set'], ['Cost per run', '300 credits / set (placeholder price)'], ['Pricing type', 'Per deliverable']], items: [], paras: [] },
        { title: 'What you provide', rows: [], items: ['Product images, details and main selling points', 'Ad platform and language', 'Optional: brand tone guidelines and a banned-claims list (without brand guidelines, the ad platform\'s general style is used)'], paras: [] },
        { title: 'Deliverables', rows: [], items: [], paras: ['One set with three parts: a storyboard PDF (with every frame) and reference frames, six product views and a 15-second video (MP4, 9:16 by default). A sample is provided at launch.'] },
        { title: 'Outcome definition', rows: [['One run', 'One full kit: a storyboard with reference frames, six product views and a 15-second video'], ['Not charged', 'Returned because product materials are insufficient; fewer key frames than the scenario minimum; the video won\'t play or its length is wrong; or any part of the set is missing'], ['Full set only', 'Sold as one full set only; there is no storyboard-only tier'], ['How to appeal', 'Appeal on the result page within 3 days of delivery; we reply within 2 business days']], items: [], paras: [] },
        { title: 'What it doesn\'t do', rows: [], items: [], paras: ['It doesn\'t shoot live-action footage and doesn\'t make videos longer than 15 seconds.'] },
      ],
    },
  },
  'data-collect': {
    zh: {
      name: '外部数据采集',
      intro: '按你给的来源和条件采集电商平台与社媒的公开数据，交付结构化数据集，每条带出处',
      lead: '按你给的来源和条件，采集电商平台和社媒的公开数据，交付结构化数据集，每条记录都带出处。',
      price: '1 credit / 条',
      trial: null,
      sections: [
        { title: '结果单位与价格', rows: [['结果单位', '每条有效记录'], ['每次消耗', '1 credit / 条（占位价）'], ['计价类型', '按交付物']], items: [], paras: [] },
        { title: '需要你提供', rows: [], items: ['来源平台（首批：TikTok、Instagram、Reddit、Amazon、YouTube）', '关键词、店铺、商品链接或账号', '时间范围、需要的字段、最多条数'], paras: [] },
        { title: '交付物', rows: [], items: [], paras: ['数据集（表格或 JSON），每条记录带原文出处和采集时间；附采集说明（有效、重复、缺失条数）。样例在上架时提供。'] },
        { title: '结果定义', rows: [['算一次', '一条有效记录：去重、关键字段齐全、出处可追溯'], ['不收费', '重复记录；缺关键字段的记录；0 条有效记录的运行'], ['不收基础费', '只按有效记录计费，不收基础费'], ['怎么申诉', '交付后 3 天内在结果页申诉，2 个工作日内答复']], items: [], paras: [] },
        { title: '不做什么', rows: [], items: [], paras: ['不采集需要登录才能看到的数据；不采集个人隐私信息。'] },
      ],
    },
    en: {
      name: 'External data collection',
      intro: 'Collect public e-commerce and social data from the sources and filters you set, delivered as a structured dataset with a source for every row',
      lead: 'Give the sources and filters; get public e-commerce and social data as a structured dataset with a source for every record.',
      price: '1 credit / record',
      trial: null,
      sections: [
        { title: 'Outcome unit and price', rows: [['Outcome unit', 'One valid record'], ['Cost per run', '1 credit / record (placeholder price)'], ['Pricing type', 'Per deliverable']], items: [], paras: [] },
        { title: 'What you provide', rows: [], items: ['Source platform (first release: TikTok, Instagram, Reddit, Amazon, YouTube)', 'Keywords, a shop, a product link or an account', 'Time range, the fields you need and the maximum number of records'], paras: [] },
        { title: 'Deliverables', rows: [], items: [], paras: ['A dataset (table or JSON) with the original source and collection time for every record, plus collection notes (valid, duplicate and missing counts). A sample is provided at launch.'] },
        { title: 'Outcome definition', rows: [['One run', 'One valid record: deduplicated, with complete key fields and a traceable source'], ['Not charged', 'Duplicate records; records missing key fields; or a run with 0 valid records'], ['No base fee', 'Only valid records are charged; there is no base fee'], ['How to appeal', 'Appeal on the result page within 3 days of delivery; we reply within 2 business days']], items: [], paras: [] },
        { title: 'What it doesn\'t do', rows: [], items: [], paras: ['It doesn\'t collect data that requires sign-in to see, or personal private information.'] },
      ],
    },
  },
  'ad-diagnosis': {
    zh: {
      name: '广告诊断',
      intro: '读取 Meta、TikTok 广告报表，按广告域知识库的诊断方法找出问题，给出调整建议',
      lead: '读取你的广告报表，按广告域知识库的诊断方法找出问题，并给出调整建议。',
      price: '200 credits / 份',
      trial: null,
      sections: [
        { title: '结果单位与价格', rows: [['结果单位', '每份诊断报告'], ['每次消耗', '200 credits / 份（占位价）'], ['计价类型', '按交付物']], items: [], paras: [] },
        { title: '需要你提供', rows: [], items: ['广告报表导出文件（一期：Meta、TikTok；Amazon 后开）', '店铺和品类', '诊断周期、目标（例如 ROAS 或 CPA）'], paras: [] },
        { title: '交付物', rows: [], items: [], paras: ['一份诊断报告：按影响排序的问题清单、每个问题的依据、调整建议与预计影响；附可执行的调整清单（只读，不直接改）。样例在上架时提供。'] },
        { title: '结果定义', rows: [['算一次', '一份诊断报告（一个广告账户、一个周期）'], ['不收费', '报表缺必需字段被退回；报告里没有任何有数据依据的问题'], ['只读建议', '调整清单只读，不直接改你的出价和预算'], ['怎么申诉', '交付后 3 天内在结果页申诉，2 个工作日内答复']], items: [], paras: [] },
        { title: '不做什么', rows: [], items: [], paras: ['不直接改出价和预算。'] },
      ],
    },
    en: {
      name: 'Ad diagnosis',
      intro: 'Read Meta and TikTok ad reports, find issues with the diagnosis methods in the ad knowledge base and suggest adjustments',
      lead: 'Reads your ad reports, finds issues with the diagnosis methods in the ad knowledge base and suggests adjustments.',
      price: '200 credits / report',
      trial: null,
      sections: [
        { title: 'Outcome unit and price', rows: [['Outcome unit', 'One diagnosis report'], ['Cost per run', '200 credits / report (placeholder price)'], ['Pricing type', 'Per deliverable']], items: [], paras: [] },
        { title: 'What you provide', rows: [], items: ['Exported ad report files (first release: Meta and TikTok; Amazon comes later)', 'Your shop and category', 'Diagnosis period and target (for example ROAS or CPA)'], paras: [] },
        { title: 'Deliverables', rows: [], items: [], paras: ['One diagnosis report: issues sorted by impact, the basis for each issue, suggested adjustments and expected impact, plus an actionable adjustment list (read-only; nothing is changed for you). A sample is provided at launch.'] },
        { title: 'Outcome definition', rows: [['One run', 'One diagnosis report (one ad account, one period)'], ['Not charged', 'The report file is returned for missing required fields; or the report contains no issue backed by data'], ['Read-only advice', 'The adjustment list is read-only; it doesn\'t change your bids or budgets'], ['How to appeal', 'Appeal on the result page within 3 days of delivery; we reply within 2 business days']], items: [], paras: [] },
        { title: 'What it doesn\'t do', rows: [], items: [], paras: ['It doesn\'t change bids or budgets directly.'] },
      ],
    },
  },
  'viral-remake': {
    zh: {
      name: '爆款复刻',
      intro: '给一条爆款视频链接和自己的商品资料，按原视频结构复刻一条自己商品的投放视频',
      lead: '给一条营销平台上的爆款视频链接和自己的商品资料，按原视频的结构，复刻一条自己商品的投放视频。',
      price: '300 credits / 条视频',
      trial: null,
      sections: [
        { title: '结果单位与价格', rows: [['结果单位', '每条视频'], ['每次消耗', '300 credits / 条视频（占位价）'], ['计价类型', '按交付物']], items: [], paras: [] },
        { title: '需要你提供', rows: [], items: ['参考视频链接：你对它有使用权，或只借鉴结构', '商品图片和资料、主卖点', '投放平台、语言', '复刻场景（选一个）：商品直拍、品牌宣传片、网红二创、实拍素材生成、品牌 VLOG'], paras: ['付款前会先检查链接能否打开、时长是否在支持范围内。'] },
        { title: '交付物', rows: [], items: [], paras: ['一条按参考视频结构、画面全部重做的视频（MP4，默认 9:16），附故事板与结构说明。样例在开放试用时提供。'] },
        { title: '结果定义', rows: [['算一次', '一条复刻好的视频'], ['不收费', '参考链接打不开或时长超出范围被退回；视频无法播放或时长不符'], ['使用权', '你确认对参考视频有使用权，或只借鉴结构；画面全部重做'], ['怎么申诉', '交付后 3 天内在结果页申诉，2 个工作日内答复']], items: [], paras: [] },
        { title: '不做什么', rows: [], items: [], paras: ['不搬运、不剪辑原视频素材。'] },
      ],
    },
    en: {
      name: 'Viral video remake',
      intro: 'Give a viral video link and your product details; get an ad video for your product that follows the original structure',
      lead: 'Give a viral video link from a marketing platform and your product details; get an ad video for your product that follows the original video\'s structure.',
      price: '300 credits / video',
      trial: null,
      sections: [
        { title: 'Outcome unit and price', rows: [['Outcome unit', 'One video'], ['Cost per run', '300 credits / video (placeholder price)'], ['Pricing type', 'Per deliverable']], items: [], paras: [] },
        { title: 'What you provide', rows: [], items: ['A reference video link: you have the right to use it, or you only borrow its structure', 'Product images, details and main selling points', 'Ad platform and language', 'Remake scenario (pick one): product shots, brand film, influencer remix, live-action footage, brand vlog'], paras: ['Before you pay, we check that the link opens and that its length is within the supported range.'] },
        { title: 'Deliverables', rows: [], items: [], paras: ['One video that follows the reference video\'s structure with every frame remade (MP4, 9:16 by default), plus a storyboard and structure notes. A sample comes with the trial.'] },
        { title: 'Outcome definition', rows: [['One run', 'One remade video'], ['Not charged', 'The reference link won\'t open or its length is out of range, so it\'s returned; or the video won\'t play or its length is wrong'], ['Usage rights', 'You confirm you may use the reference video, or you only borrow its structure; every frame is remade'], ['How to appeal', 'Appeal on the result page within 3 days of delivery; we reply within 2 business days']], items: [], paras: [] },
        { title: 'What it doesn\'t do', rows: [], items: [], paras: ['It doesn\'t copy or cut footage from the original video.'] },
      ],
    },
  },
}
