import React from 'react'
import type { DemoChartKind } from './demo-conversations-types'
import { EngineeringLatencyChart } from './demo-engineering-chart'

const TRENDS_SERIES = [
  24, 26, 25, 31, 28, 26, 29, 34, 48, 36, 30, 29, 31, 35, 33, 32, 36, 44, 59, 43, 37, 36, 38, 42,
  41, 40, 46, 55, 72, 52, 46, 47, 50, 56, 54, 58, 63, 74, 88, 66, 61, 64, 68, 75, 79, 86, 94, 100,
  92, 88, 95
]

function buildPolylinePoints(
  values: readonly number[],
  width: number,
  height: number,
  padding: { top: number; right: number; bottom: number; left: number },
  minVal: number,
  maxVal: number
): string {
  const innerW = width - padding.left - padding.right
  const innerH = height - padding.top - padding.bottom
  const span = Math.max(1, maxVal - minVal)
  return values
    .map((value, index) => {
      const x = padding.left + (index / Math.max(1, values.length - 1)) * innerW
      const y = padding.top + (1 - (value - minVal) / span) * innerH
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

function buildAreaPath(
  values: readonly number[],
  width: number,
  height: number,
  padding: { top: number; right: number; bottom: number; left: number },
  minVal: number,
  maxVal: number
): string {
  const points = buildPolylinePoints(values, width, height, padding, minVal, maxVal)
  const firstX = padding.left.toFixed(1)
  const lastX = (width - padding.right).toFixed(1)
  const baseY = (height - padding.bottom).toFixed(1)
  return `M ${firstX},${baseY} L ${points.replace(/ /g, ' L ')} L ${lastX},${baseY} Z`
}

function EcommerceTrendsChart({ isZh }: { isZh: boolean }): React.JSX.Element {
  const width = 520
  const height = 196
  const padding = { top: 18, right: 16, bottom: 26, left: 32 }
  const linePoints = buildPolylinePoints(TRENDS_SERIES, width, height, padding, 0, 100)
  const areaPath = buildAreaPath(TRENDS_SERIES, width, height, padding, 0, 100)
  const peakIndex = TRENDS_SERIES.indexOf(100)
  const innerW = width - padding.left - padding.right
  const peakX = padding.left + (peakIndex / (TRENDS_SERIES.length - 1)) * innerW
  const peakY = padding.top

  const yTicks = [100, 75, 50, 25, 0]
  const xLabels = ['2022', '2023', '2024', '2025', '2026']

  return (
    <div className="w-full max-w-[460px] overflow-hidden rounded-xl border border-border/80 bg-background/95 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/35 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-chart-1" aria-hidden="true" />
          <span className="text-xs font-semibold text-foreground">pour over coffee set</span>
          <span className="rounded bg-background/90 px-1.5 py-0.5 text-2xs text-muted-foreground border border-border/60">
            {isZh ? '搜索词' : 'Search term'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-2xs text-muted-foreground">
          <span>{isZh ? '美国' : 'United States'}</span>
          <span>·</span>
          <span>{isZh ? '过去 5 年' : 'Past 5 years'}</span>
        </div>
      </div>

      <div className="px-3 pt-2.5 pb-2">
        <div className="mb-1 flex items-center justify-between text-2xs text-muted-foreground">
          <span>{isZh ? '热度随时间变化' : 'Interest over time'}</span>
          <span className="font-medium tabular-nums text-chart-1">
            {isZh ? '峰值 100（礼赠季）' : 'Peak 100 (Gift season)'}
          </span>
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={
            isZh
              ? 'Google Trends 搜索趋势图：pour over coffee set 过去 5 年美国地区热度稳步攀升并达到 100 峰值'
              : 'Google Trends 5-year US search interest chart for pour over coffee set climbing to a peak of 100'
          }
          className="h-auto w-full select-none"
        >
          <defs>
            <linearGradient id="demo-trends-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((tick) => {
            const y = padding.top + (1 - tick / 100) * (height - padding.top - padding.bottom)
            return (
              <g key={tick}>
                <line
                  x1={padding.left}
                  y1={y}
                  x2={width - padding.right}
                  y2={y}
                  stroke="var(--border)"
                  strokeOpacity={tick === 0 ? 0.9 : 0.55}
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                />
                <text
                  x={padding.left - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--muted-foreground)"
                >
                  {tick}
                </text>
              </g>
            )
          })}

          {xLabels.map((label, idx) => {
            const x = padding.left + (idx / (xLabels.length - 1)) * innerW
            return (
              <text
                key={label}
                x={x}
                y={height - 6}
                textAnchor={idx === 0 ? 'start' : idx === xLabels.length - 1 ? 'end' : 'middle'}
                fontSize="10"
                fill="var(--muted-foreground)"
              >
                {label}
              </text>
            )
          })}

          <path d={areaPath} fill="url(#demo-trends-fill)" />
          <polyline
            fill="none"
            stroke="var(--chart-1)"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={linePoints}
          />
          <circle
            cx={peakX}
            cy={peakY}
            r="4"
            fill="var(--chart-1)"
            stroke="var(--background)"
            strokeWidth="2"
          />
        </svg>
      </div>
    </div>
  )
}

const STOCK_SERIES = {
  NVDA: [0, 4.2, 9.8, 7.1, 14.5, 19.6, 12, 2.8, 8.9, 17.4, 29.2, 21.5, 24.8],
  AVGO: [0, 2.5, 5.4, 4.8, 9.1, 12.6, 8.2, 3.6, 7.5, 13.8, 17.9, 16.4, 19.2],
  AMD: [0, 3.1, 6.4, 1.8, -3.5, 2.4, -7.2, -14.8, -9.1, -1.6, 4.9, 6.2, 8.4]
} as const

function StockSixMonthPerformanceChart({ isZh }: { isZh: boolean }): React.JSX.Element {
  const width = 520
  const height = 216
  const padding = { top: 18, right: 48, bottom: 26, left: 38 }
  const minVal = -20
  const maxVal = 35
  const innerW = width - padding.left - padding.right
  const innerH = height - padding.top - padding.bottom
  const toY = (value: number) => padding.top + (1 - (value - minVal) / (maxVal - minVal)) * innerH

  const nvdaPoints = buildPolylinePoints(STOCK_SERIES.NVDA, width, height, padding, minVal, maxVal)
  const avgoPoints = buildPolylinePoints(STOCK_SERIES.AVGO, width, height, padding, minVal, maxVal)
  const amdPoints = buildPolylinePoints(STOCK_SERIES.AMD, width, height, padding, minVal, maxVal)

  const yTicks = [30, 15, 0, -15]
  const xLabels = isZh
    ? ['6个月前', '5个月前', '4个月前', '3个月前', '2个月前', '1个月前', '今日']
    : ['6M ago', '5M', '4M', '3M', '2M', '1M', 'Now']

  const lastX = width - padding.right

  return (
    <div className="w-full max-w-[490px] overflow-hidden rounded-xl border border-border/80 bg-background/95 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/35 px-3 py-2">
        <span className="text-xs font-semibold text-foreground">
          {isZh ? '近 6 个月归一化累计收益率对比' : '6-Month Normalized Return Comparison'}
        </span>
        <span className="font-mono text-2xs text-muted-foreground">semi_compare.py</span>
      </div>

      <div className="px-3 pt-2.5 pb-2">
        <div className="mb-2 flex flex-wrap items-center gap-3 text-2xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className="h-0.5 w-3 rounded-full bg-chart-1" aria-hidden="true" />
            NVDA <span className="tabular-nums text-status-success">+24.8%</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className="h-0.5 w-3 rounded-full bg-chart-2" aria-hidden="true" />
            AVGO <span className="tabular-nums text-status-success">+19.2%</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className="h-0.5 w-3 rounded-full bg-chart-3" aria-hidden="true" />
            AMD <span className="tabular-nums text-muted-foreground">+8.4%</span>
          </span>
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={
            isZh
              ? 'NVDA、AVGO 与 AMD 近 6 个月归一化收益率与回撤对比走势图'
              : '6-month normalized return and drawdown chart comparing NVDA, AVGO, and AMD'
          }
          className="h-auto w-full select-none"
        >
          {yTicks.map((tick) => {
            const y = toY(tick)
            return (
              <g key={tick}>
                <line
                  x1={padding.left}
                  y1={y}
                  x2={lastX}
                  y2={y}
                  stroke={tick === 0 ? 'var(--muted-foreground)' : 'var(--border)'}
                  strokeOpacity={tick === 0 ? 0.45 : 0.55}
                  strokeDasharray={tick === 0 ? '4 3' : '2 3'}
                />
                <text
                  x={padding.left - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--muted-foreground)"
                >
                  {tick > 0 ? `+${tick}%` : `${tick}%`}
                </text>
              </g>
            )
          })}

          {xLabels.map((label, idx) => {
            const x = padding.left + (idx / (xLabels.length - 1)) * innerW
            return (
              <text
                key={label}
                x={x}
                y={height - 6}
                textAnchor={idx === 0 ? 'start' : idx === xLabels.length - 1 ? 'end' : 'middle'}
                fontSize="10"
                fill="var(--muted-foreground)"
              >
                {label}
              </text>
            )
          })}

          <polyline
            fill="none"
            stroke="var(--chart-3)"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray="5 3"
            points={amdPoints}
          />
          <polyline
            fill="none"
            stroke="var(--chart-2)"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={avgoPoints}
          />
          <polyline
            fill="none"
            stroke="var(--chart-1)"
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={nvdaPoints}
          />

          <circle cx={lastX} cy={toY(24.8)} r="3.5" fill="var(--chart-1)" />
          <text
            x={lastX + 6}
            y={toY(24.8) + 3}
            fontSize="10"
            fontWeight="600"
            fill="var(--chart-1)"
          >
            +24.8%
          </text>

          <circle cx={lastX} cy={toY(19.2)} r="3.5" fill="var(--chart-2)" />
          <text
            x={lastX + 6}
            y={toY(19.2) + 3}
            fontSize="10"
            fontWeight="600"
            fill="var(--chart-2)"
          >
            +19.2%
          </text>

          <circle cx={lastX} cy={toY(8.4)} r="3.5" fill="var(--chart-3)" />
          <text x={lastX + 6} y={toY(8.4) + 3} fontSize="10" fontWeight="600" fill="var(--chart-3)">
            +8.4%
          </text>
        </svg>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-1.5 text-2xs text-muted-foreground">
          <span>
            {isZh
              ? '最大回撤：NVDA -18.6% · AVGO -13.1% · AMD -22.4%'
              : 'Max drawdown: NVDA -18.6% · AVGO -13.1% · AMD -22.4%'}
          </span>
          <span className="tabular-nums">
            {isZh ? '60/40 组合回撤 -14.2%' : '60/40 Blend DD -14.2%'}
          </span>
        </div>
      </div>
    </div>
  )
}

export function DemoMessageChart({
  chartKind,
  isZh
}: {
  chartKind: DemoChartKind
  isZh: boolean
}): React.JSX.Element {
  if (chartKind === 'ecommerce-trends') {
    return <EcommerceTrendsChart isZh={isZh} />
  }
  if (chartKind === 'engineering-latency') {
    return <EngineeringLatencyChart isZh={isZh} />
  }
  return <StockSixMonthPerformanceChart isZh={isZh} />
}
