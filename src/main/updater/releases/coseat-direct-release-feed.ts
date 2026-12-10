import { net } from 'electron'
import { parse } from 'yaml'
import { resolveCoseatUpdateFeedUrl } from '../../../shared/branding/coseat-release-config'
import { readManifestDaemonProtocolVersion } from '../../../shared/updater/daemon-protocol-downgrade'
import { updateDelayDaysToMs } from '../../../shared/updater/update-delay'
import type { DelayedUpdate } from '../../../shared/updater/update-status-types'
import { PROTOCOL_VERSION } from '../../daemon/protocol/daemon-protocol-version'
import { holdForDaemonProtocol, isHeldForDaemonProtocol } from './updater-daemon-protocol-hold'
import { compareVersions, isPrereleaseVersion, isValidVersion } from './updater-fallback'
import { isReleaseOldEnough, toDelayedUpdate, type HeldRelease } from './updater-release-delay'
import {
  FETCH_TIMEOUT_MS,
  getManifestAssetNames,
  getPlatformManifestName,
  requestReleaseHead
} from './updater-release-readiness'

export type DirectReleaseFeedResult =
  | { state: 'ready'; feedUrl: string; tag: string; version: string }
  | { state: 'held-daemon-protocol'; tag: string; version: string }
  | { state: 'held-delay'; heldRelease: HeldRelease }
  | { state: 'unavailable' }

export type ProbeDirectReleaseFeedOptions = {
  includePrerelease?: boolean
  minReleaseAgeMs?: number
  now?: number
  runningDaemonProtocolVersion?: number
  manifestName?: string
  signal?: AbortSignal
  fetchManifest?: (url: string, signal?: AbortSignal) => Promise<string | null>
  probeAsset?: (url: string, signal?: AbortSignal) => Promise<boolean>
}

async function defaultFetchManifest(url: string, signal?: AbortSignal): Promise<string | null> {
  const fetchSignal = signal
    ? AbortSignal.any([AbortSignal.timeout(FETCH_TIMEOUT_MS), signal])
    : AbortSignal.timeout(FETCH_TIMEOUT_MS)
  const response = await net.fetch(url, { signal: fetchSignal, cache: 'no-store' })
  return response.ok ? response.text() : null
}

async function defaultProbeAsset(url: string, signal?: AbortSignal): Promise<boolean> {
  const response = await requestReleaseHead(url, 'follow', signal)
  return response !== null && response.statusCode >= 200 && response.statusCode < 300
}

function resolveDirectAssetUrl(baseUrl: string, assetName: string): string {
  if (/^https?:\/\//i.test(assetName)) {
    return assetName
  }
  const leaf = assetName.split('/').findLast(Boolean) ?? assetName
  return `${baseUrl}/${encodeURIComponent(leaf)}`
}

/** Probes Coseat's direct R2 generic update feed so stable desktop updates work without GitHub access. */
export async function probeDirectReleaseFeed(
  feedUrl: string,
  currentVersion: string,
  options: ProbeDirectReleaseFeedOptions = {}
): Promise<DirectReleaseFeedResult> {
  if (options.signal?.aborted) {
    return { state: 'unavailable' }
  }
  const baseUrl = feedUrl.trim().replace(/\/+$/, '')
  if (!baseUrl) {
    return { state: 'unavailable' }
  }
  const manifestName = options.manifestName ?? getPlatformManifestName()
  const fetchManifest = options.fetchManifest ?? defaultFetchManifest
  const probeAsset = options.probeAsset ?? defaultProbeAsset

  let manifestText: string | null
  try {
    manifestText = await fetchManifest(`${baseUrl}/${manifestName}`, options.signal)
  } catch {
    return { state: 'unavailable' }
  }
  if (!manifestText) {
    return { state: 'unavailable' }
  }

  let parsed: {
    version?: unknown
    releaseDate?: unknown
    files?: { url?: unknown; path?: unknown }[]
    path?: unknown
  } | null
  try {
    parsed = parse(manifestText)
  } catch {
    return { state: 'unavailable' }
  }

  const version = typeof parsed?.version === 'string' ? parsed.version.trim() : ''
  if (!isValidVersion(version) || (!options.includePrerelease && isPrereleaseVersion(version))) {
    return { state: 'unavailable' }
  }
  const assetNames = getManifestAssetNames(parsed)
  if (assetNames.length === 0) {
    return { state: 'unavailable' }
  }

  const tag = `v${version}`
  const runningProtocol = options.runningDaemonProtocolVersion ?? PROTOCOL_VERSION
  const daemonProtocolVersion = readManifestDaemonProtocolVersion(parsed)
  if (
    isHeldForDaemonProtocol(currentVersion, runningProtocol, version, {
      readiness: 'ready',
      daemonProtocolVersion
    })
  ) {
    return { state: 'held-daemon-protocol', tag, version }
  }

  const minReleaseAgeMs = options.minReleaseAgeMs ?? 0
  if (minReleaseAgeMs > 0 && compareVersions(version, currentVersion) > 0) {
    const parsedDate =
      typeof parsed?.releaseDate === 'string' ? Date.parse(parsed.releaseDate) : Number.NaN
    const releasedAt = Number.isNaN(parsedDate) ? null : parsedDate
    if (releasedAt === null) {
      // Unknown release age falls back so delay policy fails closed through the standard path.
      return { state: 'unavailable' }
    }
    const heldRelease: HeldRelease = { tag, version, releasedAt }
    const cutoff = (options.now ?? Date.now()) - minReleaseAgeMs
    if (!isReleaseOldEnough(heldRelease, cutoff)) {
      return { state: 'held-delay', heldRelease }
    }
  }

  const assetChecks = await Promise.all(
    assetNames.map(async (assetName) => {
      try {
        return await probeAsset(resolveDirectAssetUrl(baseUrl, assetName), options.signal)
      } catch {
        return false
      }
    })
  )
  if (assetChecks.some((ready) => !ready)) {
    return { state: 'unavailable' }
  }
  return { state: 'ready', feedUrl: baseUrl, tag, version }
}

export type DirectReleaseFeedDecision = {
  outcome: 'ready' | 'not-available'
  url?: string
  tag?: string
  delayedUpdate: DelayedUpdate | null
}

export async function tryDirectCoseatReleaseFeed(
  eligible: boolean,
  currentVersion: string,
  delayDays: number,
  now: number
): Promise<DirectReleaseFeedDecision | null> {
  if (!eligible) {
    return null
  }
  const directFeedUrl = resolveCoseatUpdateFeedUrl()
  if (!directFeedUrl) {
    return null
  }
  const probeOptions: ProbeDirectReleaseFeedOptions =
    delayDays > 0 ? { minReleaseAgeMs: updateDelayDaysToMs(delayDays), now } : {}
  const direct = await probeDirectReleaseFeed(directFeedUrl, currentVersion, probeOptions)
  if (direct.state === 'ready') {
    console.info(
      `[updater] direct release feed pinned: current=${currentVersion} → ${direct.feedUrl} (${direct.tag})`
    )
    return { outcome: 'ready', url: direct.feedUrl, tag: direct.tag, delayedUpdate: null }
  }
  if (direct.state === 'held-daemon-protocol') {
    return {
      outcome: holdForDaemonProtocol(direct.tag, currentVersion),
      delayedUpdate: null
    }
  }
  if (direct.state === 'held-delay') {
    console.info(
      `[updater] direct release ${direct.heldRelease.tag} held by ${delayDays}-day update delay`
    )
    return {
      outcome: 'not-available',
      delayedUpdate: toDelayedUpdate(direct.heldRelease, delayDays)
    }
  }
  console.info(
    `[updater] direct release feed unavailable at ${directFeedUrl}; falling back to GitHub Releases`
  )
  return null
}
