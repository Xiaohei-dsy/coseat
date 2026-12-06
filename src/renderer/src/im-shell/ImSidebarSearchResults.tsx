import React, { useMemo } from 'react'
import { Search } from 'lucide-react'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { botAgentLabel } from '@/components/bots/bot-presentation'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../shared/bot-types'
import type { BotGroup } from '../../../shared/bots/bot-group'
import { botGroupMemberBots } from '../../../shared/bots/bot-sidebar-entries'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import { formatExternalPlatformName } from '../../../shared/external-agents/external-agent-presets'
import {
  externalDirectMember,
  type ExternalAgentRecord
} from '../../../shared/external-agents/external-agent-types'
import {
  demoMembersToGroupExternalMembers,
  type DemoConversationSpec
} from './demo/demo-conversations-types'
import { ExternalAgentAvatar } from './external-bots/ExternalAgentAvatar'
import {
  externalPresenceDotClass,
  formatExternalCompactStatus,
  resolveExternalPresence
} from './external-bots/external-agent-presence'
import { ImGroupAvatar } from './messages/ImGroupAvatar'
import type { ImConversationRef } from './store/use-im-shell-store'

const EMPTY_BOTS: readonly Bot[] = []
const EMPTY_DEMO_CONVERSATIONS: readonly DemoConversationSpec[] = []

export function ImSidebarSearchResults({
  query,
  groups,
  bots,
  externalAgents,
  demoConversations = EMPTY_DEMO_CONVERSATIONS,
  onSelectConversation,
  onOpenExternalChat
}: {
  query: string
  groups: readonly BotGroup[]
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  demoConversations?: readonly DemoConversationSpec[]
  onSelectConversation: (conversation: ImConversationRef) => void
  onOpenExternalChat: (agent: ExternalAgentRecord) => void
}): React.JSX.Element {
  const t = useTranslate()
  const needle = query.trim().toLowerCase()

  const { matchedGroups, matchedDemos, matchedLocalBots, matchedRemoteBots, matchedExternal } =
    useMemo(() => {
      const multiGroups = groups.filter((group) => {
        if (externalDirectMember(group)) {
          return false
        }
        const preview = group.latest?.text ?? ''
        return group.name.toLowerCase().includes(needle) || preview.toLowerCase().includes(needle)
      })

      const demos = demoConversations.filter(
        (demo) =>
          demo.title.toLowerCase().includes(needle) ||
          demo.preview.toLowerCase().includes(needle) ||
          demo.summary.toLowerCase().includes(needle) ||
          demo.members.some(
            (member) =>
              member.name.toLowerCase().includes(needle) ||
              member.roleTitle.toLowerCase().includes(needle)
          ) ||
          demo.messages.some((message) => message.text.toLowerCase().includes(needle))
      )

      const local: Bot[] = []
      const remote: Bot[] = []
      for (const bot of bots) {
        const label = botAgentLabel(bot.agent).toLowerCase()
        const hit =
          bot.name.toLowerCase().includes(needle) ||
          bot.agent.toLowerCase().includes(needle) ||
          label.includes(needle)
        if (!hit) {
          continue
        }
        if (bot.hostId === LOCAL_EXECUTION_HOST_ID) {
          local.push(bot)
        } else {
          remote.push(bot)
        }
      }

      const external = externalAgents.filter((agent) => {
        const platformName = formatExternalPlatformName(agent.platform).toLowerCase()
        return (
          agent.name.toLowerCase().includes(needle) ||
          agent.platform.toLowerCase().includes(needle) ||
          platformName.includes(needle) ||
          (agent.description?.toLowerCase().includes(needle) ?? false)
        )
      })

      return {
        matchedGroups: multiGroups,
        matchedDemos: demos,
        matchedLocalBots: local,
        matchedRemoteBots: remote,
        matchedExternal: external
      }
    }, [bots, demoConversations, externalAgents, groups, needle])

  const groupTotalCount = matchedGroups.length + matchedDemos.length
  const remoteCount = matchedRemoteBots.length + matchedExternal.length
  const totalMatches = groupTotalCount + matchedLocalBots.length + remoteCount

  if (totalMatches === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border/80 bg-muted/30 px-4 py-8 text-center">
        <Search className="size-5 text-muted-foreground" />
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t('imShell.sidebar.noMatches', 'No matching conversations')}
        </p>
      </div>
    )
  }

  return (
    <div data-slot="im-sidebar-search-results" className="space-y-3">
      {groupTotalCount > 0 ? (
        <section className="space-y-1">
          <div className="px-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('imShell.search.sectionGroups', 'Groups ({{count}})', {
              count: groupTotalCount
            })}
          </div>
          <ul className="flex flex-col gap-0.5">
            {matchedGroups.map((group) => {
              const members = botGroupMemberBots(group, bots)
              const totalMembers = members.length + (group.externalMembers?.length ?? 0)
              return (
                <li key={group.id}>
                  <button
                    type="button"
                    onClick={() => onSelectConversation({ kind: 'group', roomId: group.id })}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-[transform,background-color] duration-100 ease-out hover:bg-muted/65 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
                  >
                    <ImGroupAvatar
                      groupId={group.id}
                      localMembers={members}
                      externalMembers={group.externalMembers}
                      className="size-8 shrink-0"
                      slot={32}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-foreground">
                        {group.name}
                      </div>
                      <div className="truncate text-2xs text-muted-foreground">
                        {t('imShell.sidebar.memberCount', '{{count}} members', {
                          count: totalMembers
                        })}
                      </div>
                    </div>
                  </button>
                </li>
              )
            })}
            {matchedDemos.map((demo) => (
              <li key={`demo:${demo.id}`}>
                <button
                  type="button"
                  onClick={() => onSelectConversation({ kind: 'demo', demoId: demo.id })}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-[transform,background-color] duration-100 ease-out hover:bg-muted/65 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
                >
                  <ImGroupAvatar
                    groupId={`demo:${demo.id}`}
                    localMembers={EMPTY_BOTS}
                    externalMembers={demoMembersToGroupExternalMembers(demo.members)}
                    className="size-8 shrink-0"
                    slot={32}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-foreground">
                        {demo.title}
                      </span>
                      <span className="shrink-0 rounded-md border border-status-warning-border bg-status-warning-background px-1.5 py-0.5 text-2xs font-medium leading-none text-status-warning-text">
                        {t('imShell.demo.badge', 'Example')}
                      </span>
                    </div>
                    <div className="truncate text-2xs text-muted-foreground">{demo.subtitle}</div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {matchedLocalBots.length > 0 ? (
        <section className="space-y-1">
          <div className="px-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('imShell.contacts.localGroup', 'Local Assistants')} ({matchedLocalBots.length})
          </div>
          <ul className="flex flex-col gap-0.5">
            {matchedLocalBots.map((bot) => (
              <li key={`${bot.hostId}:${bot.id}`}>
                <button
                  type="button"
                  onClick={() =>
                    onSelectConversation({ kind: 'bot', botId: bot.id, hostId: bot.hostId })
                  }
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-[transform,background-color] duration-100 ease-out hover:bg-muted/65 active:scale-[0.985] motion-reduce:transition-none motion-reduce:transform-none"
                >
                  <div className="relative shrink-0">
                    <BotAvatar
                      bot={bot}
                      className="size-8 rounded-full border border-border/80 bg-background text-xs shadow-xs"
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-background',
                        bot.paused ? 'bg-muted-foreground/50' : 'bg-status-success'
                      )}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-foreground">{bot.name}</div>
                    <div className="truncate text-2xs text-muted-foreground">
                      {botAgentLabel(bot.agent)}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {remoteCount > 0 ? (
        <section className="space-y-1">
          <div className="px-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('imShell.contacts.remoteGroup', 'Remote Assistants')} ({remoteCount})
          </div>
          <ul className="flex flex-col gap-0.5">
            {matchedRemoteBots.map((bot) => (
              <li key={`${bot.hostId}:${bot.id}`}>
                <button
                  type="button"
                  onClick={() =>
                    onSelectConversation({ kind: 'bot', botId: bot.id, hostId: bot.hostId })
                  }
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-[transform,background-color] duration-100 ease-out hover:bg-muted/65 active:scale-[0.985] motion-reduce:transition-none motion-reduce:transform-none"
                >
                  <div className="relative shrink-0">
                    <BotAvatar
                      bot={bot}
                      className="size-8 rounded-full border border-border/80 bg-background text-xs shadow-xs"
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-background',
                        bot.paused ? 'bg-muted-foreground/50' : 'bg-status-success'
                      )}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-foreground">{bot.name}</div>
                    <div className="truncate text-2xs text-muted-foreground">
                      {botAgentLabel(bot.agent)} · {bot.hostId}
                    </div>
                  </div>
                </button>
              </li>
            ))}
            {matchedExternal.map((agent) => {
              const presence = resolveExternalPresence(agent)
              const statusText = formatExternalCompactStatus(t, agent)
              return (
                <li key={agent.id}>
                  <button
                    type="button"
                    onClick={() => onOpenExternalChat(agent)}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-[transform,background-color] duration-100 ease-out hover:bg-muted/65 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
                  >
                    <div className="relative shrink-0">
                      <ExternalAgentAvatar
                        platform={agent.platform}
                        avatar={agent.avatar}
                        iconSize={16}
                        className="size-8"
                      />
                      <span
                        aria-hidden="true"
                        className={cn(
                          'absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-background',
                          externalPresenceDotClass(presence.tone)
                        )}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-foreground">
                        {agent.name}
                      </div>
                      <div className="truncate text-2xs text-muted-foreground">
                        {formatExternalPlatformName(agent.platform)} · {statusText}
                      </div>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
