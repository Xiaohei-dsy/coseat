import React from 'react'

const LATENCY_BEFORE_MS = [172, 178, 184, 195, 410, 890, 1280, 1420, 1360, 1180]
const LATENCY_CANARY_MS = [172, 178, 184, 190, 210, 198, 165, 152, 148, 145]
const TIME_LABELS = ['13:45', '13:52', '14:00', '14:04', '14:08']

function polyline(
  values: readonly number[],
  width: number,
  height: number,
  pad: { top: number; right: number; bottom: number; left: number },
  maxVal: number
): string {
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom
  return values
    .map((val, idx) => {
      const x = pad.left + (idx / Math.max(1, values.length - 1)) * innerW
      const y = pad.top + (1 - val / maxVal) * innerH
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

export function EngineeringLatencyChart({ isZh }: { isZh: boolean }): React.JSX.Element {
  const width = 520
  const height = 196
  const pad = { top: 20, right: 54, bottom: 26, left: 42 }
  const maxVal = 1600
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom
  const toY = (ms: number) => pad.top + (1 - ms / maxVal) * innerH
  const spikePoints = polyline(LATENCY_BEFORE_MS, width, height, pad, maxVal)
  const canaryPoints = polyline(LATENCY_CANARY_MS, width, height, pad, maxVal)
  const peakX = pad.left + (7 / (LATENCY_BEFORE_MS.length - 1)) * innerW
  const lastX = width - pad.right
  const yTicks = [1600, 1200, 800, 400, 0]

  return (
    <div className="w-full max-w-[480px] overflow-hidden rounded-xl border border-border/80 bg-background/95 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/35 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-chart-5" aria-hidden="true" />
          <span className="font-mono text-xs font-semibold text-foreground">POST /v2/orders</span>
          <span className="rounded border border-border/60 bg-background/90 px-1.5 py-0.5 text-2xs text-muted-foreground">
            P99 Latency
          </span>
        </div>
        <div className="flex items-center gap-2.5 text-2xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="h-0.5 w-3 rounded-full bg-chart-5" aria-hidden="true" />
            {isZh ? '主流量（锁竞争）' : 'Main (lock contention)'}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-0.5 w-3 rounded-full bg-chart-2" aria-hidden="true" />
            {isZh ? '10% 灰度预估' : '10% Canary target'}
          </span>
        </div>
      </div>

      <div className="px-3 pt-2.5 pb-2">
        <div className="mb-1 flex items-center justify-between text-2xs text-muted-foreground">
          <span>{isZh ? '单位：毫秒 (ms) · SLO 线 300ms' : 'Unit: ms · SLO threshold 300ms'}</span>
          <span className="font-medium tabular-nums text-chart-5">
            {isZh ? '峰值 1,420ms · 504 占比 1.8%' : 'Peak 1,420ms · 504 rate 1.8%'}
          </span>
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={
            isZh
              ? 'checkout-service POST /v2/orders P99 延迟监控图：主流量飙升至 1420ms，限流拆事务后回落至 145ms'
              : 'checkout-service POST /v2/orders P99 latency chart showing spike to 1420ms and drop to 145ms after splitting DB transaction'
          }
          className="h-auto w-full select-none"
        >
          {yTicks.map((tick) => {
            const y = toY(tick)
            return (
              <g key={tick}>
                <line
                  x1={pad.left}
                  x2={width - pad.right}
                  y1={y}
                  y2={y}
                  stroke="var(--border)"
                  strokeOpacity={tick === 0 ? '0.9' : '0.45'}
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                  strokeWidth="1"
                />
                <text
                  x={pad.left - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="var(--muted-foreground)"
                >
                  {tick}
                </text>
              </g>
            )
          })}

          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={toY(300)}
            y2={toY(300)}
            stroke="var(--chart-4)"
            strokeOpacity="0.8"
            strokeDasharray="4 3"
            strokeWidth="1.2"
          />
          <text
            x={pad.left + 4}
            y={toY(300) - 4}
            fontSize="9"
            fontWeight="600"
            fill="var(--chart-4)"
          >
            SLO 300ms
          </text>

          {TIME_LABELS.map((label, idx) => {
            const x = pad.left + (idx / (TIME_LABELS.length - 1)) * innerW
            return (
              <text
                key={label}
                x={x}
                y={height - 6}
                textAnchor="middle"
                fontSize="9.5"
                fill="var(--muted-foreground)"
              >
                {label}
              </text>
            )
          })}

          <polyline
            fill="none"
            stroke="var(--chart-5)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={spikePoints}
          />
          <polyline
            fill="none"
            stroke="var(--chart-2)"
            strokeWidth="2"
            strokeDasharray="5 3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={canaryPoints}
          />

          <circle cx={peakX} cy={toY(1420)} r="3.5" fill="var(--chart-5)" />
          <text
            x={lastX + 6}
            y={toY(1180) + 3}
            fontSize="10"
            fontWeight="600"
            fill="var(--chart-5)"
          >
            1180ms
          </text>

          <circle cx={lastX} cy={toY(145)} r="3.5" fill="var(--chart-2)" />
          <text x={lastX + 6} y={toY(145) + 3} fontSize="10" fontWeight="600" fill="var(--chart-2)">
            145ms
          </text>
        </svg>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-1.5 text-2xs text-muted-foreground">
          <span>
            {isZh
              ? 'DB 连接池占用：96%（峰值）→ 28%（修复后）'
              : 'DB pool usage: 96% (peak) → 28% (post-patch)'}
          </span>
          <span className="tabular-nums">{isZh ? '锁等待时长 -91%' : 'Lock wait -91%'}</span>
        </div>
      </div>
    </div>
  )
}
