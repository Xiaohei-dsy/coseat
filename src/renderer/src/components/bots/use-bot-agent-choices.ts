import { useMemo } from 'react'
import { botHostTarget } from '@/lib/bot-hosts'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { AgentDetectionTarget } from '@/lib/agent-session/launch/inventory/useDetectedAgents'
import { BOT_AGENTS, isBotAgent, type BotAgent } from '../../../../shared/bot-types'
import {
  agentMenuRowSupportsChat,
  type NewTabAgentMenuRow
} from '../../../../shared/agent-launch/picker/agent-launch-picker-rows'
import { useAgentMenuObservation } from '../agent/launch-menu/use-new-tab-agent-menu-rows'
import type {
  AgentMenuRowsTarget,
  NewTabAgentMenuModel
} from '../agent/launch-menu/new-tab-agent-menu-model'
import { botAgentChoices, readyBotDefaultAgent } from '../../../../shared/bots/bot-agent-choices'
import { useWslHostDistro } from '@/components/wsl-host-mark/WslHostMark'

export type BotAgentMenu = {
  model: NewTabAgentMenuModel
  choices: BotAgent[]
  /** The host's default agent while a bot can start it there without installing it first; while the
   *  menu loads, the host's default as known so far, so New bot doesn't open on another agent first. */
  defaultAgent: BotAgent | undefined
}

/** The host's agent menu, for the bot agent picker, and the agents a bot can be set to there. */
export function useBotAgentMenu(
  hostId: ExecutionHostId,
  open: boolean,
  current?: BotAgent,
  installedOnly = false
): BotAgentMenu {
  // A bot lives in a folder workspace on its host.
  const home = useMemo<AgentMenuRowsTarget>(
    () => ({ workspace: { kind: 'folder', executionHostId: hostId } }),
    [hostId]
  )
  const detection = useMemo<AgentDetectionTarget>(() => {
    const target = botHostTarget(hostId)
    return target.kind === 'environment'
      ? { kind: 'runtime', environmentId: target.environmentId }
      : target
  }, [hostId])
  const { model: observedModel, preferences } = useAgentMenuObservation(home, open, detection, {
    offerAgentSetup: true
  })
  const disabledAgents = preferences.disabledTuiAgents
  // Offer every enabled bot agent in New bot (ready ones first, uninstalled ones as setup rows)
  // regardless of whether the user's default tab surface is terminal or chat.
  const model = useMemo<NewTabAgentMenuModel>(() => {
    if (installedOnly || observedModel.state !== 'settled') {
      return observedModel
    }
    const disabled = new Set(disabledAgents ?? [])
    const existingChatAgents = new Set(
      observedModel.rows.filter(agentMenuRowSupportsChat).map((row) => row.agent)
    )
    const missingAgents = BOT_AGENTS.filter(
      (agent) => !existingChatAgents.has(agent) && !disabled.has(agent)
    )
    if (missingAgents.length === 0) {
      return observedModel
    }
    const missingSet = new Set<string>(missingAgents)
    const keptRows = observedModel.rows.filter(
      (row) => !(row.kind === 'chat-unavailable' && missingSet.has(row.agent))
    )
    const setupRows: NewTabAgentMenuRow[] = missingAgents.map((agent) => ({
      kind: 'chat' as const,
      agent,
      setup: true as const,
      executionHostId: hostId
    }))
    return {
      ...observedModel,
      rows: [...keptRows, ...setupRows]
    }
  }, [disabledAgents, hostId, installedOnly, observedModel])
  const hostDefault = preferences.defaultTuiAgent
  return {
    model,
    choices: botAgentChoices(model, current, installedOnly),
    defaultAgent:
      model.state === 'settled'
        ? readyBotDefaultAgent(model, model.defaultTuiAgent)
        : hostDefault && isBotAgent(hostDefault)
          ? hostDefault
          : undefined
  }
}

/** The agents a bot can be set to on the host; see `botAgentChoices`. */
export function useBotAgentChoices(
  hostId: ExecutionHostId,
  open: boolean,
  current?: BotAgent
): BotAgent[] {
  return useBotAgentMenu(hostId, open, current).choices
}

/** New bot's menu: on a WSL host, whose install chats offer agents only Windows has, only installed agents. */
export function useNewBotAgentMenu(hostId: ExecutionHostId, open: boolean): BotAgentMenu {
  return useBotAgentMenu(hostId, open, undefined, useWslHostDistro(hostId) !== null)
}
