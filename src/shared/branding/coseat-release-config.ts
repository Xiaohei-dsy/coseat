export const DEFAULT_COSEAT_GITHUB_OWNER = 'Xiaohei-dsy'
export const DEFAULT_COSEAT_GITHUB_REPO = 'coseat'

const VALID_GITHUB_SEGMENT_RE = /^[A-Za-z0-9._-]+$/

declare global {
  var COSEAT_BUILD_PUBLISH_OWNER: string | null | undefined
  var COSEAT_BUILD_PUBLISH_REPO: string | null | undefined
}

function normalizeGitHubSegment(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim()
  if (!trimmed || !VALID_GITHUB_SEGMENT_RE.test(trimmed)) {
    return null
  }
  return trimmed
}

function readBuildPublishOwner(): string | null {
  if (typeof COSEAT_BUILD_PUBLISH_OWNER !== 'undefined') {
    return normalizeGitHubSegment(COSEAT_BUILD_PUBLISH_OWNER)
  }
  return normalizeGitHubSegment(globalThis.COSEAT_BUILD_PUBLISH_OWNER)
}

function readBuildPublishRepo(): string | null {
  if (typeof COSEAT_BUILD_PUBLISH_REPO !== 'undefined') {
    return normalizeGitHubSegment(COSEAT_BUILD_PUBLISH_REPO)
  }
  return normalizeGitHubSegment(globalThis.COSEAT_BUILD_PUBLISH_REPO)
}

export function resolveCoseatReleaseRepo(overrides?: {
  owner?: string | null
  repo?: string | null
}): { owner: string; repo: string; slug: string; url: string } {
  const owner =
    normalizeGitHubSegment(overrides?.owner) ??
    readBuildPublishOwner() ??
    DEFAULT_COSEAT_GITHUB_OWNER
  const repo =
    normalizeGitHubSegment(overrides?.repo) ?? readBuildPublishRepo() ?? DEFAULT_COSEAT_GITHUB_REPO
  const slug = `${owner}/${repo}`
  return {
    owner,
    repo,
    slug,
    url: `https://github.com/${slug}`
  }
}

const RESOLVED_COSEAT_RELEASE_REPO = resolveCoseatReleaseRepo()

export const COSEAT_GITHUB_OWNER = RESOLVED_COSEAT_RELEASE_REPO.owner
export const COSEAT_GITHUB_REPO = RESOLVED_COSEAT_RELEASE_REPO.repo
export const COSEAT_GITHUB_SLUG = RESOLVED_COSEAT_RELEASE_REPO.slug
export const COSEAT_GITHUB_URL = RESOLVED_COSEAT_RELEASE_REPO.url

export type FeedbackEnvironmentContext = {
  appVersion?: string | null
  platform?: string | null
  arch?: string | null
  osVersion?: string | null
}

/** Builds a prefilled GitHub New Issue URL for zero-backend user feedback. */
export function buildCoseatFeedbackIssueUrl(
  context: FeedbackEnvironmentContext = {},
  repoUrl: string | null = COSEAT_GITHUB_URL
): string | null {
  const normalizedBase = repoUrl?.trim().replace(/\/+$/, '')
  if (!normalizedBase) {
    return null
  }
  const envLines: string[] = []
  if (context.appVersion?.trim()) {
    envLines.push(`- App Version: ${context.appVersion.trim()}`)
  }
  if (context.platform?.trim()) {
    envLines.push(`- Platform: ${context.platform.trim()}`)
  }
  if (context.osVersion?.trim()) {
    envLines.push(`- OS Version: ${context.osVersion.trim()}`)
  }
  if (context.arch?.trim()) {
    envLines.push(`- Architecture: ${context.arch.trim()}`)
  }

  const bodySections = [
    '### 反馈内容 / Feedback',
    '请描述遇到的问题或建议（可附截图）：',
    '',
    '### 环境信息 / Environment',
    ...(envLines.length > 0 ? envLines : ['- App: Coseat'])
  ]
  const params = new URLSearchParams({
    labels: 'feedback',
    body: bodySections.join('\n')
  })
  return `${normalizedBase}/issues/new?${params.toString()}`
}
