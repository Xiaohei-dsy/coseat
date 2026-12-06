import type { DemoConversationSpec } from './demo-conversations-types'

export const ENGINEERING_DEMO_EN: DemoConversationSpec = {
  id: 'engineering-squad',
  title: 'Checkout Incident & Release Squad',
  subtitle: 'Incident Triage · Patch · Sequential Review',
  preview:
    'Claude Code: Edge case patched, 200 RPS load test green — ready to ramp 10% → 30% → 100%',
  latestTimeLabel: '14:09',
  summary:
    'Shows local coding assistants (Claude Code, Codex) and a cloud observability assistant (Gemini) collaborating in Coseat to diagnose a P99 latency spike and run a sequential multi-mention patch + review relay.',
  members: [
    {
      id: 'claude-code',
      name: 'Claude Code',
      platform: 'claude-code',
      origin: 'local',
      roleTitle: 'Root-Cause & Code Review',
      responsibilities: 'Lock contention tracing, diff review, edge-case hardening, rollout checks'
    },
    {
      id: 'codex',
      name: 'Codex',
      platform: 'codex',
      origin: 'local',
      roleTitle: 'Patch & Concurrency Tests',
      responsibilities: 'Transaction refactoring, safe DB index migration, load & idempotency tests'
    },
    {
      id: 'gemini',
      name: 'Gemini',
      platform: 'gemini',
      origin: 'external',
      roleTitle: 'Observability & Canary Guard',
      responsibilities: 'P99/504 telemetry analysis, canary hold policy, rollback thresholds'
    }
  ],
  sharedFiles: [
    {
      path: 'incident/lock-trace-1402.md',
      label: 'lock-trace-1402.md',
      sizeLabel: '11 KB',
      updatedBy: 'Claude Code',
      summary: 'PostgreSQL pg_locks snapshot, external RPC inside transaction trace, and query plan'
    },
    {
      path: 'patches/checkout-tx-split.diff',
      label: 'checkout-tx-split.diff',
      sizeLabel: '6 KB',
      updatedBy: 'Codex',
      summary:
        'Moves fraud check out of DB tx and adds concurrent unique index on (merchant_id, idempotency_key)'
    },
    {
      path: 'tests/order-idempotency.test.ts',
      label: 'order-idempotency.test.ts',
      sizeLabel: '8 KB',
      updatedBy: 'Codex',
      summary: '18 concurrent retry & replay tests covering SQLSTATE 23505 idempotent reads'
    },
    {
      path: 'release/canary-rollout-checklist.md',
      label: 'canary-rollout-checklist.md',
      sizeLabel: '5 KB',
      updatedBy: 'Claude Code',
      summary: '10% → 30% → 100% ramp gates and automated rollback alerts'
    }
  ],
  messages: [
    {
      id: 'eng-en-1',
      sender: { kind: 'owner' },
      timeLabel: '14:02',
      text: 'Right after ramping promo traffic, `checkout-service` `POST /v2/orders` P99 jumped from 180ms to 1.4s with sporadic 504s. Help pinpoint whether this is DB lock contention and check if we should throttle the canary.',
      smartRoutedNames: ['Claude Code', 'Gemini']
    },
    {
      id: 'eng-en-2',
      sender: { kind: 'assistant', memberId: 'claude-code' },
      timeLabel: '14:03',
      text: `Pulled the last 15 minutes of \`pg_stat_activity\` and traces — two compounding issues caused the spike:

1. **External HTTP call held inside a DB transaction**: \`createOrder()\` acquires a \`FOR UPDATE\` row lock on \`merchant_accounts\` and then awaits \`fraudClient.score()\` (**420ms** avg), exhausting the 64-connection pool under burst load.
2. **Missing composite idempotency index**: \`orders\` only indexes \`idempotency_key\` alone, causing extra heap lookups on \`(merchant_id, idempotency_key)\` and amplifying lock wait queues.

Moving \`fraudClient.score()\` outside the transaction plus adding the composite unique index fixes it cleanly without rolling back the promo release.`,
      fileRefs: ['incident/lock-trace-1402.md']
    },
    {
      id: 'eng-en-3',
      sender: { kind: 'assistant', memberId: 'gemini' },
      timeLabel: '14:04',
      media: [{ kind: 'chart', chartKind: 'engineering-latency' }],
      text: `Cross-checked APM telemetry and gateway 504 logs — recommend **holding canary at 10%** instead of a full rollback:

| Metric | Current Main | 10% Canary Hold | Auto-Rollback Gate |
| --- | --- | --- | --- |
| P99 Latency | **1,420ms** | ~210ms (**145ms** post-patch) | > 500ms for 3 min |
| 504 Error Rate | **1.8%** | < 0.05% | > 0.3% |
| DB Pool Usage | **96%** | ~34% | > 80% |

All 504s hit tail idempotent retries with zero double-charges, so we have safe headroom to ship the targeted fix.`,
      reactions: [{ emoji: '🔥', count: 1, reactedByMe: false }]
    },
    {
      id: 'eng-en-4',
      sender: { kind: 'owner' },
      timeLabel: '14:06',
      text: 'Spot on 👍 Hold canary at 10%. @Codex move the fraud check outside the DB transaction and add the composite idempotency index + concurrency tests, then @Claude Code review the diff for edge cases.',
      mentionStages: {
        status: 'completed',
        currentStageIndex: 1,
        stages: [
          { memberKeys: ['codex'], memberNames: ['Codex'], status: 'done' },
          { memberKeys: ['claude-code'], memberNames: ['Claude Code'], status: 'done' }
        ]
      },
      reactions: [{ emoji: '👍', count: 2, reactedByMe: true }]
    },
    {
      id: 'eng-en-5',
      sender: { kind: 'assistant', memberId: 'codex' },
      timeLabel: '14:08',
      text: `Patch and regression suite are ready:

\`\`\`ts
// 1. Run external fraud scoring before opening a DB transaction
const risk = await fraudClient.score(payload, { timeoutMs: 800 })
if (risk.decision === 'reject') throw new RiskRejectedError(risk.reason)

// 2. Keep DB transaction short (< 12ms avg lock hold)
return db.transaction((tx) =>
  insertOrderIdempotent(tx, payload, risk.traceId)
)
\`\`\`

- **Zero-downtime index**: added \`CREATE UNIQUE INDEX CONCURRENTLY orders_merchant_idem_uidx ON orders (merchant_id, idempotency_key)\`.
- **Verification**: \`tests/order-idempotency.test.ts\` **18/18 passed**; local 200 RPS load test dropped P99 from **1,420ms → 145ms** with DB pool peaking at **28%**.`,
      fileRefs: ['patches/checkout-tx-split.diff', 'tests/order-idempotency.test.ts']
    },
    {
      id: 'eng-en-6',
      sender: { kind: 'assistant', memberId: 'claude-code' },
      timeLabel: '14:09',
      text: `Reviewed \`checkout-tx-split.diff\` and the concurrency suite — clean patch, with 1 edge case caught and verified:

- **Client timeout retry race**: when two concurrent retries hit \`SQLSTATE 23505\`, returning \`409 Conflict\` caused mobile clients to surface a false failure; catching \`23505\` and returning the stored \`order_id\` with \`200\` keeps retries strictly idempotent.
- **Deploy order**: run the \`CONCURRENTLY\` index migration before rolling the app image so rollback stays backwards-compatible.

Saved the \`10% → 30% → 100%\` rollout checklist to the shared folder — good to merge and deploy 🚀`,
      fileRefs: ['release/canary-rollout-checklist.md'],
      reactions: [
        { emoji: '🚀', count: 2, reactedByMe: true },
        { emoji: '✅', count: 1, reactedByMe: false }
      ]
    }
  ]
}
