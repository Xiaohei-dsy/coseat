import { basename } from 'node:path'
import { RuntimeClientError } from '../../runtime/connection/types'

export type CompatibilityCliCommand = 'coseat' | 'coseat-dev' | 'orca' | 'orca-ide' | 'orca-dev'
export type PackagedWindowsCompatibilityCommand = 'coseat' | 'orca' | 'orca-ide'

function configuredCliCommandName(): string | null {
  const configured = process.env.COSEAT_CLI_COMMAND?.trim() || process.env.ORCA_CLI_COMMAND?.trim()
  if (!configured) {
    return null
  }
  return basename(configured.replaceAll('\\', '/'))
    .replace(/\.(?:exe|cmd)$/i, '')
    .toLowerCase()
}

export function resolveCompatibilityCliCommand(): CompatibilityCliCommand {
  const configured = configuredCliCommandName()
  if (
    configured === 'coseat' ||
    configured === 'coseat-dev' ||
    configured === 'orca' ||
    configured === 'orca-ide' ||
    configured === 'orca-dev'
  ) {
    return configured
  }
  return isDevCliInvocation() ? 'coseat-dev' : 'coseat'
}

export function resolvePackagedWindowsCompatibilityCommand():
  | PackagedWindowsCompatibilityCommand
  | undefined {
  if (process.env.ORCA_WINDOWS_PACKAGED_CLI_LAUNCHER !== '1') {
    return undefined
  }
  const command = configuredCliCommandName()
  if (command === 'coseat' || command === 'orca' || command === 'orca-ide') {
    return command
  }
  throw new RuntimeClientError(
    'invalid_argument',
    'The packaged Coseat launcher did not provide a valid resume command. No question was created.'
  )
}

export async function flushOrchestrationStdout(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    process.stdout.write('', (error) => {
      if (error) {
        reject(error)
      } else {
        resolve()
      }
    })
  })
}

export function isDevCliInvocation(): boolean {
  const userDataPath = process.env.ORCA_USER_DATA_PATH ?? ''
  return (
    process.env.COSEAT_DEV_CLI_INVOCATION === '1' ||
    process.env.ORCA_DEV_CLI_INVOCATION === '1' ||
    userDataPath.includes('coseat-dev') ||
    userDataPath.includes('orca-dev')
  )
}

// Prefer the invoked launcher name when provided via COSEAT_CLI_COMMAND / ORCA_CLI_COMMAND;
// otherwise default to `coseat` (or `coseat-dev` in unpackaged dev builds).
export function resolveInvokedCliCommand(): string {
  const configured = configuredCliCommandName()
  if (
    configured === 'coseat' ||
    configured === 'coseat-dev' ||
    configured === 'orca' ||
    configured === 'orca-ide' ||
    configured === 'orca-dev'
  ) {
    return configured
  }
  if (isDevCliInvocation()) {
    return 'coseat-dev'
  }
  return 'coseat'
}
