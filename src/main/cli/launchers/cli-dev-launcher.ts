import { access, mkdir, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'
import {
  DEV_COMMAND_NAME,
  DEV_LAUNCHER_DIR,
  LEGACY_DEV_COMMAND_NAME
} from '../installation/cli-install-constants'
import {
  getBundledLauncherPath,
  getLegacyBundledLauncherPath
} from '../packaged-assets/bundled-cli-launcher-path'
import {
  escapeWindowsBatchValue,
  isAbsoluteForPlatform
} from '../command-paths/cli-install-path-format'
import { quotePosixShellDoubleQuotedApostrophe } from '../../../shared/shell/launch/shell-argument-quoting'

const provisionedDevLaunchers = new Map<string, string>()
const resolvedBundledLaunchers = new Map<string, string | null>()

export function getProvisionedDevLauncherPath(userDataPath: string): string | null {
  return provisionedDevLaunchers.get(userDataPath) ?? null
}

export function getResolvedBundledLauncherPath(
  platform: NodeJS.Platform,
  resourcesPath: string
): string | null | undefined {
  return resolvedBundledLaunchers.get(`${platform}:${resourcesPath}`)
}

export async function resolveBundledCliLauncherOnStartup(args: {
  isPackaged: boolean
  platform?: NodeJS.Platform
  resourcesPath?: string | null
}): Promise<string | null> {
  const platform = args.platform ?? process.platform
  if (!args.isPackaged || !args.resourcesPath) {
    return null
  }
  const candidates = [
    getBundledLauncherPath(platform, args.resourcesPath),
    getLegacyBundledLauncherPath(platform, args.resourcesPath)
  ]
  let found: string | null = null
  for (const candidate of candidates) {
    if (!candidate) {
      continue
    }
    const exists = await access(candidate).then(
      () => true,
      () => false
    )
    if (exists) {
      found = candidate
      break
    }
  }
  resolvedBundledLaunchers.set(`${platform}:${args.resourcesPath}`, found)
  return found
}

export async function provisionDevCliLauncherOnStartup(args: {
  isPackaged: boolean
  userDataPath: string
  appPath: string
  resourcesPath?: string | null
}): Promise<void> {
  if (args.isPackaged) {
    await resolveBundledCliLauncherOnStartup({
      isPackaged: true,
      resourcesPath: args.resourcesPath ?? process.resourcesPath
    })
    return
  }
  const launcherPath = await ensureDevLauncher({
    platform: process.platform,
    userDataPath: args.userDataPath,
    execPath: process.execPath,
    cliEntryPath: join(args.appPath, 'out', 'cli', 'index.js'),
    commandName: DEV_COMMAND_NAME
  }).catch((error) => {
    console.warn('[cli] Failed to provision dev CLI launcher:', error)
    return null
  })
  if (launcherPath) {
    provisionedDevLaunchers.set(args.userDataPath, launcherPath)
  }
}

export async function ensureDevLauncher(args: {
  platform: NodeJS.Platform
  userDataPath: string
  execPath: string
  cliEntryPath: string
  commandName: string
}): Promise<string | null> {
  const cliExists = await access(args.cliEntryPath).then(
    () => true,
    () => false
  )
  if (
    !isAbsoluteForPlatform(args.platform, args.execPath) ||
    !isAbsolute(args.cliEntryPath) ||
    !cliExists
  ) {
    return null
  }

  const launcherPath = join(
    args.userDataPath,
    ...DEV_LAUNCHER_DIR,
    args.platform === 'win32' ? `${args.commandName}.cmd` : args.commandName
  )
  await mkdir(dirname(launcherPath), { recursive: true })

  // Why: dev builds lack the packaged resources/bin launcher, so generate one in userData to validate the flow.
  const content =
    args.platform === 'win32'
      ? buildWindowsDevLauncher(args.execPath, args.cliEntryPath, args.userDataPath)
      : buildUnixCliLauncher(args.execPath, args.cliEntryPath, args.userDataPath)
  await writeFile(launcherPath, content, {
    encoding: 'utf8',
    mode: args.platform === 'win32' ? undefined : 0o755
  })
  if (args.commandName === DEV_COMMAND_NAME && args.platform !== 'win32') {
    // Why: dev PTYs prepend this dir to PATH; expose `coseat` plus legacy `orca-dev`/`orca` aliases locally.
    const binDir = dirname(launcherPath)
    for (const alias of ['coseat', LEGACY_DEV_COMMAND_NAME, 'orca']) {
      await writeFile(join(binDir, alias), content, {
        encoding: 'utf8',
        mode: 0o755
      })
    }
  }
  return launcherPath
}

export function buildUnixCliLauncher(
  execPathValue: string,
  cliEntryPath: string,
  userDataPath: string,
  runtime: 'electron' | 'node' | 'bun-compiled' = 'electron'
): string {
  if (runtime === 'node' || runtime === 'bun-compiled') {
    const bunModeLine = runtime === 'bun-compiled' ? '\nexport BUN_BE_BUN=1' : ''
    // Prevent BUN_BE_BUN interpreter mode from autoloading cwd bunfig.toml preloads or .env files.
    const bunSecurityFlags = runtime === 'bun-compiled' ? ' --config=/dev/null --no-env-file' : ''
    return `#!/usr/bin/env sh
set -eu
export ORCA_USER_DATA_PATH=${quotePosixShellDoubleQuotedApostrophe(userDataPath)}${bunModeLine}
unset BUN_OPTIONS NODE_OPTIONS NODE_REPL_EXTERNAL_MODULE ELECTRON_RUN_AS_NODE
exec ${quotePosixShellDoubleQuotedApostrophe(execPathValue)}${bunSecurityFlags} ${quotePosixShellDoubleQuotedApostrophe(cliEntryPath)} "$@"
`
  }
  return `#!/usr/bin/env bash
set -euo pipefail
ELECTRON=${quotePosixShellDoubleQuotedApostrophe(execPathValue)}
CLI=${quotePosixShellDoubleQuotedApostrophe(cliEntryPath)}
export ORCA_USER_DATA_PATH=${quotePosixShellDoubleQuotedApostrophe(userDataPath)}
if [ -z "\${ORCA_APP_EXECUTABLE:-}" ]; then
  export ORCA_APP_EXECUTABLE="$ELECTRON"
  export ORCA_APP_EXECUTABLE_NEEDS_APP_ROOT=1
fi
export ORCA_NODE_OPTIONS="\${NODE_OPTIONS-}"
export ORCA_NODE_REPL_EXTERNAL_MODULE="\${NODE_REPL_EXTERNAL_MODULE-}"
unset NODE_OPTIONS
unset NODE_REPL_EXTERNAL_MODULE
ELECTRON_RUN_AS_NODE=1 exec "$ELECTRON" "$CLI" "$@"
`
}

export function buildWindowsDevLauncher(
  execPathValue: string,
  cliEntryPath: string,
  userDataPath: string
): string {
  return `@echo off
setlocal DisableDelayedExpansion
set "ELECTRON=${escapeWindowsBatchValue(execPathValue)}"
set "CLI=${escapeWindowsBatchValue(cliEntryPath)}"
set "ORCA_USER_DATA_PATH=${escapeWindowsBatchValue(userDataPath)}"
setlocal EnableDelayedExpansion
if not defined ORCA_APP_EXECUTABLE (
  set "ORCA_APP_EXECUTABLE=!ELECTRON!"
  set "ORCA_APP_EXECUTABLE_NEEDS_APP_ROOT=1"
)
set "ORCA_NODE_OPTIONS=!NODE_OPTIONS!"
set "ORCA_NODE_REPL_EXTERNAL_MODULE=!NODE_REPL_EXTERNAL_MODULE!"
setlocal DisableDelayedExpansion
set NODE_OPTIONS=
set NODE_REPL_EXTERNAL_MODULE=
set ELECTRON_RUN_AS_NODE=1
"%ELECTRON%" "%CLI%" %*
`
}

export function buildWindowsForwarder(launcherPath: string): string {
  return `@echo off
setlocal DisableDelayedExpansion
set "ORCA_LAUNCHER=${escapeWindowsBatchValue(launcherPath)}"
"%ORCA_LAUNCHER%" %*
`
}

export function extractManagedUnixLauncherTarget(content: string): string | null {
  if (
    !content.includes('ELECTRON_RUN_AS_NODE=1') ||
    !content.includes('ORCA_NODE_OPTIONS') ||
    !content.includes('NODE_REPL_EXTERNAL_MODULE')
  ) {
    return null
  }

  const cliPath = extractShellAssignment(content, 'CLI')
  if (!cliPath) {
    return null
  }

  // Why: only Orca's compiled CLI entrypoints count as managed; arbitrary Electron-launching scripts stay conflicts.
  return /(?:^|[/\\])(?:out|app\.asar\.unpacked[/\\]out)[/\\]cli[/\\]index\.js$/.test(cliPath)
    ? cliPath
    : null
}

export function extractShellAssignment(content: string, name: string): string | null {
  const match = new RegExp(`^${name}=('([^']*)'|"([^"]*)"|([^\\n]+))$`, 'm').exec(content)
  if (!match) {
    return null
  }
  return (match[2] ?? match[3] ?? match[4] ?? '').trim()
}
