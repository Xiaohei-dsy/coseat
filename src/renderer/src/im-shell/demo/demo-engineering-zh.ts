import type { DemoConversationSpec } from './demo-conversations-types'

export const ENGINEERING_DEMO_ZH: DemoConversationSpec = {
  id: 'engineering-squad',
  title: '支付网关线上攻坚小组',
  subtitle: '线上排障 · 代码修复 · 顺序接力评审',
  preview: 'Claude Code: 边界条件已补齐，并发 200 RPS 回归通过，可按 10%→30%→100% 放量',
  latestTimeLabel: '14:09',
  summary:
    '展示本地编程助手（Claude Code、Codex）与云端可观测性助手（Gemini）在 Coseat 群聊中协同完成线上 P99 排障、多 @ 顺序接力写补丁与代码审查的完整流程。',
  members: [
    {
      id: 'claude-code',
      name: 'Claude Code',
      platform: 'claude-code',
      origin: 'local',
      roleTitle: '根因排查与架构评审',
      responsibilities: '追踪慢查询与事务锁链、代码 Diff 审查、边界条件与发布前检查'
    },
    {
      id: 'codex',
      name: 'Codex',
      platform: 'codex',
      origin: 'local',
      roleTitle: '补丁实现与并发单测',
      responsibilities: '拆解事务范围、编写数据库迁移与并发幂等单测、本地压测回归'
    },
    {
      id: 'gemini',
      name: 'Gemini',
      platform: 'gemini',
      origin: 'external',
      roleTitle: '可观测性与灰度风控',
      responsibilities: '监控 P99/504 告警趋势、评估灰度止血策略与回滚阈值'
    }
  ],
  sharedFiles: [
    {
      path: 'incident/lock-trace-1402.md',
      label: 'lock-trace-1402.md',
      sizeLabel: '11 KB',
      updatedBy: 'Claude Code',
      summary: 'PostgreSQL pg_locks 采样、事务持有外部 RPC 链路定位与慢查询执行计划'
    },
    {
      path: 'patches/checkout-tx-split.diff',
      label: 'checkout-tx-split.diff',
      sizeLabel: '6 KB',
      updatedBy: 'Codex',
      summary: '风控校验移出数据库事务 + (merchant_id, idempotency_key) 联合唯一索引迁移'
    },
    {
      path: 'tests/order-idempotency.test.ts',
      label: 'order-idempotency.test.ts',
      sizeLabel: '8 KB',
      updatedBy: 'Codex',
      summary: '18 组并发重试与超时重放单测，覆盖 SQLSTATE 23505 幂等回读'
    },
    {
      path: 'release/canary-rollout-checklist.md',
      label: 'canary-rollout-checklist.md',
      sizeLabel: '5 KB',
      updatedBy: 'Claude Code',
      summary: '10% → 30% → 100% 阶梯放量观察指标与自动回滚触发条件'
    }
  ],
  messages: [
    {
      id: 'eng-zh-1',
      sender: { kind: 'owner' },
      timeLabel: '14:02',
      text: '刚切完大促预热流量，`checkout-service` 的 `POST /v2/orders` P99 从 180ms 飙到 1.4s，还冒出零星 504。先帮我定位一下是不是数据库锁竞争，顺便看下灰度指标要不要先止血。',
      smartRoutedNames: ['Claude Code', 'Gemini']
    },
    {
      id: 'eng-zh-2',
      sender: { kind: 'assistant', memberId: 'claude-code' },
      timeLabel: '14:03',
      text: `拉完过去 15 分钟的 \`pg_stat_activity\` 和调用链，根因锁死了两处叠加问题：

1. **长事务包着外部风控 HTTP 调用**：\`createOrder()\` 开启事务后先对 \`merchant_accounts\` 加了 \`FOR UPDATE\` 行锁，随后同步调用 \`fraudClient.score()\`（均耗时 **420ms**），突发流量下直接把 64 条 DB 连接池占满。
2. **幂等键缺少联合索引**：\`orders\` 表只在 \`idempotency_key\` 建了单列索引，按 \`(merchant_id, idempotency_key)\` 查重触发了全分区回表，行锁等待进一步放大。

建议直接把 \`fraudClient.score()\` 移出事务外，并补上联合唯一索引，无需回滚整个大促特性。`,
      fileRefs: ['incident/lock-trace-1402.md']
    },
    {
      id: 'eng-zh-3',
      sender: { kind: 'assistant', memberId: 'gemini' },
      timeLabel: '14:04',
      media: [{ kind: 'chart', chartKind: 'engineering-latency' }],
      text: `我核对了 APM 面板和网关 504 日志，结论支持 **锁死 10% 灰度，不做全量回滚**：

| 维度 | 当前主流量 | 锁 10% 灰度后预估 | 自动回滚红线 |
| --- | --- | --- | --- |
| P99 延迟 | **1,420ms** | ~210ms（修完后 **145ms**） | > 500ms 持续 3 分钟 |
| 504 错误率 | **1.8%** | < 0.05% | > 0.3% |
| DB 连接池占用 | **96%** | ~34% | > 80% |

504 全部集中在重试幂等订单的尾部请求，没有造成重复扣款，可以先保住 10% 灰度窗口直接上热修复补丁。`,
      reactions: [{ emoji: '🔥', count: 1, reactedByMe: false }]
    },
    {
      id: 'eng-zh-4',
      sender: { kind: 'owner' },
      timeLabel: '14:06',
      text: '定位太准了 👍 那就先锁在 10% 灰度。@Codex 把风控校验移出事务并补齐幂等联合索引和并发单测，改完后 @Claude Code 帮我做一轮代码审查把关边界条件。',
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
      id: 'eng-zh-5',
      sender: { kind: 'assistant', memberId: 'codex' },
      timeLabel: '14:08',
      text: `补丁和回归测试已完成，核心改动如下：

\`\`\`ts
// 1. 先在事务外完成外部风控评估（不再占用 DB 连接与行锁）
const risk = await fraudClient.score(payload, { timeoutMs: 800 })
if (risk.decision === 'reject') throw new RiskRejectedError(risk.reason)

// 2. 短事务仅包裹落单与幂等冲突检查（平均持锁 < 12ms）
return db.transaction((tx) =>
  insertOrderIdempotent(tx, payload, risk.traceId)
)
\`\`\`

- **索引迁移**：新增 \`CREATE UNIQUE INDEX CONCURRENTLY orders_merchant_idem_uidx ON orders (merchant_id, idempotency_key)\`，零锁表上线。
- **并发验证**：\`tests/order-idempotency.test.ts\` **18/18 通过**；本地 200 RPS 压测 P99 从 **1,420ms → 145ms**，DB 连接池峰值降至 **28%**。`,
      fileRefs: ['patches/checkout-tx-split.diff', 'tests/order-idempotency.test.ts']
    },
    {
      id: 'eng-zh-6',
      sender: { kind: 'assistant', memberId: 'claude-code' },
      timeLabel: '14:09',
      text: `已接力审完 \`checkout-tx-split.diff\` 与并发单测，整体非常干净，只揪出 1 个关键边界点并已确认补齐：

- **客户端超时重试边界**：当两笔相同 \`idempotency_key\` 在并发窗口撞到 \`SQLSTATE 23505\` 时，原逻辑抛 \`409 Conflict\` 会导致移动端重试误判失败；改为捕获 \`23505\` 后按 \`(merchant_id, idempotency_key)\` 回读已落库的 \`order_id\` 幂等返回 \`200\`。
- **索引上线顺序**：先跑 \`CONCURRENTLY\` 迁移脚本，再发应用镜像，避免旧节点回滚不兼容。

已把阶梯放量清单（\`10% → 30% → 100%\`）写入群共享目录，现在可以直接合并发布 🚀`,
      fileRefs: ['release/canary-rollout-checklist.md'],
      reactions: [
        { emoji: '🚀', count: 2, reactedByMe: true },
        { emoji: '✅', count: 1, reactedByMe: false }
      ]
    }
  ]
}
