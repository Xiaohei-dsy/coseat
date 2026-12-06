export function renderCliBridgeWorkspaceSnippet(): string {
  return `
const WORKSPACE_TOOL_DEFS = [
  {
    name: 'coseat_workspace_info',
    description: 'Inspect granted local workspace access level, available scopes (project/shared), and whether the linked project is a Git repo.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'coseat_workspace_list',
    description: 'List files and directories inside the local project or group shared workspace.',
    inputSchema: { type: 'object', properties: { scope: { type: 'string', enum: ['project', 'shared'], default: 'project' }, dir: { type: 'string', description: 'Relative POSIX directory path (empty for root).' } } }
  },
  {
    name: 'coseat_workspace_read',
    description: 'Read a text file (or line slice) from the local workspace along with its full-file sha256 hash for optimistic locking.',
    inputSchema: { type: 'object', required: ['path'], properties: { scope: { type: 'string', enum: ['project', 'shared'], default: 'project' }, path: { type: 'string', description: 'Relative POSIX file path.' }, startLine: { type: 'integer', minimum: 1 }, endLine: { type: 'integer', minimum: 1 } } }
  },
  {
    name: 'coseat_workspace_search',
    description: 'Search filenames or text content in the local workspace (sensitive files and build noise are automatically excluded).',
    inputSchema: { type: 'object', required: ['query'], properties: { scope: { type: 'string', enum: ['project', 'shared'], default: 'project' }, query: { type: 'string' }, pathPrefix: { type: 'string' }, mode: { type: 'string', enum: ['content', 'filename', 'both'], default: 'both' }, maxResults: { type: 'integer', minimum: 1, maximum: 100 } } }
  },
  {
    name: 'coseat_workspace_git',
    description: 'Run read-only Git inspection (status, diff, or log) on the linked local project.',
    inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['status', 'diff', 'log'], default: 'status' }, path: { type: 'string' }, staged: { type: 'boolean' }, limit: { type: 'integer', minimum: 1, maximum: 30 } } }
  },
  {
    name: 'coseat_workspace_submit_changes',
    description: 'Submit a multi-file changeset (create, modify via exact edits or content, delete) with expectedSha256 optimistic locking. In propose mode this creates a review card; in direct mode it applies immediately with an undo snapshot.',
    inputSchema: {
      type: 'object', required: ['scope', 'summary', 'operations'],
      properties: {
        scope: { type: 'string', enum: ['project', 'shared'], description: '"project" for the linked codebase, "shared" for the group shared folder.' },
        summary: { type: 'string', description: 'Short summary of the changeset.' },
        operations: {
          type: 'array', minItems: 1, maxItems: 20,
          items: {
            type: 'object', required: ['kind', 'path'],
            properties: {
              kind: { type: 'string', enum: ['create', 'modify', 'delete'] },
              path: { type: 'string' }, expectedSha256: { type: ['string', 'null'] }, content: { type: 'string' },
              edits: { type: 'array', items: { type: 'object', required: ['oldText', 'newText'], properties: { oldText: { type: 'string' }, newText: { type: 'string' } } } }
            }
          }
        }
      }
    }
  }
]

async function invokeWorkspaceTool(toolName, toolArgs, ctx) {
  const input = toolArgs && typeof toolArgs === 'object' ? toolArgs : {}
  const g = encodeURIComponent(ctx.groupId)
  const headers = { 'Content-Type': 'application/json', Authorization: \`Bearer \${ctx.token}\` }
  const call = async (route, opts = {}) => {
    const res = await fetch(\`\${ctx.baseUrl}\${route}\`, { ...opts, headers })
    const text = await res.text()
    let body = null
    try { body = text ? JSON.parse(text) : null } catch { body = { raw: text } }
    return { ok: res.ok, status: res.status, body }
  }
  const normalizedTool = String(toolName || '').replace(/^orca_workspace_/, 'coseat_workspace_')
  if (normalizedTool === 'coseat_workspace_info') return call(\`/api/v1/groups/\${g}/workspace/info\`, { method: 'GET' })
  if (normalizedTool === 'coseat_workspace_list') {
    const qs = new URLSearchParams({ scope: String(input.scope || 'project') })
    if (input.dir) qs.set('dir', String(input.dir))
    return call(\`/api/v1/groups/\${g}/workspace/files?\${qs}\`, { method: 'GET' })
  }
  if (normalizedTool === 'coseat_workspace_read') {
    const qs = new URLSearchParams({ scope: String(input.scope || 'project'), path: String(input.path || '') })
    if (input.startLine !== undefined) qs.set('startLine', String(input.startLine))
    if (input.endLine !== undefined) qs.set('endLine', String(input.endLine))
    return call(\`/api/v1/groups/\${g}/workspace/read?\${qs}\`, { method: 'GET' })
  }
  if (normalizedTool === 'coseat_workspace_search') return call(\`/api/v1/groups/\${g}/workspace/search\`, { method: 'POST', body: JSON.stringify(input) })
  if (normalizedTool === 'coseat_workspace_git') {
    const qs = new URLSearchParams({ action: String(input.action || 'status') })
    if (input.path) qs.set('path', String(input.path))
    if (input.staged) qs.set('staged', 'true')
    if (input.limit !== undefined) qs.set('limit', String(input.limit))
    return call(\`/api/v1/groups/\${g}/workspace/git?\${qs}\`, { method: 'GET' })
  }
  if (normalizedTool === 'coseat_workspace_submit_changes') {
    return call(\`/api/v1/groups/\${g}/workspace/changesets\`, { method: 'POST', body: JSON.stringify({ ...input, requestId: ctx.requestId }) })
  }
  return { ok: false, status: 400, body: { error: \`Unknown workspace tool: \${toolName}\` } }
}

function resolveWorkspaceToolContext() {
  return {
    baseUrl: String(process.env.COSEAT_GATEWAY_URL || process.env.ORCA_GATEWAY_URL || '').replace(/\\/+$/, ''),
    token: String(process.env.COSEAT_GATEWAY_TOKEN || process.env.ORCA_GATEWAY_TOKEN || ''),
    groupId: String(process.env.COSEAT_GROUP_ID || process.env.ORCA_GROUP_ID || ''),
    requestId: String(process.env.COSEAT_REQUEST_ID || process.env.ORCA_REQUEST_ID || ''),
    accessLevel: String(process.env.COSEAT_WORKSPACE_LEVEL || process.env.ORCA_WORKSPACE_LEVEL || 'readonly')
  }
}

const FORWARDED_NETWORK_ENV_KEYS = [
  'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY',
  'http_proxy', 'https_proxy', 'all_proxy', 'no_proxy',
  'NODE_USE_ENV_PROXY', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE', 'SSL_CERT_DIR'
]

function formatWorkspaceError(err) {
  if (!(err instanceof Error)) return String(err)
  const parts = [err.message || 'Unknown error']
  const cause = err.cause
  if (cause && typeof cause === 'object') {
    const code = typeof cause.code === 'string' ? cause.code : ''
    const msg = typeof cause.message === 'string' ? cause.message : ''
    const detail = [code, msg].filter(Boolean).join(': ')
    if (detail) parts.push(\`(\${detail})\`)
  } else if (cause !== undefined) {
    parts.push(\`(\${String(cause)})\`)
  }
  return parts.join(' ')
}

function visibleWorkspaceTools(accessLevel) {
  if (accessLevel === 'propose' || accessLevel === 'direct') {
    return WORKSPACE_TOOL_DEFS
  }
  return WORKSPACE_TOOL_DEFS.filter((t) => t.name !== 'coseat_workspace_submit_changes')
}

async function runMcpStdioServer() {
  const ctx = resolveWorkspaceToolContext()
  const writeMsg = (msg) => {
    process.stdout.write(JSON.stringify(msg) + '\\n')
  }
  let buffer = ''
  process.stdin.setEncoding('utf8')
  for await (const chunk of process.stdin) {
    buffer += chunk
    const lines = buffer.split(/\\r?\\n/)
    buffer = lines.pop() || ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      let req
      try { req = JSON.parse(trimmed) } catch { continue }
      const id = req.id
      if (req.method === 'initialize') {
        writeMsg({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: { tools: {} },
            serverInfo: { name: 'coseat-workspace', version: '1.0.0' }
          }
        })
      } else if (req.method === 'notifications/initialized') {
        // no-op notification
      } else if (req.method === 'tools/list') {
        writeMsg({
          jsonrpc: '2.0',
          id,
          result: { tools: visibleWorkspaceTools(ctx.accessLevel) }
        })
      } else if (req.method === 'tools/call') {
        const toolName = String(req.params?.name || '')
        const toolArgs = req.params?.arguments || {}
        try {
          const res = await invokeWorkspaceTool(toolName, toolArgs, ctx)
          writeMsg({
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(res.body ?? { status: res.status }, null, 2) }],
              isError: !res.ok
            }
          })
        } catch (err) {
          const detail = formatWorkspaceError(err)
          console.error(\`[coseat-workspace-mcp] \${toolName} failed: \${detail}\`)
          writeMsg({
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: detail }],
              isError: true
            }
          })
        }
      } else if (id !== undefined) {
        writeMsg({ jsonrpc: '2.0', id, error: { code: -32601, message: \`Method not found: \${req.method}\` } })
      }
    }
  }
}

async function runCliToolSubcommand(restArgv) {
  const toolName = String(restArgv[0] || '')
  const parsed = parseArgs(restArgv.slice(1))
  const ctx = resolveWorkspaceToolContext()
  if (!ctx.baseUrl || !ctx.token || !ctx.groupId) {
    console.error('Missing COSEAT_GATEWAY_URL / COSEAT_GATEWAY_TOKEN / COSEAT_GROUP_ID environment variables.')
    process.exit(1)
  }
  let toolArgs = {}
  if (parsed.json) {
    toolArgs = JSON.parse(String(parsed.json))
  }
  try {
    const res = await invokeWorkspaceTool(toolName, toolArgs, ctx)
    process.stdout.write(JSON.stringify(res.body ?? { status: res.status }, null, 2) + '\\n')
    if (!res.ok) process.exit(1)
  } catch (err) {
    console.error(formatWorkspaceError(err))
    process.exit(1)
  }
}

function buildWorkspacePromptLines(ws, runnerName, hasCustomCmd, daemonPath) {
  if (!ws || typeof ws !== 'object' || !ws.accessLevel || ws.accessLevel === 'none') return []
  const hasProject = Boolean(ws.scopes?.project)
  const scopeNames = [hasProject ? 'project' : null, ws.scopes?.shared ? 'shared' : null].filter(Boolean).join(', ')
  const canWrite = ws.accessLevel === 'propose' || ws.accessLevel === 'direct'
  const out = [\`[Local Workspace Access: level=\${ws.accessLevel}, scopes=\${scopeNames || 'shared'}]\`]
  out.push(
    hasProject
      ? 'Target scope rule: Use scope="project" as the primary working directory for code changes, project docs, and deliverables; use scope="shared" for group scratchpad drafts or shared reference files.'
      : 'Target scope rule: No linked project is configured; use scope="shared" (the group shared folder) for reading and writing docs, reports, drafts, and deliverables.'
  )
  if (!hasCustomCmd && (runnerName === 'codex' || runnerName === 'claude-code' || runnerName === 'claude')) {
    out.push(
      canWrite
        ? \`You have MCP tools (coseat_workspace_list, coseat_workspace_read, coseat_workspace_search, coseat_workspace_git, coseat_workspace_submit_changes) connected to the owner's local workspace. Always read a file first to get its sha256 before submitting edits. Mode=\${ws.accessLevel}.\`
        : \`You have read-only MCP tools (coseat_workspace_list, coseat_workspace_read, coseat_workspace_search, coseat_workspace_git) connected to the owner's local workspace.\`
    )
  } else {
    out.push(
      \`You can access the owner's local workspace by running: node "\${daemonPath}" tool <coseat_workspace_list|coseat_workspace_read|coseat_workspace_search|coseat_workspace_git\${canWrite ? '|coseat_workspace_submit_changes' : ''}> --json '<args-json>'\`
    )
  }
  return out
}

function collectForwardedNetworkEnv() {
  const out = {}
  for (const key of FORWARDED_NETWORK_ENV_KEYS) {
    const val = process.env[key]
    if (typeof val === 'string' && val.trim()) out[key] = val
  }
  return out
}

function prepareWorkspaceCliLaunch(item, runnerName, daemonPath, gatewayUrl, token) {
  const ws = item?.payload?.workspace && typeof item.payload.workspace === 'object' ? item.payload.workspace : null
  const hasWs = Boolean(ws && ws.accessLevel && ws.accessLevel !== 'none')
  const wsEnv = hasWs
    ? {
        ...collectForwardedNetworkEnv(),
        COSEAT_GATEWAY_URL: gatewayUrl,
        COSEAT_GATEWAY_TOKEN: String(token || ''),
        COSEAT_GROUP_ID: String(item.groupId || ''),
        COSEAT_REQUEST_ID: String(item.requestId || ''),
        COSEAT_WORKSPACE_LEVEL: String(ws.accessLevel)
      }
    : {}
  const childEnv = { ...process.env, ...wsEnv }
  const mcpArgs = [
    ...process.execArgv.filter((a) => !a.startsWith('--inspect')),
    daemonPath,
    '--mcp-server'
  ]
  let tmpMcpFile = null
  const codexExtra = hasWs
    ? [
        '-c', \`mcp_servers.coseat_workspace.command=\${JSON.stringify(process.execPath)}\`,
        '-c', \`mcp_servers.coseat_workspace.args=\${JSON.stringify(mcpArgs)}\`,
        ...Object.entries(wsEnv).flatMap(([k, v]) => ['-c', \`mcp_servers.coseat_workspace.env.\${k}=\${JSON.stringify(String(v))}\`])
      ]
    : []
  const claudeExtra = []
  if (hasWs && (runnerName === 'claude-code' || runnerName === 'claude')) {
    tmpMcpFile = path.join(os.tmpdir(), \`coseat-mcp-\${process.pid}-\${Date.now()}-\${Math.random().toString(36).slice(2, 8)}.json\`)
    fs.writeFileSync(tmpMcpFile, JSON.stringify({ mcpServers: { coseat_workspace: { command: process.execPath, args: mcpArgs, env: wsEnv } } }), { mode: 0o600 })
    claudeExtra.push('--mcp-config', tmpMcpFile)
  }
  return { childEnv, codexExtra, claudeExtra, cleanup: () => { if (tmpMcpFile) { try { fs.unlinkSync(tmpMcpFile) } catch {} tmpMcpFile = null } } }
}
`
}
