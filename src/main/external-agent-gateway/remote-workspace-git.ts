import { runProcess } from '@orca/process-host'
import {
  REMOTE_WORKSPACE_MAX_GIT_OUTPUT_BYTES,
  type RemoteWorkspaceGitAction,
  type RemoteWorkspaceGitResult
} from '../../shared/external-agents/remote-workspace-types'
import { RemoteWorkspaceError, resolveSafeRemotePath } from './remote-workspace-service'

const GIT_TIMEOUT_MS = 10_000

async function runGitCommand(
  cwd: string,
  args: readonly string[]
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  const result = await runProcess({
    program: 'git',
    args: [...args],
    cwd,
    timeoutMs: GIT_TIMEOUT_MS,
    maxOutputBytes: REMOTE_WORKSPACE_MAX_GIT_OUTPUT_BYTES * 4
  })
  return {
    ok: !result.timedOut && result.code === 0,
    stdout: result.stdout,
    stderr: result.stderr
  }
}

function truncateUtf8(text: string, maxBytes: number): { output: string; truncated: boolean } {
  const buf = Buffer.from(text, 'utf8')
  if (buf.byteLength <= maxBytes) {
    return { output: text, truncated: false }
  }
  return {
    output: buf.subarray(0, maxBytes).toString('utf8'),
    truncated: true
  }
}

export async function isGitWorkspaceRepo(projectRoot: string): Promise<boolean> {
  const probe = await runGitCommand(projectRoot, ['rev-parse', '--is-inside-work-tree'])
  return probe.ok && probe.stdout.trim() === 'true'
}

export async function runReadOnlyRemoteGit(
  projectRoot: string,
  input: {
    action: RemoteWorkspaceGitAction
    relativePath?: string
    staged?: boolean
    limit?: number
  }
): Promise<RemoteWorkspaceGitResult> {
  const isGitRepo = await isGitWorkspaceRepo(projectRoot)
  if (!isGitRepo) {
    return {
      action: input.action,
      isGitRepo: false,
      output: '',
      truncated: false
    }
  }

  let safeRelPath: string | null = null
  if (input.relativePath && input.relativePath.trim().length > 0) {
    const resolved = await resolveSafeRemotePath(projectRoot, input.relativePath, {
      allowRoot: false,
      createRoot: false
    })
    safeRelPath = resolved.relativePosix
  }

  let args: string[]
  if (input.action === 'status') {
    args = ['status', '--porcelain=v1', '-b']
    if (safeRelPath) {
      args.push('--', safeRelPath)
    }
  } else if (input.action === 'diff') {
    args = ['diff', '--no-ext-diff', '--no-color']
    if (input.staged) {
      args.push('--staged')
    }
    if (safeRelPath) {
      args.push('--', safeRelPath)
    }
  } else {
    const limit = Math.min(30, Math.max(1, input.limit ?? 15))
    args = ['log', '-n', String(limit), '--oneline', '--decorate']
    if (safeRelPath) {
      args.push('--', safeRelPath)
    }
  }

  const res = await runGitCommand(projectRoot, args)
  if (!res.ok) {
    throw new RemoteWorkspaceError(500, res.stderr.trim() || `git ${input.action} failed.`)
  }
  const { output, truncated } = truncateUtf8(res.stdout, REMOTE_WORKSPACE_MAX_GIT_OUTPUT_BYTES)
  return {
    action: input.action,
    isGitRepo: true,
    output,
    truncated
  }
}
