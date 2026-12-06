import { useCallback, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { translate } from '@/i18n/i18n'
import { callBotRpc, ownBotHost, type BotOnHost } from '@/lib/bot-hosts'
import { useAppStore } from '@/store'
import { useImShellStore } from '@/im-shell/store/use-im-shell-store'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { SmartRouterConfigView } from '../../../../shared/external-agents/smart-router-types'

const configuredByHost = new Map<ExecutionHostId, boolean>()
const inFlightByHost = new Map<ExecutionHostId, Promise<boolean | null>>()
const listeners = new Set<() => void>()

function emitChange(): void {
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function publishSmartRouterConfigured(hostId: ExecutionHostId, configured: boolean): void {
  if (configuredByHost.get(hostId) === configured) {
    return
  }
  configuredByHost.set(hostId, configured)
  emitChange()
}

export function publishLocalSmartRouterConfigured(configured: boolean): void {
  publishSmartRouterConfigured(ownBotHost().hostId, configured)
}

export function useSmartRouterConfigured(hostId: ExecutionHostId): boolean | null {
  const getSnapshot = useCallback(() => configuredByHost.get(hostId) ?? null, [hostId])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function refreshSmartRouterConfigured(host: BotOnHost): Promise<boolean | null> {
  const existing = inFlightByHost.get(host.hostId)
  if (existing) {
    return existing
  }
  const request = callBotRpc<{ config: SmartRouterConfigView }>(
    host,
    'bots.external.getSmartRouterConfig',
    null
  )
    .then(({ config }) => {
      publishSmartRouterConfigured(host.hostId, config.configured)
      return config.configured
    })
    .catch(() => null)
    .finally(() => {
      if (inFlightByHost.get(host.hostId) === request) {
        inFlightByHost.delete(host.hostId)
      }
    })
  inFlightByHost.set(host.hostId, request)
  return request
}

export function canOpenLocalSmartRouterSettings(): boolean {
  return !isWebClientLocation()
}

export function openSmartRouterSettings(): void {
  const appStore = useAppStore.getState()
  if (appStore.activeView !== 'settings') {
    useImShellStore.getState().beginSettingsOverlay()
  }
  appStore.openSettingsTarget({ pane: 'smart-router', repoId: null })
  appStore.openSettingsPage()
}

export function guideUnconfiguredSmartRouter(host: BotOnHost): void {
  if (isWebClientLocation()) {
    toast.info(
      translate(
        'imShell.smartRouter.configureOnDesktopToast',
        'Sign in to Coseat in Desktop Settings → Smart Routing to enable built-in Smart Routing.'
      )
    )
    return
  }
  if (host.hostId !== ownBotHost().hostId) {
    toast.info(
      translate(
        'imShell.smartRouter.configureOnRemoteHostToast',
        'Built-in Smart Routing requires signing in to Coseat in Settings → Smart Routing on that computer.'
      )
    )
    return
  }
  openSmartRouterSettings()
  toast.info(
    translate(
      'imShell.smartRouter.configureFirstToast',
      'Sign in to Coseat to enable built-in Smart Routing.'
    )
  )
}
