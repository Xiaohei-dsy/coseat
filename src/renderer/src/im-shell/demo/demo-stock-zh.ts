import type { DemoConversationSpec } from './demo-conversations-types'

export const STOCK_DEMO_ZH: DemoConversationSpec = {
  id: 'stock-research',
  title: '股票分析小组',
  subtitle: '4 个助手 · 1 人',
  preview: 'Claude Code: 已整理完成并写入群共享目录 reports/semi-weekly-brief.md',
  latestTimeLabel: '14:35',
  summary:
    '展示多助手协同投研工作流：财报基本面梳理、社媒与期权舆情追踪、本地 Python 走势与回撤图表生成、以及风控与仓位压力测试。',
  members: [
    {
      id: 'gemini',
      name: 'Gemini',
      platform: 'gemini',
      origin: 'external',
      roleTitle: '财报与基本面研究',
      responsibilities: '提炼季报核心增速、毛利率变化与产业链订单能见度'
    },
    {
      id: 'grok',
      name: 'Grok',
      platform: 'grok',
      origin: 'external',
      roleTitle: '市场情绪与资金面',
      responsibilities: '跟踪 X 讨论热度、机构研报分歧与大宗期权异动信号'
    },
    {
      id: 'codex',
      name: 'Codex',
      platform: 'codex',
      origin: 'local',
      roleTitle: '量化脚本与可视化图表',
      responsibilities: '在本地运行 Python 脚本计算相对收益、最大回撤与估值分位'
    },
    {
      id: 'claude',
      name: 'Claude Code',
      platform: 'claude',
      origin: 'local',
      roleTitle: '风控核验与投研简报',
      responsibilities: '复核脚本口径与波动风险，测算组合回撤并沉淀周报文档'
    }
  ],
  sharedFiles: [
    {
      path: 'analysis/semi_compare.py',
      label: 'semi_compare.py',
      sizeLabel: '3.6 KB',
      updatedBy: 'Codex',
      summary: 'NVDA / AVGO / AMD 近 6 个月收益率与最大回撤计算脚本'
    },
    {
      path: 'reports/semi-weekly-brief.md',
      label: 'semi-weekly-brief.md',
      sizeLabel: '5.1 KB',
      updatedBy: 'Claude Code',
      summary: '半导体核心标的对比简报、三批建仓观察区间与财报日历'
    }
  ],
  messages: [
    {
      id: 'stock-1',
      sender: { kind: 'owner' },
      timeLabel: '14:12',
      smartRoutedNames: ['Gemini', 'Grok'],
      text: '这周想评估一下 NVDA（英伟达）财报后的中线配置机会，横向对比一下 AVGO 和 AMD。先帮我看看基本面和市场情绪。'
    },
    {
      id: 'stock-2',
      sender: { kind: 'assistant', memberId: 'gemini' },
      timeLabel: '14:13',
      text: [
        '梳理了三家最新一季财报口径：',
        '',
        '- **NVDA**：数据中心营收仍维持高增速，Blackwell 产能爬坡顺利，毛利率守在 ~73% 高位，但市场已开始对「增速环比放缓」提前定价。',
        '- **AVGO（博通）**：定制 ASIC（XPU）订单能见度延伸到明年，叠加 VMware 订阅现金流，盈利波动显著低于纯 GPU 标的。',
        '- **AMD**：MI 系列 AI 芯片出货追赶中，AI 业务占比仍小于 NVDA，估值弹性取决于下半年云大客户放量节奏。'
      ].join('\n')
    },
    {
      id: 'stock-3',
      sender: { kind: 'assistant', memberId: 'grok' },
      timeLabel: '14:14',
      text: '过去 72 小时 X 和美股期权社区分歧明显：散户在财报震荡后偏谨慎，但大宗期权 **Call/Put 比率维持在 1.35 附近**，机构更偏向「逢回踩分批吸筹」；另外 **AVGO** 本周讨论度升至近 3 个月高位。'
    },
    {
      id: 'stock-4',
      sender: { kind: 'owner' },
      timeLabel: '14:16',
      text: '@Codex 拉一下三只股票近 6 个月的相对收益和最大回撤，画张对比图并列估值表；跑完后在回复里叫一下 Claude Code 帮我复核波动风险。'
    },
    {
      id: 'stock-5',
      sender: { kind: 'assistant', memberId: 'codex' },
      timeLabel: '14:21',
      media: [{ kind: 'chart', chartKind: 'stock-6m-performance' }],
      fileRefs: ['analysis/semi_compare.py'],
      text: [
        '已在群工作区运行 `analysis/semi_compare.py`，整理近 6 个月表现与核心财务指标如下：',
        '',
        '| 标的 | Forward P/E | 营收 YoY | 毛利率 | 近 6 月涨幅 | 最大回撤 |',
        '| --- | --- | --- | --- | --- | --- |',
        '| **NVDA** | 31.4x | +69% | 73.2% | +24.8% | -18.6% |',
        '| **AVGO** | 29.8x | +25% | 67.5% | +19.2% | -13.1% |',
        '| **AMD** | 26.5x | +18% | 53.8% | +8.4% | -22.4% |',
        '',
        '@Claude Code 数据口径和脚本已写入共享目录，请接力复核波动风险与组合回撤。'
      ].join('\n'),
      reactions: [{ emoji: '📊', count: 2, reactedByMe: true }]
    },
    {
      id: 'stock-6',
      sender: { kind: 'assistant', memberId: 'claude' },
      timeLabel: '14:26',
      text: [
        '复核了 Codex 的脚本口径与隐含波动率（IV），补充两条风控视角（仅供参考，不构成投资建议）：',
        '',
        '1. **波动特征**：NVDA 当前主要风险不是基本面失速，而是高预期下的波动放大（-18% 级别回撤在财报季常态化）。',
        '2. **核心 + 卫星降波动思路**：按 **60% NVDA + 40% AVGO** 回测，近 6 个月最大回撤可从 `-18.6%` 压降至 **`-14.2%`**，同时保留大部分算力主线收益。建议分 3 批在关键支撑区间执行，严控单标的上限。'
      ].join('\n')
    },
    {
      id: 'stock-7',
      sender: { kind: 'owner' },
      timeLabel: '14:30',
      text: '这个组合回撤测算很有用 👍 @Claude Code 帮我把这份对比简报和盯盘触发条件整理成一份周报存到群文件里。'
    },
    {
      id: 'stock-8',
      sender: { kind: 'assistant', memberId: 'claude' },
      timeLabel: '14:35',
      fileRefs: ['reports/semi-weekly-brief.md'],
      text: '已整理完成并写入群共享目录 `reports/semi-weekly-brief.md`，包含核心估值对比表、三批建仓观察区间与下次财报日历提醒。下周需要刷新数据时直接 `@Codex` 重跑脚本即可。',
      reactions: [{ emoji: '✅', count: 1, reactedByMe: true }]
    }
  ]
}
