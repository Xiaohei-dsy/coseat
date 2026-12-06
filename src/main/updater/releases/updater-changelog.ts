import type { ChangelogData } from '../../../shared/updater/update-status-types'

// Coseat does not poll upstream orca.dev changelog feeds.
export async function fetchChangelog(
  _incomingVersion: string,
  _localVersion: string
): Promise<ChangelogData | null> {
  return null
}
