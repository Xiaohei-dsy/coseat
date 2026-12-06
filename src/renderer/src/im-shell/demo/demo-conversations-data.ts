import type { DemoConversationId, DemoConversationSpec } from './demo-conversations-types'
import { ECOMMERCE_DEMO_EN } from './demo-ecommerce-en'
import { ECOMMERCE_DEMO_ZH } from './demo-ecommerce-zh'
import { ENGINEERING_DEMO_EN } from './demo-engineering-en'
import { ENGINEERING_DEMO_ZH } from './demo-engineering-zh'
import { STOCK_DEMO_EN } from './demo-stock-en'
import { STOCK_DEMO_ZH } from './demo-stock-zh'

const DEMO_CONVERSATIONS_ZH: readonly DemoConversationSpec[] = [
  ECOMMERCE_DEMO_ZH,
  STOCK_DEMO_ZH,
  ENGINEERING_DEMO_ZH
]
const DEMO_CONVERSATIONS_EN: readonly DemoConversationSpec[] = [
  ECOMMERCE_DEMO_EN,
  STOCK_DEMO_EN,
  ENGINEERING_DEMO_EN
]

export function isZhDemoLocale(locale: string | undefined): boolean {
  return Boolean(locale && locale.toLowerCase().startsWith('zh'))
}

export function getDemoConversations(locale: string | undefined): readonly DemoConversationSpec[] {
  return isZhDemoLocale(locale) ? DEMO_CONVERSATIONS_ZH : DEMO_CONVERSATIONS_EN
}

export function getVisibleDemoConversations(
  locale: string | undefined,
  dismissedDemoIds: readonly DemoConversationId[]
): DemoConversationSpec[] {
  const dismissedSet = new Set(dismissedDemoIds)
  return getDemoConversations(locale).filter((demo) => !dismissedSet.has(demo.id))
}

export function getDemoConversationById(
  locale: string | undefined,
  demoId: DemoConversationId
): DemoConversationSpec | null {
  return getDemoConversations(locale).find((demo) => demo.id === demoId) ?? null
}
