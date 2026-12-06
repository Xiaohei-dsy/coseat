import {
  buildJevSmartRouteRequest,
  evaluateJevSmartRouteResponse,
  type JevRouteInput,
  type JevRouteOutcome
} from './smart-router-jev-decision'
import { getValidCoseatAccessToken, noteCoseatHostedQuotaFromHeaders } from './coseat-cloud-auth'
import { validateSmartRouterEndpointUrl } from './smart-router-config'

export {
  buildJevMentionStagesRequest,
  evaluateJevMentionStagesResponse,
  planMentionStagesWithJev,
  STAGE_DEPENDENCY_THRESHOLD,
  type JevMentionStagePlanOutcome
} from './smart-router-jev-stages'

export {
  buildJevSmartRouteRequest,
  evaluateJevSmartRouteResponse,
  type JevRouteInput,
  type JevRouteOutcome,
  type JevSystemOnePayload,
  type SmartRouteCandidate
} from './smart-router-jev-decision'

const JEV_TIMEOUT_MS = 8_000

export type JevFetchLike = (input: string, init?: RequestInit) => Promise<Response>

function sanitizeErrorMessage(raw: string, apiKey?: string | null): string {
  let clean = raw.replace(/\s+/g, ' ').trim()
  if (apiKey && apiKey.length >= 6) {
    clean = clean.split(apiKey).join('[redacted]')
  }
  return clean.slice(0, 240) || 'Smart router request failed'
}

function formatCatchError(error: unknown, apiKey?: string | null): string {
  const isTimeout =
    error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
  const rawMsg = isTimeout
    ? `Request timed out after ${JEV_TIMEOUT_MS}ms`
    : error instanceof Error
      ? error.message
      : String(error)
  return sanitizeErrorMessage(rawMsg, apiKey)
}

export async function routeGroupMessageWithJev(
  input: JevRouteInput,
  fetchImpl: JevFetchLike = fetch
): Promise<JevRouteOutcome> {
  if (!input.config.apiKey) {
    return {
      audienceIds: [],
      smartRoute: { status: 'unconfigured', model: input.config.model }
    }
  }
  if (input.candidates.length === 0) {
    return {
      audienceIds: [],
      smartRoute: { status: 'no_reply', model: input.config.model, selected: [] }
    }
  }

  const startedAt = Date.now()
  let endpointUrl: string
  try {
    endpointUrl = validateSmartRouterEndpointUrl(input.config.endpointUrl)
  } catch (error) {
    return {
      audienceIds: [],
      smartRoute: {
        status: 'error',
        model: input.config.model,
        error: sanitizeErrorMessage(error instanceof Error ? error.message : String(error))
      }
    }
  }

  const payload = buildJevSmartRouteRequest(input)
  const isCloudHosted = input.config.source === 'coseat_cloud'
  let bearerToken = input.config.apiKey
  try {
    const postOnce = (token: string) =>
      fetchImpl(endpointUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(JEV_TIMEOUT_MS)
      })
    let response = await postOnce(bearerToken)
    if (isCloudHosted && response.status === 401) {
      const refreshed = await getValidCoseatAccessToken({ forceRefresh: true })
      if (refreshed) {
        bearerToken = refreshed.accessToken
        response = await postOnce(bearerToken)
      }
    }
    if (isCloudHosted) {
      noteCoseatHostedQuotaFromHeaders(response.headers)
    }
    const latencyMs = Math.max(0, Date.now() - startedAt)
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      let friendlyError: string | null = null
      try {
        const parsedErr: unknown = JSON.parse(detail)
        if (
          parsedErr &&
          typeof parsedErr === 'object' &&
          'error' in parsedErr &&
          typeof parsedErr.error === 'string'
        ) {
          friendlyError = parsedErr.error
        }
      } catch {
        // Non-JSON error body falls back to HTTP status.
      }
      const suffix = detail ? `: ${detail.slice(0, 120)}` : ''
      return {
        audienceIds: [],
        smartRoute: {
          status: 'error',
          model: input.config.model,
          latencyMs,
          error: sanitizeErrorMessage(
            friendlyError ?? `HTTP ${response.status}${suffix}`,
            bearerToken
          )
        }
      }
    }
    const json: unknown = await response.json()
    return evaluateJevSmartRouteResponse(json, input.candidates, input.config, latencyMs)
  } catch (error) {
    return {
      audienceIds: [],
      smartRoute: {
        status: 'error',
        model: input.config.model,
        latencyMs: Math.max(0, Date.now() - startedAt),
        error: formatCatchError(error, bearerToken)
      }
    }
  }
}
