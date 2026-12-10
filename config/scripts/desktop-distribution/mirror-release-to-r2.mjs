#!/usr/bin/env node
// Mirrors Coseat desktop release installers, auto-updater archives, blockmaps, and manifests to Cloudflare R2.
// Zero external dependencies so GitHub Actions publish-release can run it without pnpm install.

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

const MANIFEST_NAMES = new Set([
  'latest-mac.yml',
  'latest.yml',
  'latest-arm64.yml',
  'latest-linux.yml',
  'latest-linux-arm64.yml'
])

const BINARY_EXTENSIONS = ['.dmg', '.zip', '.exe', '.AppImage', '.deb', '.rpm']

function parseArgs(argv) {
  const opts = {
    dir: '',
    bucket: process.env.R2_BUCKET || process.env.COSEAT_R2_BUCKET || 'coseat-releases',
    prefix: 'latest',
    wranglerDir: '',
    dryRun: false
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--dir') {
      opts.dir = argv[++i] ?? ''
    } else if (arg === '--bucket') {
      opts.bucket = argv[++i] ?? opts.bucket
    } else if (arg === '--prefix') {
      opts.prefix = argv[++i] ?? opts.prefix
    } else if (arg === '--wrangler-dir') {
      opts.wranglerDir = argv[++i] ?? ''
    } else if (arg === '--dry-run') {
      opts.dryRun = true
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }
  if (!opts.dir) {
    throw new Error('Missing required --dir <assetsDir>')
  }
  opts.prefix = opts.prefix.replace(/^\/+|\/+$/g, '')
  if (!opts.prefix) {
    throw new Error('Invalid empty --prefix')
  }
  return opts
}

function unquoteYamlValue(raw) {
  const trimmed = raw.trim()
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

function parseManifestEntries(yamlText) {
  const entries = []
  let inFiles = false
  let current = null
  for (const line of yamlText.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) {
      continue
    }
    if (!inFiles) {
      if (trimmed === 'files:') {
        inFiles = true
      }
      continue
    }
    if (!/^\s/.test(line)) {
      break
    }
    const urlMatch = /^\s*-\s+url:\s*(.+)$/.exec(line)
    if (urlMatch) {
      if (current) {
        entries.push(current)
      }
      current = { url: unquoteYamlValue(urlMatch[1]), sha512: null, size: null }
      continue
    }
    if (!current) {
      continue
    }
    const shaMatch = /^\s+sha512:\s*(.+)$/.exec(line)
    if (shaMatch) {
      current.sha512 = unquoteYamlValue(shaMatch[1])
      continue
    }
    const sizeMatch = /^\s+size:\s*(\d+)$/.exec(line)
    if (sizeMatch) {
      current.size = Number(sizeMatch[1])
    }
  }
  if (current) {
    entries.push(current)
  }
  return entries
}

/** @returns {Promise<string>} */
function sha512Base64(filePath) {
  return new Promise((resolveHash, rejectHash) => {
    const hash = createHash('sha512')
    const stream = createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', rejectHash)
    stream.on('end', () => resolveHash(hash.digest('base64')))
  })
}

function classifyReleaseFiles(dirPath) {
  const entries = readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b))

  const binaries = []
  const blockmaps = []
  const manifests = []

  for (const name of entries) {
    const fullPath = join(dirPath, name)
    if (MANIFEST_NAMES.has(name)) {
      manifests.push({ name, path: fullPath })
    } else if (name.endsWith('.blockmap')) {
      blockmaps.push({ name, path: fullPath })
    } else if (BINARY_EXTENSIONS.some((ext) => name.endsWith(ext))) {
      binaries.push({ name, path: fullPath })
    }
  }
  return { binaries, blockmaps, manifests }
}

async function verifyManifestIntegrity(dirPath, manifests) {
  /** @type {Map<string, string>} */
  const verifiedFiles = new Map()
  for (const manifest of manifests) {
    const text = readFileSync(manifest.path, 'utf8')
    const items = parseManifestEntries(text)
    if (items.length === 0) {
      throw new Error(`Manifest ${manifest.name} lists no files`)
    }
    for (const item of items) {
      const fileName = basename(item.url)
      const fullPath = join(dirPath, fileName)
      let stats
      try {
        stats = statSync(fullPath)
      } catch {
        throw new Error(`Manifest ${manifest.name} references missing file: ${fileName}`)
      }
      if (typeof item.size === 'number' && stats.size !== item.size) {
        throw new Error(
          `Size mismatch for ${fileName}: expected ${String(item.size)}, got ${String(stats.size)} (${manifest.name})`
        )
      }
      if (typeof item.sha512 === 'string') {
        let computed = verifiedFiles.get(fileName)
        if (!computed) {
          computed = await sha512Base64(fullPath)
          verifiedFiles.set(fileName, computed)
        }
        if (computed !== item.sha512) {
          throw new Error(
            `SHA-512 mismatch for ${fileName}: expected ${String(item.sha512)}, got ${String(computed)} (${manifest.name})`
          )
        }
      }
      console.log(
        `[r2-mirror] verified ${fileName} against ${manifest.name} (${String(stats.size)} bytes)`
      )
    }
  }
}

function buildUploadPlan(opts, { binaries, blockmaps, manifests }) {
  const plan = []
  // Upload binaries and blockmaps BEFORE manifests so latest*.yml never points to missing R2 objects.
  for (const file of binaries) {
    plan.push({
      key: `${opts.bucket}/${opts.prefix}/${file.name}`,
      filePath: file.path,
      contentType: 'application/octet-stream',
      contentDisposition: `attachment; filename="${file.name}"`,
      cacheControl: null
    })
  }
  for (const file of blockmaps) {
    plan.push({
      key: `${opts.bucket}/${opts.prefix}/${file.name}`,
      filePath: file.path,
      contentType: 'application/octet-stream',
      contentDisposition: null,
      cacheControl: null
    })
  }
  for (const file of manifests) {
    plan.push({
      key: `${opts.bucket}/${opts.prefix}/${file.name}`,
      filePath: file.path,
      contentType: 'text/yaml',
      contentDisposition: null,
      cacheControl: 'no-cache'
    })
  }
  return plan
}

function uploadObject(item, opts) {
  const r2Args = [
    'r2',
    'object',
    'put',
    item.key,
    '--file',
    item.filePath,
    '--content-type',
    item.contentType,
    ...(item.contentDisposition ? ['--content-disposition', item.contentDisposition] : []),
    ...(item.cacheControl ? ['--cache-control', item.cacheControl] : []),
    '--remote'
  ]
  const cmd = opts.wranglerDir ? 'pnpm' : 'npx'
  const cmdArgs = opts.wranglerDir
    ? ['--dir', opts.wranglerDir, 'exec', 'wrangler', ...r2Args]
    : ['--yes', 'wrangler@4', ...r2Args]

  if (opts.dryRun) {
    console.log(`[r2-mirror] DRY-RUN: ${cmd} ${cmdArgs.join(' ')}`)
    return
  }
  console.log(`[r2-mirror] uploading ${item.key} ...`)
  execFileSync(cmd, cmdArgs, { stdio: 'inherit' })
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const assetsDir = resolve(opts.dir)
  const classified = classifyReleaseFiles(assetsDir)
  if (
    classified.binaries.length === 0 &&
    classified.blockmaps.length === 0 &&
    classified.manifests.length === 0
  ) {
    throw new Error(`No release assets found in ${assetsDir}`)
  }
  await verifyManifestIntegrity(assetsDir, classified.manifests)
  const plan = buildUploadPlan(opts, classified)
  for (const item of plan) {
    uploadObject(item, opts)
  }
  console.log(`[r2-mirror] complete (${plan.length} object(s))`)
}

main().catch((error) => {
  console.error(`[r2-mirror] failed: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
