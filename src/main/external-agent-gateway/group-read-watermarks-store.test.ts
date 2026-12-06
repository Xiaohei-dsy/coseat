import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import SyncDatabase from '../sqlite/sync-database'
import {
  advanceGroupReadWatermark,
  listGroupThreadSummariesForOwner,
  seedGroupReadWatermarkIfAbsent
} from './group-read-watermarks-store'

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

function openTempDb(): SyncDatabase {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'group-watermarks-'))
  tempDirs.push(dir)
  const db = new SyncDatabase(path.join(dir, 'groups.db'))
  db.exec(`
    CREATE TABLE bot_group_messages (
      group_id TEXT NOT NULL,
      sequence INTEGER NOT NULL,
      record TEXT NOT NULL,
      PRIMARY KEY (group_id, sequence)
    );
    CREATE TABLE bot_group_read_watermarks (
      group_id TEXT NOT NULL,
      thread_id TEXT NOT NULL,
      member_key TEXT NOT NULL,
      last_read_sequence INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (group_id, thread_id, member_key)
    );
  `)
  return db
}

describe('group-read-watermarks-store multi-thread summaries', () => {
  it('aggregates per-thread unreads independently, preserves seeded watermarks, and tracks latestThreadId', () => {
    const db = openTempDb()
    try {
      const insertMsg = db.prepare(
        'INSERT INTO bot_group_messages(group_id, sequence, record) VALUES (?, ?, ?)'
      )
      // Main room read through seq 2
      advanceGroupReadWatermark(db, 'g-1', undefined, 'owner', 2)
      insertMsg.run('g-1', 1, JSON.stringify({ id: 'm1' }))
      insertMsg.run('g-1', 2, JSON.stringify({ id: 'm2' }))
      insertMsg.run('g-1', 3, JSON.stringify({ id: 'm3' }))

      // Seeded sub-thread t-1 receives 2 messages; unseeded legacy sub-thread t-legacy is ignored
      expect(seedGroupReadWatermarkIfAbsent(db, 'g-1', 't-1', 'owner', 0)).toBe(true)
      expect(seedGroupReadWatermarkIfAbsent(db, 'g-1', 't-1', 'owner', 99)).toBe(false)
      insertMsg.run('g-1', 4, JSON.stringify({ id: 'm4', threadId: 't-legacy' }))
      insertMsg.run('g-1', 5, JSON.stringify({ id: 'm5', threadId: 't-1' }))
      insertMsg.run('g-1', 6, JSON.stringify({ id: 'm6', threadId: 't-1' }))

      const summary = listGroupThreadSummariesForOwner(db)['g-1']
      expect(summary).toEqual({
        unreadCount: 3,
        unreadByThread: { '': 1, 't-1': 2 },
        latestThreadId: 't-1'
      })

      // Marking main room read only clears main room, leaving t-1 untouched
      advanceGroupReadWatermark(db, 'g-1', undefined, 'owner', 3)
      expect(listGroupThreadSummariesForOwner(db)['g-1']).toEqual({
        unreadCount: 2,
        unreadByThread: { 't-1': 2 },
        latestThreadId: 't-1'
      })

      // Marking t-1 read clears remaining unreads
      advanceGroupReadWatermark(db, 'g-1', 't-1', 'owner', 6)
      expect(listGroupThreadSummariesForOwner(db)['g-1']).toEqual({
        unreadCount: 0,
        unreadByThread: {},
        latestThreadId: 't-1'
      })
    } finally {
      db.close()
    }
  })
})
