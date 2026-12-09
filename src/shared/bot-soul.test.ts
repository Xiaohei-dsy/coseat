import { describe, expect, it } from 'vitest'
import { soulDescription, starterSoul } from './bot-soul'

describe('bot-soul starter templates', () => {
  it('generates Chinese or English starter SOUL.md based on locale and hides both as placeholders', () => {
    const zh = starterSoul('代码助手', 'zh-CN')
    const zhHant = starterSoul('代碼助手', 'zh-Hant')
    const en = starterSoul('Reviewer', 'en-US')

    expect(zh).toContain('在这里描述 代码助手')
    expect(zhHant).toContain('在这里描述 代碼助手')
    expect(en).toContain('Describe Reviewer here')

    expect(soulDescription(zh)).toBeNull()
    expect(soulDescription(zhHant)).toBeNull()
    expect(soulDescription(en)).toBeNull()
  })

  it('extracts real first-paragraph descriptions in both Chinese and English', () => {
    expect(soulDescription('# 代码助手\n\n负责代码评审与单测补全。\n')).toBe(
      '负责代码评审与单测补全。'
    )
    expect(soulDescription('# Reviewer\n\nReviews pull requests concisely.\n')).toBe(
      'Reviews pull requests concisely.'
    )
  })
})
