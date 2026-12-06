function splitLines(text: string): string[] {
  if (text.length === 0) {
    return []
  }
  const normalized = text.replace(/\r\n/g, '\n')
  const lines = normalized.split('\n')
  if (lines.length > 0 && lines.at(-1) === '') {
    lines.pop()
  }
  return lines
}

export function buildUnifiedDiff(
  relPath: string,
  beforeText: string | null,
  afterText: string | null
): { diff: string; addedLines: number; removedLines: number } {
  const beforeLines = beforeText === null ? [] : splitLines(beforeText)
  const afterLines = afterText === null ? [] : splitLines(afterText)

  if (beforeText === null) {
    const body = afterLines.map((line) => `+${line}`).join('\n')
    const header = `--- /dev/null\n+++ b/${relPath}\n@@ -0,0 +1,${afterLines.length} @@`
    return {
      diff: body ? `${header}\n${body}\n` : `${header}\n`,
      addedLines: afterLines.length,
      removedLines: 0
    }
  }
  if (afterText === null) {
    const body = beforeLines.map((line) => `-${line}`).join('\n')
    const header = `--- a/${relPath}\n+++ /dev/null\n@@ -1,${beforeLines.length} +0,0 @@`
    return {
      diff: body ? `${header}\n${body}\n` : `${header}\n`,
      addedLines: 0,
      removedLines: beforeLines.length
    }
  }

  let prefix = 0
  while (
    prefix < beforeLines.length &&
    prefix < afterLines.length &&
    beforeLines[prefix] === afterLines[prefix]
  ) {
    prefix += 1
  }
  let suffix = 0
  while (
    suffix < beforeLines.length - prefix &&
    suffix < afterLines.length - prefix &&
    beforeLines[beforeLines.length - 1 - suffix] === afterLines[afterLines.length - 1 - suffix]
  ) {
    suffix += 1
  }

  const removed = beforeLines.slice(prefix, beforeLines.length - suffix)
  const added = afterLines.slice(prefix, afterLines.length - suffix)
  if (removed.length === 0 && added.length === 0) {
    return {
      diff: `--- a/${relPath}\n+++ b/${relPath}\n`,
      addedLines: 0,
      removedLines: 0
    }
  }

  const contextBeforeStart = Math.max(0, prefix - 3)
  const contextAfterEnd = Math.min(beforeLines.length, beforeLines.length - suffix + 3)
  const ctxBefore = beforeLines.slice(contextBeforeStart, prefix)
  const ctxAfter = beforeLines.slice(beforeLines.length - suffix, contextAfterEnd)
  const oldStart = contextBeforeStart + 1
  const oldCount = ctxBefore.length + removed.length + ctxAfter.length
  const newStart = contextBeforeStart + 1
  const newCount = ctxBefore.length + added.length + ctxAfter.length

  const hunkLines = [
    ...ctxBefore.map((line) => ` ${line}`),
    ...removed.map((line) => `-${line}`),
    ...added.map((line) => `+${line}`),
    ...ctxAfter.map((line) => ` ${line}`)
  ]

  return {
    diff: `--- a/${relPath}\n+++ b/${relPath}\n@@ -${oldStart},${oldCount} +${newStart},${newCount} @@\n${hunkLines.join('\n')}\n`,
    addedLines: added.length,
    removedLines: removed.length
  }
}
