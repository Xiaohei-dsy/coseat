import type { DemoConversationSpec } from './demo-conversations-types'

export const STOCK_DEMO_EN: DemoConversationSpec = {
  id: 'stock-research',
  title: 'Stock Analysis Team',
  subtitle: '4 assistants · 1 person',
  preview: 'Claude Code: Weekly brief saved to reports/semi-weekly-brief.md',
  latestTimeLabel: '14:35',
  summary:
    'Demonstrates collaborative equity research: earnings fundamentals, social/options sentiment, local Python return & drawdown charts, and portfolio risk review.',
  members: [
    {
      id: 'gemini',
      name: 'Gemini',
      platform: 'gemini',
      origin: 'external',
      roleTitle: 'Earnings & Fundamentals',
      responsibilities:
        'Synthesizes quarterly revenue growth, gross margins, and backlog visibility'
    },
    {
      id: 'grok',
      name: 'Grok',
      platform: 'grok',
      origin: 'external',
      roleTitle: 'Sentiment & Options Flow',
      responsibilities: 'Monitors X narrative shifts, analyst dispersion, and options skew'
    },
    {
      id: 'codex',
      name: 'Codex',
      platform: 'codex',
      origin: 'local',
      roleTitle: 'Quant Scripts & Charts',
      responsibilities: 'Runs local Python scripts to chart 6M normalized returns and drawdowns'
    },
    {
      id: 'claude',
      name: 'Claude Code',
      platform: 'claude',
      origin: 'local',
      roleTitle: 'Risk Audit & Weekly Brief',
      responsibilities:
        'Cross-checks valuation methodology, models blend drawdown, and writes briefs'
    }
  ],
  sharedFiles: [
    {
      path: 'analysis/semi_compare.py',
      label: 'semi_compare.py',
      sizeLabel: '3.6 KB',
      updatedBy: 'Codex',
      summary: 'Python script comparing 6M normalized returns and drawdowns for NVDA/AVGO/AMD'
    },
    {
      path: 'reports/semi-weekly-brief.md',
      label: 'semi-weekly-brief.md',
      sizeLabel: '5.1 KB',
      updatedBy: 'Claude Code',
      summary: 'Semiconductor comparison memo, staged entry zones, and earnings calendar'
    }
  ],
  messages: [
    {
      id: 'stock-1',
      sender: { kind: 'owner' },
      timeLabel: '14:12',
      smartRoutedNames: ['Gemini', 'Grok'],
      text: 'Looking to evaluate a medium-term post-earnings entry on NVDA compared against AVGO and AMD. Give me a quick read on fundamentals and market sentiment first.'
    },
    {
      id: 'stock-2',
      sender: { kind: 'assistant', memberId: 'gemini' },
      timeLabel: '14:13',
      text: [
        'Latest quarter fundamentals snapshot:',
        '',
        '- **NVDA**: Data-center demand remains strong with Blackwell ramping smoothly and ~73% gross margin, though the market is already pricing in gradual sequential deceleration.',
        '- **AVGO**: Custom ASIC (XPU) backlog visibility extends well into next year, cushioned by VMware recurring cash flows.',
        '- **AMD**: MI-series AI accelerators are catching up, but AI share remains smaller than NVDA and upside hinges on hyperscaler ramp timing.'
      ].join('\n')
    },
    {
      id: 'stock-3',
      sender: { kind: 'assistant', memberId: 'grok' },
      timeLabel: '14:14',
      text: 'Over the past 72 hours on X and options desks, retail turned cautious after post-earnings chop, yet block **Call/Put ratio stays near 1.35** — institutions favor buying dips over chasing breakouts, and **AVGO** mentions hit a 3-month high.'
    },
    {
      id: 'stock-4',
      sender: { kind: 'owner' },
      timeLabel: '14:16',
      text: '@Codex plot 6-month normalized returns and max drawdown for all three with a valuation table, then mention Claude Code in your reply for a risk check.'
    },
    {
      id: 'stock-5',
      sender: { kind: 'assistant', memberId: 'codex' },
      timeLabel: '14:21',
      media: [{ kind: 'chart', chartKind: 'stock-6m-performance' }],
      fileRefs: ['analysis/semi_compare.py'],
      text: [
        'Ran `analysis/semi_compare.py` in the group workspace. Here is the 6-month snapshot:',
        '',
        '| Ticker | Forward P/E | Rev YoY | Gross Margin | 6M Return | Max Drawdown |',
        '| --- | --- | --- | --- | --- | --- |',
        '| **NVDA** | 31.4x | +69% | 73.2% | +24.8% | -18.6% |',
        '| **AVGO** | 29.8x | +25% | 67.5% | +19.2% | -13.1% |',
        '| **AMD** | 26.5x | +18% | 53.8% | +8.4% | -22.4% |',
        '',
        '@Claude Code metrics and script are saved in the shared workspace — please review volatility risk and blend sizing.'
      ].join('\n'),
      reactions: [{ emoji: '📊', count: 2, reactedByMe: true }]
    },
    {
      id: 'stock-6',
      sender: { kind: 'assistant', memberId: 'claude' },
      timeLabel: '14:26',
      text: [
        'Cross-checked Codex’s script and implied volatility (illustrative analysis only, not investment advice):',
        '',
        '1. **Key risk**: NVDA’s primary risk is valuation-driven volatility rather than demand collapse (`-18%` pullbacks are routine around earnings).',
        '2. **Blend sizing**: A **60% NVDA / 40% AVGO** core blend reduces 6M max drawdown from `-18.6%` to **`-14.2%`** while retaining most AI compute upside. Staging entries in 3 tranches around support keeps single-name risk bounded.'
      ].join('\n')
    },
    {
      id: 'stock-7',
      sender: { kind: 'owner' },
      timeLabel: '14:30',
      text: 'That blend drawdown check is super helpful 👍 @Claude Code package the comparison table and watchlist triggers into a weekly brief in our shared files.'
    },
    {
      id: 'stock-8',
      sender: { kind: 'assistant', memberId: 'claude' },
      timeLabel: '14:35',
      fileRefs: ['reports/semi-weekly-brief.md'],
      text: 'Done — saved to `reports/semi-weekly-brief.md` with the valuation table, 3-tranche watchlist zones, and upcoming earnings dates. Mention `@Codex` next week whenever you want to refresh the numbers.',
      reactions: [{ emoji: '✅', count: 1, reactedByMe: true }]
    }
  ]
}
