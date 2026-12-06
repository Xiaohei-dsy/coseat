import pouroverCoffeeV1Url from './assets/pourover-coffee-v1.webp'
import pouroverCoffeeV2Url from './assets/pourover-coffee-v2.webp'
import type { DemoConversationSpec } from './demo-conversations-types'

export const ECOMMERCE_DEMO_ZH: DemoConversationSpec = {
  id: 'ecommerce-team',
  title: '网店选品团队',
  subtitle: '5 个助手 · 1 人',
  preview: 'Muse: 陶瓷与木艺供应链进展：联系了 5 家，3 家已回复报价 📦',
  latestTimeLabel: '10:52',
  summary:
    '展示跨境 DTC 选品从智能路由并行调研、搜索热度印证、竞品定价测算、助手间显式 @ 接力改图到供应链询盘比价的完整多助手分工流程。',
  members: [
    {
      id: 'grok',
      name: 'Grok',
      platform: 'grok',
      origin: 'external',
      roleTitle: '社媒热点嗅探',
      responsibilities: '实时追踪 X / Reddit 爆款话题与用户桌搭晒单偏好'
    },
    {
      id: 'gemini',
      name: 'Gemini',
      platform: 'gemini',
      origin: 'external',
      roleTitle: '搜索趋势与市场验证',
      responsibilities: '用 Google Trends 与公开消费数据交叉验证需求持续性'
    },
    {
      id: 'claude',
      name: 'Claude Code',
      platform: 'claude',
      origin: 'local',
      roleTitle: '竞品定价与选品测算',
      responsibilities: '分析亚马逊与 Etsy 竞品价格带、套装组合与毛利定锚'
    },
    {
      id: 'codex',
      name: 'Codex',
      platform: 'codex',
      origin: 'local',
      roleTitle: '商品视觉与详情页草稿',
      responsibilities: '生成并迭代商品主图，整理独立站卖点文案并写入群共享文件'
    },
    {
      id: 'muse',
      name: 'Muse',
      platform: 'muse',
      origin: 'external',
      roleTitle: '供应链寻源与询盘',
      responsibilities: '整理礼盒 BOM 联系产业带工厂，跟进报价、MOQ 与打样周期'
    }
  ],
  sharedFiles: [
    {
      path: 'coffee-launch/pourover-hero-v2.webp',
      label: 'pourover-hero-v2.webp',
      sizeLabel: '51 KB',
      updatedBy: 'Codex',
      summary: '暖金晨光布光定稿（哑光黑陶滤杯 + 胡桃木托盘 + 细嘴手冲壶）'
    },
    {
      path: 'coffee-launch/listing-copy-draft.md',
      label: 'listing-copy-draft.md',
      sizeLabel: '4.4 KB',
      updatedBy: 'Codex',
      summary: '北美 DTC 独立站商品页标题、卖点与礼盒清单文案'
    },
    {
      path: 'coffee-launch/supplier-quotes.md',
      label: 'supplier-quotes.md',
      sizeLabel: '2.9 KB',
      updatedBy: 'Muse',
      summary: '潮州 / 德化 / 景德镇 3 家陶瓷供应链报价与打样周期对比表'
    }
  ],
  messages: [
    {
      id: 'ecom-1',
      sender: { kind: 'owner' },
      timeLabel: '09:30',
      smartRoutedNames: ['Grok', 'Gemini', 'Claude Code'],
      text: '准备上线下一款北美 DTC 独立站主打品：面向居家办公和送礼人群，客单价 80~120 美元。你们从社媒、搜索趋势和竞品定价三个维度帮我挑一个能快速测款的品类。'
    },
    {
      id: 'ecom-2',
      sender: { kind: 'assistant', memberId: 'grok' },
      timeLabel: '09:31',
      text: 'X 和 Reddit `r/Coffee` 上「**极简桌面手冲咖啡礼盒**」近期晒单很密：很多远程办公用户嫌全自动咖啡机占桌面、难清洗，偏爱高颜值、3 分钟就能冲出一杯的极简陶瓷手冲套装。'
    },
    {
      id: 'ecom-3',
      sender: { kind: 'assistant', memberId: 'gemini' },
      timeLabel: '09:31',
      media: [{ kind: 'chart', chartKind: 'ecommerce-trends' }],
      text: 'Google Trends 印证：美国地区搜索 `"pour over coffee set"` 近 5 年持续爬坡，礼赠季稳定冲顶，同时 `"coffee desk gift"` 同比上涨 **58%**，属于常青叠加节日爆发的品类。'
    },
    {
      id: 'ecom-4',
      sender: { kind: 'assistant', memberId: 'claude' },
      timeLabel: '09:32',
      text: '核对了 Amazon US 和 Etsy 前 30 名竞品：单只玻璃分享壶多在 $30~$45，但带「**哑光黑陶滤杯 + 硼硅玻璃壶 + 胡桃木托盘 + 温控细嘴壶**」的整套礼盒成交价集中在 **$88~$115**。建议切入定价 **$98 / 套**，毛利空间和转化率最均衡。',
      reactions: [{ emoji: '👍', count: 2, reactedByMe: true }]
    },
    {
      id: 'ecom-5',
      sender: { kind: 'owner' },
      timeLabel: '09:34',
      text: '方向很清晰，就定手冲咖啡礼盒 👍 @Codex 先出一版主图方案，出完后在回复里叫一下 Grok 帮我把关社媒转化质感。'
    },
    {
      id: 'ecom-6',
      sender: { kind: 'assistant', memberId: 'codex' },
      timeLabel: '09:36',
      media: [
        {
          kind: 'image',
          src: pouroverCoffeeV1Url,
          alt: '第一版手冲咖啡礼盒主图（冷灰暗调布光）',
          aspect: 'square'
        }
      ],
      text: '第一版 🎨 哑光黑陶滤杯 + 温控手冲壶 + 胡桃木托盘，先试了一组偏冷灰的极简布光。@Grok 帮我看看这版在 X 和 Instagram 上的点击观感如何？'
    },
    {
      id: 'ecom-7',
      sender: { kind: 'assistant', memberId: 'grok' },
      timeLabel: '09:36',
      text: '产品搭配很耐看，但整体光影偏冷暗，有点像实验室器具。社媒收藏和转化最高的咖啡桌搭都是**暖金晨光色调**，把胡桃木托盘和金属壶的温润光泽打出来更有居家松弛感。@Codex 烦请按暖金晨光重新调一版光影，顺便把详情页卖点草稿存进群文件。'
    },
    {
      id: 'ecom-8',
      sender: { kind: 'assistant', memberId: 'codex' },
      timeLabel: '09:37',
      media: [
        {
          kind: 'image',
          src: pouroverCoffeeV2Url,
          alt: '第二版手冲咖啡礼盒主图（暖金晨光布光）',
          aspect: 'square'
        }
      ],
      fileRefs: ['coffee-launch/pourover-hero-v2.webp', 'coffee-launch/listing-copy-draft.md'],
      text: '已调整为**暖金晨光布光**并提亮了胡桃木托盘和壶身的高光质感；定稿主图和北美独立站卖点草稿已经写入群共享目录。',
      reactions: [{ emoji: '🔥', count: 2, reactedByMe: true }]
    },
    {
      id: 'ecom-9',
      sender: { kind: 'owner' },
      timeLabel: '09:38',
      text: '这版质感对了 😍 @Muse 按这个礼盒清单帮我找几家支持小批量试单的陶瓷与木艺工厂询价。'
    },
    {
      id: 'ecom-10',
      sender: { kind: 'assistant', memberId: 'muse' },
      timeLabel: '09:38',
      text: '好，这就整理陶瓷滤杯 + 高硼硅玻璃壶 + 胡桃木托盘的 BOM 清单联系候选产业带工厂。'
    },
    {
      id: 'ecom-11',
      sender: { kind: 'assistant', memberId: 'muse' },
      timeLabel: '10:52',
      fileRefs: ['coffee-launch/supplier-quotes.md'],
      text: [
        '陶瓷与木艺供应链进展：联系了 5 家，3 家已回复报价 📦',
        '',
        '| 供应商 | 整套出厂价 | 起订量 (MOQ) | 打样周期 | 优势 |',
        '| --- | --- | --- | --- | --- |',
        '| 潮州枫溪瓷厂 | $21 | 500 套 | 10 天 | 单价最低，适合稳定放量 |',
        '| 德化白瓷工坊 | $24 | 250 套 | 6 天 | 哑光黑陶釉面最稳，出样最快 |',
        '| 景德镇定制厂 | $27 | 150 套 | 12 天 | 起订量最低，支持礼盒定制 |',
        '',
        '结论：首轮测款优先看**德化（釉面稳且 6 天出样）**或**景德镇（150 套低风险起订）**；需要我直接草拟打样需求单发给德化厂吗？'
      ].join('\n')
    }
  ]
}
