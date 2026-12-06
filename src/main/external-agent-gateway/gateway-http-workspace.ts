import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  ExternalCliSandboxModeSchema,
  ExternalTransportModeSchema,
  type ExternalAgentRecord
} from '../../shared/external-agents/external-agent-types'
import {
  RemoteWorkspaceGitActionSchema,
  RemoteWorkspaceScopeSchema,
  RemoteWorkspaceSearchBodySchema,
  RemoteWorkspaceSubmitChangesetBodySchema,
  type RemoteWorkspaceScope
} from '../../shared/external-agents/remote-workspace-types'
import { renderCliBridgeDaemonScript } from './cli-bridge-script'
import type { ExternalGroupBridge } from './external-group-bridge'
import { readGatewayJsonBody, sendGatewayJson, sendGatewayMarkdown } from './gateway-http-protocol'
import type { ExternalAgentGatewayStore } from './gateway-store'
import { renderInstallGuide, renderSkillGuide } from './install-guides'
import {
  applyRemoteWorkspaceOperations,
  prepareRemoteWorkspaceOperations
} from './remote-workspace-changesets'
import { isGitWorkspaceRepo, runReadOnlyRemoteGit } from './remote-workspace-git'
import {
  RemoteWorkspaceError,
  listRemoteWorkspaceFiles,
  readRemoteWorkspaceFile,
  searchRemoteWorkspace
} from './remote-workspace-service'

const INSTALL_GUIDE_PATH_RE = /^\/install\/([a-z0-9][a-z0-9_-]{0,39})\.md$/
const WORKSPACE_ROUTE_RE =
  /^\/api\/v1\/groups\/([^/]+)\/workspace\/(info|files|read|search|git|changesets)$/

export function tryHandlePublicGatewayRoute(
  method: string,
  url: URL,
  res: ServerResponse,
  getPublicBaseUrl: () => string
): boolean {
  if (method !== 'GET') {
    return false
  }
  const { pathname } = url
  if (pathname === '/health') {
    sendGatewayJson(res, 200, { ok: true })
    return true
  }
  if (pathname === '/skill.md') {
    sendGatewayMarkdown(res, renderSkillGuide(getPublicBaseUrl()))
    return true
  }
  if (pathname === '/bridge/cli-daemon.mjs') {
    res.writeHead(200, {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-store'
    })
    res.end(renderCliBridgeDaemonScript())
    return true
  }
  const installMatch = INSTALL_GUIDE_PATH_RE.exec(pathname)
  if (installMatch) {
    const modeParsed = ExternalTransportModeSchema.safeParse(url.searchParams.get('mode'))
    const sandboxParsed = ExternalCliSandboxModeSchema.safeParse(url.searchParams.get('sandbox'))
    sendGatewayMarkdown(
      res,
      renderInstallGuide(
        installMatch[1],
        getPublicBaseUrl(),
        modeParsed.success ? modeParsed.data : undefined,
        sandboxParsed.success ? sandboxParsed.data : undefined
      )
    )
    return true
  }
  if (pathname.startsWith('/install/')) {
    sendGatewayJson(res, 404, { error: 'Invalid install guide slug.' })
    return true
  }
  return false
}

function withQueryScope(rawBody: unknown, url: URL): unknown {
  const queryScope = url.searchParams.get('scope')
  return rawBody && typeof rawBody === 'object' && !('scope' in rawBody) && queryScope
    ? { ...rawBody, scope: queryScope }
    : rawBody
}

function parseScopeParam(raw: string | null): RemoteWorkspaceScope {
  const parsed = RemoteWorkspaceScopeSchema.safeParse(raw ?? 'project')
  if (!parsed.success) {
    throw new RemoteWorkspaceError(400, 'Invalid scope. Expected "project" or "shared".')
  }
  return parsed.data
}

function parseOptionalInt(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === '') {
    return undefined
  }
  const value = Number.parseInt(raw, 10)
  if (!Number.isFinite(value) || value < 1) {
    throw new RemoteWorkspaceError(400, `Invalid positive integer parameter: ${raw}`)
  }
  return value
}

async function resolveScopeRoot(
  bridge: ExternalGroupBridge,
  groupId: string,
  scope: RemoteWorkspaceScope
): Promise<string> {
  const roots = await bridge.resolveGroupWorkspaceRoots(groupId)
  if (!roots) {
    throw new RemoteWorkspaceError(404, 'Group workspace is not available.')
  }
  if (scope === 'project') {
    if (!roots.linkedProjectPath || !roots.linkedProjectExists) {
      throw new RemoteWorkspaceError(
        404,
        'No linked local project directory is available for this group.'
      )
    }
    return roots.linkedProjectPath
  }
  return roots.sharedDir
}

export async function tryHandleWorkspaceGatewayHttp(deps: {
  method: string
  url: URL
  req: IncomingMessage
  res: ServerResponse
  agent: ExternalAgentRecord
  store: ExternalAgentGatewayStore
  bridge: ExternalGroupBridge
}): Promise<boolean> {
  const match = WORKSPACE_ROUTE_RE.exec(deps.url.pathname)
  if (!match) {
    return false
  }
  const groupId = decodeURIComponent(match[1])
  const action = match[2]

  try {
    if (!deps.bridge.isMemberOfGroup(deps.agent.id, groupId)) {
      sendGatewayJson(deps.res, 403, { error: 'Assistant is not a member of this group.' })
      return true
    }

    const accessLevel = deps.store.remoteWorkspace.getPermission(groupId, deps.agent.id)
    if (accessLevel === 'none') {
      sendGatewayJson(deps.res, 403, {
        error: 'Workspace access is disabled for this assistant in this group.'
      })
      return true
    }

    if (deps.method === 'GET' && action === 'info') {
      const roots = await deps.bridge.resolveGroupWorkspaceRoots(groupId)
      const hasProject = Boolean(roots?.linkedProjectPath && roots.linkedProjectExists)
      const isGitRepo =
        hasProject && roots?.linkedProjectPath
          ? await isGitWorkspaceRepo(roots.linkedProjectPath)
          : false
      sendGatewayJson(deps.res, 200, {
        accessLevel,
        scopes: { shared: Boolean(roots), project: hasProject },
        isGitRepo
      })
      return true
    }

    if (deps.method === 'GET' && action === 'files') {
      const scope = parseScopeParam(deps.url.searchParams.get('scope'))
      const dir = deps.url.searchParams.get('dir') ?? ''
      const rootDir = await resolveScopeRoot(deps.bridge, groupId, scope)
      const result = await listRemoteWorkspaceFiles(rootDir, scope, dir)
      sendGatewayJson(deps.res, 200, result)
      return true
    }

    if (deps.method === 'GET' && action === 'read') {
      const scope = parseScopeParam(deps.url.searchParams.get('scope'))
      const relPath = deps.url.searchParams.get('path') ?? ''
      if (!relPath) {
        throw new RemoteWorkspaceError(400, 'Query parameter "path" is required.')
      }
      const startLine = parseOptionalInt(deps.url.searchParams.get('startLine'))
      const endLine = parseOptionalInt(deps.url.searchParams.get('endLine'))
      const rootDir = await resolveScopeRoot(deps.bridge, groupId, scope)
      const result = await readRemoteWorkspaceFile(rootDir, scope, relPath, {
        startLine,
        endLine
      })
      sendGatewayJson(deps.res, 200, result)
      return true
    }

    if (deps.method === 'POST' && action === 'search') {
      const parsed = RemoteWorkspaceSearchBodySchema.safeParse(
        withQueryScope(await readGatewayJsonBody(deps.req), deps.url)
      )
      if (!parsed.success) {
        sendGatewayJson(deps.res, 400, { error: 'Invalid search payload.' })
        return true
      }
      const rootDir = await resolveScopeRoot(deps.bridge, groupId, parsed.data.scope)
      sendGatewayJson(deps.res, 200, await searchRemoteWorkspace(rootDir, parsed.data))
      return true
    }

    if (deps.method === 'GET' && action === 'git') {
      const gitActionParsed = RemoteWorkspaceGitActionSchema.safeParse(
        deps.url.searchParams.get('action') ?? 'status'
      )
      if (!gitActionParsed.success) {
        throw new RemoteWorkspaceError(
          400,
          'Invalid git action. Expected "status", "diff", or "log".'
        )
      }
      const rootDir = await resolveScopeRoot(deps.bridge, groupId, 'project')
      const result = await runReadOnlyRemoteGit(rootDir, {
        action: gitActionParsed.data,
        relativePath: deps.url.searchParams.get('path') ?? undefined,
        staged: deps.url.searchParams.get('staged') === 'true',
        limit: parseOptionalInt(deps.url.searchParams.get('limit'))
      })
      sendGatewayJson(deps.res, 200, result)
      return true
    }

    if (deps.method === 'POST' && action === 'changesets') {
      if (accessLevel !== 'propose' && accessLevel !== 'direct') {
        sendGatewayJson(deps.res, 403, {
          error: 'Workspace write/proposal access is not granted for this assistant in this group.'
        })
        return true
      }
      const parsed = RemoteWorkspaceSubmitChangesetBodySchema.safeParse(
        withQueryScope(await readGatewayJsonBody(deps.req), deps.url)
      )
      if (!parsed.success) {
        sendGatewayJson(deps.res, 400, {
          error:
            parsed.error.issues[0]?.path[0] === 'scope'
              ? 'Missing or invalid "scope". Explicitly pass "project" or "shared" in the JSON body.'
              : (parsed.error.issues[0]?.message ?? 'Invalid changeset payload.')
        })
        return true
      }
      if (!deps.bridge.hasActiveTurn(deps.agent.id, groupId, parsed.data.requestId)) {
        sendGatewayJson(deps.res, 403, {
          error:
            'Active task turn required: requestId is missing, already replied, or has been stopped.'
        })
        return true
      }

      const rootDir = await resolveScopeRoot(deps.bridge, groupId, parsed.data.scope)
      const prepared = await prepareRemoteWorkspaceOperations(
        rootDir,
        parsed.data.scope,
        parsed.data.operations
      )
      const isDirect = accessLevel === 'direct'
      const snapshots = isDirect
        ? await applyRemoteWorkspaceOperations(rootDir, parsed.data.scope, prepared)
        : undefined
      const created = deps.store.remoteWorkspace.createChangeset({
        groupId,
        externalAgentId: deps.agent.id,
        requestId: parsed.data.requestId,
        scope: parsed.data.scope,
        mode: isDirect ? 'direct' : 'propose',
        status: isDirect ? 'applied' : 'pending',
        summary: parsed.data.summary,
        operations: prepared,
        snapshots
      })
      deps.bridge.notifyGroupChanged(groupId)
      sendGatewayJson(deps.res, 200, {
        changesetId: created.id,
        status: created.status,
        mode: created.mode,
        summary: created.summary,
        files: created.files
      })
      return true
    }

    sendGatewayJson(deps.res, 405, { error: 'Method not allowed.' })
    return true
  } catch (error) {
    if (error instanceof RemoteWorkspaceError) {
      sendGatewayJson(deps.res, error.statusCode, {
        error: error.message,
        ...error.details
      })
      return true
    }
    sendGatewayJson(deps.res, 500, {
      error: error instanceof Error ? error.message : 'Workspace operation failed.'
    })
    return true
  }
}
