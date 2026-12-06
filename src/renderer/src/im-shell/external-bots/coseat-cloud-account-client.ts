import { ownBotHost } from '@/lib/bot-hosts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  CoseatCloudAccountStatus,
  CoseatCloudUpdateProfileInput
} from '../../../../shared/external-agents/coseat-cloud-auth-types'
import type { SmartRouterConfigView } from '../../../../shared/external-agents/smart-router-types'
import { publishLocalSmartRouterConfigured } from './smart-router-setup-guide'

const cloudAccountListeners = new Set<(status: CoseatCloudAccountStatus) => void>()
let cachedCloudAccount: CoseatCloudAccountStatus | null = null
let lastCloudRemoteRefreshAt = 0
let inFlightCloudAccount: Promise<CoseatCloudAccountStatus> | null = null

export function getCachedCloudAccount(): CoseatCloudAccountStatus | null {
  return cachedCloudAccount
}

export function onCloudAccountChanged(
  listener: (status: CoseatCloudAccountStatus) => void
): () => void {
  cloudAccountListeners.add(listener)
  return () => {
    cloudAccountListeners.delete(listener)
  }
}

function notifyCloudAccountChanged(
  status: CoseatCloudAccountStatus,
  remoteRefreshed = false
): void {
  cachedCloudAccount = status
  if (remoteRefreshed) {
    lastCloudRemoteRefreshAt = Date.now()
  }
  for (const listener of cloudAccountListeners) {
    listener(status)
  }
}

async function refreshLocalSmartRouterConfig(): Promise<void> {
  try {
    const { config } = await callRuntimeRpc<{ config: SmartRouterConfigView }>(
      ownBotHost().target,
      'bots.external.getSmartRouterConfig',
      null
    )
    publishLocalSmartRouterConfigured(config.configured)
  } catch {
    // Ignore transient refresh failures.
  }
}

export async function getCloudAccount(refreshRemote = false): Promise<CoseatCloudAccountStatus> {
  const { account } = await callRuntimeRpc<{ account: CoseatCloudAccountStatus }>(
    ownBotHost().target,
    'bots.external.getCloudAccount',
    { refreshRemote }
  )
  notifyCloudAccountChanged(account, refreshRemote)
  return account
}

export function prefetchCloudAccountIfStale(maxAgeMs = 30_000): Promise<CoseatCloudAccountStatus> {
  if (inFlightCloudAccount) {
    return inFlightCloudAccount
  }
  const hasCache = cachedCloudAccount !== null
  const isFresh = hasCache && Date.now() - lastCloudRemoteRefreshAt < maxAgeMs
  if (isFresh && cachedCloudAccount) {
    return Promise.resolve(cachedCloudAccount)
  }
  const task = (async (): Promise<CoseatCloudAccountStatus> => {
    if (!hasCache) {
      await getCloudAccount(false).catch(() => undefined)
    }
    return getCloudAccount(true)
  })().finally(() => {
    if (inFlightCloudAccount === task) {
      inFlightCloudAccount = null
    }
  })
  inFlightCloudAccount = task
  return task
}

export async function signInCloudAccount(): Promise<CoseatCloudAccountStatus> {
  const { account } = await callRuntimeRpc<{ account: CoseatCloudAccountStatus }>(
    ownBotHost().target,
    'bots.external.signInCloudAccount',
    null
  )
  notifyCloudAccountChanged(account, true)
  void refreshLocalSmartRouterConfig()
  return account
}

export async function signOutCloudAccount(): Promise<CoseatCloudAccountStatus> {
  const { account } = await callRuntimeRpc<{ account: CoseatCloudAccountStatus }>(
    ownBotHost().target,
    'bots.external.signOutCloudAccount',
    null
  )
  notifyCloudAccountChanged(account, true)
  void refreshLocalSmartRouterConfig()
  return account
}

export async function updateCloudProfile(
  input: CoseatCloudUpdateProfileInput
): Promise<CoseatCloudAccountStatus> {
  const { account } = await callRuntimeRpc<{ account: CoseatCloudAccountStatus }>(
    ownBotHost().target,
    'bots.external.updateCloudProfile',
    input
  )
  notifyCloudAccountChanged(account, true)
  return account
}
