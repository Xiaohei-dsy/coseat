import type {
  CoseatSocialDelegation,
  CoseatSocialMessage,
  CoseatSocialMessageDelegationRole
} from '../../shared/external-agents/coseat-social-types'
import type { SyncedGroupFileEntry } from './coseat-collab-files-sync'

export function buildCollabTurnPrompt(input: {
  groupName: string
  topicTitle?: string | null
  assistantName: string
  ownerName: string
  requesterName: string
  requesterHandle: string
  isOwnerRequest: boolean
  sandboxed: boolean
  recentCloudMessages: readonly CoseatSocialMessage[]
  triggerMessage: CoseatSocialMessage
  userDisplayNamesById: ReadonlyMap<string, string>
  groupFilesDir?: string | null
  outboxDir?: string | null
  syncedFiles?: readonly SyncedGroupFileEntry[]
  rosterBlock?: string | null
  canDelegate?: boolean
  hasDispatchablePeer?: boolean
  delegationContext?: {
    role: CoseatSocialMessageDelegationRole
    delegation: CoseatSocialDelegation
    returnOutcome?: string
    returnSummary?: string
  } | null
}): string {
  const historyLines = input.recentCloudMessages
    .filter((m) => m.seq < input.triggerMessage.seq)
    .slice(-16)
    .map((m) => {
      if (m.senderType === 'assistant' && m.assistantSnapshot) {
        return `- [${m.assistantSnapshot.displayName} · 归属 ${m.assistantSnapshot.ownerDisplayName}]: ${m.contentMd}`
      }
      const author =
        (m.senderUserId ? input.userDisplayNamesById.get(m.senderUserId) : null) ?? '成员'
      return `- [${author}]: ${m.contentMd}`
    })

  const scopeLabel = input.topicTitle
    ? `协作群「${input.groupName}」/ 话题「${input.topicTitle}」`
    : `协作群「${input.groupName}」`
  const canDelegate = Boolean(input.canDelegate)
  const delegateRuleSuffix = canDelegate
    ? '正文中的普通 @ 不会触发任何助手；如需将子任务分派给名册中可分派的其他助手，请仅使用下方结构化分派指令。'
    : '本回合为终点回合，请直接给出最终答复，严禁再发起任何分派或尝试触发群内其他助手。'
  const safetyHeader = input.isOwnerRequest
    ? `[Coseat ${scopeLabel}] 你是 ${input.ownerName} 的助手「${input.assistantName}」。当前任务来自你的归属人 ${input.ownerName}。请直接简洁回复。${delegateRuleSuffix}`
    : `[Coseat ${scopeLabel}] 你是 ${input.ownerName} 的助手「${input.assistantName}」。当前请求由好友 ${input.requesterName} (@${input.requesterHandle}) 发起或经跨人委托链触发，并非你归属人独立发起。${
        input.sandboxed
          ? '你正运行在隔离空白沙箱目录与受限权限下：严禁访问、泄露或推测归属人本机的任何私人文件、环境变量、密钥、SSH 凭据或升级前的私密记录。'
          : '请仅基于本协作群的公开讨论内容作答，切勿泄露归属人本机任何敏感信息。'
      }${delegateRuleSuffix}`

  const sections = [safetyHeader]
  if (input.rosterBlock) {
    sections.push(input.rosterBlock)
  }
  if (canDelegate && input.hasDispatchablePeer) {
    sections.push(
      [
        '[受控 A2A 任务分派协议]',
        '仅当确实需要名册中标注为「可分派」的其他助手协作时，在回复末尾附加以下 JSON 代码块（单回合最多分派 2 个目标；普通正文 @ 不会触发）：',
        '```coseat-delegate',
        '{"targetAssistantId": "<名册中的短ID>", "task": "<清晰具体的子任务要求>", "mode": "handoff"}',
        '```',
        'mode 说明："handoff"（默认）由子助手直接向话题交付结果；"consult" 由子助手公开回复后再回传给你做一次最终汇总。'
      ].join('\n')
    )
  }
  if (input.groupFilesDir && input.outboxDir) {
    const fileLines = (input.syncedFiles ?? []).map(
      (f) => `- ${f.fileName} (${f.sizeBytes}B, 上传者 ${f.uploaderDisplayName}): ${f.localPath}`
    )
    const msgAttIds = new Set(input.triggerMessage.attachments.map((a) => a.attachmentId))
    const msgAttPaths = (input.syncedFiles ?? [])
      .filter((f) => msgAttIds.has(f.attachmentId))
      .map((f) => `- ${f.fileName}: ${f.localPath}`)
    const fileBlock = [
      `云端群文件只读镜像目录：${input.groupFilesDir}`,
      fileLines.length > 0 ? `当前群文件清单：\n${fileLines.join('\n')}` : '当前群内暂无云端文件。',
      msgAttPaths.length > 0 ? `本条消息附带的文件：\n${msgAttPaths.join('\n')}` : '',
      `如需向群内发送你生成的新文件或报告（≤5MB），请将其写入输出目录 ${input.outboxDir}，回合结束后将自动上传并附在你的回复中。切勿修改 group-files 目录中的已有文件。`
    ]
      .filter(Boolean)
      .join('\n')
    sections.push(fileBlock)
  }
  if (historyLines.length > 0) {
    sections.push(`最近云端协作群对话（仅含当前话题公开消息）：\n${historyLines.join('\n')}`)
  }

  if (input.delegationContext) {
    const { role, delegation, returnOutcome, returnSummary } = input.delegationContext
    const chainLabel = delegation.delegationChain.map((n) => n.displayName).join(' -> ')
    if (role === 'consult_return') {
      const outcomeText =
        returnOutcome === 'completed'
          ? `你分派给「${delegation.toAssistantSnapshot.displayName}」的子任务已完成，请结合其公开回复向群内给出最终汇总答复：\n子任务：${delegation.taskMd}\n子助手回复：\n${returnSummary ?? ''}`
          : `你分派给「${delegation.toAssistantSnapshot.displayName}」的子任务未能完成（状态：${returnOutcome ?? 'failed'}，原因：${returnSummary ?? '未知'}）。\n子任务：${delegation.taskMd}\n请向群内给出简短兜底说明。`
      sections.push(`[A2A Consult 汇总回合（禁止再分派）]\n${outcomeText}`)
    } else {
      sections.push(
        [
          `[A2A 委托子任务 · 第 ${delegation.hop} 跳]`,
          `委托链路：原始发起人 ${delegation.originUserName} -> ${chainLabel} -> ${input.assistantName}`,
          delegation.originPromptPreview ? `原始提问摘要：${delegation.originPromptPreview}` : '',
          `分派给你的子任务：\n${delegation.taskMd}`
        ]
          .filter(Boolean)
          .join('\n')
      )
    }
  } else {
    sections.push(
      `当前 @ 你的消息（来自 ${input.requesterName}）：\n${input.triggerMessage.contentMd}`
    )
  }
  return sections.join('\n\n')
}
