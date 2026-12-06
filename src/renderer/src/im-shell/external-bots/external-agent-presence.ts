import type { Translate } from '@/i18n/use-translate'
import type { ExternalAgentRecord } from '../../../../shared/external-agents/external-agent-types'

export type ExternalPresenceKind =
  | 'live-sse'
  | 'webhook'
  | 'polling'
  | 'paused'
  | 'offline'
  | 'paired'

export type ExternalPresenceTone = 'success' | 'warning' | 'muted'

export type ExternalAgentPresence = {
  kind: ExternalPresenceKind
  tone: ExternalPresenceTone
  isRealtimeReady: boolean
}

export function resolveExternalPresence(
  agent: ExternalAgentRecord | null | undefined,
  fallbackCadence?: number | null
): ExternalAgentPresence {
  if (agent?.sseConnected) {
    return { kind: 'live-sse', tone: 'success', isRealtimeReady: true }
  }
  if (agent?.wake.enabled && Boolean(agent.wake.url)) {
    return { kind: 'webhook', tone: 'success', isRealtimeReady: true }
  }
  const minutes = agent?.checkinEveryMinutes ?? fallbackCadence ?? null
  if (minutes === 0) {
    return { kind: 'paused', tone: 'muted', isRealtimeReady: false }
  }
  if (minutes && minutes > 0) {
    return { kind: 'polling', tone: 'warning', isRealtimeReady: false }
  }
  if (agent?.lastSeenAt) {
    return { kind: 'offline', tone: 'muted', isRealtimeReady: false }
  }
  return { kind: 'paired', tone: 'muted', isRealtimeReady: false }
}

export function formatCheckinInterval(t: Translate, minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    return t('imShell.external.intervalHours', '{{count}} hr', { count: minutes / 60 })
  }
  return t('imShell.external.intervalMinutes', '{{count}} min', { count: minutes })
}

export function externalPresenceDotClass(tone: ExternalPresenceTone): string {
  if (tone === 'success') {
    return 'bg-status-success'
  }
  if (tone === 'warning') {
    return 'bg-status-warning'
  }
  return 'bg-muted-foreground/50'
}

export function formatRelativeLastSeen(t: Translate, lastSeenAt: number, now = Date.now()): string {
  const diffMs = Math.max(0, now - lastSeenAt)
  const diffMin = Math.floor(diffMs / 60_000)
  if (diffMin < 1) {
    return t('imShell.external.lastSeenJustNow', 'just now')
  }
  if (diffMin < 60) {
    return t('imShell.external.lastSeenMinutesAgo', '{{count}}m ago', { count: diffMin })
  }
  const diffHours = Math.floor(diffMin / 60)
  if (diffHours < 24) {
    return t('imShell.external.lastSeenHoursAgo', '{{count}}h ago', { count: diffHours })
  }
  const diffDays = Math.floor(diffHours / 24)
  return t('imShell.external.lastSeenDaysAgo', '{{count}}d ago', { count: diffDays })
}

export function formatExternalCompactStatus(
  t: Translate,
  agent: ExternalAgentRecord | null | undefined,
  fallbackCadence?: number | null
): string {
  const presence = resolveExternalPresence(agent, fallbackCadence)
  if (presence.kind === 'live-sse') {
    return t('imShell.external.statusLiveSse', 'Live SSE')
  }
  if (presence.kind === 'webhook') {
    return t('imShell.external.statusWebhook', 'Webhook')
  }
  if (presence.kind === 'polling') {
    const minutes = agent?.checkinEveryMinutes ?? fallbackCadence ?? 10
    return t('imShell.external.statusEveryInterval', 'Every {{interval}}', {
      interval: formatCheckinInterval(t, minutes)
    })
  }
  if (presence.kind === 'paused') {
    return t('imShell.status.paused', 'Paused')
  }
  if (presence.kind === 'offline') {
    return t('imShell.external.statusOffline', 'Offline')
  }
  return t('imShell.external.statusPaired', 'Paired')
}

export function formatExternalRailPillStatus(
  t: Translate,
  agent: ExternalAgentRecord
): { label: string; dotClass: string } {
  const presence = resolveExternalPresence(agent)
  const dotClass = externalPresenceDotClass(presence.tone)
  if (presence.isRealtimeReady) {
    return { label: t('imShell.status.ready', 'Ready'), dotClass }
  }
  if (presence.kind === 'polling' && agent.checkinEveryMinutes) {
    return {
      label: t('imShell.external.statusEveryInterval', 'Every {{interval}}', {
        interval: formatCheckinInterval(t, agent.checkinEveryMinutes)
      }),
      dotClass
    }
  }
  if (presence.kind === 'paused') {
    return { label: t('imShell.status.paused', 'Paused'), dotClass }
  }
  if (presence.kind === 'offline') {
    return { label: t('imShell.external.statusOffline', 'Offline'), dotClass }
  }
  return { label: t('imShell.external.statusPaired', 'Paired'), dotClass }
}

export function formatExternalCardStatusLine(
  t: Translate,
  agent: ExternalAgentRecord,
  now = Date.now()
): { label: string; dotClass: string } {
  const presence = resolveExternalPresence(agent)
  const dotClass = externalPresenceDotClass(presence.tone)
  if (presence.kind === 'live-sse') {
    return { label: t('imShell.external.cardStatusSse', 'Live SSE · always ready'), dotClass }
  }
  if (presence.kind === 'webhook') {
    return {
      label: t('imShell.external.cardStatusWebhook', 'Webhook active · instant wake-up'),
      dotClass
    }
  }
  if (presence.kind === 'polling' && agent.checkinEveryMinutes) {
    return {
      label: t('imShell.external.cardStatusPollingInterval', 'Checks messages every {{interval}}', {
        interval: formatCheckinInterval(t, agent.checkinEveryMinutes)
      }),
      dotClass
    }
  }
  if (presence.kind === 'paused') {
    return {
      label: t('imShell.external.cardStatusPaused', 'Paused · no longer checking messages'),
      dotClass
    }
  }
  if (presence.kind === 'offline' && agent.lastSeenAt) {
    return {
      label: t('imShell.external.cardStatusOfflineLastSeen', 'Offline · last active {{time}}', {
        time: formatRelativeLastSeen(t, agent.lastSeenAt, now)
      }),
      dotClass
    }
  }
  return {
    label: t('imShell.external.cardStatusPairedWaiting', 'Paired · waiting to come online'),
    dotClass
  }
}

export function formatExternalAskWaitingCopy(
  t: Translate,
  agent: ExternalAgentRecord | null | undefined
): string {
  const presence = resolveExternalPresence(agent)
  if (presence.isRealtimeReady) {
    return t('imShell.external.askWaitingLive', 'Delivered, waiting for reply…')
  }
  if (presence.kind === 'polling') {
    return t('imShell.external.askWaiting', 'Waiting for check-in…')
  }
  if (presence.kind === 'paused') {
    return t(
      'imShell.external.askWaitingPaused',
      'Assistant check-in is paused · resume to receive messages…'
    )
  }
  return t(
    'imShell.external.askWaitingOffline',
    'Assistant offline · will receive when back online…'
  )
}
