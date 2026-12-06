import { describe, expect, it } from 'vitest'
import { formatImMessageTime } from './ImMessageBubble'

describe('formatImMessageTime', () => {
  const now = new Date(2026, 11, 3, 18, 30, 0).getTime()

  it('omits the date prefix for messages sent on the same calendar day', () => {
    const morning = new Date(2026, 11, 3, 1, 5, 0).getTime()
    const evening = new Date(2026, 11, 3, 23, 59, 0).getTime()
    expect(formatImMessageTime(morning, now)).toBe('01:05')
    expect(formatImMessageTime(evening, now)).toBe('23:59')
  })

  it('includes month and day for messages from previous days or years', () => {
    const yesterday = new Date(2026, 11, 2, 23, 59, 0).getTime()
    const previousYearSameMonthDay = new Date(2025, 11, 3, 9, 8, 0).getTime()
    expect(formatImMessageTime(yesterday, now)).toBe('12/2 23:59')
    expect(formatImMessageTime(previousYearSameMonthDay, now)).toBe('12/3 09:08')
  })

  it('returns null for missing or non-finite timestamps', () => {
    expect(formatImMessageTime(null, now)).toBeNull()
    expect(formatImMessageTime(undefined, now)).toBeNull()
    expect(formatImMessageTime(0, now)).toBeNull()
    expect(formatImMessageTime(Number.NaN, now)).toBeNull()
  })
})
