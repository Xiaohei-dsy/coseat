import type { BotGroup, BotGroupMessage } from '../../shared/bots/bot-group'
import type Database from '../sqlite/sync-database'
import type { BotGroupStore } from '../bots/bot-group-store'

export function serializeGroupRecordWithRosters(group: BotGroup): string {
  return JSON.stringify({
    ...group,
    remoteMembers: group.remoteMembers ?? [],
    externalMembers: group.externalMembers ?? []
  })
}

export function indexMessageExternalAsks(
  db: Database,
  message: Pick<BotGroupMessage, 'id' | 'externalAsks'>
): void {
  for (const { requestId } of message.externalAsks ?? []) {
    db.prepare(
      'INSERT OR IGNORE INTO bot_group_external_asks(request_id, message_id) VALUES (?, ?)'
    ).run(requestId, message.id)
  }
}

export function findExternalAskMessage(
  store: BotGroupStore,
  requestId: string
): BotGroupMessage | null {
  const row = store.db
    .prepare('SELECT message_id FROM bot_group_external_asks WHERE request_id = ?')
    .get(requestId)
  return row ? store.message(String(row.message_id)) : null
}

export function listPendingExternalAskMessages(store: BotGroupStore): BotGroupMessage[] {
  const rows = store.db.prepare('SELECT DISTINCT message_id FROM bot_group_external_asks').all()
  const results: BotGroupMessage[] = []
  for (const row of rows) {
    const msg = store.message(String(row.message_id))
    if (
      msg?.externalAsks?.some(
        (ask) => !ask.reply && !ask.stopped && (ask.state === 'queued' || ask.state === 'sent')
      )
    ) {
      results.push(msg)
    }
  }
  return results
}
