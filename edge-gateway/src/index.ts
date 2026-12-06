import { verifyManagedCloudAuth } from './relay-auth-policy'
import { WorkspaceRelayDO, resolveRelayMode, type Env } from './workspace-relay-do'

export { WorkspaceRelayDO }

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (request.method === 'GET' && url.pathname === '/health') {
      return new Response(
        JSON.stringify({
          ok: true,
          service: 'coseat-external-agent-gateway',
          mode: resolveRelayMode(env)
        }),
        {
          headers: { 'Content-Type': 'application/json; charset=utf-8' }
        }
      )
    }

    const tunnelMatch = /^\/tunnel\/([^/]+)$/.exec(url.pathname)
    if (tunnelMatch) {
      // Reject unauthenticated/invalid Cloud JWTs before instantiating any Durable Object.
      const cloudAuth = await verifyManagedCloudAuth(request, env)
      if (!cloudAuth.ok) {
        return cloudAuth.response
      }
      const workspaceId = decodeURIComponent(tunnelMatch[1])
      const stub = env.WORKSPACE_RELAY.get(env.WORKSPACE_RELAY.idFromName(workspaceId))
      return stub.fetch(request)
    }

    const workspaceMatch = /^\/w\/([^/]+)(\/.*)?$/.exec(url.pathname)
    if (workspaceMatch) {
      const workspaceId = decodeURIComponent(workspaceMatch[1])
      const stub = env.WORKSPACE_RELAY.get(env.WORKSPACE_RELAY.idFromName(workspaceId))
      return stub.fetch(request)
    }

    return new Response(
      JSON.stringify({
        error: 'Use /w/<workspaceId>/api/v1/* or /w/<workspaceId>/install/<platform>.md'
      }),
      { status: 404, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    )
  }
} satisfies ExportedHandler<Env>
