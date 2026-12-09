// SOUL.md: who a bot is. Seeded with a starter line the owner replaces; its first paragraph describes the bot.

export function isChineseBotTemplateLocale(locale?: string | null): boolean {
  return typeof locale === 'string' && /^zh(?:$|[-_])/i.test(locale.trim())
}

export function starterSoul(name: string, locale?: string | null): string {
  if (isChineseBotTemplateLocale(locale)) {
    return `# ${name}\n\n在这里描述 ${name}：它的职责、说话风格，以及绝对不能做的事。\n`
  }
  return `# ${name}\n\nDescribe ${name} here: what it is for, how it talks, and what it must never do.\n`
}

const STARTER_LINES = [
  /^Describe .+ here: what it is for, how it talks, and what it must never do\.$/,
  /^在这里描述 .+：它的职责、说话风格，以及绝对不能做的事。$/
]

// Its paragraphs, each on one line.
const paragraphsOf = (soul: string): string[] =>
  soul
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)

/** The first paragraph that isn't a heading, or null while there is none or it is the starter line. */
export function soulDescription(soul: string): string | null {
  // The starter line keeps the name the bot was created with, so a renamed bot's is matched by shape.
  const paragraph = paragraphsOf(soul).find((entry) => !entry.startsWith('#'))
  return paragraph && !STARTER_LINES.some((pattern) => pattern.test(paragraph)) ? paragraph : null
}
