import { defineFixture } from '../../component-fixtures/component-fixture'
import type {
  CoseatPendingAssistantApproval,
  CoseatSocialDelegation,
  CoseatSocialGroupAssistant
} from '../../../../shared/external-agents/coseat-social-types'
import { CloudAssistantPolicyControls } from './CloudAssistantPolicyControls'
import { CloudDelegationAttributionBadge, CloudDelegationCard } from './CloudDelegationCard'
import { CloudPendingApprovalsBanner } from './CloudPendingApprovalsBanner'

const now = '2026-12-06T03:00:00.000Z'

const ownerAssistant: CoseatSocialGroupAssistant = {
  id: 'asst-bob-worker',
  conversationId: 'conv-1',
  ownerUserId: 'user-bob',
  ownerDisplayName: 'Bob',
  sourceKind: 'local',
  localSourceId: 'codex-1',
  displayName: 'Bob Worker',
  avatarUrl: null,
  agentType: 'claude',
  roleSummary: 'Architecture planner & backend TypeScript reviewer for cloud sync tasks.',
  delegationPolicy: 'allow_with_guardrail',
  accessLabel: 'confirm_each_ask',
  remoteDirectEnabled: false,
  addedAt: now
}

const peerAssistant: CoseatSocialGroupAssistant = {
  ...ownerAssistant,
  id: 'asst-alice-qa',
  ownerUserId: 'user-alice',
  ownerDisplayName: 'Alice',
  displayName: 'Alice QA',
  roleSummary: 'End-to-end verification, security boundary audits, and regression checklists.'
}

const bobWorkerSnap = {
  assistantId: 'asst-bob-worker',
  ownerUserId: 'user-bob',
  ownerDisplayName: 'Bob',
  displayName: 'Bob Worker',
  avatarUrl: null,
  sourceKind: 'local' as const,
  agentType: 'claude'
}

const aliceQaSnap = {
  assistantId: 'asst-alice-qa',
  ownerUserId: 'user-alice',
  ownerDisplayName: 'Alice',
  displayName: 'Alice QA',
  avatarUrl: null,
  sourceKind: 'local' as const,
  agentType: 'claude'
}

const bobCoderSnap = {
  assistantId: 'asst-bob-coder',
  ownerUserId: 'user-bob',
  ownerDisplayName: 'Bob',
  displayName: 'Bob Coder',
  avatarUrl: null,
  sourceKind: 'local' as const,
  agentType: 'claude'
}

const bobPrivateSnap = {
  assistantId: 'asst-bob-private',
  ownerUserId: 'user-bob',
  ownerDisplayName: 'Bob',
  displayName: 'Bob Private',
  avatarUrl: null,
  sourceKind: 'local' as const,
  agentType: 'claude'
}

const bobWorkerNode = {
  assistantId: 'asst-bob-worker',
  ownerUserId: 'user-bob',
  displayName: 'Bob Worker'
}

const sampleDelegations: CoseatSocialDelegation[] = [
  {
    id: 'del-running',
    conversationId: 'conv-1',
    topicId: null,
    parentDelegationId: null,
    parentMessageId: 'msg-parent-1',
    rootMessageId: 'msg-human-1',
    originUserId: 'user-bob',
    originUserName: 'Bob',
    originMessageId: 'msg-human-1',
    originPromptPreview:
      '@Bob Worker Please coordinate with Alice QA to audit our group-files/schema.sql migration.',
    fromAssistantId: 'asst-bob-worker',
    toAssistantId: 'asst-alice-qa',
    fromAssistantSnapshot: bobWorkerSnap,
    toAssistantSnapshot: aliceQaSnap,
    mode: 'consult',
    taskMd: 'Inspect the SQLite migration script and verify idempotency on legacy schemas.',
    hop: 1,
    delegationChain: [bobWorkerNode],
    status: 'pending_approval',
    statusDetail: 'Waiting for Alice to approve cross-owner delegation in isolated sandbox',
    childReplyMessageId: null,
    returnReplyMessageId: null,
    cancelledByUserId: null,
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'del-completed',
    conversationId: 'conv-1',
    topicId: null,
    parentDelegationId: null,
    parentMessageId: 'msg-parent-1',
    rootMessageId: 'msg-human-1',
    originUserId: 'user-bob',
    originUserName: 'Bob',
    originMessageId: 'msg-human-1',
    originPromptPreview: '@Bob Worker Generate deterministic short IDs.',
    fromAssistantId: 'asst-bob-worker',
    toAssistantId: 'asst-bob-coder',
    fromAssistantSnapshot: bobWorkerSnap,
    toAssistantSnapshot: bobCoderSnap,
    mode: 'handoff',
    taskMd: 'Generate deterministic short IDs for duplicate assistant names in the group roster.',
    hop: 1,
    delegationChain: [bobWorkerNode],
    status: 'completed',
    statusDetail: '',
    childReplyMessageId: 'msg-child-2',
    returnReplyMessageId: null,
    cancelledByUserId: null,
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'del-blocked',
    conversationId: 'conv-1',
    topicId: null,
    parentDelegationId: null,
    parentMessageId: 'msg-parent-2',
    rootMessageId: 'msg-human-2',
    originUserId: 'user-alice',
    originUserName: 'Alice',
    originMessageId: 'msg-human-2',
    originPromptPreview: '@Bob Worker Check Bob local project files.',
    fromAssistantId: 'asst-bob-worker',
    toAssistantId: 'asst-bob-private',
    fromAssistantSnapshot: bobWorkerSnap,
    toAssistantSnapshot: bobPrivateSnap,
    mode: 'handoff',
    taskMd: 'Read private local credentials from Bob project directory.',
    hop: 2,
    delegationChain: [bobWorkerNode],
    status: 'blocked',
    statusDetail: 'Blocked by target delegationPolicy (same_owner only for pure-owner chain)',
    childReplyMessageId: null,
    returnReplyMessageId: null,
    cancelledByUserId: null,
    createdAt: now,
    updatedAt: now
  }
]

const sampleApprovals: CoseatPendingAssistantApproval[] = [
  {
    id: 'apr-delegation-1',
    conversationId: 'conv-1',
    messageId: 'msg-parent-1',
    assistantId: 'asst-alice-qa',
    assistantName: 'Alice QA',
    requesterUserId: 'user-bob',
    requesterName: 'Bob',
    promptText:
      'Please review the attached group-files/schema.sql in the isolated sandbox and report any missing unique constraints.',
    status: 'pending',
    createdAt: 1_765_000_000_000,
    expiresAt: 1_765_000_300_000,
    delegationId: 'del-running',
    originUserId: 'user-bob',
    originUserName: 'Bob',
    originPromptPreview:
      '@Bob Worker Please coordinate with Alice QA to audit our group-files/schema.sql migration before tomorrow morning release.',
    delegationChain: [bobWorkerNode]
  }
]

const noopAsync = async () => undefined

export const assistantPolicies = defineFixture({
  width: 340,
  render: () => (
    <div className="space-y-4 bg-background p-4">
      <div className="space-y-2 rounded-xl border border-border bg-card p-3">
        <div className="text-xs font-semibold text-foreground">Owner Controls (Bob Worker)</div>
        <CloudAssistantPolicyControls
          conversationId="conv-1"
          assistant={ownerAssistant}
          isMine
          localPolicy="confirm_each_ask"
          localDelegationPolicy="allow_with_guardrail"
          askSupported
          canEnableRemoteDirect={false}
          onUpdateAssistantPolicy={noopAsync}
        />
      </div>
      <div className="space-y-2 rounded-xl border border-border bg-card p-3">
        <div className="text-xs font-semibold text-foreground">Peer Read-Only View (Alice QA)</div>
        <CloudAssistantPolicyControls
          conversationId="conv-1"
          assistant={peerAssistant}
          isMine={false}
          localPolicy="confirm_each_ask"
          localDelegationPolicy="allow_with_guardrail"
          askSupported
          canEnableRemoteDirect={false}
          onUpdateAssistantPolicy={noopAsync}
        />
      </div>
    </div>
  )
})

export const delegationCardsAndBadges = defineFixture({
  width: 560,
  render: () => (
    <div className="space-y-3 bg-background p-4">
      <div className="rounded-2xl border border-border bg-card p-3 text-sm text-foreground">
        <p className="text-xs text-muted-foreground">
          I have split the review into two subtasks for Alice QA and Bob Coder.
        </p>
        {sampleDelegations.map((del) => (
          <CloudDelegationCard
            key={del.id}
            delegation={del}
            meId="user-bob"
            groupOwnerUserId="user-bob"
            onJumpToMessage={() => undefined}
            onCancelDelegation={noopAsync}
          />
        ))}
      </div>
      <div className="rounded-2xl border border-border bg-card p-3">
        <CloudDelegationAttributionBadge
          delegation={sampleDelegations[1]}
          role="child_reply"
          onJumpToMessage={() => undefined}
        />
        <div className="text-xs text-foreground">
          Deterministic short IDs generated and verified with zero collisions.
        </div>
      </div>
      <div className="rounded-2xl border border-border bg-card p-3">
        <CloudDelegationAttributionBadge
          delegation={sampleDelegations[0]}
          role="consult_return"
          onJumpToMessage={() => undefined}
        />
        <div className="text-xs text-foreground">
          Combined findings from Alice QA: all migrations are idempotent and safe to deploy.
        </div>
      </div>
    </div>
  )
})

export const crossOwnerApprovalBanner = defineFixture({
  width: 640,
  interact: (frame) => {
    const summary = frame.querySelector('summary')
    if (summary instanceof HTMLElement) {
      summary.click()
    }
  },
  render: () => (
    <div className="bg-background">
      <CloudPendingApprovalsBanner
        approvals={sampleApprovals}
        onDecideApproval={async () => true}
      />
    </div>
  )
})
