import type { ExternalAgentGatewayStore } from './gateway-store'

const TEN_MINUTES_MS = 10 * 60 * 1000
const ONE_DAY_MS = 24 * 60 * 60 * 1000
const MAX_NON_OWNER_PER_10M = 3
const MAX_NON_OWNER_PER_DAY = 30
const CONSECUTIVE_FAILURE_LIMIT = 3

export type WakeDispatchResult = {
  ok: boolean
  skipped?: 'disabled' | 'no-url' | 'rate-limited'
  status?: number
  error?: string
  circuitBroken?: boolean
}

export function validateWakeUrl(raw: string): URL {
  const parsed = new URL(raw)
  const isLocal =
    parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1'
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
    throw new Error('Webhook URL must use HTTPS (or localhost for local development).')
  }
  return parsed
}

export class ExternalWakeDispatcher {
  private readonly nonOwnerTimestamps = new Map<string, number[]>()

  constructor(
    private readonly store: ExternalAgentGatewayStore,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly onChanged?: () => void
  ) {}

  async dispatch(input: {
    agentId: string
    groupId?: string
    requestId?: string
    isOwnerMention?: boolean
    isTest?: boolean
    now?: number
  }): Promise<WakeDispatchResult> {
    const now = input.now ?? Date.now()
    const creds = this.store.getWakeCredentials(input.agentId)
    if (!creds || !creds.url) {
      return { ok: false, skipped: 'no-url' }
    }
    if (!input.isTest && !creds.enabled) {
      return { ok: false, skipped: 'disabled' }
    }
    try {
      validateWakeUrl(creds.url)
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      }
    }

    if (!input.isTest && !input.isOwnerMention) {
      if (!this.consumeNonOwnerBudget(input.agentId, now)) {
        return { ok: false, skipped: 'rate-limited' }
      }
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'Coseat-External-Agent-Gateway/1.0'
    }
    if (creds.secret) {
      headers['Authorization'] = `Bearer ${creds.secret}`
      headers['X-Coseat-Wake-Secret'] = creds.secret
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 12_000)
    timeout.unref?.()
    try {
      const response = await this.fetchImpl(creds.url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          event: input.isTest ? 'wake.test' : 'wake',
          agentId: input.agentId,
          ...(input.groupId ? { groupId: input.groupId } : {}),
          ...(input.requestId ? { requestId: input.requestId } : {}),
          timestamp: now
        }),
        signal: controller.signal
      })

      if (response.ok) {
        this.store.recordWakeResult({
          agentId: input.agentId,
          ok: true,
          isTest: input.isTest,
          now
        })
        this.onChanged?.()
        return { ok: true, status: response.status }
      }

      const immediateDisable = response.status === 401 || response.status === 404
      const nextFailures = creds.consecutiveFailures + 1
      const circuitBroken =
        !input.isTest && (immediateDisable || nextFailures >= CONSECUTIVE_FAILURE_LIMIT)
      const reason = circuitBroken
        ? `Webhook auto-disabled after HTTP ${response.status} (${nextFailures} failure(s))`
        : null
      this.store.recordWakeResult({
        agentId: input.agentId,
        ok: false,
        isTest: input.isTest,
        disableReason: reason,
        now
      })
      this.onChanged?.()
      return {
        ok: false,
        status: response.status,
        error: `HTTP ${response.status}`,
        circuitBroken
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const nextFailures = creds.consecutiveFailures + 1
      const circuitBroken = !input.isTest && nextFailures >= CONSECUTIVE_FAILURE_LIMIT
      this.store.recordWakeResult({
        agentId: input.agentId,
        ok: false,
        isTest: input.isTest,
        disableReason: circuitBroken
          ? `Webhook auto-disabled after ${nextFailures} consecutive errors: ${message}`
          : null,
        now
      })
      this.onChanged?.()
      return { ok: false, error: message, circuitBroken }
    } finally {
      clearTimeout(timeout)
    }
  }

  private consumeNonOwnerBudget(agentId: string, now: number): boolean {
    const history = (this.nonOwnerTimestamps.get(agentId) ?? []).filter(
      (ts) => now - ts < ONE_DAY_MS
    )
    const recentTenMin = history.filter((ts) => now - ts < TEN_MINUTES_MS)
    if (recentTenMin.length >= MAX_NON_OWNER_PER_10M || history.length >= MAX_NON_OWNER_PER_DAY) {
      this.nonOwnerTimestamps.set(agentId, history)
      return false
    }
    history.push(now)
    this.nonOwnerTimestamps.set(agentId, history)
    return true
  }
}
