import { useSyncExternalStore } from 'react'

export type SocialRailBadges = {
  unreadMessages: number
  pendingFriendRequests: number
}

let currentBadges: SocialRailBadges = {
  unreadMessages: 0,
  pendingFriendRequests: 0
}

const listeners = new Set<() => void>()

export function setSocialRailBadges(next: SocialRailBadges): void {
  if (
    currentBadges.unreadMessages === next.unreadMessages &&
    currentBadges.pendingFriendRequests === next.pendingFriendRequests
  ) {
    return
  }
  currentBadges = next
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): SocialRailBadges {
  return currentBadges
}

export function useSocialRailBadges(): SocialRailBadges {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
