import { createContext, useContext, type ReactNode } from 'react'

export type ImDirectAssistantHeader = {
  name: string
  badge: string
  avatar: ReactNode
  sessionId: string
  onReplyQuote?: (authorName: string, excerpt: string) => void
}

export type ImGroupWorkspaceBadge = {
  label: string
  tooltip: string
  onClick: () => void
}

export type ImChatPresentation = {
  /** Whether the active conversation is rendered inside the IM shell with unified bubble chrome. */
  bubbleMode: boolean
  /** Omit the scroll-message-to-top arrow button in IM conversations. */
  hideScrollToTop: boolean
  /** Hide per-row inline controls when the outer IM bubble renders unified hover actions. */
  hideInlineControls?: boolean
  /** Hide the composer workspace footer bar (used in 1:1 IM direct chats). */
  hideWorkspaceFooter?: boolean
  /** Assistant identity shown above each assistant bubble in 1:1 local bot direct chats. */
  directAssistant?: ImDirectAssistantHeader | null
  /** Active group workspace badge rendered in the composer footer in place of the hidden home name. */
  groupWorkspace?: ImGroupWorkspaceBadge | null
}

const DEFAULT_PRESENTATION: ImChatPresentation = {
  bubbleMode: false,
  hideScrollToTop: false,
  hideInlineControls: false,
  hideWorkspaceFooter: false,
  directAssistant: null
}

export const IM_DIRECT_PRESENTATION: ImChatPresentation = {
  bubbleMode: true,
  hideScrollToTop: true,
  hideInlineControls: true,
  hideWorkspaceFooter: true,
  directAssistant: null
}

export const IM_GROUP_PRESENTATION: ImChatPresentation = {
  bubbleMode: false,
  hideScrollToTop: true,
  hideInlineControls: true,
  hideWorkspaceFooter: false,
  directAssistant: null
}

export function createDirectAssistantPresentation(
  assistant: ImDirectAssistantHeader | null
): ImChatPresentation {
  return {
    bubbleMode: true,
    hideScrollToTop: true,
    hideInlineControls: true,
    hideWorkspaceFooter: true,
    directAssistant: assistant
  }
}

export const ImChatPresentationContext = createContext<ImChatPresentation>(DEFAULT_PRESENTATION)

export function useImChatPresentation(): ImChatPresentation {
  return useContext(ImChatPresentationContext)
}
