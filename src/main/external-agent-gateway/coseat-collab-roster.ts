import { createHash } from 'node:crypto'
import type {
  CoseatSocialConversation,
  CoseatSocialDelegationChainNode,
  CoseatSocialGroupAssistant
} from '../../shared/external-agents/coseat-social-types'

export const MAX_COLLAB_DELEGATION_HOPS = 2

export function buildCollabAssistantShortIds(
  assistants: readonly Pick<CoseatSocialGroupAssistant, 'id'>[]
): Map<string, string> {
  const shortById = new Map<string, string>()
  const counts6 = new Map<string, number>()
  for (const a of assistants) {
    const clean = a.id.replace(/-/g, '').toLowerCase()
    const key6 = clean.slice(0, 6)
    counts6.set(key6, (counts6.get(key6) ?? 0) + 1)
  }
  for (const a of assistants) {
    const clean = a.id.replace(/-/g, '').toLowerCase()
    const prefix = (counts6.get(clean.slice(0, 6)) ?? 0) > 1 ? clean.slice(0, 8) : clean.slice(0, 6)
    shortById.set(a.id, `a_${prefix}`)
  }
  return shortById
}

function computeDispatchStatusLabel(input: {
  assistant: CoseatSocialGroupAssistant
  selfAssistantId: string
  originUserId: string
  nextChain: readonly CoseatSocialDelegationChainNode[]
  hop: number
  canDelegate: boolean
  ownerOnline: boolean
}): { code: string; label: string; dispatchable: boolean } {
  const { assistant } = input
  if (assistant.id === input.selfAssistantId) {
    return { code: 'self', label: '-', dispatchable: false }
  }
  if (!input.canDelegate || input.hop >= MAX_COLLAB_DELEGATION_HOPS) {
    return { code: 'no_budget', label: '不可分派(本回合终点)', dispatchable: false }
  }
  if (input.nextChain.some((n) => n.assistantId === assistant.id)) {
    return { code: 'in_chain', label: '不可分派(已在链路中)', dispatchable: false }
  }

  const delegationPolicy = assistant.delegationPolicy ?? 'same_owner'
  if (delegationPolicy === 'off') {
    return { code: 'off', label: '不可分派(已关闭)', dispatchable: false }
  }

  const principals = new Set<string>([input.originUserId])
  for (const node of input.nextChain) {
    principals.add(node.ownerUserId)
  }
  const isPureOwnerChain = principals.size === 1 && principals.has(assistant.ownerUserId)
  const cloudOnline = Boolean(assistant.sourceKind === 'external' && assistant.remoteDirectEnabled)
  const isOnline = input.ownerOnline || cloudOnline

  if (isPureOwnerChain) {
    if (!isOnline) {
      return { code: 'offline', label: '当前离线', dispatchable: false }
    }
    return { code: 'direct_same_owner', label: '可直接分派(同归属)', dispatchable: true }
  }

  if (delegationPolicy !== 'allow_with_guardrail') {
    return { code: 'same_owner_only', label: '不可分派(仅限其归属人助手)', dispatchable: false }
  }
  if (assistant.accessLabel === 'owner_only') {
    return { code: 'owner_only', label: '不可分派(仅归属人)', dispatchable: false }
  }
  if (assistant.accessLabel === 'confirm_each_ask') {
    if (!input.ownerOnline) {
      return {
        code: 'offline_approval',
        label: `当前离线(需${assistant.ownerDisplayName}在线审批)`,
        dispatchable: false
      }
    }
    return {
      code: 'approval',
      label: `可分派(需${assistant.ownerDisplayName}审批,在线)`,
      dispatchable: true
    }
  }

  if (!isOnline) {
    return { code: 'offline', label: '当前离线', dispatchable: false }
  }
  return {
    code: cloudOnline && !input.ownerOnline ? 'direct_cloud' : 'direct',
    label: cloudOnline && !input.ownerOnline ? '可直接分派(云端在线)' : '可直接分派(在线)',
    dispatchable: true
  }
}

export type CollabRosterInjectionResult = {
  text: string | null
  rosterDigest: string
  statusJson: string
  hasDispatchablePeer: boolean
}

export function resolveCollabRosterPromptInjection(input: {
  conversation: CoseatSocialConversation
  selfAssistant: CoseatSocialGroupAssistant
  originUserId: string
  originUserName: string
  delegationChain: readonly CoseatSocialDelegationChainNode[]
  hop: number
  canDelegate: boolean
  previousRosterDigest: string | null
  previousStatusJson: string | null
}): CollabRosterInjectionResult {
  const { conversation, selfAssistant } = input
  const shortIds = buildCollabAssistantShortIds(conversation.assistants)
  const onlineByUserId = new Map(
    conversation.members.map((m) => [m.userId, Boolean(m.user?.online)])
  )

  const nextChain: CoseatSocialDelegationChainNode[] = [
    ...input.delegationChain,
    {
      assistantId: selfAssistant.id,
      ownerUserId: selfAssistant.ownerUserId,
      displayName: selfAssistant.displayName
    }
  ]

  const staticPayload = {
    members: conversation.members.map((m) => ({
      id: m.userId,
      name: m.user?.displayName ?? '成员',
      handle: m.user?.handle ?? '',
      role: m.role
    })),
    assistants: conversation.assistants.map((a) => ({
      id: a.id,
      shortId: shortIds.get(a.id) ?? a.id.slice(0, 8),
      name: a.displayName,
      owner: a.ownerDisplayName,
      kind: a.sourceKind,
      type: a.agentType,
      role: (a.roleSummary ?? '').trim(),
      policy: a.delegationPolicy ?? 'same_owner',
      access: a.accessLabel
    }))
  }
  const rosterDigest = createHash('sha256')
    .update(JSON.stringify(staticPayload))
    .digest('hex')
    .slice(0, 16)

  const statusByShortId: Record<string, string> = {}
  const assistantLines: string[] = []
  let hasDispatchablePeer = false

  for (const asst of conversation.assistants) {
    const shortId = shortIds.get(asst.id) ?? asst.id.slice(0, 8)
    const ownerOnline = onlineByUserId.get(asst.ownerUserId) ?? false
    const status = computeDispatchStatusLabel({
      assistant: asst,
      selfAssistantId: selfAssistant.id,
      originUserId: input.originUserId,
      nextChain,
      hop: input.hop,
      canDelegate: input.canDelegate,
      ownerOnline
    })
    if (status.dispatchable) {
      hasDispatchablePeer = true
    }
    statusByShortId[shortId] = `${asst.displayName}: ${status.label}`
    const tag = asst.agentType ? `${asst.sourceKind}:${asst.agentType}` : asst.sourceKind
    const summary = (asst.roleSummary ?? '').trim() || '(未设简介)'
    const selfTag = asst.id === selfAssistant.id ? ' (你)' : ''
    assistantLines.push(
      `- ${shortId} | ${asst.displayName}${selfTag} | 归属:${asst.ownerDisplayName} | ${tag} | ${summary} | ${status.label}`
    )
  }

  const statusJson = JSON.stringify(statusByShortId)
  const needsFull = !input.previousRosterDigest || input.previousRosterDigest !== rosterDigest

  if (needsFull) {
    const memberLabels = conversation.members.map((m) => {
      const name = m.user?.displayName ?? '成员'
      const handle = m.user?.handle ? `@${m.user.handle}` : ''
      const roleTag = m.role === 'owner' ? '群主,' : ''
      const onlineTag = m.user?.online ? '在线' : '离线'
      return `${name}(${handle ? `${handle},` : ''}${roleTag}${onlineTag})`
    })
    const lines = [
      `[协作群名册（按当前发起人 ${input.originUserName} 视角）]`,
      `真人成员: ${memberLabels.join(', ') || '无'}`,
      '群内助手(短ID | 名称 | 归属 | 类型 | 简介 | 当前可分派状态):',
      ...assistantLines
    ]
    return {
      text: lines.join('\n'),
      rosterDigest,
      statusJson,
      hasDispatchablePeer
    }
  }

  if (input.previousStatusJson !== statusJson) {
    let prevMap: Record<string, string> = {}
    try {
      if (input.previousStatusJson) {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: previousStatusJson is serialized exclusively from Record<string, string>
        prevMap = JSON.parse(input.previousStatusJson) as Record<string, string>
      }
    } catch {
      prevMap = {}
    }
    const diffs: string[] = []
    for (const [shortId, val] of Object.entries(statusByShortId)) {
      if (prevMap[shortId] !== val) {
        diffs.push(`${shortId}(${val})`)
      }
    }
    return {
      text: diffs.length > 0 ? `[名册状态更新] ${diffs.join('；')}` : null,
      rosterDigest,
      statusJson,
      hasDispatchablePeer
    }
  }

  return {
    text: null,
    rosterDigest,
    statusJson,
    hasDispatchablePeer
  }
}
