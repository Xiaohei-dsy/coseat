import type { PostProcessorModule } from 'i18next'

export const BRAND_NAME = 'Coseat'
export const BRAND_APP_ID = 'app.coseat.desktop'
export const BRAND_PROTOCOL_SCHEME = 'coseat'
export const COSEAT_BRAND_POST_PROCESSOR_NAME = 'coseatBrand'

const BRAND_ORCA_MIXED_RE = /(?<![A-Za-z0-9_])Orca('s|’s)?(?![A-Za-z0-9_])/g
const BRAND_ORCA_UPPER_RE = /(?<![A-Za-z0-9_])ORCA(?![A-Za-z0-9_])/g
const BRAND_BRIDGE_DIR_RE = /~\/\.orca-bridge\b/g
const BRAND_PROTOCOL_RE = /\borca:\/\//g
const BRAND_APP_DOMAIN_RE = /\bapp\.orca\.dev\b/g
const BRAND_DOMAIN_RE = /\borca\.dev\b/g
const BRAND_GITHUB_REPO_RE = /\bgithub\.com\/stablyai\/orca\b/g

/**
 * Rewrites user-facing Orca brand mentions, bridge paths, protocol labels, and
 * upstream domains to Coseat while preserving lowercase CLI/file identifiers
 * (e.g. `orca.yaml`, `orca account add`) and uppercase env vars (`ORCA_*`).
 */
export function rewriteBrandCopy(text: string): string {
  if (!text.includes('Orca') && !text.includes('ORCA') && !text.includes('orca')) {
    return text
  }
  return text
    .replace(BRAND_ORCA_MIXED_RE, (_, possessive: string | undefined) =>
      possessive ? `${BRAND_NAME}${possessive}` : BRAND_NAME
    )
    .replace(BRAND_ORCA_UPPER_RE, BRAND_NAME)
    .replace(BRAND_BRIDGE_DIR_RE, '~/.coseat-bridge')
    .replace(BRAND_PROTOCOL_RE, `${BRAND_PROTOCOL_SCHEME}://`)
    .replace(BRAND_APP_DOMAIN_RE, 'coseat.app')
    .replace(BRAND_DOMAIN_RE, 'coseat.app')
    .replace(BRAND_GITHUB_REPO_RE, 'coseat.app')
}

export const coseatBrandPostProcessor: PostProcessorModule = {
  type: 'postProcessor',
  name: COSEAT_BRAND_POST_PROCESSOR_NAME,
  process(value: string): string {
    return rewriteBrandCopy(value)
  }
}
