import type {
  CoseatCollabAssistantPolicyRecord,
  CoseatLocalGroupUpgradeLink,
  CoseatPendingAssistantApproval,
  CoseatSocialAccessPolicy,
  CoseatSocialDelegationPolicy
} from '../../shared/external-agents/coseat-social-types'
import type SyncDatabase from '../sqlite/sync-database'
import { mapApprovalRow, toAccessPolicy, toDelegationPolicy } from './coseat-social-approval-rows'
import { CoseatSocialCollabStore } from './coseat-social-collab-store'

export { initCoseatSocialSchema } from './coseat-social-ddl'

export class CoseatSocialPolicyAndUpgradeStore extends CoseatSocialCollabStore {
  constructor(db: SyncDatabase) {
    super(db)
  }

  saveLocalGroupUpgrade(link: CoseatLocalGroupUpgradeLink): void {
    this.db
      .prepare(
        `INSERT INTO local_group_upgrades(local_group_id, cloud_conversation_id, last_local_sequence, upgraded_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(local_group_id) DO UPDATE SET
           cloud_conversation_id = excluded.cloud_conversation_id,
           last_local_sequence = excluded.last_local_sequence,
           upgraded_at = excluded.upgraded_at`
      )
      .run(link.localGroupId, link.cloudConversationId, link.lastLocalSequence, link.upgradedAt)
  }

  listLocalGroupUpgrades(): CoseatLocalGroupUpgradeLink[] {
    const rows = this.db
      .prepare('SELECT * FROM local_group_upgrades ORDER BY upgraded_at DESC')
      .all()
    return rows.map((row) => ({
      localGroupId: String(row.local_group_id),
      cloudConversationId: String(row.cloud_conversation_id),
      lastLocalSequence: Number(row.last_local_sequence ?? 0),
      upgradedAt: Number(row.upgraded_at)
    }))
  }

  findUpgradeByCloudId(cloudConversationId: string): CoseatLocalGroupUpgradeLink | null {
    const row = this.db
      .prepare('SELECT * FROM local_group_upgrades WHERE cloud_conversation_id = ?')
      .get(cloudConversationId)
    if (!row) {
      return null
    }
    return {
      localGroupId: String(row.local_group_id),
      cloudConversationId: String(row.cloud_conversation_id),
      lastLocalSequence: Number(row.last_local_sequence ?? 0),
      upgradedAt: Number(row.upgraded_at)
    }
  }

  getAssistantPolicy(
    conversationId: string,
    assistantId: string
  ): CoseatCollabAssistantPolicyRecord {
    const row = this.db
      .prepare(
        'SELECT * FROM collab_assistant_policies WHERE conversation_id = ? AND assistant_id = ?'
      )
      .get(conversationId, assistantId)
    if (!row) {
      return {
        conversationId,
        assistantId,
        policy: 'owner_only',
        delegationPolicy: 'same_owner',
        sandboxDir: null,
        customWorkspacePath: null,
        updatedAt: 0
      }
    }
    return {
      conversationId: String(row.conversation_id),
      assistantId: String(row.assistant_id),
      policy: toAccessPolicy(row.policy),
      delegationPolicy: toDelegationPolicy(row.delegation_policy),
      sandboxDir: row.sandbox_dir ? String(row.sandbox_dir) : null,
      customWorkspacePath: row.custom_workspace_path ? String(row.custom_workspace_path) : null,
      updatedAt: Number(row.updated_at)
    }
  }

  listAssistantPolicies(): CoseatCollabAssistantPolicyRecord[] {
    const rows = this.db.prepare('SELECT * FROM collab_assistant_policies').all()
    return rows.map((row) => ({
      conversationId: String(row.conversation_id),
      assistantId: String(row.assistant_id),
      policy: toAccessPolicy(row.policy),
      delegationPolicy: toDelegationPolicy(row.delegation_policy),
      sandboxDir: row.sandbox_dir ? String(row.sandbox_dir) : null,
      customWorkspacePath: row.custom_workspace_path ? String(row.custom_workspace_path) : null,
      updatedAt: Number(row.updated_at)
    }))
  }

  upsertAssistantPolicy(input: {
    conversationId: string
    assistantId: string
    policy: CoseatSocialAccessPolicy
    delegationPolicy?: CoseatSocialDelegationPolicy
    sandboxDir?: string | null
    customWorkspacePath?: string | null
  }): CoseatCollabAssistantPolicyRecord {
    const existing = this.getAssistantPolicy(input.conversationId, input.assistantId)
    const now = Date.now()
    const nextDelegationPolicy =
      input.delegationPolicy !== undefined
        ? input.delegationPolicy
        : (existing.delegationPolicy ?? 'same_owner')
    const nextSandbox = input.sandboxDir !== undefined ? input.sandboxDir : existing.sandboxDir
    const nextWorkspace =
      input.customWorkspacePath !== undefined
        ? input.customWorkspacePath
        : existing.customWorkspacePath
    this.db
      .prepare(
        `INSERT INTO collab_assistant_policies(
           conversation_id, assistant_id, policy, delegation_policy, sandbox_dir, custom_workspace_path, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(conversation_id, assistant_id) DO UPDATE SET
           policy = excluded.policy,
           delegation_policy = excluded.delegation_policy,
           sandbox_dir = excluded.sandbox_dir,
           custom_workspace_path = excluded.custom_workspace_path,
           updated_at = excluded.updated_at`
      )
      .run(
        input.conversationId,
        input.assistantId,
        input.policy,
        nextDelegationPolicy,
        nextSandbox,
        nextWorkspace,
        now
      )
    return this.getAssistantPolicy(input.conversationId, input.assistantId)
  }

  getCollabAssistantSession(
    conversationId: string,
    assistantId: string
  ): { sessionId: string; folderWorkspaceId: string | null } | null {
    const row = this.db
      .prepare(
        'SELECT session_id, folder_workspace_id FROM collab_assistant_sessions WHERE conversation_id = ? AND assistant_id = ?'
      )
      .get(conversationId, assistantId)
    if (!row) {
      return null
    }
    return {
      sessionId: String(row.session_id),
      folderWorkspaceId: row.folder_workspace_id ? String(row.folder_workspace_id) : null
    }
  }

  saveCollabAssistantSession(input: {
    conversationId: string
    assistantId: string
    sessionId: string
    folderWorkspaceId: string | null
  }): void {
    this.db
      .prepare(
        `INSERT INTO collab_assistant_sessions(conversation_id, assistant_id, session_id, folder_workspace_id, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(conversation_id, assistant_id) DO UPDATE SET
           session_id = excluded.session_id,
           folder_workspace_id = excluded.folder_workspace_id`
      )
      .run(
        input.conversationId,
        input.assistantId,
        input.sessionId,
        input.folderWorkspaceId,
        Date.now()
      )
  }

  createPendingApproval(record: CoseatPendingAssistantApproval): void {
    this.db
      .prepare(
        `INSERT INTO collab_pending_approvals(
           id, conversation_id, topic_id, message_id, assistant_id, assistant_name,
           requester_user_id, requester_name, prompt_text,
           delegation_id, origin_user_id, origin_user_name, origin_prompt_preview, delegation_chain_json,
           status, created_at, expires_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        record.id,
        record.conversationId,
        record.topicId ?? null,
        record.messageId,
        record.assistantId,
        record.assistantName,
        record.requesterUserId,
        record.requesterName,
        record.promptText,
        record.delegationId ?? null,
        record.originUserId ?? null,
        record.originUserName ?? null,
        record.originPromptPreview ?? null,
        record.delegationChain ? JSON.stringify(record.delegationChain) : null,
        record.status,
        record.createdAt,
        record.expiresAt
      )
  }

  getPendingApproval(id: string): CoseatPendingAssistantApproval | null {
    const row = this.db.prepare('SELECT * FROM collab_pending_approvals WHERE id = ?').get(id)
    return row ? mapApprovalRow(row) : null
  }

  listPendingApprovals(): CoseatPendingAssistantApproval[] {
    const now = Date.now()
    this.db
      .prepare(
        `UPDATE collab_pending_approvals SET status = 'expired'
         WHERE status = 'pending' AND expires_at <= ?`
      )
      .run(now)
    const rows = this.db
      .prepare(
        `SELECT * FROM collab_pending_approvals
         WHERE status = 'pending'
         ORDER BY created_at DESC`
      )
      .all()
    return rows.map(mapApprovalRow)
  }

  updateApprovalStatus(id: string, status: CoseatPendingAssistantApproval['status']): void {
    this.db.prepare('UPDATE collab_pending_approvals SET status = ? WHERE id = ?').run(status, id)
  }

  cancelPendingApprovalsByDelegation(delegationId: string): CoseatPendingAssistantApproval[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM collab_pending_approvals
         WHERE delegation_id = ? AND status = 'pending'`
      )
      .all(delegationId)
    if (rows.length > 0) {
      this.db
        .prepare(
          `UPDATE collab_pending_approvals SET status = 'rejected'
           WHERE delegation_id = ? AND status = 'pending'`
        )
        .run(delegationId)
    }
    return rows.map(mapApprovalRow)
  }

  getCachedAttachment(attachmentId: string): { localPath: string; mimeType: string } | null {
    const row = this.db
      .prepare('SELECT local_path, mime_type FROM social_attachment_files WHERE attachment_id = ?')
      .get(attachmentId)
    if (!row) {
      return null
    }
    return {
      localPath: String(row.local_path),
      mimeType: String(row.mime_type)
    }
  }

  saveCachedAttachment(attachmentId: string, localPath: string, mimeType: string): void {
    this.db
      .prepare(
        `INSERT INTO social_attachment_files(attachment_id, local_path, mime_type, cached_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(attachment_id) DO UPDATE SET
           local_path = excluded.local_path,
           mime_type = excluded.mime_type,
           cached_at = excluded.cached_at`
      )
      .run(attachmentId, localPath, mimeType, Date.now())
  }
}
