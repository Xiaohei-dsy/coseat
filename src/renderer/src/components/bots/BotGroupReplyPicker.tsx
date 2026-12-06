import { botFailureMessage } from './bot-presentation'
import { translate } from '@/i18n/i18n'
import { callBotGroupRpc } from '@/lib/bot-group-rpc'
import { useTranslate } from '@/i18n/use-translate'
import { useEffect, useState } from 'react'
import { ArrowRight, Check, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useBots } from '@/lib/bot-catalog'
import type { BotGroup, BotGroupReplyMode } from '../../../../shared/bots/bot-group'
import {
  botGroupDraftAudience,
  formatBotGroupAudience
} from '../../../../shared/bots/bot-group-mentions'
import { externalMemberKey } from '../../../../shared/external-agents/external-agent-types'
import { ExternalAgentAvatar } from '@/im-shell/external-bots/ExternalAgentAvatar'
import {
  guideUnconfiguredSmartRouter,
  refreshSmartRouterConfigured,
  useSmartRouterConfigured
} from '@/im-shell/external-bots/smart-router-setup-guide'
import { toast } from 'sonner'
import { BotAvatar } from './BotAvatar'

export function BotGroupReplyPicker({
  group,
  draft,
  onChange
}: {
  group: BotGroup
  draft: string
  onChange: (group: BotGroup) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [checkingSmart, setCheckingSmart] = useState(false)
  const smartConfigured = useSmartRouterConfigured(group.hostId)
  useEffect(() => {
    if (open) {
      void refreshSmartRouterConfigured(group)
    }
  }, [group, open])
  const bots = useBots().filter(
    (bot) => bot.hostId === group.hostId && group.members.some((member) => member.botId === bot.id)
  )
  const mode = group.replyMode
  const label = formatBotGroupAudience(
    botGroupDraftAudience(draft, group, bots),
    group,
    bots,
    translate
  )
  const choose = async (replyMode: BotGroupReplyMode) => {
    if (replyMode.kind === 'smart') {
      if (checkingSmart) {
        return
      }
      let configured = smartConfigured
      if (configured === null) {
        setCheckingSmart(true)
        configured = await refreshSmartRouterConfigured(group)
        setCheckingSmart(false)
      }
      if (configured === false) {
        setOpen(false)
        guideUnconfiguredSmartRouter(group)
        return
      }
    }
    try {
      const result = await callBotGroupRpc<{ group: BotGroup }>(group, 'bots.groups.update', {
        groupId: group.id,
        revision: group.revision,
        replyMode
      })
      // The host's bots-changed refreshes the catalog; the room takes the result now so its next send carries the new revision.
      onChange(result.group)
      setOpen(false)
    } catch (error) {
      toast.error(botFailureMessage(error) ?? String(error))
    }
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="xs"
          aria-label={t('bots.groups.repliesValue', 'Replies: {{value0}}', {
            value0: label
          })}
          className="max-w-64"
        >
          <span className="text-chat-foreground-faint">
            {t('bots.groups.repliesPrefix', 'Replies:')}
          </span>
          <span className="truncate text-chat-foreground">{label}</span>
          <ChevronDown className="size-3" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-56 flex-col" wheelScroll>
        <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
          {t('bots.groups.whoAnswers', 'Who answers your messages')}
        </div>
        <div className="popover-scroll-content scrollbar-sleek">
          {bots.map((bot) => (
            <Button
              key={bot.id}
              variant="ghost"
              size="sm"
              className="w-full justify-start"
              onClick={() => void choose({ kind: 'bot', botId: bot.id })}
            >
              <BotAvatar bot={bot} className="size-5" />
              <span className="flex-1 truncate text-left">{bot.name}</span>
              {mode.kind === 'bot' && mode.botId === bot.id ? <Check className="size-4" /> : null}
            </Button>
          ))}
          {(group.externalMembers ?? []).map((member) => {
            const memberKey = externalMemberKey(member.externalAgentId)
            return (
              <Button
                key={memberKey}
                variant="ghost"
                size="sm"
                className="w-full justify-start"
                onClick={() => void choose({ kind: 'bot', botId: memberKey })}
              >
                <ExternalAgentAvatar
                  platform={member.platform}
                  avatar={member.avatar}
                  iconSize={13}
                  className="size-5"
                />
                <span className="flex-1 truncate text-left">{member.name}</span>
                {mode.kind === 'bot' && mode.botId === memberKey ? (
                  <Check className="size-4" />
                ) : null}
              </Button>
            )
          })}
        </div>
        {(['all', 'mentions', 'smart'] as const).map((kind) => {
          const isUnconfiguredSmart = kind === 'smart' && smartConfigured === false
          return (
            <Button
              key={kind}
              variant="ghost"
              size="sm"
              disabled={kind === 'smart' && checkingSmart}
              className="w-full justify-start"
              onClick={() => void choose({ kind })}
            >
              <span className="flex-1 text-left">
                {kind === 'all'
                  ? t('bots.groups.allBots', 'All bots')
                  : kind === 'mentions'
                    ? t('bots.groups.onlyWhenMentioned', 'Only when mentioned')
                    : t('bots.groups.smartMode', 'Smart')}
              </span>
              {isUnconfiguredSmart ? (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-status-warning-border bg-status-warning-background px-1.5 py-0.5 text-2xs font-medium text-status-warning-text">
                  {t('imShell.smartRouter.unconfiguredBadge', 'Sign in')}
                  <ArrowRight className="size-3" />
                </span>
              ) : null}
              {mode.kind === kind ? <Check className="size-4" /> : null}
            </Button>
          )
        })}
      </PopoverContent>
    </Popover>
  )
}
