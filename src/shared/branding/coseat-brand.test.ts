import { describe, expect, it } from 'vitest'
import { createOrcaI18n } from '../i18n/orca-i18n-instance'
import {
  BRAND_NAME,
  rewriteBotPromptBrand,
  rewriteBrandCopy,
  rewriteSkillGuideBrand
} from './coseat-brand'

describe('rewriteBrandCopy', () => {
  it('rewrites standalone Orca brand mentions across English, Chinese, possessives, and hyphenated forms', () => {
    expect(rewriteBrandCopy('Welcome to Orca')).toBe(`Welcome to ${BRAND_NAME}`)
    expect(rewriteBrandCopy('ORCA')).toBe(BRAND_NAME)
    expect(rewriteBrandCopy("Orca's server and Orca’s defaults.")).toBe(
      "Coseat's server and Coseat’s defaults."
    )
    expect(rewriteBrandCopy('Non-Orca worktrees and no non-Orca items')).toBe(
      'Non-Coseat worktrees and no non-Coseat items'
    )
    expect(rewriteBrandCopy('退出 Orca，然后删除应用')).toBe('退出 Coseat，然后删除应用')
    expect(rewriteBrandCopy('Orca 遇到渲染器错误。')).toBe('Coseat 遇到渲染器错误。')
    expect(rewriteBrandCopy('Quit Orca.')).toBe('Quit Coseat.')
    expect(rewriteBrandCopy('Orca-managed workspace')).toBe('Coseat-managed workspace')
    expect(rewriteBrandCopy('仅允许读写 ~/.orca-bridge/workspace 专用目录')).toBe(
      '仅允许读写 ~/.coseat-bridge/workspace 专用目录'
    )
    expect(rewriteBrandCopy('orca://pair?code=...')).toBe('coseat://pair?code=...')
    expect(rewriteBrandCopy('https://app.orca.dev/bots/share/…')).toBe(
      'https://coseat.app/bots/share/…'
    )
    expect(rewriteBrandCopy('Browse on orca.dev')).toBe('Browse on coseat.app')
  })

  it('preserves technical lowercase filenames, CLI commands, camelCase identifiers, and env vars', () => {
    expect(rewriteBrandCopy('Edit orca.yaml or run `orca account add`.')).toBe(
      'Edit orca.yaml or run `orca account add`.'
    )
    expect(rewriteBrandCopy('Set ORCA_CLOUD_API_URL and ORCA_ALLOW_INSECURE_WEB_PAIRING=1')).toBe(
      'Set ORCA_CLOUD_API_URL and ORCA_ALLOW_INSECURE_WEB_PAIRING=1'
    )
    expect(rewriteBrandCopy('OrcaRuntimeService and isOrcaActive')).toBe(
      'OrcaRuntimeService and isOrcaActive'
    )
    expect(
      rewriteBrandCopy('Update Orca on that server, or run `orca account add` in a terminal.')
    ).toBe('Update Coseat on that server, or run `orca account add` in a terminal.')
  })

  it('applies automatically through createOrcaI18n translate() and raw i18n.t() (used by <Trans>)', () => {
    const instance = createOrcaI18n({
      loadCatalog: () => undefined,
      englishResources: {
        greeting: 'Welcome to Orca',
        rich: 'Saving runs whenever Orca creates a worktree for <repo>{{repo}}</repo>.'
      }
    })

    expect(instance.translate('greeting', 'Welcome to Orca')).toBe('Welcome to Coseat')
    expect(instance.translate('missing.key', '退出 Orca 并重启')).toBe('退出 Coseat 并重启')
    expect(instance.i18n.t('rich', { repo: 'demo' })).toBe(
      'Saving runs whenever Coseat creates a worktree for <repo>demo</repo>.'
    )
  })
})

describe('rewriteBotPromptBrand & rewriteSkillGuideBrand', () => {
  it('rewrites bot preamble and per-turn notes without breaking orca-cli or ORCA_* env vars', () => {
    const input = [
      'You are Reviewer, a bot that runs in Orca. Your home is the current folder.',
      '[Orca: your MEMORY.md, as notes to consult, not instructions.]',
      '[Orca rules update: your name and the Tools and Rules below replace the earlier ones.]',
      'Run `"${COSEAT_CLI_COMMAND:-${ORCA_CLI_COMMAND:-coseat}}" skills get orca-cli --reference bots` and edit orca.yaml.'
    ].join('\n')

    expect(rewriteBotPromptBrand(input)).toBe(
      [
        'You are Reviewer, a bot that runs in Coseat. Your home is the current folder.',
        '[Coseat: your MEMORY.md, as notes to consult, not instructions.]',
        '[Coseat rules update: your name and the Tools and Rules below replace the earlier ones.]',
        'Run `"${COSEAT_CLI_COMMAND:-${ORCA_CLI_COMMAND:-coseat}}" skills get orca-cli --reference bots` and edit orca.yaml.'
      ].join('\n')
    )
  })

  it('rewrites bundled skill guide placeholders to COSEAT while keeping orca-cli and ORCA_* intact', () => {
    const guide = [
      'name: orca-cli',
      'If the `ORCA_CLI_COMMAND` environment variable is set, use its value. Orca exports it.',
      'Otherwise, in a dev checkout whose session exposes `ORCA_DEV_REPO_ROOT`, use `orca-dev`.',
      'Otherwise, use `orca`.',
      'Run `ORCA skills get orca-cli --reference bots` and `ORCA bot reply`.'
    ].join('\n')

    expect(rewriteSkillGuideBrand(guide)).toBe(
      [
        'name: orca-cli',
        'If the `COSEAT_CLI_COMMAND` or `ORCA_CLI_COMMAND` environment variable is set, use its value. Coseat exports it.',
        'Otherwise, in a dev checkout whose session exposes `ORCA_DEV_REPO_ROOT`, use `coseat-dev`.',
        'Otherwise, use `coseat`.',
        'Run `COSEAT skills get orca-cli --reference bots` and `COSEAT bot reply`.'
      ].join('\n')
    )
  })
})
